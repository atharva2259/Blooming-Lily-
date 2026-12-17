import React, { useEffect, useMemo, useRef } from 'react';
import { LOVE_PHRASES, LovePhrase } from '../data/languages';
import {
  CALLIGRAM_PALETTE,
  computeDenseLilyFrame,
  DenseLilyFrame,
  DensePartType,
  DensePhraseNode,
  sampleGrid,
  SurfaceGrid,
} from '../geometry/denseLilyEngine';
import { smoothstep } from '../geometry/lilyGeometry';

export interface HoveredPhraseInfo {
  phrase: LovePhrase;
  partLabel: string;
}

export interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

interface SpriteEntry {
  canvasIndex: number;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  logicalW: number;
  logicalH: number;
}

interface AtlasBundle {
  canvases: HTMLCanvasElement[];
  sprites: SpriteEntry[];
  fontPx: number;
}

interface OrganBatch {
  part: DensePartType;
  organIndex: number;
  startIndex: number;
  nodes: DensePhraseNode[];
}

// High-resolution 42px sprite atlas keeps text razor-sharp up to 36x zoom with zero per-frame font-cache thrashing
const ATLAS_FONT_PX = 42;
const ATLAS_CELL_H = 56;
const ATLAS_MAX_SIZE = 2048;
const FONT_FAMILY =
  '"Cormorant Garamond", "Noto Sans", "Noto Sans CJK JP", "Noto Sans Devanagari", "Noto Sans Arabic", "Apple SD Gothic Neo", "Hiragino Sans", sans-serif';

