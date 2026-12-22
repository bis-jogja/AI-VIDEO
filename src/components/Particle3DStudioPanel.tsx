import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Download,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ParticleEffect, StudioProject, TextAnimation } from '../types/studio';

interface Particle3DStudioPanelProps {
  activeProject: StudioProject;
  onApplyToProject: (project: StudioProject) => void;
}

export type Particle3DPresetId =
  | 'galaxy'
  | 'bokeh'
  | 'nebula'
  | 'sparks'
  | 'matrix'
  | 'wave';

interface Particle3DPreset {
  id: Particle3DPresetId;
  name: string;
  desc: string;
  colorA: string;
  colorB: string;
  bgHex: string;
  editorEffect: ParticleEffect;
  textAnimation: TextAnimation;
}

const PARTICLE_3D_PRESETS: Particle3DPreset[] = [
  {
    id: 'galaxy',
    name: 'Galaksi Emas',
    desc: 'Lengan spiral bintang 3D berputar dengan inti emas hangat dan tepi nila.',
    colorA: '#fbbf24',
    colorB: '#6366f1',
    bgHex: '#060814',
    editorEffect: 'orbs',
    textAnimation: 'zoom-pop',
  },
  {
    id: 'bokeh',
    name: 'Hujan Bokeh',
    desc: 'Bola cahaya sinematik melayang halus dengan kedalaman paralaks lembut.',
    colorA: '#fde68a',
    colorB: '#38bdf8',
    bgHex: '#070b14',
    editorEffect: 'rays',
    textAnimation: 'fade',
  },
  {
    id: 'nebula',
    name: 'Nebula Kosmik',
    desc: 'Awan partikel volumetrik cyan dan violet mengitari judul intro utama.',
    colorA: '#22d3ee',
    colorB: '#a855f7',
    bgHex: '#070512',
    editorEffect: 'orbs',
    textAnimation: 'slide-up',
  },
  {
    id: 'sparks',
    name: 'Percikan Api',
    desc: 'Bara energi naik cepat dengan kontras dramatis untuk intro gaming & promo.',
    colorA: '#fb923c',
    colorB: '#ef4444',
    bgHex: '#0f0605',
    editorEffect: 'confetti',
    textAnimation: 'bounce',
  },
  {
    id: 'matrix',
    name: 'Matriks Data',
    desc: 'Aliran kolom partikel digital vertikal dengan perspektif ruang 3D.',
    colorA: '#34d399',
    colorB: '#06b6d4',
    bgHex: '#030d0b',
    editorEffect: 'rain',
    textAnimation: 'typewriter',
  },
  {
    id: 'wave',
    name: 'Gelombang Laut',
    desc: 'Pita partikel harmonis beriak di bawah teks untuk nuansa elegan modern.',
    colorA: '#60a5fa',
    colorB: '#2dd4bf',
    bgHex: '#050b16',
    editorEffect: 'grain',
    textAnimation: 'fade',
  },
];

