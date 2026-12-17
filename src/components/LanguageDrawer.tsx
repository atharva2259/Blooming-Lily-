import React, { useMemo, useState } from 'react';
import { Crosshair, Search, X } from 'lucide-react';
import { LOVE_PHRASES, LovePhrase } from '../data/languages';

interface LanguageDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeLanguageId: string | null;
  onSelectLanguage: (phrase: LovePhrase | null) => void;
  onFocusLanguage: (phrase: LovePhrase) => void;
}

const REGION_GROUPS = [
  { id: 'all', label: 'All' },
  { id: 'asia', label: 'Asia' },
  { id: 'europe', label: 'Europe' },
  { id: 'middle-east', label: 'Middle East' },
  { id: 'africa', label: 'Africa' },
  { id: 'other', label: 'Oceania & More' },
] as const;

type RegionFilter = (typeof REGION_GROUPS)[number]['id'];

function matchesRegionGroup(region: string, filter: RegionFilter): boolean {
  if (filter === 'all') return true;
  const r = region.toLowerCase();
  if (filter === 'asia') return r.includes('asia');
  if (filter === 'europe')
    return r.includes('europe') || r.includes('nordic') || r.includes('caucasus');
  if (filter === 'middle-east') return r.includes('middle east') || r.includes('anatolia');
  if (filter === 'africa') return r.includes('africa');
  return (
    r.includes('oceania') ||
    r.includes('global') ||
    r.includes('classical') ||
    r.includes('constructed')
  );
}

export const LanguageDrawer: React.FC<LanguageDrawerProps> = ({
  isOpen,
  onClose,
  activeLanguageId,
  onSelectLanguage,
  onFocusLanguage,
}) => {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LOVE_PHRASES.filter((item) => {
      if (!matchesRegionGroup(item.region, regionFilter)) return false;
      if (!q) return true;
      return (
        item.language.toLowerCase().includes(q) ||
        item.phrase.toLowerCase().includes(q) ||
        (item.romanization && item.romanization.toLowerCase().includes(q)) ||
        item.region.toLowerCase().includes(q)
      );
    });
  }, [query, regionFilter]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop scrim for tap-outside-to-close on mobile and desktop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/55 backdrop-blur-xs"
      />

      {/* Bottom sheet on mobile (< sm), sleek right drawer on desktop (sm+) */}
      <aside
        aria-label="Language Explorer"
        className="fixed inset-x-0 bottom-0 top-14 z-40 flex flex-col rounded-t-3xl border-t border-pink-200/12 bg-[#0d0917]/95 backdrop-blur-xl shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:top-0 sm:w-full sm:max-w-md sm:rounded-none sm:border-l sm:border-t-0"
      >
        {/* Mobile grab handle affordance */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-pink-200/25" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-pink-200/10 px-5 py-3.5 sm:px-6 sm:py-5">
          <div>
            <h2 className="font-display text-xl font-medium tracking-tight text-[#FFF5F7] sm:text-2xl">
              Sixty-Two Languages
            </h2>
            <p className="mt-0.5 text-xs text-pink-100/55">
              Tap a language to highlight, or tap the crosshair to zoom in
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close language explorer"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-pink-100/75 transition-colors hover:bg-pink-200/10 hover:text-[#FFF5F7] focus-visible:outline-2 focus-visible:outline-pink-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Region Filter */}
        <div className="space-y-3 border-b border-pink-200/10 px-5 py-3.5 sm:px-6 sm:py-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pink-200/45" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search language, script, or region..."
              className="min-h-[44px] w-full rounded-xl border border-pink-200/12 bg-white/[0.04] py-2 pl-9 pr-3 text-sm text-[#FFF5F7] placeholder:text-pink-100/35 focus:border-pink-400/50 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {REGION_GROUPS.map((group) => {
              const active = regionFilter === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setRegionFilter(group.id)}
                  className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-pink-400/20 text-pink-100'
                      : 'text-pink-100/60 hover:bg-white/[0.05] hover:text-pink-100'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </div>

          {activeLanguageId && (
            <div className="flex items-center justify-between pt-0.5 text-xs text-pink-200/75">
              <span>Highlighting selected language</span>
              <button
                type="button"
                onClick={() => onSelectLanguage(null)}
                className="min-h-[36px] px-2 font-medium text-pink-300 underline decoration-pink-400/40 underline-offset-4 hover:text-white"
              >
                Clear highlight
              </button>
            </div>
          )}
        </div>

        {/* Phrase List */}
        <div className="drawer-scroll flex-1 divide-y divide-pink-200/[0.07] overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-pink-100/50">
              No matching languages found.
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = activeLanguageId === item.id;
              return (
                <div
                  key={item.id}
                  className={`group flex min-h-[54px] items-center justify-between gap-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'bg-pink-400/[0.09] -mx-3 px-3 rounded-xl'
                      : 'hover:bg-white/[0.025] -mx-3 px-3 rounded-xl'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectLanguage(isSelected ? null : item)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 text-xs text-pink-100/60">
                        <span className="font-medium text-pink-100/95">{item.language}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.region}</span>
                      </div>
                      {item.romanization && (
                        <div className="mt-0.5 truncate text-xs italic text-pink-200/45">
                          {item.romanization}
                        </div>
                      )}
                    </div>
                    <div
                      dir={item.rtl ? 'rtl' : 'ltr'}
                      className={`font-calligram shrink-0 text-base transition-colors ${
                        isSelected
                          ? 'font-semibold text-amber-300'
                          : 'text-[#FFF5F7]/90 group-hover:text-pink-200'
                      }`}
                    >
                      {item.phrase}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectLanguage(item);
                      onFocusLanguage(item);
                    }}
                    title={`Zoom in to ${item.language}`}
                    aria-label={`Zoom in to ${item.language}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-pink-200/60 transition-colors hover:bg-pink-400/20 hover:text-pink-100 active:bg-pink-400/30 focus-visible:outline-2 focus-visible:outline-pink-400"
                  >
                    <Crosshair className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
};
