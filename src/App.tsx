import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Crosshair,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AmbientParticles } from './components/AmbientParticles';
import {
  CameraState,
  DenseCalligramCanvas,
  HoveredPhraseInfo,
} from './components/DenseCalligramCanvas';
import { LanguageDrawer } from './components/LanguageDrawer';
import { LOVE_PHRASES, LovePhrase } from './data/languages';
import { buildDenseLilyNodes } from './geometry/denseLilyEngine';

type BloomStage = 'bud' | 'unfurling' | 'bloom';

function getStageForProgress(p: number): { id: BloomStage; label: string } {
  if (p < 0.3) return { id: 'bud', label: 'Stage 1 · Baby Bud' };
  if (p < 0.72) return { id: 'unfurling', label: 'Stage 2 · Unfurling' };
  return { id: 'bloom', label: 'Stage 3 · Full Bloom' };
}

const STAGE_TARGETS: { id: BloomStage; label: string; target: number }[] = [
  { id: 'bud', label: 'Bud', target: 0.22 },
  { id: 'unfurling', label: 'Unfurling', target: 0.56 },
  { id: 'bloom', label: 'Full Bloom', target: 1.0 },
];

export default function App() {
  const denseNodes = useMemo(() => buildDenseLilyNodes(), []);

  const [uiProgress, setUiProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<HoveredPhraseInfo | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<LovePhrase | null>(null);
  const [uiZoom, setUiZoom] = useState(1);
  const [focusRequest, setFocusRequest] = useState<{ languageId: string; nonce: number } | null>(
    null
  );

  const progressRef = useRef(0);
  const targetRef = useRef<number | null>(null);
  const isPlayingRef = useRef(true);
  isPlayingRef.current = isPlaying;

  const cameraRef = useRef<CameraState>({ zoom: 1, panX: 0, panY: 0 });
  const targetCameraRef = useRef<CameraState | null>(null);

  // Smooth animation clock for bloom progression and stage jumping
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      progressRef.current = 1;
      setUiProgress(1);
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;
    const FULL_BLOOM_DURATION_SEC = 13.5;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      let changed = false;

      if (targetRef.current !== null) {
        const diff = targetRef.current - progressRef.current;
        if (Math.abs(diff) < 0.002) {
          progressRef.current = targetRef.current;
          targetRef.current = null;
        } else {
          progressRef.current += diff * Math.min(1, dt * 4.5);
        }
        changed = true;
      } else if (isPlayingRef.current && progressRef.current < 1) {
        progressRef.current = Math.min(1, progressRef.current + dt / FULL_BLOOM_DURATION_SEC);
        if (progressRef.current >= 1) {
          setIsPlaying(false);
        }
        changed = true;
      }

      if (changed && now - lastUiSync > 40) {
        lastUiSync = now;
        setUiProgress(progressRef.current);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleTogglePlay = useCallback(() => {
    targetRef.current = null;
    if (progressRef.current >= 0.995) {
      progressRef.current = 0;
      setUiProgress(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((prev) => !prev);
    }
  }, []);

  const handleReplay = useCallback(() => {
    targetRef.current = null;
    progressRef.current = 0;
    setUiProgress(0);
    setIsPlaying(true);
  }, []);

  const handleJumpToStage = useCallback((target: number) => {
    setIsPlaying(false);
    targetRef.current = target;
  }, []);

  const handleScrub = useCallback((value: number) => {
    targetRef.current = null;
    setIsPlaying(false);
    progressRef.current = value;
    setUiProgress(value);
  }, []);

  const handleSelectPhrase = useCallback((phrase: LovePhrase) => {
    setSelectedLanguage((prev) => (prev?.id === phrase.id ? null : phrase));
  }, []);

  const handleZoomBy = useCallback((factor: number) => {
    const base = targetCameraRef.current ?? cameraRef.current;
    const nextZoom = Math.max(0.85, Math.min(36, base.zoom * factor));
    targetCameraRef.current = {
      zoom: nextZoom,
      panX: nextZoom <= 1.05 ? 0 : base.panX,
      panY: nextZoom <= 1.05 ? 0 : base.panY,
    };
  }, []);

  const handleResetView = useCallback(() => {
    targetCameraRef.current = { zoom: 1, panX: 0, panY: 0 };
  }, []);

  const handleFocusLanguage = useCallback((phrase: LovePhrase) => {
    // Ensure bloom is at least partially open so petals are expanded cleanly
    if (progressRef.current < 0.72) {
      targetRef.current = 1.0;
      setIsPlaying(false);
    }
    setFocusRequest({ languageId: phrase.id, nonce: Date.now() });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === '=' || e.key === '+') {
        handleZoomBy(1.55);
      } else if (e.key === '-' || e.key === '_') {
        handleZoomBy(1 / 1.55);
      } else if (e.key === '0') {
        handleResetView();
      } else if (e.code === 'Escape') {
        if (drawerOpen) {
          setDrawerOpen(false);
        } else if (selectedLanguage) {
          setSelectedLanguage(null);
        } else if (cameraRef.current.zoom > 1.15) {
          handleResetView();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, selectedLanguage, handleTogglePlay, handleZoomBy, handleResetView]);

  const stage = getStageForProgress(uiProgress);
  const inspectedPhrase = hoveredInfo?.phrase ?? selectedLanguage;
  const inspectedPart =
    hoveredInfo?.partLabel ?? (selectedLanguage ? 'Highlighted across bloom' : null);

  return (
    <div
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden text-[#FFF5F7]"
      style={{
        background:
          'radial-gradient(circle at 50% 44%, #161024 0%, #0d0a18 52%, #090810 100%)',
      }}
    >
      {/* Subtle drifting ambient light motes */}
      <AmbientParticles bloomProgress={uiProgress} />

      {/* Minimal Top Bar */}
      <header className="pointer-events-none relative z-20 flex items-center justify-between gap-6 px-6 py-4 md:px-10 md:py-5">
        <div className="pointer-events-auto min-w-0">
          <h1 className="font-display text-xl font-medium tracking-tight text-[#FFF5F7] sm:text-2xl md:text-3xl">
            Lily of Sixty-Two Tongues
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-pink-100/55">
            <span className="tabular-nums">{denseNodes.length.toLocaleString()} phrases</span>
            <span aria-hidden="true">·</span>
            <span>{LOVE_PHRASES.length} languages</span>
            <span aria-hidden="true">·</span>
            <span className="text-pink-200/80">{stage.label}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleReplay}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-pink-200/12 bg-white/[0.03] px-3 py-2 text-xs font-medium text-pink-100/85 transition-colors hover:border-pink-200/25 hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Replay</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-pink-300/25 bg-pink-400/12 px-3.5 py-2 text-xs font-medium text-pink-100 transition-colors hover:border-pink-300/45 hover:bg-pink-400/20 hover:text-white focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <BookOpen className="h-3.5 w-3.5 text-pink-300" />
            <span>Languages ({LOVE_PHRASES.length})</span>
          </button>
        </div>
      </header>

      {/* Main Zoomable Generative Calligram Stage */}
      <main className="relative z-10 flex flex-1 items-center justify-center overflow-hidden">
        <DenseCalligramCanvas
          nodes={denseNodes}
          progressRef={progressRef}
          cameraRef={cameraRef}
          targetCameraRef={targetCameraRef}
          activeLanguageId={selectedLanguage?.id ?? null}
          hoveredLanguageId={hoveredInfo?.phrase.id ?? null}
          onZoomChange={setUiZoom}
          onHoverPhrase={setHoveredInfo}
          onSelectLanguage={handleSelectPhrase}
          focusRequest={focusRequest}
        />

        {/* Floating Zoom & Pan HUD */}
        <div
          aria-label="Zoom controls"
          className="fixed right-5 top-22 z-20 flex flex-col items-center gap-1 rounded-xl border border-pink-200/12 bg-[#110c1e]/82 p-1.5 backdrop-blur-xl shadow-xl md:right-8 md:top-24"
        >
          <button
            type="button"
            onClick={() => handleZoomBy(1.65)}
            aria-label="Zoom in"
            title="Zoom in (+)"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-pink-100/80 transition-colors hover:bg-pink-400/20 hover:text-white focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="px-1 py-0.5 font-mono text-[11px] tabular-nums text-pink-200/75">
            {uiZoom >= 10 ? uiZoom.toFixed(0) : uiZoom.toFixed(1)}×
          </div>

          <button
            type="button"
            onClick={() => handleZoomBy(1 / 1.65)}
            aria-label="Zoom out"
            title="Zoom out (-)"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-pink-100/80 transition-colors hover:bg-pink-400/20 hover:text-white focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <ZoomOut className="h-4 w-4" />
          </button>

          {uiZoom > 1.15 && (
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset zoom to full flower"
              title="Reset view (0)"
              className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border-t border-pink-200/10 text-pink-200/75 transition-colors hover:bg-pink-400/20 hover:text-white focus-visible:outline-2 focus-visible:outline-pink-400"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Poetic Phrase Inspector Caption (appears on hover or click) */}
        {inspectedPhrase && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto fixed bottom-24 left-5 z-20 max-w-sm rounded-xl border border-pink-200/15 bg-[#120d20]/86 px-4 py-3 backdrop-blur-md shadow-xl sm:bottom-24 sm:left-10"
          >
            <div
              dir={inspectedPhrase.rtl ? 'rtl' : 'ltr'}
              className="font-calligram text-2xl font-medium leading-snug text-[#FFF5F7]"
            >
              {inspectedPhrase.phrase}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-pink-200/75">
              <span className="font-medium text-amber-300/95">{inspectedPhrase.language}</span>
              {inspectedPhrase.romanization && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="italic text-pink-100/65">{inspectedPhrase.romanization}</span>
                </>
              )}
              {inspectedPart && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-pink-100/50">{inspectedPart}</span>
                </>
              )}
            </div>
            {selectedLanguage && !hoveredInfo && (
              <div className="mt-2.5 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleFocusLanguage(selectedLanguage)}
                  className="flex items-center gap-1.5 text-xs font-medium text-amber-300/90 hover:text-amber-200"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>Zoom to phrase</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLanguage(null)}
                  className="text-xs font-medium text-pink-300/90 underline decoration-pink-400/40 underline-offset-4 hover:text-white"
                >
                  Clear highlight
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Bloom Growth Control Dock */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 px-4 pb-4">
        <div className="text-[11px] text-pink-100/45">
          Scroll or double-click to zoom in up to 36× · Drag to pan across phrases
        </div>
        <div className="pointer-events-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-200/12 bg-[#110c1e]/84 px-4 py-2.5 backdrop-blur-xl shadow-2xl sm:flex-nowrap sm:gap-4">
          {/* Play / Pause */}
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause bloom animation' : 'Play bloom animation'}
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-pink-400/20 px-3 text-xs font-medium text-pink-50 transition-colors hover:bg-pink-400/30 focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : uiProgress >= 0.995 ? 'Bloom Again' : 'Grow'}</span>
          </button>

          {/* Stage Selector Buttons */}
          <div
            role="group"
            aria-label="Growth stages"
            className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-1"
          >
            {STAGE_TARGETS.map((item) => {
              const isActive = stage.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleJumpToStage(item.target)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-pink-300/20 text-[#FFF5F7]'
                      : 'text-pink-100/55 hover:text-pink-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Growth Scrubber */}
          <div className="flex min-w-[140px] flex-1 items-center gap-2.5">
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(uiProgress * 1000)}
              onChange={(e) => handleScrub(Number(e.target.value) / 1000)}
              aria-label="Bloom growth timeline"
              className="bloom-slider w-full"
            />
            <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums text-pink-100/70">
              {Math.round(uiProgress * 100)}%
            </span>
          </div>
        </div>
      </footer>

      {/* Language Explorer Drawer */}
      <LanguageDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeLanguageId={selectedLanguage?.id ?? null}
        onSelectLanguage={(phrase) => setSelectedLanguage(phrase)}
        onFocusLanguage={(phrase) => {
          handleFocusLanguage(phrase);
          setDrawerOpen(false);
        }}
      />
    </div>
  );
}
