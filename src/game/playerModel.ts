import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CharacterRig } from './models';

const MODEL_URL = '/models/player.glb';

/**
 * Ana karakter: public/models/player.glb ağlarını mevcut CharacterRig eklemlerine bağlar.
 * Animasyon ve IK aynen çalışır. Model yüklenemezse eski prosedürel karakter görünür kalır.
 * Model, scripts/bake-player-model.py ile üretilir.
 */
export function attachPlayerModel(rig: CharacterRig, isDisposed: () => boolean): void {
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
      // Leğen, gövde ile bacaklar arasında yarı yarıya döner; motorda yatışta bel kopmasın
      const pelvisBone = new THREE.Object3D();
      const joints: Record<string, THREE.Object3D> = {
        pelvis: pelvisBone,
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

      // Parmaklı eller oyunun kendi elleri; ten rengi modelle aynı
      const skinTone = '#c9957e';
      rig.root.userData.skinTone = skinTone;
      rig.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.userData.keepWithModel && (m.material as THREE.MeshStandardMaterial).color && m.parent?.name === 'rig_wrist') {
          (m.material as THREE.MeshStandardMaterial).color.set(skinTone);
        }
      });

      const { bones, inverses } = src.userData as { bones: string[]; inverses: number[][] };
      const material = src.material as THREE.MeshStandardMaterial;
      material.metalness = 0.12; // ortam haritası yokken metalik yüzeyler kararıyor

      const skeleton = new THREE.Skeleton(
        bones.map((name) => joints[name] as THREE.Bone),
        inverses.map((m) => new THREE.Matrix4().fromArray(m))
      );
      // Birinci şahıs kamerada head.visible=false olunca modelin başı da kaybolsun
      const update = skeleton.update.bind(skeleton);
      const zero = new THREE.Vector3(0, 0, 0);
      const bend = new THREE.Matrix4();
      const toHip = new THREE.Matrix4().makeTranslation(0, 0.88, 0);
      const fromHip = new THREE.Matrix4().makeTranslation(0, -0.88, 0);
      skeleton.update = () => {
        const angle = 0.45 * rig.torso.rotation.x + 0.075 * (rig.leftLeg.rotation.x + rig.rightLeg.rotation.x);
        pelvisBone.matrixWorld
          .copy(rig.bodyPivot.matrixWorld)
          .multiply(toHip)
          .multiply(bend.makeRotationX(angle))
          .multiply(fromHip);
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
