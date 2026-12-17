import { LOVE_PHRASES, LovePhrase } from '../data/languages';

export type BotanicalPart = 'stem' | 'leaf' | 'outer-petal' | 'inner-petal' | 'stamen' | 'pistil' | 'anther';

export interface PhraseSegment {
  id: string;
  phrase: LovePhrase;
  partLabel: string;
  color: string;
  opacity: number;
  fontSize: number;
  fontWeight: number;
  letterSpacing: string;
}

export interface CalligramStrand {
  id: string;
  part: BotanicalPart;
  partLabel: string;
  layerOrder: number;
  textAnchor: 'start' | 'middle';
  startOffset: string;
  segments: PhraseSegment[];
  minProgress: number;
  fadeSpan: number;
  glow?: boolean;
}

interface Vec2 {
  x: number;
  y: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// Smooth easing curves
export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Cubic-bezier approximation (0.22, 1, 0.36, 1) — lush botanical easeOutQuint-like curve
export function easeBotanical(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3.2);
}

// Smooth S-curve easeInOutCubic
export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Convert array of 2D points into a smooth Catmull-Rom -> Cubic Bezier SVG path string
function pointsToSmoothPath(pts: Vec2[]): string {
  if (pts.length < 2) return '';
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const tension = 0.5;

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + ((p2.x - p0.x) / 6) * (tension * 2);
    const cp1y = p1.y + ((p2.y - p0.y) / 6) * (tension * 2);
    const cp2x = p2.x - ((p3.x - p1.x) / 6) * (tension * 2);
    const cp2y = p2.y - ((p3.y - p1.y) / 6) * (tension * 2);

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

// Stem parametric spine from base (t=0) to tip (t=1)
function evaluateStemPoint(t: number, swayX: number): Vec2 {
  // Base at (494, 868), curving organically to (500 + swayX, 392)
  const p0 = { x: 492, y: 868 };
  const p1 = { x: 472 + swayX * 0.2, y: 715 };
  const p2 = { x: 522 + swayX * 0.65, y: 555 };
  const p3 = { x: 500 + swayX, y: 392 };

  const mt = 1 - t;
  const x =
    mt * mt * mt * p0.x +
    3 * mt * mt * t * p1.x +
    3 * mt * t * t * p2.x +
    t * t * t * p3.x;
  const y =
    mt * mt * mt * p0.y +
    3 * mt * mt * t * p1.y +
    3 * mt * t * t * p2.y +
    t * t * t * p3.y;

  return { x, y };
}

function evaluateStemTangent(t: number, swayX: number): Vec2 {
  const dt = 0.005;
  const a = evaluateStemPoint(Math.max(0, t - dt), swayX);
  const b = evaluateStemPoint(Math.min(1, t + dt), swayX);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

export interface LeafConfig {
  id: string;
  stemT: number;
  side: -1 | 1;
  length: number;
  width: number;
  droop: number;
  startAngle: number;
  openAngle: number;
  minProgress: number;
  strandCount: number;
}

export const LEAF_CONFIGS: LeafConfig[] = [
  { id: 'leaf-0', stemT: 0.24, side: -1, length: 185, width: 32, droop: 48, startAngle: -0.22, openAngle: -1.12, minProgress: 0.24, strandCount: 7 },
  { id: 'leaf-1', stemT: 0.35, side: 1, length: 210, width: 36, droop: 54, startAngle: 0.22, openAngle: 1.08, minProgress: 0.28, strandCount: 7 },
  { id: 'leaf-2', stemT: 0.49, side: -1, length: 195, width: 34, droop: 42, startAngle: -0.2, openAngle: -0.96, minProgress: 0.34, strandCount: 7 },
  { id: 'leaf-3', stemT: 0.62, side: 1, length: 175, width: 30, droop: 36, startAngle: 0.18, openAngle: 0.88, minProgress: 0.40, strandCount: 7 },
  { id: 'leaf-4', stemT: 0.76, side: -1, length: 145, width: 26, droop: 28, startAngle: -0.15, openAngle: -0.78, minProgress: 0.46, strandCount: 5 },
];

export interface PetalConfig {
  id: string;
  role: 'outer' | 'inner';
  label: string;
  azimuth: number; // radians around flower axis (0 = right, -PI/2 = dorsal top, +PI/2 = foreground bottom)
  length: number;
  maxHalfWidth: number;
  openBaseAngle: number;
  curlAmount: number;
  delay: number;
  reverseText: boolean; // reverse path points so leftward petals stay upright
  layerOrder: number;
  strandCount: number;
}

// 6 botanical lily petals: 3 outer sepals + 3 inner petals
export const PETAL_CONFIGS: PetalConfig[] = [
  // Back dorsal outer petal (points upward)
  {
    id: 'petal-outer-dorsal',
    role: 'outer',
    label: 'Outer Dorsal Petal',
    azimuth: -Math.PI / 2,
    length: 238,
    maxHalfWidth: 64,
    openBaseAngle: 0.56,
    curlAmount: 1.25,
    delay: 0.0,
    reverseText: false,
    layerOrder: 10,
    strandCount: 13,
  },
  // Upper-left inner petal
  {
    id: 'petal-inner-ul',
    role: 'inner',
    label: 'Inner Left Petal',
    azimuth: -Math.PI / 2 - 1.06,
    length: 242,
    maxHalfWidth: 78,
    openBaseAngle: 0.46,
    curlAmount: 1.06,
    delay: 0.09,
    reverseText: true,
    layerOrder: 20,
    strandCount: 13,
  },
  // Upper-right inner petal
  {
    id: 'petal-inner-ur',
    role: 'inner',
    label: 'Inner Right Petal',
    azimuth: -Math.PI / 2 + 1.06,
    length: 242,
    maxHalfWidth: 78,
    openBaseAngle: 0.46,
    curlAmount: 1.06,
    delay: 0.09,
    reverseText: false,
    layerOrder: 21,
    strandCount: 13,
  },
  // Lower-left outer petal
  {
    id: 'petal-outer-ll',
    role: 'outer',
    label: 'Outer Left Wing',
    azimuth: Math.PI / 2 + 1.02,
    length: 236,
    maxHalfWidth: 64,
    openBaseAngle: 0.58,
    curlAmount: 1.32,
    delay: 0.03,
    reverseText: true,
    layerOrder: 40,
    strandCount: 13,
  },
  // Lower-right outer petal
  {
    id: 'petal-outer-lr',
    role: 'outer',
    label: 'Outer Right Wing',
    azimuth: Math.PI / 2 - 1.02,
    length: 236,
    maxHalfWidth: 64,
    openBaseAngle: 0.58,
    curlAmount: 1.32,
    delay: 0.03,
    reverseText: false,
    layerOrder: 41,
    strandCount: 13,
  },
  // Foreground lower-center inner petal (arches forward toward viewer)
  {
    id: 'petal-inner-front',
    role: 'inner',
    label: 'Inner Foreground Petal',
    azimuth: Math.PI / 2,
    length: 235,
    maxHalfWidth: 76,
    openBaseAngle: 0.48,
    curlAmount: 1.18,
    delay: 0.12,
    reverseText: false,
    layerOrder: 50,
    strandCount: 13,
  },
];

export interface StamenConfig {
  id: string;
  isPistil: boolean;
  azimuth: number;
  length: number;
  spread: number;
  tipDrop: number;
}

export const STAMEN_CONFIGS: StamenConfig[] = [
  { id: 'pistil', isPistil: true, azimuth: -Math.PI / 2 + 0.05, length: 162, spread: 0.22, tipDrop: 0.1 },
  { id: 'stamen-0', isPistil: false, azimuth: -Math.PI / 2 - 0.52, length: 138, spread: 0.48, tipDrop: 0.35 },
  { id: 'stamen-1', isPistil: false, azimuth: -Math.PI / 2 + 0.56, length: 140, spread: 0.46, tipDrop: 0.32 },
  { id: 'stamen-2', isPistil: false, azimuth: 0.12, length: 134, spread: 0.54, tipDrop: 0.42 },
  { id: 'stamen-3', isPistil: false, azimuth: Math.PI - 0.14, length: 134, spread: 0.54, tipDrop: 0.42 },
  { id: 'stamen-4', isPistil: false, azimuth: Math.PI / 2 - 0.42, length: 128, spread: 0.58, tipDrop: 0.48 },
  { id: 'stamen-5', isPistil: false, azimuth: Math.PI / 2 + 0.44, length: 128, spread: 0.58, tipDrop: 0.48 },
];

// Build the static metadata structure of all calligram strands once
// Every single one of the 62 languages is guaranteed to appear multiple times across petals, leaves, stem, and stamens.
export function buildCalligramStrands(): CalligramStrand[] {
  const strands: CalligramStrand[] = [];
  let phraseCursor = 0;

  const nextPhrase = (): LovePhrase => {
    const p = LOVE_PHRASES[phraseCursor % LOVE_PHRASES.length];
    phraseCursor++;
    return p;
  };

  // Helper to estimate visual width of a phrase in relative units
  const phraseBudgetUnits = (p: LovePhrase) => {
    // CJK/Hangul chars are wider per character; Latin/Indic vary
    const isWide = /[\u3000-\u9FFF\uAC00-\uD7AF]/.test(p.phrase);
    return p.phrase.length * (isWide ? 1.55 : 0.85);
  };

  // Pick a balanced set of 2-3 phrases fitting within a target unit budget
  const pickBalancedSegments = (maxUnits: number, maxCount: number): LovePhrase[] => {
    const picked: LovePhrase[] = [];
    let used = 0;
    for (let attempt = 0; attempt < maxCount; attempt++) {
      const candidate = nextPhrase();
      const cost = phraseBudgetUnits(candidate);
      if (picked.length > 0 && used + cost > maxUnits) {
        // Put cursor back one step if we didn't use it so no language is skipped
        phraseCursor--;
        break;
      }
      picked.push(candidate);
      used += cost + 3;
    }
    return picked;
  };

  // 1. STEM STRANDS (7 layered curves from base to receptacle)
  const stemPalettes = ['#059669', '#10B981', '#34D399', '#6EE7B7', '#86EFAC', '#34D399', '#059669'];
  for (let i = 0; i < 7; i++) {
    const isCenter = i === 3;
    const chosen = pickBalancedSegments(82, 7);
    const segments: PhraseSegment[] = chosen.map((phrase, k) => ({
      id: `stem-${i}-seg-${k}`,
      phrase,
      partLabel: 'Emerald Stem',
      color: stemPalettes[i],
      opacity: isCenter ? 0.92 : 0.48 + (3 - Math.abs(i - 3)) * 0.12,
      fontSize: isCenter ? 10.2 : 8.0 + (3 - Math.abs(i - 3)) * 0.5,
      fontWeight: isCenter ? 600 : 400,
      letterSpacing: '0.04em',
    }));
    strands.push({
      id: `stem-${i}`,
      part: 'stem',
      partLabel: 'Emerald Stem',
      layerOrder: 5,
      textAnchor: 'start',
      startOffset: `${1 + (i % 3) * 2}%`,
      segments,
      minProgress: 0.0,
      fadeSpan: 0.08,
    });
  }

  // 2. LEAF STRANDS (5 lanceolate lily leaves)
  const leafColors = ['#047857', '#10B981', '#34D399', '#A7F3D0', '#34D399', '#10B981', '#059669'];
  for (const leaf of LEAF_CONFIGS) {
    const half = Math.floor(leaf.strandCount / 2);
    for (let j = 0; j < leaf.strandCount; j++) {
      const uNorm = (j - half) / half; // -1 to 1
      const isMidrib = j === half;
      const isEdge = Math.abs(j - half) === half;
      const chosen = pickBalancedSegments(leaf.length * 0.2, 3);
      const segments: PhraseSegment[] = chosen.map((phrase, k) => ({
        id: `${leaf.id}-s${j}-seg-${k}`,
        phrase,
        partLabel: 'Sage Lily Leaf',
        color: leafColors[Math.min(leafColors.length - 1, j)],
        opacity: isMidrib ? 0.92 : isEdge ? 0.78 : 0.52,
        fontSize: isMidrib ? 9.2 : isEdge ? 8.4 : 7.2,
        fontWeight: isMidrib || isEdge ? 500 : 400,
        letterSpacing: '0.03em',
      }));
      strands.push({
        id: `${leaf.id}-s${j}`,
        part: 'leaf',
        partLabel: 'Sage Lily Leaf',
        layerOrder: 8 + Math.round((1 - Math.abs(uNorm)) * 2),
        textAnchor: 'middle',
        startOffset: '50%',
        segments,
        minProgress: leaf.minProgress,
        fadeSpan: 0.14,
      });
    }
  }

  // 3. PETAL STRANDS (6 petals × 13 curved strands each = 78 strands)
  for (const petal of PETAL_CONFIGS) {
    const half = Math.floor(petal.strandCount / 2); // 6
    for (let j = 0; j < petal.strandCount; j++) {
      const distFromMid = Math.abs(j - half) / half; // 0 at midrib -> 1 at outer rim
      const isMidrib = j === half;
      const isRim = distFromMid > 0.88;
      const isNectarGuide = distFromMid <= 0.35;

      const chosen = pickBalancedSegments(46, 3);
      const segments: PhraseSegment[] = chosen.map((phrase, k) => {
        let color = '#FFF5F7';
        let opacity = 0.74;
        let fontSize = 8.2;
        let fontWeight = 400;

        if (isRim) {
          color = k === 0 ? '#FBCFE8' : '#FFF5F7';
          opacity = 0.96;
          fontSize = petal.role === 'inner' ? 9.6 : 9.0;
          fontWeight = 500;
        } else if (isMidrib) {
          color = k === 0 ? '#F472B6' : k === 1 ? '#F9A8D4' : '#FFF5F7';
          opacity = 0.96;
          fontSize = 9.3;
          fontWeight = 600;
        } else if (isNectarGuide) {
          color = k === 0 ? '#F472B6' : k === 1 ? '#FBCFE8' : '#FDF2F8';
          opacity = 0.64 + (1 - distFromMid) * 0.22;
          fontSize = 7.4 + (1 - distFromMid) * 1.1;
          fontWeight = k === 0 ? 500 : 400;
        } else {
          color = k === 0 ? '#FBCFE8' : '#FFF5F7';
          opacity = 0.46 + distFromMid * 0.32;
          fontSize = 6.9 + distFromMid * 1.3;
          fontWeight = 400;
        }

        return {
          id: `${petal.id}-s${j}-seg-${k}`,
          phrase,
          partLabel: petal.label,
          color,
          opacity,
          fontSize,
          fontWeight,
          letterSpacing: isRim ? '0.05em' : '0.02em',
        };
      });

      strands.push({
        id: `${petal.id}-s${j}`,
        part: petal.role === 'outer' ? 'outer-petal' : 'inner-petal',
        partLabel: petal.label,
        layerOrder: petal.layerOrder,
        textAnchor: 'middle',
        startOffset: '50%',
        segments,
        minProgress: 0.02,
        fadeSpan: 0.1,
        glow: isRim || isMidrib,
      });
    }
  }

  // 4. STAMEN & PISTIL FILAMENTS + GOLDEN ANTHERS
  for (const stamen of STAMEN_CONFIGS) {
    // Filament strand
    strands.push({
      id: `${stamen.id}-filament`,
      part: stamen.isPistil ? 'pistil' : 'stamen',
      partLabel: stamen.isPistil ? 'Golden Pistil' : 'Golden Stamen',
      layerOrder: 30,
      textAnchor: 'middle',
      startOffset: '50%',
      segments: [
        {
          id: `${stamen.id}-fil-0`,
          phrase: nextPhrase(),
          partLabel: stamen.isPistil ? 'Golden Pistil' : 'Golden Stamen',
          color: '#F59E0B',
          opacity: 0.9,
          fontSize: 7.4,
          fontWeight: 500,
          letterSpacing: '0.04em',
        },
        {
          id: `${stamen.id}-fil-1`,
          phrase: nextPhrase(),
          partLabel: stamen.isPistil ? 'Golden Pistil' : 'Golden Stamen',
          color: '#FBBF24',
          opacity: 0.96,
          fontSize: 7.8,
          fontWeight: 500,
          letterSpacing: '0.04em',
        },
      ],
      minProgress: 0.34,
      fadeSpan: 0.2,
      glow: true,
    });

    // Anther / Stigma glowing crown (2 crossed micro-text arcs)
    for (let a = 0; a < 2; a++) {
      strands.push({
        id: `${stamen.id}-anther-${a}`,
        part: 'anther',
        partLabel: stamen.isPistil ? 'Radiant Stigma' : 'Golden Anther',
        layerOrder: 32,
        textAnchor: 'middle',
        startOffset: '50%',
        segments: [
          {
            id: `${stamen.id}-anth-${a}-0`,
            phrase: nextPhrase(),
            partLabel: stamen.isPistil ? 'Radiant Stigma' : 'Golden Anther',
            color: a === 0 ? '#FDE68A' : '#FBBF24',
            opacity: 0.98,
            fontSize: stamen.isPistil ? 7.2 : 6.6,
            fontWeight: 600,
            letterSpacing: '0.06em',
          },
        ],
        minProgress: 0.42,
        fadeSpan: 0.18,
        glow: true,
      });
    }
  }

  return strands;
}

export interface ComputedGeometry {
  paths: Record<string, string>;
  opacities: Record<string, number>;
  headCenter: Vec2;
  budScale: number;
  glowRadius: number;
  glowIntensity: number;
}

// Evaluate all SVG path strings and opacities at a given growth progress [0..1] and elapsed seconds
export function computeLilyFrame(progress: number, timeSec: number): ComputedGeometry {
  const p = clamp01(progress);
  const paths: Record<string, string> = {};
  const opacities: Record<string, number> = {};

  // Stage timings:
  // Stage 1 (Bud): 0.00 -> 0.30 (stem grows smoothly upward, carrying tightly closed baby bud)
  // Stage 2 (Unfurling): 0.30 -> 0.72 (leaves branch out, outer then inner petals rotate/scale/curve)
  // Stage 3 (Full Bloom): 0.72 -> 1.00 (petals open completely, recurve, stamens radiate, gentle breathing)

  const stemGrowth = lerp(0.16, 1.0, easeBotanical(clamp01(p / 0.34)));
  const budScale = lerp(0.32, 1.0, easeBotanical(clamp01(p / 0.62)));
  const swayAmp = smoothstep(0.35, 1.0, p) * 7.5;
  const swayX = Math.sin(timeSec * 0.85) * swayAmp;
  const breathe = Math.sin(timeSec * 1.35) * 0.025 * smoothstep(0.6, 1.0, p);

  // Flower receptacle moves up along the stem tip as the stem grows
  const headCenter = evaluateStemPoint(stemGrowth, swayX);

  // 1. STEM PATHS
  const stemSamples = 10;
  for (let i = 0; i < 7; i++) {
    const offset = (i - 3) * 2.1; // cylindrical volume width
    const pts: Vec2[] = [];
    for (let s = 0; s <= stemSamples; s++) {
      const t = (s / stemSamples) * stemGrowth;
      const pt = evaluateStemPoint(t, swayX);
      const tan = evaluateStemTangent(t, swayX);
      const nx = -tan.y;
      const ny = tan.x;
      // Stem tapers slightly toward top receptacle
      const taper = lerp(1.25, 0.72, t);
      pts.push({
        x: pt.x + nx * offset * taper,
        y: pt.y + ny * offset * taper,
      });
    }
    paths[`stem-${i}`] = pointsToSmoothPath(pts);
    opacities[`stem-${i}`] = smoothstep(0.0, 0.08, p);
  }

  // 2. LEAF PATHS
  for (const leaf of LEAF_CONFIGS) {
    const leafOpen = easeBotanical(smoothstep(leaf.minProgress, leaf.minProgress + 0.34, p));
    const leafOpacity = smoothstep(leaf.minProgress - 0.02, leaf.minProgress + 0.12, p);
    const stemAttachT = Math.min(stemGrowth * 0.94, leaf.stemT);
    const basePt = evaluateStemPoint(stemAttachT, swayX);
    const leafSway = Math.sin(timeSec * 1.1 + leaf.stemT * 5) * 4.5 * leafOpen;

    const currentLen = leaf.length * lerp(0.28, 1.0, leafOpen);
    const currentWidth = leaf.width * lerp(0.35, 1.0, leafOpen);
    const currentAngle = lerp(leaf.startAngle, leaf.openAngle, leafOpen) + leafSway * 0.008;

    const half = Math.floor(leaf.strandCount / 2);
    for (let j = 0; j < leaf.strandCount; j++) {
      const u = (j - half) / half; // -1..1 across leaf blade
      const pts: Vec2[] = [];
      const steps = 6;
      for (let k = 0; k <= steps; k++) {
        const s = k / steps;
        // Lanceolate leaf profile
        const bladeProfile = Math.sin(Math.PI * Math.pow(s, 0.74));
        const along = s * currentLen;
        // Leaf curves outward and gracefully droops toward tip
        const arch = Math.sin(s * Math.PI * 0.65) * 14 * leaf.side * leafOpen;
        const droopY = Math.pow(s, 1.85) * leaf.droop * leafOpen + leafSway * s;

        // Direction vector from stem upward & outward
        const dirX = Math.sin(currentAngle);
        const dirY = -Math.cos(currentAngle);
        const perpX = -dirY;
        const perpY = dirX;

        const x = basePt.x + dirX * along + perpX * (u * currentWidth * bladeProfile + arch);
        const y = basePt.y + dirY * along + perpY * (u * currentWidth * bladeProfile + arch) + droopY;
        pts.push({ x, y });
      }
      // Keep left-pointing leaves ordered left-to-right so text stays upright
      if (leaf.side === -1) {
        pts.reverse();
      }
      paths[`${leaf.id}-s${j}`] = pointsToSmoothPath(pts);
      opacities[`${leaf.id}-s${j}`] = leafOpacity;
    }
  }

  // 3. PETALS (3D projected -> 2D smooth cubic Bezier curves)
  const headTilt = lerp(0.14, 0.52, easeInOutCubic(smoothstep(0.24, 0.88, p))); // tilts forward ~30 deg as it blooms
  const cosTilt = Math.cos(headTilt);
  const sinTilt = Math.sin(headTilt);

  for (const petal of PETAL_CONFIGS) {
    // Stage 2 unfurling + Stage 3 full bloom opening
    const startP = 0.24 + petal.delay;
    const petalOpenRaw = smoothstep(startP, 0.96, p);
    const petalOpen = clamp01(easeBotanical(petalOpenRaw) + breathe);
    const petalScale = budScale;

    const cosPhi = Math.cos(petal.azimuth);
    const sinPhi = Math.sin(petal.azimuth);

    // Precompute spine (r, h) along s in [0..1] by smooth angle integration
    const numSamples = 6;
    const spineR: number[] = [];
    const spineH: number[] = [];

    const L = petal.length * petalScale;
    const openAngleBase = lerp(0.06, petal.openBaseAngle, petalOpen);
    const curl = lerp(-0.34, petal.curlAmount, petalOpen); // negative curl in bud closes inward to a point!

    const subSteps = 24;
    let curR = 0;
    let curH = 0;
    const ds = 1 / subSteps;

    const rTable: number[] = [0];
    const hTable: number[] = [0];

    for (let step = 1; step <= subSteps; step++) {
      const sMid = (step - 0.5) * ds;
      // In closed bud (petalOpen ~ 0): bellies out around s=0.35 then curves back to axis at s=1.0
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
      rTable.push(curR);
      hTable.push(curH);
    }

    for (let k = 0; k < numSamples; k++) {
      const idx = Math.round((k / (numSamples - 1)) * subSteps);
      spineR.push(rTable[idx]);
      spineH.push(hTable[idx]);
    }

    const half = Math.floor(petal.strandCount / 2);
    for (let j = 0; j < petal.strandCount; j++) {
      const u = (j - half) / half; // -1..1 across petal width
      const pts: Vec2[] = [];

      for (let k = 0; k < numSamples; k++) {
        const s = k / (numSamples - 1);
        // Lily ovate-lanceolate petal width profile
        const widthProfile = Math.sin(Math.PI * Math.pow(s, 0.72));
        const widthScale = lerp(0.32, 1.0, petalOpen);
        const halfW = petal.maxHalfWidth * petalScale * widthScale * Math.pow(widthProfile, 0.92);

        const lateral = u * halfW;
        // Botanical cupping + slight ruffled margin on inner petals
        const ruffle =
          petal.role === 'inner'
            ? Math.sin(s * Math.PI * 5) * 4.5 * Math.pow(Math.abs(u), 1.6) * petalOpen * widthProfile
            : 0;
        const cup =
          lerp(-0.36, 0.18, petalOpen) * halfW * (u * u - 0.35) + ruffle;

        const r = spineR[k] + cup;
        const h = spineH[k];

        // Local 3D point rotated by azimuth
        const x1 = r * cosPhi - lateral * sinPhi;
        const z1 = r * sinPhi + lateral * cosPhi;
        const y1 = h;

        // Tilt head toward viewer around X
        const y2 = y1 * cosTilt - z1 * sinTilt;
        const z2 = y1 * sinTilt + z1 * cosTilt;
        const x2 = x1;

        // Subtle perspective projection
        const persp = 960 / (960 - z2);
        pts.push({
          x: headCenter.x + x2 * persp,
          y: headCenter.y - y2 * persp,
        });
      }

      if (petal.reverseText) {
        pts.reverse();
      }
      paths[`${petal.id}-s${j}`] = pointsToSmoothPath(pts);
      opacities[`${petal.id}-s${j}`] = smoothstep(0.0, 0.08, p);
    }
  }

  // 4. STAMENS & PISTIL + ANTHERS
  const stamenReveal = easeBotanical(smoothstep(0.36, 0.88, p));
  const stamenOpacity = smoothstep(0.34, 0.56, p);

  for (const st of STAMEN_CONFIGS) {
    const L = st.length * budScale * lerp(0.35, 1.0, stamenReveal);
    const cosPhi = Math.cos(st.azimuth);
    const sinPhi = Math.sin(st.azimuth);
    const microSway = Math.sin(timeSec * 1.6 + st.azimuth * 2) * 3.5 * stamenReveal;

    const filamentPts3D: Vec3[] = [];
    const steps = 5;
    for (let k = 0; k <= steps; k++) {
      const s = k / steps;
      const spread = st.spread * stamenReveal * s;
      const archR = L * Math.sin(spread) * 1.12 + microSway * s * cosPhi;
      const archH = L * Math.cos(spread * 0.72) - Math.pow(s, 2.2) * L * st.tipDrop * stamenReveal;

      const x1 = archR * cosPhi;
      const z1 = archR * sinPhi;
      const y1 = archH;

      const y2 = y1 * cosTilt - z1 * sinTilt;
      const z2 = y1 * sinTilt + z1 * cosTilt;
      filamentPts3D.push({ x: x1, y: y2, z: z2 });
    }

    const filament2D: Vec2[] = filamentPts3D.map((v) => {
      const persp = 960 / (960 - v.z);
      return {
        x: headCenter.x + v.x * persp,
        y: headCenter.y - v.y * persp,
      };
    });

    if (filament2D[filament2D.length - 1].x < filament2D[0].x - 10) {
      filament2D.reverse();
    }

    paths[`${st.id}-filament`] = pointsToSmoothPath(filament2D);
    opacities[`${st.id}-filament`] = stamenOpacity;

    // Anther / Stigma crown at the tip
    const tip3D = filamentPts3D[filamentPts3D.length - 1];
    const persp = 960 / (960 - tip3D.z);
    const tip2D = {
      x: headCenter.x + tip3D.x * persp,
      y: headCenter.y - tip3D.y * persp,
    };
    const antherW = (st.isPistil ? 18 : 22) * budScale * lerp(0.5, 1.0, stamenReveal);
    const tiltAngle = st.azimuth * 0.25 + Math.sin(timeSec * 1.5 + st.azimuth) * 0.08;

    for (let a = 0; a < 2; a++) {
      const dy = (a === 0 ? -2.8 : 2.8);
      const dx = Math.cos(tiltAngle) * antherW;
      const ddy = Math.sin(tiltAngle) * antherW * 0.45;
      const antherPts: Vec2[] = [
        { x: tip2D.x - dx, y: tip2D.y - ddy + dy },
        { x: tip2D.x, y: tip2D.y - 3.5 + dy },
        { x: tip2D.x + dx, y: tip2D.y + ddy + dy },
      ];
      paths[`${st.id}-anther-${a}`] = pointsToSmoothPath(antherPts);
      opacities[`${st.id}-anther-${a}`] = smoothstep(0.42, 0.65, p);
    }
  }

  return {
    paths,
    opacities,
    headCenter,
    budScale,
    glowRadius: lerp(45, 210, easeBotanical(p)),
    glowIntensity: lerp(0.25, 0.9, smoothstep(0.15, 0.95, p)),
  };
}
