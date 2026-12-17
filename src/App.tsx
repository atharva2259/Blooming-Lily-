import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Crosshair,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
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
  if (p < 0.3) return { id: 'bud', label: 'Baby Bud' };
  if (p < 0.72) return { id: 'unfurling', label: 'Unfurling' };
  return { id: 'bloom', label: 'Full Bloom' };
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

      {/* Compact Responsive Top Bar */}
      <header className="pointer-events-none relative z-20 flex items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-8 sm:py-4 md:px-10 md:py-5">
        <div className="pointer-events-auto min-w-0 flex-1">
          <h1 className="font-display truncate text-lg font-medium tracking-tight text-[#FFF5F7] sm:text-2xl md:text-3xl">
            Lily of Sixty-Two Tongues
          </h1>
          <div className="mt-0.5 flex items-center gap-x-1.5 text-[11px] text-pink-100/55 sm:gap-x-2 sm:text-xs">
            <span className="tabular-nums whitespace-nowrap">
              {denseNodes.length.toLocaleString()} phrases
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{LOVE_PHRASES.length} languages</span>
            <span aria-hidden="true">·</span>
            <span className="truncate text-pink-200/85">{stage.label}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReplay}
            aria-label="Replay bloom animation"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-pink-200/12 bg-white/[0.04] px-3 text-xs font-medium text-pink-100/85 transition-colors hover:border-pink-200/25 hover:bg-white/[0.08] hover:text-white active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <RotateCcw className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Replay</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={`Open ${LOVE_PHRASES.length} languages list`}
            className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-pink-300/25 bg-pink-400/12 px-3.5 text-xs font-medium text-pink-100 transition-colors hover:border-pink-300/45 hover:bg-pink-400/20 hover:text-white active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <BookOpen className="h-4 w-4 text-pink-300 sm:h-3.5 sm:w-3.5" />
            <span className="sm:hidden">{LOVE_PHRASES.length}</span>
            <span className="hidden sm:inline">Languages ({LOVE_PHRASES.length})</span>
          </button>
        </div>
      </header>

      {/* Main Zoomable & Pinchable Generative Calligram Stage */}
      <main className="relative z-10 flex flex-1 items-center justify-center overflow-hidden pb-24 sm:pb-20">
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

        {/* Thumb-Reachable Floating Zoom HUD */}
        <div
          aria-label="Zoom controls"
          className="fixed bottom-32 right-3 z-20 flex flex-col items-center gap-0.5 rounded-2xl border border-pink-200/14 bg-[#110c1e]/86 p-1 backdrop-blur-xl shadow-xl sm:bottom-auto sm:right-8 sm:top-24 sm:rounded-xl sm:p-1.5"
        >
          <button
            type="button"
            onClick={() => handleZoomBy(1.65)}
            aria-label="Zoom in"
            title="Zoom in (+)"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-pink-100/85 transition-colors hover:bg-pink-400/20 hover:text-white active:bg-pink-400/30 focus-visible:outline-2 focus-visible:outline-pink-400 sm:h-8 sm:w-8 sm:rounded-lg"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="px-1 py-0.5 font-mono text-[11px] tabular-nums text-pink-200/80">
            {uiZoom >= 10 ? uiZoom.toFixed(0) : uiZoom.toFixed(1)}×
          </div>

          <button
            type="button"
            onClick={() => handleZoomBy(1 / 1.65)}
            aria-label="Zoom out"
            title="Zoom out (-)"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-pink-100/85 transition-colors hover:bg-pink-400/20 hover:text-white active:bg-pink-400/30 focus-visible:outline-2 focus-visible:outline-pink-400 sm:h-8 sm:w-8 sm:rounded-lg"
          >
            <ZoomOut className="h-4 w-4" />
          </button>

          {uiZoom > 1.15 && (
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset zoom to full flower"
              title="Reset view (0)"
              className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl border-t border-pink-200/12 text-pink-200/80 transition-colors hover:bg-pink-400/20 hover:text-white active:bg-pink-400/30 focus-visible:outline-2 focus-visible:outline-pink-400 sm:h-8 sm:w-8 sm:rounded-lg"
            >
              <Maximize2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
        </div>

        {/* Poetic Phrase Inspector Caption (clears mobile dock & right Zoom HUD) */}
        {inspectedPhrase && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto fixed bottom-32 left-3 right-16 z-20 rounded-2xl border border-pink-200/15 bg-[#120d20]/88 px-3.5 py-2.5 backdrop-blur-md shadow-xl sm:bottom-24 sm:left-10 sm:right-auto sm:max-w-sm sm:rounded-xl sm:px-4 sm:py-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div
                dir={inspectedPhrase.rtl ? 'rtl' : 'ltr'}
                className="font-calligram text-xl font-medium leading-snug text-[#FFF5F7] sm:text-2xl"
              >
                {inspectedPhrase.phrase}
              </div>
              {selectedLanguage && !hoveredInfo && (
                <button
                  type="button"
                  onClick={() => setSelectedLanguage(null)}
                  aria-label="Dismiss selected language"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-pink-200/60 hover:bg-white/[0.08] hover:text-white sm:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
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
              <div className="mt-2 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleFocusLanguage(selectedLanguage)}
                  className="flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-amber-300/95 hover:text-amber-200"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>Zoom to phrase</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLanguage(null)}
                  className="hidden min-h-[36px] text-xs font-medium text-pink-300/90 underline decoration-pink-400/40 underline-offset-4 hover:text-white sm:inline-flex sm:items-center"
                >
                  Clear highlight
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Thumb-Zone Bloom Growth Control Dock */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4">
        <div className="hidden text-[11px] text-pink-100/45 sm:block">
          Scroll or double-click to zoom in up to 36× · Drag to pan across phrases
        </div>
        {uiZoom < 1.15 && (
          <div className="text-[11px] text-pink-100/50 sm:hidden">
            Pinch or double-tap to zoom · Tap any phrase
          </div>
        )}

        <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2 rounded-2xl border border-pink-200/12 bg-[#110c1e]/88 px-3 py-2 backdrop-blur-xl shadow-2xl sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-2.5">
          {/* Top Row on Mobile: Play/Pause + Growth Scrubber */}
          <div className="flex w-full items-center gap-2.5 sm:order-3 sm:w-auto sm:flex-1">
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause bloom animation' : 'Play bloom animation'}
              className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-pink-400/20 px-3.5 text-xs font-medium text-pink-50 transition-colors hover:bg-pink-400/30 active:bg-pink-400/40 focus-visible:outline-2 focus-visible:outline-pink-400 sm:hidden"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : uiProgress >= 0.995 ? 'Again' : 'Grow'}</span>
            </button>

            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(uiProgress * 1000)}
              onChange={(e) => handleScrub(Number(e.target.value) / 1000)}
              aria-label="Bloom growth timeline"
              className="bloom-slider min-w-0 flex-1 py-2"
            />
            <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-pink-100/75">
              {Math.round(uiProgress * 100)}%
            </span>
          </div>

          {/* Desktop Play/Pause Button */}
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause bloom animation' : 'Play bloom animation'}
            className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-pink-400/20 px-3 text-xs font-medium text-pink-50 transition-colors hover:bg-pink-400/30 focus-visible:outline-2 focus-visible:outline-pink-400 sm:order-1 sm:flex"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : uiProgress >= 0.995 ? 'Bloom Again' : 'Grow'}</span>
          </button>

          {/* Stage Selector Buttons (full-width evenly spaced on mobile thumb zone) */}
          <div
            role="group"
            aria-label="Growth stages"
            className="grid w-full grid-cols-3 gap-1 rounded-xl bg-white/[0.04] p-1 sm:order-2 sm:flex sm:w-auto sm:rounded-lg"
          >
            {STAGE_TARGETS.map((item) => {
              const isActive = stage.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleJumpToStage(item.target)}
                  className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors sm:min-h-0 sm:rounded-md ${
                    isActive
                      ? 'bg-pink-300/22 text-[#FFF5F7]'
                      : 'text-pink-100/55 hover:text-pink-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </footer>

      {/* Responsive Language Explorer (Bottom Sheet on Mobile, Drawer on Desktop) */}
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
