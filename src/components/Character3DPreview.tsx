import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Copy, RotateCcw } from 'lucide-react';
import { CharacterPresetId } from '../types/studio';
import { getCharacterPresetMeta } from '../lib/characterPresets';

type PoseMode = 'idle' | 'narrate' | 'walk';

interface Character3DPreviewProps {
  presetId: CharacterPresetId;
  compact?: boolean;
}

function buildHumanRig(presetId: CharacterPresetId) {
  const meta = getCharacterPresetMeta(presetId);

  const skinMat = new THREE.MeshStandardMaterial({
    color: meta.skinHex,
    roughness: 0.56,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: meta.hairHex,
    roughness: 0.78,
    metalness: 0.05,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: meta.primaryRobeHex,
    roughness: 0.82,
    metalness: 0.06,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: meta.secondaryHex,
    roughness: 0.74,
    metalness: 0.03,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: meta.accentHex,
    roughness: 0.48,
    metalness: 0.35,
  });
  const bootsMat = new THREE.MeshStandardMaterial({
    color: meta.bootsHex,
    roughness: 0.65,
    metalness: 0.12,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#1f1610', roughness: 0.15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5b3c24', roughness: 0.88 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Sculpted lower robe / hips using LatheGeometry for realistic drape
  const robePoints = [
    new THREE.Vector2(0.0, 0.08),
    new THREE.Vector2(0.32, 0.08),
    new THREE.Vector2(0.29, 0.32),
    new THREE.Vector2(0.24, 0.64),
    new THREE.Vector2(0.19, 0.9),
    new THREE.Vector2(0.0, 0.92),
  ];
  const lowerRobe = new THREE.Mesh(new THREE.LatheGeometry(robePoints, 28), robeMat);
  lowerRobe.position.y = meta.headwear === 'none' ? 0.56 : 0.12;
  lowerRobe.visible = meta.headwear !== 'none';
  body.add(lowerRobe);

  // Articulated legs & boots (always present for realistic walking stride)
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.29, 8, 16), meta.headwear === 'none' ? robeMat : tunicMat);
    thigh.position.y = -0.22;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 8, 16), meta.headwear === 'none' ? robeMat : bootsMat);
    calf.position.y = -0.18;
    knee.add(calf);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.25), bootsMat);
    boot.position.set(0, -0.4, 0.055);
    knee.add(boot);

    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg.hip, rightLeg.hip);

  // Contoured human torso (broad chest tapering into waist)
  const torsoPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.185, 0.02),
    new THREE.Vector2(0.175, 0.16),
    new THREE.Vector2(0.225, 0.36),
    new THREE.Vector2(0.245, 0.52),
    new THREE.Vector2(0.2, 0.61),
    new THREE.Vector2(0.075, 0.64),
    new THREE.Vector2(0.0, 0.64),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPoints, 28), robeMat);
  torso.scale.set(1.06, 1, 0.68);
  torso.position.y = 0.88;
  body.add(torso);

  // Inner tunic V-panel for layered historical realism
  const innerPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 0.56, 16, 1, false, -0.9, 1.8), tunicMat);
  innerPanel.position.set(0, 1.2, 0.065);
  body.add(innerPanel);

  // Waist sash / belt + buckle accent
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.205, 0.11, 24), accentMat);
  sash.scale.set(1.05, 1, 0.72);
  sash.position.y = 0.98;
  body.add(sash);

  // Shoulder mantle / draped cloak for historical depth
  if (meta.headwear !== 'none') {
    const mantle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, 0.24, 24, 1, true, 0.55, Math.PI * 1.65),
      meta.id === 'pahlawan-nusantara' ? accentMat : tunicMat
    );
    mantle.material.side = THREE.DoubleSide;
    mantle.position.set(0, 1.38, -0.02);
    mantle.rotation.y = Math.PI * 0.65;
    body.add(mantle);

    const cloakBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.39, 1.05, 22, 1, true, Math.PI * 0.68, Math.PI * 0.64),
      robeMat
    );
    cloakBack.material.side = THREE.DoubleSide;
    cloakBack.position.set(0, 0.94, -0.06);
    body.add(cloakBack);
  }

  // Articulated neck + sculpted head with facial anatomy
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.072, 0.15, 16), skinMat);
  neck.position.set(0, 1.54, 0);
  body.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.72, 0.01);
  body.add(headGroup);

  // Oval cranium + jawline
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 28, 22), skinMat);
  head.scale.set(0.86, 1.08, 0.95);
  headGroup.add(head);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 16), skinMat);
  jaw.scale.set(0.95, 0.9, 0.88);
  jaw.position.set(0, -0.085, 0.025);
  headGroup.add(jaw);

  // Ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), skinMat);
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(side * 0.122, -0.005, -0.005);
    headGroup.add(ear);
  });

  // Sculpted nose bridge & brows
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 12), skinMat);
  nose.position.set(0, -0.005, 0.145);
  nose.rotation.x = Math.PI * 0.18;
  headGroup.add(nose);

  [-1, 1].forEach((side) => {
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 12), eyeWhiteMat);
    eyeSocket.position.set(side * 0.045, 0.022, 0.118);
    headGroup.add(eyeSocket);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), irisMat);
    iris.position.set(side * 0.045, 0.022, 0.135);
    headGroup.add(iris);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.01, 0.016), hairMat);
    brow.position.set(side * 0.046, 0.052, 0.125);
    brow.rotation.z = side * -0.08;
    headGroup.add(brow);
  });

  // Hair / subtle beard trim for realism
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.149, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
  hairCap.scale.set(0.88, 1.07, 0.98);
  hairCap.position.set(0, 0.02, -0.01);
  headGroup.add(hairCap);

  if (meta.id !== 'narator-modern') {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 20, 14, 0.4, Math.PI * 0.72, Math.PI * 0.45, Math.PI * 0.46),
      hairMat
    );
    beard.rotation.y = Math.PI * 0.24;
    beard.scale.set(0.95, 0.96, 0.9);
    beard.position.set(0, -0.068, 0.032);
    headGroup.add(beard);
  }

  // Headwear per preset
  if (meta.headwear === 'turban') {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.048, 14, 28), tunicMat);
    wrap.rotation.x = Math.PI / 2 - 0.18;
    wrap.position.set(0, 0.095, -0.005);
    headGroup.add(wrap);

    const topFold = new THREE.Mesh(new THREE.SphereGeometry(0.135, 22, 16), tunicMat);
    topFold.scale.set(1.02, 0.58, 1.02);
    topFold.position.set(0, 0.115, -0.008);
    headGroup.add(topFold);
  } else if (meta.headwear === 'songkok') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.138, 0.115, 24), bootsMat);
    cap.scale.set(0.96, 1, 1.08);
    cap.position.set(0, 0.12, -0.006);
    headGroup.add(cap);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.01, 10, 24), accentMat);
    trim.rotation.x = Math.PI / 2;
    trim.scale.set(0.96, 1.08, 1);
    trim.position.set(0, 0.072, -0.006);
    headGroup.add(trim);
  } else if (meta.headwear === 'hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.182, 24, 18, Math.PI * 0.1, Math.PI * 1.8, 0, Math.PI * 0.62), robeMat);
    hood.position.set(0, 0.04, -0.03);
    hood.rotation.x = -0.18;
    headGroup.add(hood);
  }

  // Articulated arms, elbows, forearms, and hands
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27, 1.4, 0);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), robeMat);
    shoulder.add(shoulderCap);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.23, 8, 14), robeMat);
    upperArm.position.y = -0.17;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.33, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 8, 14), meta.id === 'narator-modern' ? robeMat : tunicMat);
    forearm.position.y = -0.14;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), skinMat);
    hand.scale.set(0.85, 1.15, 0.65);
    hand.position.set(0, -0.29, 0.01);
    elbow.add(hand);

    return { shoulder, elbow, hand };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm.shoulder, rightArm.shoulder);

  if (meta.hasStaff) {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 1.75, 12), woodMat);
    staff.position.set(0.02, -0.1, 0.06);
    staff.rotation.x = 0.08;
    rightArm.hand.add(staff);
  }

  // Soft stage shadow disc
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 32),
    new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.42 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.01;
  root.add(ground);

  return { root, body, headGroup, leftArm, rightArm, leftLeg, rightLeg };
}