// Reusable math objects allocated once outside the animation loop
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _mixColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildParticleGeometry(
  presetId: Particle3DPresetId,
  count: number,
  hexA: string,
  hexB: string
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const seeds = new Float32Array(count);

  _colorA.set(hexA);
  _colorB.set(hexB);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const r1 = Math.random();
    const r2 = Math.random();
    const r3 = Math.random();
    seeds[i] = r1 * Math.PI * 2;
    scales[i] = 0.55 + r2 * 1.45;

    let mixFactor = r1;
    if (presetId === 'galaxy') {
      const branches = 4;
      const radius = Math.pow(r1, 0.85) * 9.5;
      const branchAngle = ((i % branches) / branches) * Math.PI * 2;
      const spinAngle = radius * 0.65;
      const spread = (r2 - 0.5) * 1.15 * (0.35 + radius / 10);
      positions[i3] = Math.cos(branchAngle + spinAngle) * radius + spread;
      positions[i3 + 1] = (r3 - 0.5) * 0.9 * (1.2 - radius / 14);
      positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * radius + (Math.random() - 0.5) * 1.1;
      mixFactor = Math.min(1, radius / 9.5);
    } else if (presetId === 'bokeh') {
      positions[i3] = (r1 - 0.5) * 18;
      positions[i3 + 1] = (r2 - 0.5) * 11;
      positions[i3 + 2] = (r3 - 0.5) * 10 - 1;
      scales[i] = 1.1 + Math.random() * 2.4;
      mixFactor = r3;
    } else if (presetId === 'nebula') {
      const theta = r1 * Math.PI * 2;
      const phi = Math.acos(2 * r2 - 1);
      const radius = 2.4 + Math.pow(r3, 0.55) * 5.8;
      positions[i3] = radius * Math.sin(phi) * Math.cos(theta) * 1.35;
      positions[i3 + 1] = radius * Math.cos(phi) * 0.72;
      positions[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta) * 0.95;
      mixFactor = 0.5 + 0.5 * Math.sin(theta);
    } else if (presetId === 'sparks') {
      positions[i3] = (r1 - 0.5) * 16;
      positions[i3 + 1] = (r2 - 0.5) * 12;
      positions[i3 + 2] = (r3 - 0.5) * 8;
      mixFactor = Math.max(0, Math.min(1, (positions[i3 + 1] + 6) / 12));
    } else if (presetId === 'matrix') {
      const col = Math.floor(r1 * 28) - 14;
      positions[i3] = col * 0.62;
      positions[i3 + 1] = (r2 - 0.5) * 14;
      positions[i3 + 2] = (r3 - 0.5) * 12 - 2;
      mixFactor = r2;
    } else {
      const side = Math.max(12, Math.floor(Math.sqrt(count)));
      const xIdx = i % side;
      const zIdx = Math.floor(i / side);
      const nx = xIdx / side - 0.5;
      const nz = zIdx / Math.max(1, count / side) - 0.5;
      positions[i3] = nx * 20;
      positions[i3 + 1] = -1.6;
      positions[i3 + 2] = nz * 14;
      mixFactor = Math.max(0, Math.min(1, nx + 0.5));
    }

    _mixColor.copy(_colorA).lerp(_colorB, mixFactor);
    colors[i3] = _mixColor.r;
    colors[i3 + 1] = _mixColor.g;
    colors[i3 + 2] = _mixColor.b;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  return geo;
}

const VERTEX_SHADER = `
  attribute float aScale;
  attribute float aSeed;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uTime;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = color;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + aSeed * 5.0);
    vTwinkle = twinkle;
    gl_PointSize = uSize * aScale * uPixelRatio * twinkle * (14.0 / max(1.5, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    float d = distance(gl_PointCoord, vec2(0.5));
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.2);
    gl_FragColor = vec4(vColor, glow * vTwinkle);
  }
`;

