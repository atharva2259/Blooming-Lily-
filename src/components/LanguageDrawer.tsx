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
  if (filter === 'europe') return r.includes('europe') || r.includes('nordic') || r.includes('caucasus');
  if (filter === 'middle-east') return r.includes('middle east') || r.includes('anatolia');
  if (filter === 'africa') return r.includes('africa');
  return r.includes('oceania') || r.includes('global') || r.includes('classical') || r.includes('constructed');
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
    <aside
      aria-label="Language Explorer"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-pink-200/10 bg-[#0d0917]/92 backdrop-blur-xl shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-pink-200/10 px-6 py-5">
        <div>
          <h2 className="font-display text-2xl font-medium tracking-tight text-[#FFF5F7]">
            Sixty-Two Languages
          </h2>
          <p className="mt-1 text-xs text-pink-100/55">
            Click a language to highlight it, or zoom straight to it on a petal
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close language explorer"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-pink-100/70 transition-colors hover:bg-pink-200/10 hover:text-[#FFF5F7] focus-visible:outline-2 focus-visible:outline-pink-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search & Region Filter */}
      <div className="space-y-3 border-b border-pink-200/10 px-6 py-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pink-200/45" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search language, script, or region..."
            className="w-full rounded-lg border border-pink-200/12 bg-white/[0.04] py-2 pl-9 pr-3 text-sm text-[#FFF5F7] placeholder:text-pink-100/35 focus:border-pink-400/50 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {REGION_GROUPS.map((group) => {
            const active = regionFilter === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setRegionFilter(group.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-pink-400/20 text-pink-100'
                    : 'text-pink-100/55 hover:bg-white/[0.05] hover:text-pink-100'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>

        {activeLanguageId && (
          <div className="flex items-center justify-between pt-1 text-xs text-pink-200/75">
            <span>Highlighting selected language on the bloom</span>
            <button
              type="button"
              onClick={() => onSelectLanguage(null)}
              className="font-medium text-pink-300 underline decoration-pink-400/40 underline-offset-4 hover:text-white"
            >
              Clear highlight
            </button>
          </div>
        )}
      </div>

      {/* Phrase List */}
      <div className="drawer-scroll flex-1 divide-y divide-pink-200/[0.07] overflow-y-auto px-6">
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
                className={`group flex items-center justify-between gap-3 py-3 transition-colors ${
                  isSelected
                    ? 'bg-pink-400/[0.08] -mx-3 px-3 rounded-lg'
                    : 'hover:bg-white/[0.025] -mx-3 px-3 rounded-lg'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLanguage(isSelected ? null : item)}
                  className="flex min-w-0 flex-1 items-center justify-between gap-4 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 text-xs text-pink-100/60">
                      <span className="font-medium text-pink-100/90">{item.language}</span>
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
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-pink-200/45 transition-colors hover:bg-pink-400/20 hover:text-pink-100 focus-visible:outline-2 focus-visible:outline-pink-400"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
