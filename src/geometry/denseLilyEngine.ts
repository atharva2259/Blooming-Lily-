import { LOVE_PHRASES, LovePhrase } from '../data/languages';
import {
  clamp01,
  easeBotanical,
  easeInOutCubic,
  LEAF_CONFIGS,
  lerp,
  PETAL_CONFIGS,
  smoothstep,
  STAMEN_CONFIGS,
} from './lilyGeometry';

export type DensePartType =
  | 'stem'
  | 'leaf'
  | 'outer-petal'
  | 'inner-petal'
  | 'stamen'
  | 'pistil'
  | 'anther';

// Curated palette indices matching the user's requested color palette
export const CALLIGRAM_PALETTE = [
  '#FFF5F7', // 0: Pearl White
  '#FDF2F8', // 1: Soft Ivory
  '#FBCFE8', // 2: Blush Pink
  '#F9A8D4', // 3: Rose Mist
  '#F472B6', // 4: Luminous Rose
  '#FBBF24', // 5: Golden Amber
  '#FDE68A', // 6: Warm Gold Highlight
  '#F59E0B', // 7: Deep Amber
  '#A7F3D0', // 8: Soft Sage
  '#6EE7B7', // 9: Sage Green
  '#34D399', // 10: Emerald Leaf
  '#10B981', // 11: Deep Emerald
] as const;

export interface DensePhraseNode {
  id: number;
  part: DensePartType;
  organIndex: number; // petal index 0..5, leaf index 0..4, stamen index 0..6, or 0 for stem
  partLabel: string;
  s: number; // 0..1 along length
  u: number; // -1..1 across width (or strand offset for stem/stamen)
  phraseIndex: number; // 0..LOVE_PHRASES.length-1
  fontSize: number; // world units (in 1000x920 view space)
  colorIndex: number;
  opacity: number;
  minProgress: number;
  fadeSpan: number;
  layerOrder: number;
  isMacroAccent: boolean;
  reverseDirection: boolean;
}

function estimatePhraseWidthUnits(phrase: LovePhrase): number {
  const isWide = /[\u3000-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F\u1000-\u109F\u1780-\u17FF]/.test(
    phrase.phrase
  );
  const isIndicOrArabic = /[\u0600-\u06FF\u0900-\u0D7F\u0590-\u05FF]/.test(phrase.phrase);
  const charFactor = isWide ? 1.05 : isIndicOrArabic ? 0.62 : 0.56;
  return Math.max(2.2, phrase.phrase.length * charFactor);
}

