import {
  AspectRatio,
  ColorFilter,
  ExportResolution,
  SceneItem,
} from '../types/studio';

export function getResolutionDimensions(
  aspectRatio: AspectRatio,
  resolution: ExportResolution
): { width: number; height: number } {
  const shortSide =
    resolution === '2160p' ? 2160 : resolution === '1440p' ? 1440 : resolution === '1080p' ? 1080 : 720;

  if (aspectRatio === '16:9') {
    const w = Math.round((shortSide * 16) / 9);
    return { width: w % 2 === 0 ? w : w + 1, height: shortSide };
  }
  if (aspectRatio === '9:16') {
    const h = Math.round((shortSide * 16) / 9);
    return { width: shortSide, height: h % 2 === 0 ? h : h + 1 };
  }
  if (aspectRatio === '4:5') {
    const h = Math.round((shortSide * 5) / 4);
    return { width: shortSide, height: h % 2 === 0 ? h : h + 1 };
  }
  return { width: shortSide, height: shortSide };
}

export function getCssFilter(filter: ColorFilter, brightness = 100, contrast = 100, saturation = 100): string {
  const base = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
  switch (filter) {
    case 'warm-cinema':
      return `${base} sepia(16%) saturate(118%) contrast(106%)`;
    case 'cool-noir':
      return `${base} grayscale(35%) contrast(116%) hue-rotate(8deg)`;
    case 'vintage':
      return `${base} sepia(34%) contrast(94%) brightness(102%)`;
    case 'hdr-crisp':
      return `${base} contrast(122%) saturate(128%)`;
    case 'high-contrast':
      return `${base} contrast(138%) saturate(90%)`;
    default:
      return base;
  }
}

