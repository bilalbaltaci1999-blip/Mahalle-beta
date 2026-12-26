import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterRig } from './models';

const MODEL_URL = '/models/player.glb?v=2';

/**
 * Ana karakter: public/models/player.glb ağlarını mevcut CharacterRig eklemlerine bağlar.
 * Animasyon ve IK aynen çalışır. Model yüklenemezse eski prosedürel karakter görünür kalır.
 * Model, scripts/bake-player-model.py ile üretilir.
 */
export function attachPlayerModel(rig: CharacterRig, isDisposed: () => boolean): void {
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
    return;
  }
  new GLTFLoader().load(
    MODEL_URL,
    (gltf) => {
      let src: THREE.Mesh | undefined;
      gltf.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) src = o as THREE.Mesh;
      });
      if (!src || isDisposed()) return;

      // Rig eklem hiyerarşisi (bkz. buildCharacterModel)
      const arm = (shoulder: THREE.Group) => {
        const elbow = shoulder.children.find((c) => c.name === 'rig_elbow')!;
        return [shoulder, elbow, elbow.children.find((c) => c.name === 'rig_wrist')!];
      };
      const leg = (hip: THREE.Group) => {
        const knee = hip.children.find((c) => c.name === 'rig_knee')!;
        return [hip, knee, knee.children.find((c) => c.name === 'rig_foot')!];
      };
      // R = x<0 (rig.leftArm / rig.leftLeg), L = x>0
      const headBone = new THREE.Object3D();
      const joints: Record<string, THREE.Object3D> = {
        pelvis: rig.bodyPivot,
        torso: rig.torso,
        head: headBone,
      };
      const limbs = [
        ['R', arm(rig.leftArm), leg(rig.leftLeg)],
        ['L', arm(rig.rightArm), leg(rig.rightLeg)],
      ] as const;
      for (const [k, [sh, el, wr], [hp, kn, an]] of limbs) {
        Object.assign(joints, { ['sh' + k]: sh, ['el' + k]: el, ['wr' + k]: wr, ['hp' + k]: hp, ['kn' + k]: kn, ['an' + k]: an });
      }

      // Prosedürel gövdeyi gizle (kask, sigara, çakmak ve yer gölgesi kalır).
      // Katman kullanılıyor çünkü updateClothing "visible" değerlerini yeniden yazıyor.
      const hide = (o: THREE.Object3D) => {
        if (o.userData.keepWithModel) return;
        if ((o as THREE.Mesh).isMesh) o.layers.set(31);
        o.children.forEach(hide);
      };
      hide(rig.root);

      const { bones, inverses } = src.userData as { bones: string[]; inverses: number[][] };
      const material = src.material as THREE.MeshStandardMaterial;
      // Parlaklik ve kabartma dokulari kucuk ekranda cekette beyaz benek yapiyor: mat tut
      material.metalnessMap = null; // ortam haritasi yokken metalik yuzeyler de kararir
      material.roughnessMap = null;
      material.metalness = 0;
      material.roughness = 0.82;
      material.normalScale.set(0.25, 0.25);
      material.needsUpdate = true;

      const skeleton = new THREE.Skeleton(
        bones.map((name) => joints[name] as THREE.Bone),
        inverses.map((m) => new THREE.Matrix4().fromArray(m))
      );
      // Birinci şahıs kamerada head.visible=false olunca modelin başı da kaybolsun
      const update = skeleton.update.bind(skeleton);
      const zero = new THREE.Vector3(0, 0, 0);
      skeleton.update = () => {
        headBone.matrixWorld.copy(rig.head.matrixWorld);
        if (!rig.head.visible) headBone.matrixWorld.scale(zero);
        update();
      };

      const mesh = new THREE.SkinnedMesh(src.geometry, material);
      mesh.name = 'player_model';
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      // Köşeler kök uzayında; bindMatrix birim matris
      rig.root.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
    },
    undefined,
    (err) => console.warn('Oyuncu modeli yüklenemedi, eski karakter kullanılıyor:', err)
  );
}