// Generate >= 24,000 non-overlapping curved calligram phrase nodes forming the entire lily
export function buildDenseLilyNodes(): DensePhraseNode[] {
  const nodes: DensePhraseNode[] = [];
  let nextId = 0;
  let phraseCursor = 0;

  const takePhraseIndex = (): number => {
    const idx = phraseCursor % LOVE_PHRASES.length;
    phraseCursor++;
    return idx;
  };

  // 1. STEM (~1,150 phrases across 20 intertwined cylindrical strands)
  const stemLength = 478;
  const stemColors = [11, 10, 9, 8, 9, 10, 11];
  const stemStrands = 20;
  for (let i = 0; i < stemStrands; i++) {
    const u = (i / (stemStrands - 1)) * 2 - 1; // -1..1 across stem radius
    const isCore = Math.abs(u) < 0.2;
    const isMacro = i === 9 || i === 10;
    const fontSize = isMacro ? 1.95 : 0.96 + (1 - Math.abs(u)) * 0.2;
    let s = (i % 3) * 0.008 + 0.008;

    while (s < 0.992) {
      const pIdx = takePhraseIndex();
      const phrase = LOVE_PHRASES[pIdx];
      const worldW = estimatePhraseWidthUnits(phrase) * fontSize;
      const ds = (worldW + 1.1) / stemLength;
      if (s + ds * 0.45 > 0.995) break;

      const colorIdx = stemColors[Math.min(stemColors.length - 1, Math.floor(((u + 1) / 2) * stemColors.length))];
      nodes.push({
        id: nextId++,
        part: 'stem',
        organIndex: 0,
        partLabel: 'Emerald Stem',
        s: s + ds * 0.45,
        u,
        phraseIndex: pIdx,
        fontSize,
        colorIndex: colorIdx,
        opacity: isCore ? 0.92 : 0.55 + (1 - Math.abs(u)) * 0.28,
        minProgress: 0.0,
        fadeSpan: 0.06,
        layerOrder: 5,
        isMacroAccent: isMacro,
        reverseDirection: false,
      });

      s += ds;
    }
  }

  // 2. LEAVES (5 lanceolate lily leaves)
  const leafColorMap = [11, 10, 9, 8, 9, 10, 11];
  LEAF_CONFIGS.forEach((leaf, leafIdx) => {
    const veinCount = 46;
    for (let j = 0; j < veinCount; j++) {
      const u = (j / (veinCount - 1)) * 2 - 1;
      const distMid = Math.abs(u);
      const isMidrib = distMid < 0.05;
      const isEdge = distMid > 0.92;
      const isMacro = isMidrib || isEdge;
      const fontSize = isMidrib ? 1.65 : isEdge ? 1.45 : 0.8 + (1 - distMid) * 0.18;

      // Thin out narrow tip/base on outer veins to avoid crowding
      const sMin = 0.04 + distMid * 0.05;
      const sMax = 0.96 - distMid * 0.05;
      let s = sMin + (j % 4) * 0.012;

      while (s < sMax) {
        const pIdx = takePhraseIndex();
        const phrase = LOVE_PHRASES[pIdx];
        const worldW = estimatePhraseWidthUnits(phrase) * fontSize;
        const ds = (worldW + 0.65) / leaf.length;
        if (s + ds * 0.45 > sMax) break;

        const colorIdx = leafColorMap[Math.min(leafColorMap.length - 1, Math.floor(((u + 1) / 2) * leafColorMap.length))];
        nodes.push({
          id: nextId++,
          part: 'leaf',
          organIndex: leafIdx,
          partLabel: 'Sage Lily Leaf',
          s: s + ds * 0.45,
          u,
          phraseIndex: pIdx,
          fontSize,
          colorIndex: isMidrib ? 8 : colorIdx,
          opacity: isMidrib ? 0.94 : isEdge ? 0.86 : 0.56 + (1 - distMid) * 0.22,
          minProgress: leaf.minProgress,
          fadeSpan: 0.14,
          layerOrder: 8 + Math.round((1 - distMid) * 2),
          isMacroAccent: isMacro,
          reverseDirection: leaf.side === -1,
        });

        s += ds;
      }
    }
  });

  // 3. SIX LAYERED PETALS (~20,000+ phrases across 6 petals)
  PETAL_CONFIGS.forEach((petal, petalIdx) => {
    const veinCount = 148; // ultra-dense curved veins per petal
    for (let j = 0; j < veinCount; j++) {
      const u = (j / (veinCount - 1)) * 2 - 1;
      const distMid = Math.abs(u);
      const isMidrib = distMid < 0.022;
      const isRim = distMid > 0.95;
      const isNectarZone = distMid < 0.34;
      const isMacro = isRim || isMidrib;

      // Dense micro-calligraphy body + luminous macro accents on rim & midrib
      const fontSize = isRim
        ? petal.role === 'inner'
          ? 1.9
          : 1.75
        : isMidrib
          ? 1.72
          : 0.72 + (1 - distMid) * 0.2 + (j % 3 === 0 ? 0.1 : 0);

      // Gentle botanical tapering near base claw and pointed tip
      const taperMargin = distMid * 0.06;
      const sMin = 0.03 + taperMargin;
      const sMax = 0.97 - taperMargin;
      let s = sMin + ((j * 7) % 11) * 0.004;

      while (s < sMax) {
        const sCenter = s + 0.012;
        // Skip alternating veins very close to tip/base so lines never collide
        const bladeW = Math.sin(Math.PI * Math.pow(clamp01(sCenter), 0.72));
        if (bladeW < 0.24 && j % 3 !== 0 && !isRim && !isMidrib) {
          s += 0.024;
          continue;
        }

        const pIdx = takePhraseIndex();
        const phrase = LOVE_PHRASES[pIdx];
        const worldW = estimatePhraseWidthUnits(phrase) * fontSize;
        const ds = (worldW + 0.55) / petal.length;
        if (s + ds * 0.45 > sMax) break;

        const sMid = s + ds * 0.45;
        let colorIndex = 0; // Pearl White
        let opacity = 0.72;

        if (isRim) {
          colorIndex = sMid < 0.22 ? 2 : 0; // Blush throat rim -> Pearl white
          opacity = 0.96;
        } else if (isMidrib) {
          colorIndex = sMid < 0.48 ? 4 : sMid < 0.78 ? 3 : 0; // Rose spine -> Rose mist -> Pearl
          opacity = 0.95;
        } else if (isNectarZone) {
          colorIndex = sMid < 0.36 ? 4 : sMid < 0.68 ? 2 : 1; // Deep blush -> Blush -> Ivory
          opacity = 0.62 + (1 - distMid) * 0.24;
        } else {
          colorIndex = sMid < 0.28 ? 2 : sMid < 0.62 ? 1 : 0; // Blush -> Ivory -> Pearl
          opacity = 0.5 + distMid * 0.28;
        }

        nodes.push({
          id: nextId++,
          part: petal.role === 'outer' ? 'outer-petal' : 'inner-petal',
          organIndex: petalIdx,
          partLabel: petal.label,
          s: sMid,
          u,
          phraseIndex: pIdx,
          fontSize,
          colorIndex,
          opacity,
          minProgress: 0.02,
          fadeSpan: 0.09,
          layerOrder: petal.layerOrder,
          isMacroAccent: isMacro,
          reverseDirection: petal.reverseText,
        });

        s += ds;
      }
    }
  });

  // 4. STAMENS, PISTIL & ANTHERS (~780 golden-amber phrases)
  STAMEN_CONFIGS.forEach((st, stIdx) => {
    const strands = 4;
    for (let j = 0; j < strands; j++) {
      const u = (j / (strands - 1)) * 2 - 1;
      const fontSize = j === 1 || j === 2 ? 1.55 : 1.05;
      let s = 0.06 + j * 0.015;
      while (s < 0.96) {
        const pIdx = takePhraseIndex();
        const phrase = LOVE_PHRASES[pIdx];
        const worldW = estimatePhraseWidthUnits(phrase) * fontSize;
        const ds = (worldW + 0.8) / st.length;
        if (s + ds * 0.45 > 0.97) break;

        nodes.push({
          id: nextId++,
          part: st.isPistil ? 'pistil' : 'stamen',
          organIndex: stIdx,
          partLabel: st.isPistil ? 'Golden Pistil' : 'Golden Stamen',
          s: s + ds * 0.45,
          u,
          phraseIndex: pIdx,
          fontSize,
          colorIndex: s > 0.55 ? 5 : 7, // Amber gold -> Deep amber at throat
          opacity: 0.92,
          minProgress: 0.34,
          fadeSpan: 0.18,
          layerOrder: 30,
          isMacroAccent: j === 1,
          reverseDirection: false,
        });

        s += ds;
      }
    }

    // Glowing Anther / Stigma crown clusters
    const antherRows = 6;
    for (let r = 0; r < antherRows; r++) {
      const u = (r / (antherRows - 1)) * 2 - 1;
      let s = 0.08;
      while (s < 0.92) {
        const pIdx = takePhraseIndex();
        const phrase = LOVE_PHRASES[pIdx];
        const fontSize = 1.05;
        const worldW = estimatePhraseWidthUnits(phrase) * fontSize;
        const ds = (worldW + 0.5) / 36;
        if (s + ds * 0.4 > 0.95) break;

        nodes.push({
          id: nextId++,
          part: 'anther',
          organIndex: stIdx,
          partLabel: st.isPistil ? 'Radiant Stigma' : 'Golden Anther',
          s: s + ds * 0.4,
          u,
          phraseIndex: pIdx,
          fontSize,
          colorIndex: r === 2 || r === 3 ? 6 : 5, // Warm gold highlight & amber
          opacity: 0.96,
          minProgress: 0.42,
          fadeSpan: 0.16,
          layerOrder: 32,
          isMacroAccent: r === 2,
          reverseDirection: false,
        });
        s += ds;
      }
    }
  });

  return nodes;
}