export const Particle3DStudioPanel: React.FC<Particle3DStudioPanelProps> = ({
  activeProject,
  onApplyToProject,
}) => {
  const [presetId, setPresetId] = useState<Particle3DPresetId>('galaxy');
  const [introTitle, setIntroTitle] = useState(
    activeProject.scenes[0]?.headline || 'CELENG KONTEN'
  );
  const [introSubtitle, setIntroSubtitle] = useState(
    activeProject.scenes[0]?.subtitle || 'Efek Partikel 3D Sinematik 4K'
  );
  const [colorA, setColorA] = useState(PARTICLE_3D_PRESETS[0].colorA);
  const [colorB, setColorB] = useState(PARTICLE_3D_PRESETS[0].colorB);
  const [speed, setSpeed] = useState(1.0);
  const [density, setDensity] = useState(1800);
  const [pointSize, setPointSize] = useState(3.2);
  const [isPlaying, setIsPlaying] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [webglError, setWebglError] = useState('');

  const selectedPreset = useMemo(
    () => PARTICLE_3D_PRESETS.find((p) => p.id === presetId) || PARTICLE_3D_PRESETS[0],
    [presetId]
  );

  // Refs so Three.js loop stays alive across React UI state changes without tearing down WebGL
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pointsRef = useRef<THREE.Points | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const stateRef = useRef({
    presetId,
    speed,
    pointSize,
    isPlaying,
  });

  useEffect(() => {
    stateRef.current = { presetId, speed, pointSize, isPlaying };
    if (materialRef.current) {
      materialRef.current.uniforms.uSize.value = pointSize;
    }
  }, [presetId, speed, pointSize, isPlaying]);

  // Mount WebGL renderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('Browser ini tidak mendukung akselerasi WebGL untuk pratinjau partikel 3D.');
      return;
    }

    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(pixelRatio);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(selectedPreset.bgHex);
    scene.fog = new THREE.FogExp2(selectedPreset.bgHex, 0.045);

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 100);
    camera.position.set(0, 1.4, 10.5);

    const geometry = buildParticleGeometry(presetId, density, colorA, colorB);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSize: { value: pointSize },
        uPixelRatio: { value: pixelRatio },
        uTime: { value: 0 },
      },
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    sceneRef.current = scene;
    rendererRef.current = renderer;
    cameraRef.current = camera;
    pointsRef.current = points;
    materialRef.current = material;

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let isDisposed = false;
    let elapsed = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function tick() {
      if (isDisposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const cur = stateRef.current;
      if (cur.isPlaying) {
        elapsed += dt * cur.speed;
      }

      material.uniforms.uTime.value = elapsed;

      const activePoints = pointsRef.current;
      if (activePoints) {
        const posAttr = activePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;

        if (cur.presetId === 'galaxy') {
          activePoints.rotation.y = elapsed * 0.16;
          activePoints.rotation.x = THREE.MathUtils.damp(
            activePoints.rotation.x,
            0.36 + pointerRef.current.y * 0.25,
            3.5,
            dt
          );
        } else if (cur.presetId === 'nebula') {
          activePoints.rotation.y = elapsed * 0.08;
          activePoints.rotation.z = Math.sin(elapsed * 0.25) * 0.12;
          activePoints.rotation.x = THREE.MathUtils.damp(
            activePoints.rotation.x,
            pointerRef.current.y * 0.22,
            3.5,
            dt
          );
        } else if (cur.presetId === 'bokeh' && cur.isPlaying) {
          for (let i = 0; i < arr.length; i += 3) {
            arr[i + 1] += dt * cur.speed * (0.35 + (i % 7) * 0.08);
            arr[i] += Math.sin(elapsed + i * 0.05) * dt * 0.12;
            if (arr[i + 1] > 6) arr[i + 1] = -6;
          }
          posAttr.needsUpdate = true;
          activePoints.rotation.y = THREE.MathUtils.damp(
            activePoints.rotation.y,
            pointerRef.current.x * 0.18,
            3,
            dt
          );
        } else if ((cur.presetId === 'sparks' || cur.presetId === 'matrix') && cur.isPlaying) {
          const dir = cur.presetId === 'sparks' ? 1 : -1;
          for (let i = 0; i < arr.length; i += 3) {
            arr[i + 1] += dir * dt * cur.speed * (cur.presetId === 'sparks' ? 1.8 : 2.8) * (0.5 + ((i % 9) / 9));
            if (cur.presetId === 'sparks' && arr[i + 1] > 6.5) arr[i + 1] = -6.5;
            if (cur.presetId === 'matrix' && arr[i + 1] < -7) arr[i + 1] = 7;
          }
          posAttr.needsUpdate = true;
          activePoints.rotation.y = THREE.MathUtils.damp(
            activePoints.rotation.y,
            pointerRef.current.x * 0.22,
            3,
            dt
          );
        } else if (cur.presetId === 'wave') {
          for (let i = 0; i < arr.length; i += 3) {
            const x = arr[i];
            const z = arr[i + 2];
            arr[i + 1] = -1.7 + Math.sin(x * 0.45 + elapsed * 1.4) * 0.85 + Math.cos(z * 0.55 + elapsed) * 0.55;
          }
          posAttr.needsUpdate = true;
          activePoints.rotation.y = THREE.MathUtils.damp(
            activePoints.rotation.y,
            pointerRef.current.x * 0.28,
            3,
            dt
          );
          activePoints.rotation.x = THREE.MathUtils.damp(
            activePoints.rotation.x,
            0.22 + pointerRef.current.y * 0.16,
            3,
            dt
          );
        }
      }

      // Silky camera parallax damped toward pointer
      camera.position.x = THREE.MathUtils.damp(camera.position.x, pointerRef.current.x * 1.6, 3.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.0 - pointerRef.current.y * 1.1, 3.2, dt);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      pointsRef.current?.geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Mount once; dynamic props rebuild only geometry / uniforms below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild geometry & colors when preset, density, or colors change
  useEffect(() => {
    const points = pointsRef.current;
    const scene = sceneRef.current;
    if (!points || !scene) return;
    const nextGeo = buildParticleGeometry(presetId, density, colorA, colorB);
    points.geometry.dispose();
    points.geometry = nextGeo;
    points.rotation.set(0, 0, 0);
    scene.background = new THREE.Color(selectedPreset.bgHex);
    scene.fog = new THREE.FogExp2(selectedPreset.bgHex, 0.045);
  }, [presetId, density, colorA, colorB, selectedPreset.bgHex]);

  const handleSelectPreset = (preset: Particle3DPreset) => {
    setPresetId(preset.id);
    setColorA(preset.colorA);
    setColorB(preset.colorB);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    pointerRef.current = { x: nx, y: ny };
  };

  const handlePointerLeave = () => {
    pointerRef.current = { x: 0, y: 0 };
  };

  const handleSnapshot = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);

    const w = renderer.domElement.width;
    const h = renderer.domElement.height;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = w;
    exportCanvas.height = h;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(renderer.domElement, 0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 24;
    ctx.font = `800 ${Math.round(h * 0.1)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillText(introTitle.trim() || 'CELENG KONTEN', w / 2, h * 0.5);
    if (introSubtitle.trim()) {
      ctx.font = `500 ${Math.round(h * 0.036)}px "DM Sans", system-ui, sans-serif`;
      ctx.fillStyle = colorA;
      ctx.fillText(introSubtitle.trim(), w / 2, h * 0.59);
    }

    const link = document.createElement('a');
    link.href = exportCanvas.toDataURL('image/png');
    link.download = `intro-partikel-3d-${presetId}.png`;
    link.click();
  };

  const handleApplyIntroToEditor = () => {
    const updatedScenes = activeProject.scenes.map((scene, idx) =>
      idx === 0
        ? {
            ...scene,
            headline: introTitle.trim() || scene.headline,
            subtitle: introSubtitle.trim() || scene.subtitle,
            accentColor: colorA,
            effect: selectedPreset.editorEffect,
            textAnimation: selectedPreset.textAnimation,
            bgColorA: selectedPreset.bgHex,
            bgColorB: colorB,
          }
        : scene
    );
    onApplyToProject({
      ...activeProject,
      scenes: updatedScenes,
    });
  };

  return (
    <div className="space-y-5">
      {/* Interactive 3D Viewport with Collapsible Bottom Dock */}
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative w-full aspect-video max-h-[540px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#060814] select-none"
      >
        {/* Dedicated isolated WebGL canvas container */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-300 bg-slate-950/90">
            {webglError}
          </div>
        )}

        {/* Unobstructed Centered Intro Text Overlay */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <h2
            className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]"
            style={{ lineHeight: 1.08 }}
          >
            {introTitle || 'CELENG KONTEN'}
          </h2>
          {introSubtitle && (
            <p
              className="mt-3 text-sm sm:text-lg font-medium max-w-2xl drop-shadow-[0_3px_16px_rgba(0,0,0,0.9)]"
              style={{ color: colorA }}
            >
              {introSubtitle}
            </p>
          )}
        </div>

        {/* Minimal Top-Left Label (Static, zero pulsating dots) */}
        <div className="pointer-events-none absolute top-4 left-4 text-[11px] font-medium tracking-wide text-slate-200 bg-slate-950/75 px-3 py-1.5 rounded-lg border border-white/10">
          {selectedPreset.name} · Gerakkan kursor untuk paralaks 3D
        </div>

        {/* Collapsible Bottom Control Dock (solid/rgba surface, no backdrop-blur over WebGL) */}
        <div
          className={`absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(920px,95%)] transition-transform duration-200 ${
            controlsOpen ? 'translate-y-0' : 'translate-y-[calc(100%-30px)]'
          }`}
        >
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setControlsOpen((v) => !v)}
              className="px-3 py-1 rounded-t-lg bg-slate-950/90 border border-b-0 border-white/15 text-[11px] font-medium text-slate-200 hover:text-white inline-flex items-center gap-1"
            >
              {controlsOpen ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Sembunyikan Kontrol
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Tampilkan Kontrol
                </>
              )}
            </button>
          </div>
          <div className="rounded-xl bg-slate-950/92 border border-white/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white"
                title={isPlaying ? 'Jeda animasi' : 'Putar animasi'}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpeed(1.0);
                  setDensity(1800);
                  setPointSize(3.2);
                  setColorA(selectedPreset.colorA);
                  setColorB(selectedPreset.colorB);
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                title="Reset parameter"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <label className="flex items-center gap-2">
              <span className="text-slate-400">Kecepatan</span>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-20 accent-indigo-500"
              />
              <span className="font-mono tabular-nums w-8">{speed.toFixed(1)}×</span>
            </label>

            <label className="flex items-center gap-2">
              <span className="text-slate-400">Kepadatan</span>
              <input
                type="range"
                min={800}
                max={3500}
                step={100}
                value={density}
                onChange={(e) => setDensity(Number(e.target.value))}
                className="w-20 accent-indigo-500"
              />
              <span className="font-mono tabular-nums w-10">{density}</span>
            </label>

            <label className="flex items-center gap-2">
              <span className="text-slate-400">Ukuran</span>
              <input
                type="range"
                min={1.4}
                max={6.0}
                step={0.2}
                value={pointSize}
                onChange={(e) => setPointSize(Number(e.target.value))}
                className="w-20 accent-indigo-500"
              />
              <span className="font-mono tabular-nums w-7">{pointSize.toFixed(1)}</span>
            </label>

            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colorA}
                onChange={(e) => setColorA(e.target.value)}
                title="Warna Utama"
                className="w-7 h-7 rounded cursor-pointer bg-transparent border border-white/20"
              />
              <input
                type="color"
                value={colorB}
                onChange={(e) => setColorB(e.target.value)}
                title="Warna Sekunder"
                className="w-7 h-7 rounded cursor-pointer bg-transparent border border-white/20"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Preset Library + Text Editor Bar */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Pustaka Efek Partikel 3D
          </h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PARTICLE_3D_PRESETS.map((preset) => {
              const active = preset.id === presetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {preset.name}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: preset.colorA }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: preset.colorB }}
                      />
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                    {preset.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Teks Intro &amp; Ekspor
          </h3>
          <div className="space-y-2.5">
            <input
              type="text"
              value={introTitle}
              onChange={(e) => setIntroTitle(e.target.value)}
              placeholder="Judul intro utama..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={introSubtitle}
              onChange={(e) => setIntroSubtitle(e.target.value)}
              placeholder="Subjudul singkat..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSnapshot}
              className="flex-1 py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Frame PNG
            </button>
            <button
              type="button"
              onClick={handleApplyIntroToEditor}
              className="flex-1 py-2.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              Terapkan ke Intro
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