function getVisualStyleCssFilter(style?: SceneItem['visualStyle']): string {
  switch (style) {
    case 'seedance-motion':
      return 'contrast(114%) saturate(122%) brightness(103%)';
    case 'ghibli':
      return 'saturate(128%) contrast(104%) brightness(106%) sepia(10%)';
    case 'anime':
      return 'saturate(138%) contrast(118%) brightness(102%)';
    case 'cartoon-3d':
      return 'saturate(134%) contrast(112%) brightness(107%)';
    case 'cinematic-epic':
      return 'contrast(120%) saturate(112%) brightness(96%) sepia(14%)';
    case 'realistic':
      return 'contrast(108%) saturate(102%) brightness(98%)';
    case 'illustration-2d':
      return 'sepia(20%) saturate(112%) contrast(110%) brightness(103%)';
    case 'nusantara-fantasy':
      return 'sepia(22%) saturate(130%) contrast(114%) brightness(101%)';
    case 'claymation':
      return 'saturate(116%) contrast(106%) brightness(104%)';
    default:
      return '';
  }
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeInOutExpo(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (x === 0) return 0;
  if (x === 1) return 1;
  return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
}

function applyTransitionEasing(t: number, easing?: SceneItem['transitionEasing']): number {
  if (easing === 'snappy') return easeOutBack(t);
  if (easing === 'dramatic') return easeInOutExpo(t);
  return easeOutCubic(t);
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  scene: SceneItem;
  progress: number; // 0..1 inside this scene
  globalTimeSec: number;
  colorFilter: ColorFilter;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  imageCache: Map<string, HTMLImageElement>;
}

export function renderSceneFrame({
  ctx,
  width,
  height,
  scene,
  progress,
  globalTimeSec,
  colorFilter,
  brightness = 100,
  contrast = 100,
  saturation = 100,
  imageCache,
}: RenderFrameOptions): void {
  const p = Math.max(0, Math.min(1, progress));
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Transition transform & cinematic overlay state
  const effDur = Math.max(1, scene.durationSec / (scene.speed || 1));
  const rawTransSec = Math.max(0.18, Math.min(1.5, scene.transitionDuration ?? 0.55));
  const transitionWindow = Math.min(0.45, rawTransSec / effDur);
  let transAlpha = 1;
  let transOffsetX = 0;
  let transScale = 1;
  let transRotate = 0;
  let transBlurPx = 0;
  let flashAlpha = 0;
  let activeTp = 1;
  const inTransition = p < transitionWindow && scene.transition !== 'cut';

  if (inTransition) {
    const linearTp = Math.max(0, Math.min(1, p / transitionWindow));
    const tp = Math.max(0, Math.min(1.15, applyTransitionEasing(linearTp, scene.transitionEasing)));
    activeTp = linearTp;

    if (scene.transition === 'fade') {
      transAlpha = Math.min(1, tp);
    } else if (scene.transition === 'slide-left') {
      transOffsetX = (1 - tp) * width * 0.28;
      transAlpha = Math.min(1, 0.35 + linearTp * 0.65);
    } else if (scene.transition === 'slide-right') {
      transOffsetX = -(1 - tp) * width * 0.28;
      transAlpha = Math.min(1, 0.35 + linearTp * 0.65);
    } else if (scene.transition === 'zoom') {
      transScale = 1.18 - 0.18 * tp;
      transAlpha = Math.min(1, 0.4 + linearTp * 0.6);
    } else if (scene.transition === 'flash') {
      flashAlpha = (1 - linearTp) * 0.72;
    } else if (scene.transition === 'spin-zoom') {
      transScale = 0.55 + 0.45 * tp;
      transRotate = (1 - tp) * 0.22;
      transAlpha = Math.min(1, 0.25 + linearTp * 0.75);
    } else if (scene.transition === 'whip-pan') {
      transOffsetX = (1 - tp) * width * 0.62;
      transBlurPx = (1 - linearTp) * 14;
      transAlpha = Math.min(1, 0.5 + linearTp * 0.5);
    } else if (scene.transition === 'blur-dissolve') {
      transBlurPx = (1 - linearTp) * 20;
      transScale = 1.06 - 0.06 * tp;
      transAlpha = Math.min(1, 0.15 + linearTp * 0.85);
    } else if (scene.transition === 'glitch-split') {
      const jitter = Math.sin(linearTp * 52) * (1 - linearTp);
      transOffsetX = jitter * width * 0.06;
    } else if (scene.transition === 'wipe-left') {
      ctx.beginPath();
      ctx.rect(0, 0, Math.max(2, width * linearTp), height);
      ctx.clip();
    } else if (scene.transition === 'wipe-circle') {
      const maxR = Math.hypot(width / 2, height / 2);
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, Math.max(4, maxR * Math.min(1, tp)), 0, Math.PI * 2);
      ctx.clip();
    } else if (scene.transition === 'light-leak') {
      transAlpha = Math.min(1, 0.35 + linearTp * 0.65);
      transScale = 1.04 - 0.04 * linearTp;
    }
  }

  ctx.globalAlpha = transAlpha;
  if (transBlurPx > 0.4) {
    ctx.filter = `blur(${transBlurPx.toFixed(1)}px)`;
  }
  ctx.translate(width / 2 + transOffsetX, height / 2);
  if (Math.abs(transRotate) > 0.001) ctx.rotate(transRotate);
  ctx.scale(transScale, transScale);
  ctx.translate(-width / 2, -height / 2);

  // Motion & keyframe camera
  let camScale = scene.keyframeScaleStart + (scene.keyframeScaleEnd - scene.keyframeScaleStart) * p;
  let camX = 0;
  let camY = scene.keyframeYOffset * (height / 1080) * (p - 0.5);

  if (scene.motion === 'ken-burns') {
    camScale = Math.max(camScale, 1.0 + p * 0.1);
  } else if (scene.motion === 'pan-right') {
    camScale = Math.max(camScale, 1.12);
    camX = (p - 0.5) * width * 0.08;
  } else if (scene.motion === 'pan-left') {
    camScale = Math.max(camScale, 1.12);
    camX = (0.5 - p) * width * 0.08;
  } else if (scene.motion === 'pulse') {
    camScale = 1.03 + Math.sin(globalTimeSec * 2.2) * 0.035;
  } else if (scene.motion === 'shake') {
    camScale = Math.max(camScale, 1.06);
    camX = Math.sin(globalTimeSec * 22) * (width * 0.005);
    camY += Math.cos(globalTimeSec * 19) * (height * 0.005);
  }

  // Draw Background with filter + visual animation style
  ctx.save();
  const styleFilter = getVisualStyleCssFilter(scene.visualStyle);
  ctx.filter = `${getCssFilter(colorFilter, brightness, contrast, saturation)}${styleFilter ? ` ${styleFilter}` : ''}`;
  const img = scene.bgType !== 'gradient' && scene.bgImage ? imageCache.get(scene.bgImage) : undefined;
  if (img && img.complete && img.naturalWidth > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = width / height;
    let drawW = width;
    let drawH = height;
    if (imgRatio > canvasRatio) {
      drawH = height;
      drawW = drawH * imgRatio;
    } else {
      drawW = width;
      drawH = drawW / imgRatio;
    }
    ctx.translate(width / 2 + camX, height / 2 + camY);
    ctx.scale(camScale, camScale);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    drawStyledBackdrop(ctx, width, height, scene, globalTimeSec);
  }
  ctx.restore();

  // Visual animation style overlay (Ghibli bloom, Anime rays, 2D frame, Clay tilt-shift, etc.)
  drawVisualStyleOverlay(ctx, width, height, scene.visualStyle, globalTimeSec);

  // Readability scrim gradient
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  const alpha = Math.max(0.15, Math.min(0.85, scene.overlayOpacity));
  scrim.addColorStop(0, `rgba(2, 6, 23, ${alpha * 0.45})`);
  scrim.addColorStop(0.5, `rgba(2, 6, 23, ${alpha * 0.6})`);
  scrim.addColorStop(1, `rgba(2, 6, 23, ${Math.min(0.9, alpha * 1.25)})`);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // VFX / Particle Layer
  drawEffectLayer(ctx, width, height, scene.effect, scene.accentColor, globalTimeSec);

  // Optional label marker (clean subtle editorial eyebrow, never a watermark)
  const scaleFactor = Math.min(width, height) / 720;
  const paddingX = width * 0.08;
  const maxTextWidth = width - paddingX * 2;
  const textEntry = easeOutCubic(Math.min(1, p / 0.25));

  if (scene.stickerLabel?.trim()) {
    ctx.save();
    ctx.globalAlpha = textEntry;
    const badgeY = height * 0.27;
    ctx.font = `600 ${Math.round(18 * scaleFactor)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = scene.accentColor || '#f59e0b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.stickerLabel.trim().toUpperCase(), width / 2, badgeY);
    ctx.restore();
  }

  // Headline Kinetic Typography
  let headlineAlpha = 1;
  let headlineYOffset = 0;
  let headlineScale = 1;
  let visibleHeadline = scene.headline || '';

  if (scene.textAnimation === 'fade') {
    headlineAlpha = textEntry;
  } else if (scene.textAnimation === 'slide-up') {
    headlineAlpha = textEntry;
    headlineYOffset = (1 - textEntry) * 56 * scaleFactor;
  } else if (scene.textAnimation === 'zoom-pop') {
    headlineAlpha = Math.min(1, p / 0.14);
    headlineScale = 0.72 + 0.28 * easeOutBack(Math.min(1, p / 0.28));
  } else if (scene.textAnimation === 'bounce') {
    headlineAlpha = textEntry;
    headlineYOffset = -Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 26 * scaleFactor;
  } else if (scene.textAnimation === 'typewriter') {
    const chars = Math.max(1, Math.floor(visibleHeadline.length * Math.min(1, p / 0.55)));
    visibleHeadline = visibleHeadline.slice(0, chars);
  }

  const headSize = Math.round(scene.fontSize * scaleFactor * (width < height ? 0.85 : 1.05));
  ctx.save();
  ctx.globalAlpha = headlineAlpha;
  ctx.translate(width / 2, height * 0.46 + headlineYOffset);
  ctx.scale(headlineScale, headlineScale);
  ctx.font = `700 ${headSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillStyle = scene.textColor || '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18 * scaleFactor;
  ctx.shadowOffsetY = 4 * scaleFactor;

  const headlineLines = wrapTextLines(ctx, visibleHeadline, maxTextWidth);
  const headLineH = headSize * 1.16;
  const headStartY = -((headlineLines.length - 1) * headLineH) / 2;
  headlineLines.forEach((line, idx) => {
    ctx.fillText(line, 0, headStartY + idx * headLineH);
  });
  ctx.restore();

  // Accent divider rule
  ctx.save();
  ctx.globalAlpha = textEntry;
  ctx.fillStyle = scene.accentColor || '#6366f1';
  const barW = 72 * scaleFactor * textEntry;
  const barY = height * 0.46 + (headlineLines.length * headLineH) / 2 + 24 * scaleFactor;
  ctx.fillRect(width / 2 - barW / 2, barY, barW, Math.max(3, 4 * scaleFactor));
  ctx.restore();

  // Subtitle / Auto-Caption Line
  if (scene.subtitle?.trim()) {
    const subSize = Math.round(25 * scaleFactor * (width < height ? 0.9 : 1.0));
    const subAlpha = easeOutCubic(Math.max(0, Math.min(1, (p - 0.1) / 0.25)));
    ctx.save();
    ctx.globalAlpha = subAlpha;
    ctx.font = `500 ${subSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 10 * scaleFactor;
    const subLines = wrapTextLines(ctx, scene.subtitle, maxTextWidth * 0.88);
    const subLineH = subSize * 1.4;
    const subStartY = barY + 26 * scaleFactor;
    subLines.slice(0, 3).forEach((line, idx) => {
      ctx.fillText(line, width / 2, subStartY + idx * subLineH);
    });
    ctx.restore();
  }

  // Subtle progress bar along the bottom edge (viewer retention cue)
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, height - Math.max(4, 5 * scaleFactor), width, Math.max(4, 5 * scaleFactor));
  ctx.fillStyle = scene.accentColor || '#6366f1';
  ctx.fillRect(0, height - Math.max(4, 5 * scaleFactor), width * p, Math.max(4, 5 * scaleFactor));
  ctx.restore();

  // Advanced cinematic transition overlays
  if (inTransition) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;

    if (flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
      ctx.fillRect(0, 0, width, height);
    } else if (scene.transition === 'wipe-left') {
      const edgeX = width * activeTp;
      const edgeGlow = ctx.createLinearGradient(edgeX - 40, 0, edgeX + 16, 0);
      edgeGlow.addColorStop(0, 'rgba(255,255,255,0)');
      edgeGlow.addColorStop(0.7, `${scene.accentColor || '#6366f1'}cc`);
      edgeGlow.addColorStop(1, 'rgba(255,255,255,0.9)');
      ctx.fillStyle = edgeGlow;
      ctx.fillRect(edgeX - 40, 0, 56, height);
    } else if (scene.transition === 'light-leak') {
      const leakX = width * (-0.2 + activeTp * 1.4);
      const leakGrad = ctx.createRadialGradient(leakX, height * 0.45, 0, leakX, height * 0.45, width * 0.55);
      const strength = Math.sin(activeTp * Math.PI);
      leakGrad.addColorStop(0, `rgba(255, 210, 120, ${0.82 * strength})`);
      leakGrad.addColorStop(0.45, `rgba(249, 115, 22, ${0.46 * strength})`);
      leakGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = leakGrad;
      ctx.fillRect(0, 0, width, height);
    } else if (scene.transition === 'cinema-curtain') {
      const barH = (height / 2) * Math.max(0, 1 - easeOutCubic(activeTp));
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
    } else if (scene.transition === 'glitch-split') {
      const intensity = 1 - activeTp;
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = `rgba(34, 211, 238, ${0.26 * intensity})`;
      ctx.fillRect(Math.sin(activeTp * 45) * width * 0.08, height * 0.22, width, height * 0.14);
      ctx.fillStyle = `rgba(244, 63, 94, ${0.26 * intensity})`;
      ctx.fillRect(-Math.cos(activeTp * 38) * width * 0.08, height * 0.58, width, height * 0.16);
    } else if (scene.transition === 'whip-pan') {
      ctx.fillStyle = `rgba(255,255,255,${(1 - activeTp) * 0.18})`;
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(0, height * (0.12 + i * 0.15), width, 3 + (i % 2) * 4);
      }
    }

    ctx.restore();
  }

  ctx.restore();
}

function drawEffectLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effect: SceneItem['effect'],
  accent: string,
  t: number
) {
  if (effect === 'none') return;
  ctx.save();

  if (effect === 'orbs') {
    for (let i = 0; i < 12; i++) {
      const seed = i * 1.73;
      const x = ((Math.sin(t * 0.25 + seed) + 1) / 2) * width;
      const y = ((Math.cos(t * 0.18 + seed * 1.4) + 1) / 2) * height;
      const r = (24 + (i % 4) * 18) * (Math.min(width, height) / 720);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `${accent}44`);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (effect === 'rays') {
    ctx.translate(width * 0.72, -height * 0.1);
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(0.45 + i * 0.16 + Math.sin(t * 0.4 + i) * 0.04);
      const rayGrad = ctx.createLinearGradient(0, 0, 0, height * 1.4);
      rayGrad.addColorStop(0, 'rgba(255,244,214,0.16)');
      rayGrad.addColorStop(1, 'rgba(255,244,214,0)');
      ctx.fillStyle = rayGrad;
      ctx.fillRect(-width * 0.04, 0, width * 0.08, height * 1.4);
      ctx.restore();
    }
  } else if (effect === 'confetti') {
    const colors = [accent, '#ffffff', '#fbbf24', '#34d399', '#60a5fa'];
    for (let i = 0; i < 36; i++) {
      const x = ((i * 97 + Math.sin(t + i) * 28) % width + width) % width;
      const y = ((i * 63 + t * (90 + (i % 5) * 22)) % (height + 40)) - 20;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 2 + i);
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.75;
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
  } else if (effect === 'rain') {
    ctx.strokeStyle = 'rgba(226,232,240,0.3)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 42; i++) {
      const x = ((i * 53 + t * 25) % width + width) % width;
      const y = ((i * 89 + t * 520) % (height + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 10, y + 34);
      ctx.stroke();
    }
  } else if (effect === 'grain') {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let i = 0; i < 160; i++) {
      const x = (Math.sin(i * 12.9898 + t * 14) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233 + t * 11) * 24634.6345) % 1;
      ctx.fillRect(Math.abs(x) * width, Math.abs(y) * height, 2, 2);
    }
  }

  ctx.restore();
}

function drawStyledBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: SceneItem,
  t: number
) {
  const colA = scene.bgColorA || '#1e1b4b';
  const colB = scene.bgColorB || '#312e81';
  const accent = scene.accentColor || '#f59e0b';
  const backdrop = scene.visualBackdrop || 'mountain-sky';

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, colA);
  sky.addColorStop(0.65, colB);
  sky.addColorStop(1, '#090d16');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Atmospheric sun / moon / divine light orb
  const orbX = width * (0.5 + Math.sin(t * 0.12) * 0.04);
  const orbY = backdrop === 'cave-desert' ? height * 0.44 : backdrop === 'spiritual-light' ? height * 0.28 : height * 0.36;
  const orbR = Math.min(width, height) * (backdrop === 'spiritual-light' ? 0.48 : 0.26);
  const orbGrad = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, orbR);
  orbGrad.addColorStop(0, `${accent}cc`);
  orbGrad.addColorStop(0.45, `${accent}44`);
  orbGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();

  // Gentle clouds (especially atmospheric for Ghibli / mountain / forest)
  if (backdrop === 'mountain-sky' || backdrop === 'ocean-horizon' || backdrop === 'nature-forest' || backdrop === 'cave-desert') {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 4; i++) {
      const cx = (((i * 0.32 + t * 0.015) % 1.3) - 0.15) * width;
      const cy = height * (0.18 + (i % 2) * 0.11);
      ctx.beginPath();
      ctx.ellipse(cx, cy, width * 0.14, height * 0.045, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + width * 0.07, cy - height * 0.02, width * 0.09, height * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft stars for night / spiritual / cave scenes
  if (backdrop === 'city-night' || backdrop === 'cave-desert' || backdrop === 'spiritual-light') {
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 79) % 100) / 100 * width;
      const sy = ((i * 43) % 55) / 100 * height;
      const tw = 0.35 + Math.sin(t * 2 + i) * 0.3;
      ctx.fillStyle = `rgba(255,255,255,${tw.toFixed(2)})`;
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }
  }

  if (backdrop === 'cave-desert') {
    // Layered desert dunes
    ctx.fillStyle = 'rgba(30, 18, 12, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.78);
    ctx.quadraticCurveTo(width * 0.32, height * 0.62, width * 0.68, height * 0.76);
    ctx.quadraticCurveTo(width * 0.88, height * 0.82, width, height * 0.7);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Dramatic cave arch framing
    ctx.fillStyle = 'rgba(8, 7, 14, 0.88)';
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.ellipse(width * 0.5, height * 0.58, width * 0.34, height * 0.42, 0, 0, Math.PI * 2, true);
    ctx.fill();
  } else if (backdrop === 'historic-ruins') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    const cols = 6;
    for (let i = 0; i < cols; i++) {
      const x = width * (0.08 + i * 0.16);
      const colH = height * (0.34 + (i % 3) * 0.08);
      ctx.fillRect(x, height - colH, width * 0.055, colH);
      ctx.fillRect(x - width * 0.012, height - colH, width * 0.079, height * 0.025);
    }
    ctx.fillRect(0, height * 0.82, width, height * 0.18);
  } else if (backdrop === 'spiritual-light') {
    ctx.save();
    ctx.translate(width / 2, -height * 0.05);
    for (let i = -3; i <= 3; i++) {
      ctx.save();
      ctx.rotate(i * 0.19 + Math.sin(t * 0.35 + i) * 0.03);
      const rg = ctx.createLinearGradient(0, 0, 0, height * 1.2);
      rg.addColorStop(0, `${accent}55`);
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(-width * 0.04, 0, width * 0.08, height * 1.2);
      ctx.restore();
    }
    ctx.restore();
  } else if (backdrop === 'nature-forest') {
    ctx.fillStyle = 'rgba(6, 28, 22, 0.72)';
    for (let i = 0; i < 16; i++) {
      const tx = (i / 15) * width;
      const th = height * (0.28 + (i % 4) * 0.08);
      ctx.beginPath();
      ctx.moveTo(tx, height - th);
      ctx.lineTo(tx - width * 0.055, height);
      ctx.lineTo(tx + width * 0.055, height);
      ctx.closePath();
      ctx.fill();
    }
  } else if (backdrop === 'ocean-horizon') {
    const seaY = height * 0.64;
    const seaGrad = ctx.createLinearGradient(0, seaY, 0, height);
    seaGrad.addColorStop(0, 'rgba(12, 42, 74, 0.75)');
    seaGrad.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, seaY, width, height - seaY);
    ctx.fillStyle = `${accent}44`;
    for (let i = 0; i < 8; i++) {
      const ry = seaY + i * ((height - seaY) / 9);
      const rw = width * (0.24 - i * 0.015) + Math.sin(t * 2 + i) * 18;
      ctx.fillRect(orbX - rw / 2, ry, rw, 3);
    }
  } else if (backdrop === 'city-night') {
    ctx.fillStyle = 'rgba(9, 13, 24, 0.85)';
    for (let i = 0; i < 14; i++) {
      const bx = i * (width / 14);
      const bw = width / 14 - 4;
      const bh = height * (0.18 + ((i * 37) % 28) / 100);
      ctx.fillRect(bx, height - bh, bw, bh);
    }
  } else {
    // Layered mountain ridges (Ghibli / mountain-sky / cozy default)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.lineTo(width * 0.22, height * 0.52);
    ctx.lineTo(width * 0.48, height * 0.68);
    ctx.lineTo(width * 0.76, height * 0.48);
    ctx.lineTo(width, height * 0.66);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(9, 13, 24, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.82);
    ctx.quadraticCurveTo(width * 0.35, height * 0.68, width * 0.7, height * 0.8);
    ctx.lineTo(width, height * 0.74);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  }
}

function drawVisualStyleOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: SceneItem['visualStyle'],
  t: number
) {
  if (!style || style === 'standard' || style === 'realistic') return;
  ctx.save();

  if (style === 'seedance-motion') {
    // Fluid drifting anamorphic light sweep + atmospheric depth particles
    const sweepX = width * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.45)));
    const sweepY = height * (0.28 + 0.14 * Math.cos(t * 0.35));
    const sweep = ctx.createRadialGradient(sweepX, sweepY, 0, sweepX, sweepY, width * 0.62);
    sweep.addColorStop(0, 'rgba(103, 232, 249, 0.18)');
    sweep.addColorStop(0.45, 'rgba(129, 140, 248, 0.1)');
    sweep.addColorStop(1, 'transparent');
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, width, height);

    const vig = ctx.createRadialGradient(width / 2, height / 2, width * 0.24, width / 2, height / 2, width * 0.72);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(2, 6, 23, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(224, 242, 254, 0.32)';
    for (let i = 0; i < 14; i++) {
      const px = ((i * 89 + t * 28) % width + width) % width;
      const py = ((i * 61 + Math.sin(t * 0.8 + i) * 26) % height + height) % height;
      ctx.beginPath();
      ctx.arc(px, py, 1.4 + (i % 2) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'ghibli') {
    const warm = ctx.createRadialGradient(width * 0.78, height * 0.2, 0, width * 0.78, height * 0.2, width * 0.65);
    warm.addColorStop(0, 'rgba(255, 236, 179, 0.24)');
    warm.addColorStop(0.6, 'rgba(186, 230, 253, 0.08)');
    warm.addColorStop(1, 'transparent');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(255, 248, 214, 0.42)';
    for (let i = 0; i < 18; i++) {
      const px = ((i * 73 + t * 22 + Math.sin(t + i) * 18) % width + width) % width;
      const py = ((i * 51 - t * 14) % height + height) % height;
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'anime') {
    const rim = ctx.createLinearGradient(0, 0, width, height);
    rim.addColorStop(0, 'rgba(99, 102, 241, 0.16)');
    rim.addColorStop(0.5, 'transparent');
    rim.addColorStop(1, 'rgba(244, 63, 94, 0.14)');
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, width, height);

    // Subtle widescreen cinema framing bars for anime look
    const bar = Math.round(height * 0.055);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.fillRect(0, 0, width, bar);
    ctx.fillRect(0, height - bar, width, bar);
  } else if (style === 'cartoon-3d') {
    const glow = ctx.createRadialGradient(width / 2, height / 2, width * 0.22, width / 2, height / 2, width * 0.68);
    glow.addColorStop(0, 'rgba(255,255,255,0.06)');
    glow.addColorStop(1, 'rgba(49, 46, 129, 0.28)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  } else if (style === 'cinematic-epic') {
    // Dramatic golden-hour flare + deep teal shadow vignette + anamorphic bars
    const flare = ctx.createRadialGradient(width * 0.22, height * 0.22, 0, width * 0.22, height * 0.22, width * 0.72);
    flare.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
    flare.addColorStop(0.55, 'rgba(15, 23, 42, 0.08)');
    flare.addColorStop(1, 'rgba(12, 74, 110, 0.32)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, width, height);

    const vig = ctx.createRadialGradient(width / 2, height / 2, width * 0.25, width / 2, height / 2, width * 0.74);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(2, 6, 23, 0.5)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    const bar = Math.round(height * 0.075);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.fillRect(0, 0, width, bar);
    ctx.fillRect(0, height - bar, width, bar);
  } else if (style === 'illustration-2d') {
    const pad = Math.round(Math.min(width, height) * 0.025);
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.35)';
    ctx.lineWidth = Math.max(2, pad * 0.22);
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  } else if (style === 'nusantara-fantasy') {
    const gold = ctx.createRadialGradient(width / 2, height * 0.72, 0, width / 2, height * 0.72, width * 0.6);
    gold.addColorStop(0, 'rgba(251, 191, 36, 0.22)');
    gold.addColorStop(1, 'rgba(15, 23, 42, 0.2)');
    ctx.fillStyle = gold;
    ctx.fillRect(0, 0, width, height);
  } else if (style === 'claymation') {
    const vig = ctx.createRadialGradient(width / 2, height / 2, width * 0.18, width / 2, height / 2, width * 0.65);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(15, 23, 42, 0.38)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}