function buildPhraseAtlas(): AtlasBundle {
  const colors = [...CALLIGRAM_PALETTE, '#FFFFFF'];
  const canvases: HTMLCanvasElement[] = [];
  const sprites: SpriteEntry[] = new Array(colors.length * LOVE_PHRASES.length);

  let currentCanvas = document.createElement('canvas');
  currentCanvas.width = ATLAS_MAX_SIZE;
  currentCanvas.height = ATLAS_MAX_SIZE;
  let ctx = currentCanvas.getContext('2d')!;
  canvases.push(currentCanvas);

  const setupCtx = (c: CanvasRenderingContext2D) => {
    c.font = `500 ${ATLAS_FONT_PX}px ${FONT_FAMILY}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
  };
  setupCtx(ctx);

  let cursorX = 6;
  let cursorY = 6;

  for (let cIdx = 0; cIdx < colors.length; cIdx++) {
    const color = colors[cIdx];
    for (let pIdx = 0; pIdx < LOVE_PHRASES.length; pIdx++) {
      const text = LOVE_PHRASES[pIdx].phrase;
      const measured = Math.ceil(ctx.measureText(text).width);
      const cellW = Math.max(32, measured + 20);

      if (cursorX + cellW + 6 > ATLAS_MAX_SIZE) {
        cursorX = 6;
        cursorY += ATLAS_CELL_H + 6;
      }
      if (cursorY + ATLAS_CELL_H + 6 > ATLAS_MAX_SIZE) {
        currentCanvas = document.createElement('canvas');
        currentCanvas.width = ATLAS_MAX_SIZE;
        currentCanvas.height = ATLAS_MAX_SIZE;
        ctx = currentCanvas.getContext('2d')!;
        setupCtx(ctx);
        canvases.push(currentCanvas);
        cursorX = 6;
        cursorY = 6;
      }

      ctx.fillStyle = color;
      ctx.fillText(text, cursorX + cellW / 2, cursorY + ATLAS_CELL_H / 2 + 1);

      sprites[cIdx * LOVE_PHRASES.length + pIdx] = {
        canvasIndex: canvases.length - 1,
        sx: cursorX,
        sy: cursorY,
        sw: cellW,
        sh: ATLAS_CELL_H,
        logicalW: cellW,
        logicalH: ATLAS_CELL_H,
      };

      cursorX += cellW + 6;
    }
  }

  return { canvases, sprites, fontPx: ATLAS_FONT_PX };
}

function getGridForPart(
  part: DensePartType,
  organIndex: number,
  frame: DenseLilyFrame
): SurfaceGrid {
  switch (part) {
    case 'stem':
      return frame.stemGrid;
    case 'leaf':
      return frame.leafGrids[organIndex];
    case 'outer-petal':
    case 'inner-petal':
      return frame.petalGrids[organIndex];
    case 'stamen':
    case 'pistil':
      return frame.stamenGrids[organIndex];
    case 'anther':
      return frame.antherGrids[organIndex];
  }
}

interface DenseCalligramCanvasProps {
  nodes: DensePhraseNode[];
  progressRef: React.MutableRefObject<number>;
  cameraRef: React.MutableRefObject<CameraState>;
  targetCameraRef: React.MutableRefObject<CameraState | null>;
  activeLanguageId: string | null;
  hoveredLanguageId: string | null;
  onZoomChange: (zoom: number) => void;
  onHoverPhrase: (info: HoveredPhraseInfo | null) => void;
  onSelectLanguage: (phrase: LovePhrase) => void;
  focusRequest: { languageId: string; nonce: number } | null;
}

export const DenseCalligramCanvas = React.memo(function DenseCalligramCanvas({
  nodes,
  progressRef,
  cameraRef,
  targetCameraRef,
  activeLanguageId,
  hoveredLanguageId,
  onZoomChange,
  onHoverPhrase,
  onSelectLanguage,
  focusRequest,
}: DenseCalligramCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<AtlasBundle | null>(null);

  // Group sorted nodes into organ batches for O(1) frustum culling per petal/leaf/stem
  const { sortedNodes, organBatches } = useMemo(() => {
    const sorted = [...nodes].sort((a, b) => a.layerOrder - b.layerOrder);
    const map = new Map<string, OrganBatch>();
    let offset = 0;

    // Group contiguous or per-organ batches in render order
    for (const node of sorted) {
      const key = `${node.part}:${node.organIndex}`;
      let batch = map.get(key);
      if (!batch) {
        batch = {
          part: node.part,
          organIndex: node.organIndex,
          startIndex: 0,
          nodes: [],
        };
        map.set(key, batch);
      }
      batch.nodes.push(node);
    }

    const batches = Array.from(map.values());
    const flatSorted: DensePhraseNode[] = [];
    for (const b of batches) {
      b.startIndex = offset;
      for (const n of b.nodes) {
        flatSorted.push(n);
      }
      offset += b.nodes.length;
    }

    return { sortedNodes: flatSorted, organBatches: batches };
  }, [nodes]);

  const cacheXs = useMemo(() => new Float32Array(sortedNodes.length), [sortedNodes.length]);
  const cacheYs = useMemo(() => new Float32Array(sortedNodes.length), [sortedNodes.length]);
  const cacheAlphas = useMemo(() => new Float32Array(sortedNodes.length), [sortedNodes.length]);
  const batchVisibleFlags = useMemo(
    () => new Uint8Array(organBatches.length),
    [organBatches.length]
  );

  const highlightIdRef = useRef<string | null>(null);
  highlightIdRef.current = hoveredLanguageId ?? activeLanguageId;

  const latestFrameRef = useRef<DenseLilyFrame | null>(null);
  const viewportMetricsRef = useRef({ width: 1280, height: 800, baseScale: 0.85, dpr: 1 });

  // Build sprite atlas once + refresh when web fonts finish loading
  useEffect(() => {
    atlasRef.current = buildPhraseAtlas();
    let cancelled = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) {
          atlasRef.current = buildPhraseAtlas();
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Smooth Focus Camera glide for any language
  useEffect(() => {
    if (!focusRequest) return;
    const pIdx = LOVE_PHRASES.findIndex((p) => p.id === focusRequest.languageId);
    if (pIdx === -1) return;

    const frame =
      latestFrameRef.current ?? computeDenseLilyFrame(progressRef.current, 0);

    let bestNode = sortedNodes.find(
      (n) =>
        n.phraseIndex === pIdx &&
        (n.part === 'inner-petal' || n.part === 'outer-petal') &&
        n.s > 0.35 &&
        n.s < 0.72 &&
        Math.abs(n.u) < 0.65
    );
    if (!bestNode) {
      bestNode = sortedNodes.find((n) => n.phraseIndex === pIdx);
    }
    if (!bestNode) return;

    const grid = getGridForPart(bestNode.part, bestNode.organIndex, frame);
    const pos = sampleGrid(grid, bestNode.s, bestNode.u);
    targetCameraRef.current = {
      zoom: 16,
      panX: pos.x - 500,
      panY: pos.y - 445,
    };
  }, [focusRequest, sortedNodes, progressRef, targetCameraRef]);

  // Main 60fps Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const updateSize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(320, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const baseScale = Math.min(w / 620, (h - 20) / 820) * 0.95;
      viewportMetricsRef.current = { width: w, height: h, baseScale, dpr };
    };

    updateSize();
    window.addEventListener('resize', updateSize);

    let rafId = 0;
    const start = performance.now();
    let lastTime = start;
    let lastZoomReport = 0;
    let lastReportedZoom = -1;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const timeSec = prefersReducedMotion ? 0 : (now - start) * 0.001;

      const cam = cameraRef.current;
      const targetCam = targetCameraRef.current;
      if (targetCam) {
        const k = Math.min(1, dt * 8.0);
        cam.zoom += (targetCam.zoom - cam.zoom) * k;
        cam.panX += (targetCam.panX - cam.panX) * k;
        cam.panY += (targetCam.panY - cam.panY) * k;
        if (
          Math.abs(targetCam.zoom - cam.zoom) < 0.01 &&
          Math.abs(targetCam.panX - cam.panX) < 0.15 &&
          Math.abs(targetCam.panY - cam.panY) < 0.15
        ) {
          cam.zoom = targetCam.zoom;
          cam.panX = targetCam.panX;
          cam.panY = targetCam.panY;
          targetCameraRef.current = null;
        }
      }

      if (Math.abs(cam.zoom - lastReportedZoom) > 0.04 && now - lastZoomReport > 110) {
        lastZoomReport = now;
        lastReportedZoom = cam.zoom;
        onZoomChange(cam.zoom);
      }

      const { width, height, baseScale, dpr } = viewportMetricsRef.current;
      const totalScale = baseScale * cam.zoom;
      const originX = width * 0.5 - (500 + cam.panX) * totalScale;
      const originY = height * 0.5 - (445 + cam.panY) * totalScale;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const p = progressRef.current;
      const frame = computeDenseLilyFrame(p, timeSec);
      latestFrameRef.current = frame;

      // 1. Ambient botanical core glow behind lily
      const headSx = originX + frame.headCenter.x * totalScale;
      const headSy = originY + (frame.headCenter.y - 20) * totalScale;
      const roseRadius = frame.glowRadius * 1.55 * totalScale;
      if (roseRadius > 4) {
        const roseGrad = ctx.createRadialGradient(headSx, headSy, 0, headSx, headSy, roseRadius);
        roseGrad.addColorStop(0, `rgba(244, 114, 182, ${(frame.glowIntensity * 0.28).toFixed(3)})`);
        roseGrad.addColorStop(0.45, `rgba(251, 207, 232, ${(frame.glowIntensity * 0.09).toFixed(3)})`);
        roseGrad.addColorStop(1, 'rgba(22, 16, 36, 0)');
        ctx.fillStyle = roseGrad;
        ctx.beginPath();
        ctx.arc(headSx, headSy, roseRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      const coreRadius = frame.glowRadius * 0.62 * totalScale;
      if (coreRadius > 2) {
        const coreGrad = ctx.createRadialGradient(headSx, headSy, 0, headSx, headSy, coreRadius);
        coreGrad.addColorStop(0, `rgba(251, 191, 36, ${(frame.glowIntensity * 0.45).toFixed(3)})`);
        coreGrad.addColorStop(0.4, `rgba(245, 158, 11, ${(frame.glowIntensity * 0.14).toFixed(3)})`);
        coreGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(headSx, headSy, coreRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Viewport culling bounds in world coordinates
      const padWorld = 34 / Math.max(0.6, cam.zoom);
      const viewMinX = -originX / totalScale - padWorld;
      const viewMaxX = (width - originX) / totalScale + padWorld;
      const viewMinY = -originY / totalScale - padWorld;
      const viewMaxY = (height - originY) / totalScale + padWorld;

      const atlas = atlasRef.current;
      if (!atlas) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const highlightId = highlightIdRef.current;
      const highlightIdx = highlightId
        ? LOVE_PHRASES.findIndex((lp) => lp.id === highlightId)
        : -1;
      const whiteColorIndex = CALLIGRAM_PALETTE.length;
      const numPhrases = LOVE_PHRASES.length;
      const invAtlasFont = 1 / atlas.fontPx;

      // Sub-pixel LOD blend at wide overview (zoom < 1.85) so overview stays locked at 60fps
      // and all 29,171 micro-veins appear smoothly as you zoom past 1.4x
      const microFade = smoothstep(1.15, 1.9, cam.zoom);

      // 3. Render organ batches with O(1) organ bounding-box frustum culling
      for (let b = 0; b < organBatches.length; b++) {
        const batch = organBatches[b];
        const organGrid = getGridForPart(batch.part, batch.organIndex, frame);

        // Skip entire organ (thousands of nodes) if outside screen bounds or hidden
        if (
          organGrid.opacity < 0.02 ||
          organGrid.maxX < viewMinX ||
          organGrid.minX > viewMaxX ||
          organGrid.maxY < viewMinY ||
          organGrid.minY > viewMaxY
        ) {
          batchVisibleFlags[b] = 0;
          continue;
        }
        batchVisibleFlags[b] = 1;

        const batchNodes = batch.nodes;
        const baseIdx = batch.startIndex;
        const budScale = organGrid.budScale;
        const gridOpacity = organGrid.opacity;

        for (let k = 0; k < batchNodes.length; k++) {
          const node = batchNodes[k];
          const globalIdx = baseIdx + k;

          // At wide overview, thin alternating interior micro-veins when sub-pixel, fading them smoothly in as zoom increases
          const isMatch = highlightIdx === node.phraseIndex;
          if (!isMatch && !node.isMacroAccent && (k & 1) === 1 && microFade < 0.05) {
            cacheAlphas[globalIdx] = 0;
            continue;
          }

          const reveal = smoothstep(node.minProgress, node.minProgress + node.fadeSpan, p);
          let rawAlpha = node.opacity * gridOpacity * reveal;
          if (rawAlpha < 0.02) {
            cacheAlphas[globalIdx] = 0;
            continue;
          }

          if (!isMatch && !node.isMacroAccent && (k & 1) === 1) {
            rawAlpha *= microFade;
          }

          const pos = sampleGrid(organGrid, node.s, node.u);
          cacheXs[globalIdx] = pos.x;
          cacheYs[globalIdx] = pos.y;
          cacheAlphas[globalIdx] = rawAlpha;

          if (
            pos.x < viewMinX ||
            pos.x > viewMaxX ||
            pos.y < viewMinY ||
            pos.y > viewMaxY
          ) {
            continue;
          }

          const isDimmed = highlightIdx !== -1 && !isMatch;
          const worldFont = node.fontSize * budScale * (isMatch ? 1.32 : 1.0);
          const alpha = isMatch
            ? Math.min(1, rawAlpha * 1.35 + 0.28)
            : isDimmed
              ? rawAlpha * 0.22
              : microFade < 0.99 && !node.isMacroAccent
                ? Math.min(1, rawAlpha * (1.25 - 0.25 * microFade))
                : rawAlpha;

          const sx = originX + pos.x * totalScale;
          const sy = originY + pos.y * totalScale;
          const screenFontPx = worldFont * totalScale;

          const cIdx = isMatch ? whiteColorIndex : node.colorIndex;
          const sprite = atlas.sprites[cIdx * numPhrases + node.phraseIndex];
          const scaleFactor = screenFontPx * invAtlasFont;
          const drawW = sprite.logicalW * scaleFactor;
          const drawH = sprite.logicalH * scaleFactor;

          const cosA = Math.cos(pos.angle);
          const sinA = Math.sin(pos.angle);

          ctx.globalAlpha = alpha;
          ctx.setTransform(
            dpr * cosA,
            dpr * sinA,
            -dpr * sinA,
            dpr * cosA,
            dpr * sx,
            dpr * sy
          );
          ctx.drawImage(
            atlas.canvases[sprite.canvasIndex],
            sprite.sx,
            sprite.sy,
            sprite.sw,
            sprite.sh,
            -drawW * 0.5,
            -drawH * 0.5,
            drawW,
            drawH
          );
        }
      }

      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateSize);
    };
  }, [
    sortedNodes,
    organBatches,
    progressRef,
    cameraRef,
    targetCameraRef,
    cacheXs,
    cacheYs,
    cacheAlphas,
    batchVisibleFlags,
    onZoomChange,
  ]);

  // Pointer & Multi-Touch Interactions:
  // - Single pointer drag: smooth pan
  // - Two-finger pinch: smooth zoom + pan centered at pinch midpoint
  // - Mouse wheel: zoom around cursor
  // - Double-click / Double-tap: zoom in/out at tapped spot
  // - Tap / Hover: inspect & highlight exact phrase
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    moved: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    pinchStartDist: number;
    pinchStartZoom: number;
    pinchWorldMidX: number;
    pinchWorldMidY: number;
    lastTapTime: number;
    lastTapX: number;
    lastTapY: number;
  }>({
    mode: 'none',
    moved: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    pinchStartDist: 0,
    pinchStartZoom: 1,
    pinchWorldMidX: 500,
    pinchWorldMidY: 445,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
  });

  const hitTestAtClient = (
    clientX: number,
    clientY: number,
    isTouch: boolean
  ): DensePhraseNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    const { width, height, baseScale } = viewportMetricsRef.current;
    const cam = cameraRef.current;
    const totalScale = baseScale * cam.zoom;
    const wx = (sx - width * 0.5) / totalScale + 500 + cam.panX;
    const wy = (sy - height * 0.5) / totalScale + 445 + cam.panY;

    const pxRadius = isTouch ? 22 : 10;
    const hitRadius = Math.max(2.4, pxRadius / totalScale);
    const hitR2 = hitRadius * hitRadius;

    let bestIdx = -1;
    let bestDist2 = hitR2;

    for (let b = organBatches.length - 1; b >= 0; b--) {
      if (batchVisibleFlags[b] === 0) continue;
      const batch = organBatches[b];
      const startIdx = batch.startIndex;
      const endIdx = startIdx + batch.nodes.length - 1;

      for (let i = endIdx; i >= startIdx; i--) {
        if (cacheAlphas[i] < 0.08) continue;
        const dx = wx - cacheXs[i];
        if (dx > hitRadius || dx < -hitRadius) continue;
        const dy = wy - cacheYs[i];
        if (dy > hitRadius || dy < -hitRadius) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestIdx = i;
          if (d2 < 0.6) break;
        }
      }
      if (bestDist2 < 0.6) break;
    }

    return bestIdx !== -1 ? sortedNodes[bestIdx] : null;
  };

  const triggerZoomAtPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;

    const { width, height, baseScale } = viewportMetricsRef.current;
    const cam = cameraRef.current;
    const oldTotal = baseScale * cam.zoom;
    const wx = (cx - width * 0.5) / oldTotal + 500 + cam.panX;
    const wy = (cy - height * 0.5) / oldTotal + 445 + cam.panY;

    const nextZoom = cam.zoom > 10 ? 1.0 : Math.min(32, cam.zoom < 3 ? 10 : cam.zoom * 2.4);
    if (nextZoom <= 1.05) {
      targetCameraRef.current = { zoom: 1, panX: 0, panY: 0 };
    } else {
      targetCameraRef.current = {
        zoom: nextZoom,
        panX: Math.max(-520, Math.min(520, wx - 500)),
        panY: Math.max(-520, Math.min(520, wy - 445)),
      };
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCameraRef.current = null;
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      const { width, height, baseScale } = viewportMetricsRef.current;
      const cam = cameraRef.current;
      const oldTotal = baseScale * cam.zoom;
      const wx = (cx - width * 0.5) / oldTotal + 500 + cam.panX;
      const wy = (cy - height * 0.5) / oldTotal + 445 + cam.panY;

      const zoomFactor = Math.exp(-e.deltaY * 0.0018);
      const nextZoom = Math.max(0.85, Math.min(36, cam.zoom * zoomFactor));
      const newTotal = baseScale * nextZoom;

      cam.zoom = nextZoom;
      cam.panX = Math.max(-520, Math.min(520, wx - 500 - (cx - width * 0.5) / newTotal));
      cam.panY = Math.max(-520, Math.min(520, wy - 445 - (cy - height * 0.5) / newTotal));
    };

    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [cameraRef, targetCameraRef]);

  const initPinchFromPointers = () => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2 || !canvasRef.current) return;
    const [p1, p2] = pts;
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const midClientX = (p1.x + p2.x) * 0.5;
    const midClientY = (p1.y + p2.y) * 0.5;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = midClientX - rect.left;
    const my = midClientY - rect.top;

    const { width, height, baseScale } = viewportMetricsRef.current;
    const cam = cameraRef.current;
    const totalScale = baseScale * cam.zoom;

    gestureRef.current.mode = 'pinch';
    gestureRef.current.moved = true;
    gestureRef.current.pinchStartDist = Math.max(10, dist);
    gestureRef.current.pinchStartZoom = cam.zoom;
    gestureRef.current.pinchWorldMidX = (mx - width * 0.5) / totalScale + 500 + cam.panX;
    gestureRef.current.pinchWorldMidY = (my - height * 0.5) / totalScale + 445 + cam.panY;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    targetCameraRef.current = null;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2) {
      initPinchFromPointers();
    } else {
      gestureRef.current.mode = 'pan';
      gestureRef.current.moved = false;
      gestureRef.current.startX = e.clientX;
      gestureRef.current.startY = e.clientY;
      gestureRef.current.startPanX = cameraRef.current.panX;
      gestureRef.current.startPanY = cameraRef.current.panY;
    }
  };

  const lastHoveredKeyRef = useRef<string | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const g = gestureRef.current;
    if (g.mode === 'pinch' && activePointersRef.current.size >= 2 && canvasRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const [p1, p2] = pts;
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midClientX = (p1.x + p2.x) * 0.5;
      const midClientY = (p1.y + p2.y) * 0.5;
      const rect = canvasRef.current.getBoundingClientRect();
      const mx = midClientX - rect.left;
      const my = midClientY - rect.top;

      const { width, height, baseScale } = viewportMetricsRef.current;
      const nextZoom = Math.max(
        0.85,
        Math.min(36, g.pinchStartZoom * (dist / g.pinchStartDist))
      );
      const newTotal = baseScale * nextZoom;

      cameraRef.current.zoom = nextZoom;
      cameraRef.current.panX = Math.max(
        -520,
        Math.min(520, g.pinchWorldMidX - 500 - (mx - width * 0.5) / newTotal)
      );
      cameraRef.current.panY = Math.max(
        -520,
        Math.min(520, g.pinchWorldMidY - 445 - (my - height * 0.5) / newTotal)
      );
      return;
    }

    if (g.mode === 'pan' && activePointersRef.current.size === 1) {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.hypot(dx, dy) > 6) {
        g.moved = true;
      }
      if (g.moved) {
        const { baseScale } = viewportMetricsRef.current;
        const totalScale = baseScale * cameraRef.current.zoom;
        cameraRef.current.panX = Math.max(
          -520,
          Math.min(520, g.startPanX - dx / totalScale)
        );
        cameraRef.current.panY = Math.max(
          -520,
          Math.min(520, g.startPanY - dy / totalScale)
        );
        return;
      }
    }

    if (e.pointerType === 'mouse') {
      const hit = hitTestAtClient(e.clientX, e.clientY, false);
      const nextKey = hit ? `${hit.phraseIndex}:${hit.partLabel}` : null;
      if (nextKey === lastHoveredKeyRef.current) return;
      lastHoveredKeyRef.current = nextKey;

      if (hit) {
        onHoverPhrase({
          phrase: LOVE_PHRASES[hit.phraseIndex],
          partLabel: hit.partLabel,
        });
      } else {
        onHoverPhrase(null);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);

    // If lifting 1 finger from a 2-finger pinch, transition smoothly back to 1-finger pan
    if (activePointersRef.current.size === 1) {
      const [remaining] = Array.from(activePointersRef.current.values());
      gestureRef.current.mode = 'pan';
      gestureRef.current.moved = true;
      gestureRef.current.startX = remaining.x;
      gestureRef.current.startY = remaining.y;
      gestureRef.current.startPanX = cameraRef.current.panX;
      gestureRef.current.startPanY = cameraRef.current.panY;
      return;
    }

    const wasMoved = gestureRef.current.moved;
    gestureRef.current.mode = 'none';

    if (!wasMoved) {
      const now = performance.now();
      const g = gestureRef.current;
      const isTouch = e.pointerType !== 'mouse';

      // Touch double-tap detection (< 290ms & within 30px)
      if (
        isTouch &&
        now - g.lastTapTime < 290 &&
        Math.hypot(e.clientX - g.lastTapX, e.clientY - g.lastTapY) < 30
      ) {
        g.lastTapTime = 0;
        triggerZoomAtPoint(e.clientX, e.clientY);
        return;
      }

      g.lastTapTime = now;
      g.lastTapX = e.clientX;
      g.lastTapY = e.clientY;

      const hit = hitTestAtClient(e.clientX, e.clientY, isTouch);
      if (hit) {
        onSelectLanguage(LOVE_PHRASES[hit.phraseIndex]);
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 0) {
      gestureRef.current.mode = 'none';
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    triggerZoomAtPoint(e.clientX, e.clientY);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={() => {
        if (activePointersRef.current.size === 0) onHoverPhrase(null);
      }}
      onDoubleClick={handleDoubleClick}
      aria-label="Interactive zoomable lily flower made of 29,000+ 'I love you' phrases in 62 languages"
      className="relative z-10 h-full w-full cursor-grab touch-none active:cursor-grabbing"
    />
  );
});
