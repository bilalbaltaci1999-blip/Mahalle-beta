import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Hareket etmeyen mahalle parçalarını (binalar, vitrinler, lambalar, park halindeki
 * araçlar) malzemeye ve harita karesine göre tek mesh'te birleştirir. Çizim çağrısı
 * sayısı (draw call) binlerden birkaç yüze iner; kare bazlı bölme sayesinde
 * kamera dışındaki sokaklar yine elenir.
 */

const CELL_SIZE = 72;
/** Bu yarıçaptan küçük parçalar "detay" sayılır ve uzaktayken gizlenir. */
const DETAIL_RADIUS = 0.55;
const DETAIL_VIEW_DISTANCE = 75;

export interface StaticBatchResult {
  /** Oyuncuya uzak detay gruplarını gizler. */
  updateDetailVisibility: (playerX: number, playerZ: number) => void;
  geometries: THREE.BufferGeometry[];
}

interface Bucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  detail: boolean;
  cellX: number;
  cellZ: number;
  parts: Array<{ mesh: THREE.Mesh; geometry: THREE.BufferGeometry }>;
}

const _center = new THREE.Vector3();

export function batchStaticMeshes(
  target: THREE.Group,
  roots: THREE.Object3D[],
  keep: ReadonlySet<THREE.Object3D>
): StaticBatchResult {
  const buckets = new Map<string, Bucket>();

  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      if ((mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (keep.has(mesh) || !mesh.visible || mesh.children.length > 0) return;
      const material = mesh.material;
      if (Array.isArray(material) || material.transparent) return;

      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrixWorld);
      geometry.clearGroups();
      geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere!;
      _center.copy(sphere.center);

      const detail = sphere.radius < DETAIL_RADIUS;
      const cellX = Math.floor(_center.x / CELL_SIZE);
      const cellZ = Math.floor(_center.z / CELL_SIZE);
      const signature = `${geometry.index ? 'i' : 'n'}:${Object.keys(geometry.attributes).sort().join(',')}`;
      const key = [material.uuid, mesh.castShadow, mesh.receiveShadow, detail, cellX, cellZ, signature].join('|');

      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = {
          material,
          castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow,
          detail,
          cellX,
          cellZ,
          parts: [],
        };
        buckets.set(key, bucket);
      }
      bucket.parts.push({ mesh, geometry });
    });
  }

  const geometries: THREE.BufferGeometry[] = [];
  const detailCells = new Map<string, { group: THREE.Group; x: number; z: number }>();

  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(
      bucket.parts.map((p) => p.geometry),
      false
    );
    for (const p of bucket.parts) p.geometry.dispose();
    // Birleştirme başarısızsa orijinal mesh'ler sahnede kalır
    if (!merged) continue;
    merged.computeBoundingSphere();
    geometries.push(merged);

    const out = new THREE.Mesh(merged, bucket.material);
    out.castShadow = bucket.castShadow;
    out.receiveShadow = bucket.receiveShadow;
    out.matrixAutoUpdate = false;

    if (bucket.detail) {
      const key = `${bucket.cellX},${bucket.cellZ}`;
      let cell = detailCells.get(key);
      if (!cell) {
        cell = {
          group: new THREE.Group(),
          x: (bucket.cellX + 0.5) * CELL_SIZE,
          z: (bucket.cellZ + 0.5) * CELL_SIZE,
        };
        detailCells.set(key, cell);
        target.add(cell.group);
      }
      cell.group.add(out);
    } else {
      target.add(out);
    }

    for (const p of bucket.parts) p.mesh.removeFromParent();
  }

  const cells = [...detailCells.values()];
  const limit = DETAIL_VIEW_DISTANCE + CELL_SIZE * 0.5;
  let lastVisibilityX = Number.NaN;
  let lastVisibilityZ = Number.NaN;
  return {
    geometries,
    updateDetailVisibility: (playerX, playerZ) => {
      if (Number.isFinite(lastVisibilityX) && Math.hypot(playerX - lastVisibilityX, playerZ - lastVisibilityZ) < 4) return;
      lastVisibilityX = playerX; lastVisibilityZ = playerZ;
      for (const cell of cells) {
        cell.group.visible = Math.abs(cell.x - playerX) < limit && Math.abs(cell.z - playerZ) < limit;
      }
    },
  };
}