export const Character3DPreview: React.FC<Character3DPreviewProps> = ({ presetId, compact = false }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const poseRef = useRef<PoseMode>('narrate');
  const yawRef = useRef<number>(0.25);
  const [pose, setPose] = useState<PoseMode>('narrate');
  const [copied, setCopied] = useState(false);
  const [webglError, setWebglError] = useState(false);

  const meta = getCharacterPresetMeta(presetId);

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    setWebglError(false);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    } catch {
      setWebglError(true);
      return;
    }

    const w = mount.clientWidth || 320;
    const h = mount.clientHeight || (compact ? 220 : 280);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 25);
    camera.position.set(0, 1.38, 3.55);
    camera.lookAt(0, 1.02, 0);

    // Three-point cinematic lighting
    const hemi = new THREE.HemisphereLight('#fde68a', '#0f172a', 1.15);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff3d1', 2.0);
    key.position.set(2.4, 3.4, 2.8);
    scene.add(key);

    const rim = new THREE.DirectionalLight('#60a5fa', 1.45);
    rim.position.set(-2.5, 2.2, -2.2);
    scene.add(rim);

    const rig = buildHumanRig(presetId);
    scene.add(rig.root);

    let dragging = false;
    let lastX = 0;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yawRef.current += dx * 0.012;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const mode = poseRef.current;

      // Idle slow showcase sway + user drag yaw
      rig.root.rotation.y = yawRef.current + Math.sin(t * 0.55) * 0.14;
      rig.body.position.y = Math.sin(t * 2.1) * 0.014;

      if (mode === 'walk') {
        const stride = Math.sin(t * 4.2);
        rig.leftLeg.hip.rotation.x = stride * 0.42;
        rig.rightLeg.hip.rotation.x = -stride * 0.42;
        rig.leftLeg.knee.rotation.x = Math.max(0, -stride) * 0.48;
        rig.rightLeg.knee.rotation.x = Math.max(0, stride) * 0.48;
        rig.leftArm.shoulder.rotation.x = -stride * 0.35;
        rig.rightArm.shoulder.rotation.x = stride * 0.25;
        rig.leftArm.shoulder.rotation.z = 0.08;
        rig.rightArm.shoulder.rotation.z = -0.08;
        rig.leftArm.elbow.rotation.x = -0.22;
        rig.rightArm.elbow.rotation.x = -0.28;
        rig.headGroup.rotation.y = Math.sin(t * 1.4) * 0.1;
      } else if (mode === 'narrate') {
        rig.leftLeg.hip.rotation.x = 0.02;
        rig.rightLeg.hip.rotation.x = -0.02;
        rig.leftLeg.knee.rotation.x = 0;
        rig.rightLeg.knee.rotation.x = 0;
        rig.leftArm.shoulder.rotation.x = -0.32 + Math.sin(t * 1.8) * 0.12;
        rig.leftArm.shoulder.rotation.z = 0.18 + Math.sin(t * 1.2) * 0.06;
        rig.leftArm.elbow.rotation.x = -0.68 + Math.sin(t * 2.2) * 0.14;
        rig.rightArm.shoulder.rotation.x = -0.18 + Math.cos(t * 1.5) * 0.08;
        rig.rightArm.shoulder.rotation.z = -0.14;
        rig.rightArm.elbow.rotation.x = -0.45 + Math.cos(t * 1.9) * 0.1;
        rig.headGroup.rotation.y = Math.sin(t * 1.1) * 0.18;
        rig.headGroup.rotation.x = Math.sin(t * 1.6) * 0.05;
      } else {
        rig.leftLeg.hip.rotation.x = 0;
        rig.rightLeg.hip.rotation.x = 0;
        rig.leftLeg.knee.rotation.x = 0;
        rig.rightLeg.knee.rotation.x = 0;
        rig.leftArm.shoulder.rotation.x = Math.sin(t * 1.2) * 0.04;
        rig.rightArm.shoulder.rotation.x = -Math.sin(t * 1.2) * 0.04;
        rig.leftArm.shoulder.rotation.z = 0.1;
        rig.rightArm.shoulder.rotation.z = -0.1;
        rig.leftArm.elbow.rotation.x = -0.16;
        rig.rightArm.elbow.rotation.x = -0.22;
        rig.headGroup.rotation.y = Math.sin(t * 0.8) * 0.08;
        rig.headGroup.rotation.x = 0;
      }

      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!mount) return;
      const nw = mount.clientWidth || 320;
      const nh = mount.clientHeight || (compact ? 220 : 280);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, [presetId, compact]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 overflow-hidden">
      <div className="relative">
        <div
          ref={mountRef}
          className={compact ? 'w-full h-[210px]' : 'w-full h-[260px]'}
          aria-label={`Pratinjau karakter 3D ${meta.label}`}
        />
        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-slate-300">
            Pratinjau WebGL 3D tidak tersedia di perangkat ini, namun prompt anatomi karakter tetap aktif pada Generator AI.
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            yawRef.current = 0.25;
          }}
          title="Reset sudut pandang 3D"
          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-900/75 border border-slate-700 text-slate-200 hover:bg-slate-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{meta.label}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Seret model 3D untuk memutar · pilih pose gerakan
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(meta.anatomyPrompt);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-indigo-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
          >
            <Copy className="w-3 h-3" />
            {copied ? 'Prompt disalin!' : 'Salin Prompt Anatomi'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950">
          {[
            { id: 'idle', label: 'Berdiri Tenang' },
            { id: 'narrate', label: 'Bercerita' },
            { id: 'walk', label: 'Melangkah' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPose(item.id as PoseMode)}
              className={`py-1.5 text-[11px] font-medium rounded-md transition-colors ${
                pose === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