// Fast bilinear lookup surface per organ per frame
export interface SurfaceGrid {
  sSteps: number;
  uSteps: number;
  xs: Float32Array;
  ys: Float32Array;
  angles: Float32Array;
  opacity: number;
  budScale: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface DenseLilyFrame {
  stemGrid: SurfaceGrid;
  leafGrids: SurfaceGrid[];
  petalGrids: SurfaceGrid[];
  stamenGrids: SurfaceGrid[];
  antherGrids: SurfaceGrid[];
  headCenter: { x: number; y: number };
  budScale: number;
  glowRadius: number;
  glowIntensity: number;
}

function evaluateStemPoint(t: number, swayX: number): { x: number; y: number } {
  const p0 = { x: 492, y: 868 };
  const p1 = { x: 472 + swayX * 0.2, y: 715 };
  const p2 = { x: 522 + swayX * 0.65, y: 555 };
  const p3 = { x: 500 + swayX, y: 392 };

  const mt = 1 - t;
  return {
    x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
    y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y,
  };
}

function fillGridTangents(grid: SurfaceGrid, reverseText: boolean): void {
  const { sSteps, uSteps, xs, ys, angles } = grid;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  grid.minX = minX - 18;
  grid.maxX = maxX + 18;
  grid.minY = minY - 18;
  grid.maxY = maxY + 18;

  for (let i = 0; i < sSteps; i++) {
    const iPrev = Math.max(0, i - 1);
    const iNext = Math.min(sSteps - 1, i + 1);
    for (let j = 0; j < uSteps; j++) {
      const idx = i * uSteps + j;
      const idxA = iPrev * uSteps + j;
      const idxB = iNext * uSteps + j;
      let dx = xs[idxB] - xs[idxA];
      let dy = ys[idxB] - ys[idxA];
      if (reverseText) {
        dx = -dx;
        dy = -dy;
      }
      angles[idx] = Math.atan2(dy, dx);
    }
  }
}

export function sampleGrid(
  grid: SurfaceGrid,
  s: number,
  u: number
): { x: number; y: number; angle: number } {
  const { sSteps, uSteps, xs, ys, angles } = grid;
  const sf = clamp01(s) * (sSteps - 1);
  const uf = clamp01((u + 1) * 0.5) * (uSteps - 1);

  const i0 = Math.min(sSteps - 2, Math.floor(sf));
  const j0 = Math.min(uSteps - 2, Math.floor(uf));
  const st = sf - i0;
  const ut = uf - j0;

  const idx00 = i0 * uSteps + j0;
  const idx10 = (i0 + 1) * uSteps + j0;
  const idx01 = idx00 + 1;
  const idx11 = idx10 + 1;

  const x = lerp(lerp(xs[idx00], xs[idx01], ut), lerp(xs[idx10], xs[idx11], ut), st);
  const y = lerp(lerp(ys[idx00], ys[idx01], ut), lerp(ys[idx10], ys[idx11], ut), st);

  // Shortest-angle interpolation
  const a0 = angles[idx00];
  let da = angles[idx10] - a0;
  if (da > Math.PI) da -= Math.PI * 2;
  if (da < -Math.PI) da += Math.PI * 2;
  const angle = a0 + da * st;

  return { x, y, angle };
}

// Compute fast surface grids for the entire lily at progress [0..1] and elapsed seconds
export function computeDenseLilyFrame(progress: number, timeSec: number): DenseLilyFrame {
  const p = clamp01(progress);
  const stemGrowth = lerp(0.16, 1.0, easeBotanical(clamp01(p / 0.34)));
  const budScale = lerp(0.32, 1.0, easeBotanical(clamp01(p / 0.62)));
  const swayAmp = smoothstep(0.35, 1.0, p) * 7.5;
  const swayX = Math.sin(timeSec * 0.85) * swayAmp;
  const breathe = Math.sin(timeSec * 1.35) * 0.024 * smoothstep(0.6, 1.0, p);
  const headCenter = evaluateStemPoint(stemGrowth, swayX);

  // 1. STEM GRID
  const stemSSteps = 28;
  const stemUSteps = 5;
  const stemGrid: SurfaceGrid = {
    sSteps: stemSSteps,
    uSteps: stemUSteps,
    xs: new Float32Array(stemSSteps * stemUSteps),
    ys: new Float32Array(stemSSteps * stemUSteps),
    angles: new Float32Array(stemSSteps * stemUSteps),
    opacity: smoothstep(0.0, 0.08, p),
    budScale: 1,
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
  };

  for (let i = 0; i < stemSSteps; i++) {
    const t = (i / (stemSSteps - 1)) * stemGrowth;
    const pt = evaluateStemPoint(t, swayX);
    const ptNext = evaluateStemPoint(Math.min(1, t + 0.01), swayX);
    const ptPrev = evaluateStemPoint(Math.max(0, t - 0.01), swayX);
    const dx = ptNext.x - ptPrev.x;
    const dy = ptNext.y - ptPrev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const halfWidth = 8.4 * lerp(1.25, 0.72, t);

    for (let j = 0; j < stemUSteps; j++) {
      const u = (j / (stemUSteps - 1)) * 2 - 1;
      const idx = i * stemUSteps + j;
      stemGrid.xs[idx] = pt.x + nx * u * halfWidth;
      stemGrid.ys[idx] = pt.y + ny * u * halfWidth;
    }
  }
  fillGridTangents(stemGrid, false);

  // 2. LEAF GRIDS
  const leafGrids: SurfaceGrid[] = LEAF_CONFIGS.map((leaf) => {
    const sSteps = 18;
    const uSteps = 7;
    const leafOpen = easeBotanical(smoothstep(leaf.minProgress, leaf.minProgress + 0.34, p));
    const leafOpacity = smoothstep(leaf.minProgress - 0.02, leaf.minProgress + 0.12, p);
    const stemAttachT = Math.min(stemGrowth * 0.94, leaf.stemT);
    const basePt = evaluateStemPoint(stemAttachT, swayX);
    const leafSway = Math.sin(timeSec * 1.1 + leaf.stemT * 5) * 4.5 * leafOpen;

    const currentLen = leaf.length * lerp(0.28, 1.0, leafOpen);
    const currentWidth = leaf.width * lerp(0.35, 1.0, leafOpen);
    const currentAngle = lerp(leaf.startAngle, leaf.openAngle, leafOpen) + leafSway * 0.008;

    const dirX = Math.sin(currentAngle);
    const dirY = -Math.cos(currentAngle);
    const perpX = -dirY;
    const perpY = dirX;

    const grid: SurfaceGrid = {
      sSteps,
      uSteps,
      xs: new Float32Array(sSteps * uSteps),
      ys: new Float32Array(sSteps * uSteps),
      angles: new Float32Array(sSteps * uSteps),
      opacity: leafOpacity,
      budScale: lerp(0.55, 1.0, leafOpen),
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
    };

    for (let i = 0; i < sSteps; i++) {
      const s = i / (sSteps - 1);
      const bladeProfile = Math.sin(Math.PI * Math.pow(s, 0.74));
      const along = s * currentLen;
      const arch = Math.sin(s * Math.PI * 0.65) * 14 * leaf.side * leafOpen;
      const droopY = Math.pow(s, 1.85) * leaf.droop * leafOpen + leafSway * s;

      for (let j = 0; j < uSteps; j++) {
        const u = (j / (uSteps - 1)) * 2 - 1;
        const idx = i * uSteps + j;
        grid.xs[idx] = basePt.x + dirX * along + perpX * (u * currentWidth * bladeProfile + arch);
        grid.ys[idx] = basePt.y + dirY * along + perpY * (u * currentWidth * bladeProfile + arch) + droopY;
      }
    }
    fillGridTangents(grid, leaf.side === -1);
    return grid;
  });

  // 3. PETAL GRIDS (3D projected!)
  const headTilt = lerp(0.14, 0.52, easeInOutCubic(smoothstep(0.24, 0.88, p)));
  const cosTilt = Math.cos(headTilt);
  const sinTilt = Math.sin(headTilt);

  const petalGrids: SurfaceGrid[] = PETAL_CONFIGS.map((petal) => {
    const sSteps = 26;
    const uSteps = 13;
    const startP = 0.24 + petal.delay;
    const petalOpenRaw = smoothstep(startP, 0.96, p);
    const petalOpen = clamp01(easeBotanical(petalOpenRaw) + breathe);

    const cosPhi = Math.cos(petal.azimuth);
    const sinPhi = Math.sin(petal.azimuth);
    const L = petal.length * budScale;
    const openAngleBase = lerp(0.06, petal.openBaseAngle, petalOpen);
    const curl = lerp(-0.34, petal.curlAmount, petalOpen);

    const spineR = new Float32Array(sSteps);
    const spineH = new Float32Array(sSteps);
    let curR = 0;
    let curH = 0;
    const ds = 1 / (sSteps - 1);

    for (let i = 1; i < sSteps; i++) {
      const sMid = (i - 0.5) * ds;
      let theta: number;
      if (petalOpen < 0.15) {
        const budTheta = 0.34 * Math.cos(sMid * Math.PI * 0.96);
        const bloomTheta = openAngleBase + curl * Math.pow(sMid, 1.72);
        theta = lerp(budTheta, bloomTheta, petalOpen / 0.15);
      } else {
        theta = openAngleBase + curl * Math.pow(sMid, 1.72);
      }
      curR += Math.sin(theta) * (L * ds);
      curH += Math.cos(theta) * (L * ds);
      spineR[i] = curR;
      spineH[i] = curH;
    }

    const grid: SurfaceGrid = {
      sSteps,
      uSteps,
      xs: new Float32Array(sSteps * uSteps),
      ys: new Float32Array(sSteps * uSteps),
      angles: new Float32Array(sSteps * uSteps),
      opacity: smoothstep(0.0, 0.08, p),
      budScale,
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
    };

    const widthScale = lerp(0.32, 1.0, petalOpen);
    for (let i = 0; i < sSteps; i++) {
      const s = i / (sSteps - 1);
      const widthProfile = Math.sin(Math.PI * Math.pow(s, 0.72));
      const halfW = petal.maxHalfWidth * budScale * widthScale * Math.pow(widthProfile, 0.92);

      for (let j = 0; j < uSteps; j++) {
        const u = (j / (uSteps - 1)) * 2 - 1;
        const lateral = u * halfW;
        const ruffle =
          petal.role === 'inner'
            ? Math.sin(s * Math.PI * 5) * 4.5 * Math.pow(Math.abs(u), 1.6) * petalOpen * widthProfile
            : 0;
        const cup = lerp(-0.36, 0.18, petalOpen) * halfW * (u * u - 0.35) + ruffle;

        const r = spineR[i] + cup;
        const h = spineH[i];

        const x1 = r * cosPhi - lateral * sinPhi;
        const z1 = r * sinPhi + lateral * cosPhi;
        const y2 = h * cosTilt - z1 * sinTilt;
        const z2 = h * sinTilt + z1 * cosTilt;
        const persp = 960 / (960 - z2);

        const idx = i * uSteps + j;
        grid.xs[idx] = headCenter.x + x1 * persp;
        grid.ys[idx] = headCenter.y - y2 * persp;
      }
    }

    fillGridTangents(grid, petal.reverseText);
    return grid;
  });

  // 4. STAMEN & ANTHER GRIDS
  const stamenReveal = easeBotanical(smoothstep(0.36, 0.88, p));
  const stamenOpacity = smoothstep(0.34, 0.56, p);
  const antherOpacity = smoothstep(0.42, 0.65, p);

  const stamenGrids: SurfaceGrid[] = [];
  const antherGrids: SurfaceGrid[] = [];

  for (const st of STAMEN_CONFIGS) {
    const sSteps = 12;
    const uSteps = 3;
    const L = st.length * budScale * lerp(0.35, 1.0, stamenReveal);
    const cosPhi = Math.cos(st.azimuth);
    const sinPhi = Math.sin(st.azimuth);
    const microSway = Math.sin(timeSec * 1.6 + st.azimuth * 2) * 3.5 * stamenReveal;

    const sGrid: SurfaceGrid = {
      sSteps,
      uSteps,
      xs: new Float32Array(sSteps * uSteps),
      ys: new Float32Array(sSteps * uSteps),
      angles: new Float32Array(sSteps * uSteps),
      opacity: stamenOpacity,
      budScale,
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
    };

    let tipX = headCenter.x;
    let tipY = headCenter.y;

    for (let i = 0; i < sSteps; i++) {
      const s = i / (sSteps - 1);
      const spread = st.spread * stamenReveal * s;
      const archR = L * Math.sin(spread) * 1.12 + microSway * s * cosPhi;
      const archH = L * Math.cos(spread * 0.72) - Math.pow(s, 2.2) * L * st.tipDrop * stamenReveal;

      const x1 = archR * cosPhi;
      const z1 = archR * sinPhi;
      const y2 = archH * cosTilt - z1 * sinTilt;
      const z2 = archH * sinTilt + z1 * cosTilt;
      const persp = 960 / (960 - z2);

      const cx = headCenter.x + x1 * persp;
      const cy = headCenter.y - y2 * persp;
      if (i === sSteps - 1) {
        tipX = cx;
        tipY = cy;
      }

      for (let j = 0; j < uSteps; j++) {
        const u = (j / (uSteps - 1)) * 2 - 1;
        const idx = i * uSteps + j;
        sGrid.xs[idx] = cx + u * 2.2;
        sGrid.ys[idx] = cy + u * 0.8;
      }
    }
    fillGridTangents(sGrid, Math.cos(st.azimuth) < -0.2);
    stamenGrids.push(sGrid);

    // Anther crown grid around (tipX, tipY)
    const aSSteps = 6;
    const aUSteps = 5;
    const antherW = (st.isPistil ? 14 : 18) * budScale * lerp(0.5, 1.0, stamenReveal);
    const antherH = (st.isPistil ? 5.5 : 4.8) * budScale * lerp(0.5, 1.0, stamenReveal);
    const tiltAngle = st.azimuth * 0.25 + Math.sin(timeSec * 1.5 + st.azimuth) * 0.08;
    const cosA = Math.cos(tiltAngle);
    const sinA = Math.sin(tiltAngle);

    const aGrid: SurfaceGrid = {
      sSteps: aSSteps,
      uSteps: aUSteps,
      xs: new Float32Array(aSSteps * aUSteps),
      ys: new Float32Array(aSSteps * aUSteps),
      angles: new Float32Array(aSSteps * aUSteps),
      opacity: antherOpacity,
      budScale,
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
    };

    for (let i = 0; i < aSSteps; i++) {
      const s = i / (aSSteps - 1);
      const localX = (s * 2 - 1) * antherW;
      const archY = -Math.cos((s * 2 - 1) * 1.2) * 2.5;
      for (let j = 0; j < aUSteps; j++) {
        const u = (j / (aUSteps - 1)) * 2 - 1;
        const localY = u * antherH + archY;
        const idx = i * aUSteps + j;
        aGrid.xs[idx] = tipX + localX * cosA - localY * sinA;
        aGrid.ys[idx] = tipY + localX * sinA + localY * cosA;
      }
    }
    fillGridTangents(aGrid, false);
    antherGrids.push(aGrid);
  }

  return {
    stemGrid,
    leafGrids,
    petalGrids,
    stamenGrids,
    antherGrids,
    headCenter,
    budScale,
    glowRadius: lerp(45, 225, easeBotanical(p)),
    glowIntensity: lerp(0.25, 0.92, smoothstep(0.15, 0.95, p)),
  };
}
