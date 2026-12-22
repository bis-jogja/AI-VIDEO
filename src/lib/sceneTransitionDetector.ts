import { SceneItem } from '../types/studio';

export interface SceneVisualSignature {
  sceneId: string;
  index: number;
  headline: string;
  subtitle: string;
  stickerLabel: string;
  durationSec: number;
  motion: SceneItem['motion'];
  effect: SceneItem['effect'];
  currentTransition: SceneItem['transition'];
  avgLuminance: number; // 0..1
  saturation: number; // 0..1
  warmth: number; // -1 (cool) .. 1 (warm)
  visualDelta: number; // 0..100 change vs previous scene
  luminanceJump: number; // -1..1 delta vs previous scene
  colorShift: number; // 0..100 hue/color delta vs previous scene
}

interface RgbSample {
  r: number;
  g: number;
  b: number;
  lum: number;
  sat: number;
  warmth: number;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#4f46e5').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 79, g: 70, b: 229 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function metricsFromRgb(r: number, g: number, b: number): RgbSample {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const lum = 0.2126 * rn + 0.7152 * gn + 0.0722 * bn;
  const sat = max === 0 ? 0 : (max - min) / max;
  const warmth = Math.max(-1, Math.min(1, rn - bn));
  return { r, g, b, lum, sat, warmth };
}

function sampleImageColor(
  img: HTMLImageElement | undefined,
  fallbackHex: string
): RgbSample {
  if (img && img.complete && img.naturalWidth > 0) {
    try {
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = 24;
      sampleCanvas.height = 14;
      const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0, sampleCanvas.width, sampleCanvas.height);
        const { data } = ctx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height);
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        const count = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          sumR += data[i];
          sumG += data[i + 1];
          sumB += data[i + 2];
        }
        if (count > 0) {
          return metricsFromRgb(sumR / count, sumG / count, sumB / count);
        }
      }
    } catch {
      // Cross-origin tainted canvas falls back to palette color below.
    }
  }
  const fb = hexToRgb(fallbackHex);
  return metricsFromRgb(fb.r, fb.g, fb.b);
}

/**
 * Computes per-clip color, brightness, warmth, and inter-scene visual change scores
 * so the AI transition director can pick matching cinematic transitions for each cut.
 */
export function analyzeSceneTransitions(
  scenes: SceneItem[],
  imageCache: Map<string, HTMLImageElement>
): SceneVisualSignature[] {
  let prevSample: RgbSample | null = null;
  let prevScene: SceneItem | null = null;

  return scenes.map((scene, index) => {
    const img = scene.bgType !== 'gradient' && scene.bgImage ? imageCache.get(scene.bgImage) : undefined;
    const sample = sampleImageColor(img, scene.bgColorA || scene.accentColor || '#4f46e5');

    let visualDelta = 0;
    let luminanceJump = 0;
    let colorShift = 0;

    if (prevSample && prevScene) {
      const dr = sample.r - prevSample.r;
      const dg = sample.g - prevSample.g;
      const db = sample.b - prevSample.b;
      const rgbDist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.67; // 0..1
      luminanceJump = Number((sample.lum - prevSample.lum).toFixed(2));
      colorShift = Math.round(Math.min(100, rgbDist * 135));

      const motionChanged = prevScene.motion !== scene.motion ? 14 : 0;
      const effectChanged = prevScene.effect !== scene.effect ? 10 : 0;
      const paceFactor = Math.abs((prevScene.durationSec || 4) - (scene.durationSec || 4)) >= 2 ? 12 : 0;
      const rawDelta = rgbDist * 88 + Math.abs(luminanceJump) * 28 + motionChanged + effectChanged + paceFactor;
      visualDelta = Math.round(Math.max(8, Math.min(100, rawDelta)));
    } else {
      visualDelta = 72; // Opening scene entrance strength
    }

    prevSample = sample;
    prevScene = scene;

    return {
      sceneId: scene.id,
      index,
      headline: scene.headline,
      subtitle: scene.subtitle,
      stickerLabel: scene.stickerLabel,
      durationSec: scene.durationSec,
      motion: scene.motion,
      effect: scene.effect,
      currentTransition: scene.transition,
      avgLuminance: Number(sample.lum.toFixed(2)),
      saturation: Number(sample.sat.toFixed(2)),
      warmth: Number(sample.warmth.toFixed(2)),
      visualDelta,
      luminanceJump,
      colorShift,
    };
  });
}
