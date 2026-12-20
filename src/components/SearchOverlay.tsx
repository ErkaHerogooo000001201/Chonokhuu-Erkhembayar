import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, ShieldAlert, Sparkles, Star, Users, X } from 'lucide-react';
import {
  MedicalConditionId,
  Station,
  evaluateForMedicalProfile,
  getAqiTier,
  predictUnrecordedPlace,
  scoreStationMatch,
} from '../data/airQuality';

interface SearchOverlayProps {
  isOpen: boolean;
  stations: Station[];
  selectedStation: Station;
  medicalConditions: MedicalConditionId[];
  initialQuery?: string;
  onSelectStation: (station: Station) => void;
  onClose: () => void;
}

type SearchCategory = 'all' | 'duureg' | 'crowded' | 'area' | 'clean';

export function SearchOverlay({
  isOpen,
  stations,
  selectedStation,
  medicalConditions,
  initialQuery = '',
  onSelectStation,
  onClose,
}: SearchOverlayProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<SearchCategory>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setQuery(initialQuery);
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, [isOpen, initialQuery]);

  const rankedMatches = useMemo(() => {
    const q = query.trim();
    const pool = stations.filter((place) => {
      if (category === 'duureg' && place.category !== 'duureg') return false;
      if (category === 'crowded' && place.category !== 'crowded') return false;
      if (category === 'area' && place.category !== 'area') return false;
      if (category === 'clean' && place.aqi > 75) return false;
      return true;
    });

    if (!q) {
      return pool.map((s) => ({ station: s, score: 1 }));
    }

    return pool
      .map((s) => ({ station: s, score: scoreStationMatch(s, q) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.station.aqi - b.station.aqi);
  }, [stations, query, category]);

  // ONLY predict when ZERO recorded stations match the query!
  const predictedPlace = useMemo(() => {
    const q = query.trim();
    if (q.length < 2 || rankedMatches.length > 0) return null;
    return predictUnrecordedPlace(q, stations);
  }, [query, rankedMatches.length, stations]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const firstMatch = rankedMatches[0];
    if (firstMatch) {
      onSelectStation(firstMatch.station);
      onClose();
    } else if (predictedPlace) {
      onSelectStation(predictedPlace);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-surface neon-canvas-bg flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Бүх дүүрэг болон газруудын хайлт"
    >
      {/* Full-Screen Top Search Header */}
      <header className="sticky top-0 z-10 bg-surface-container-low/90 backdrop-blur-md border-b border-outline-variant/50 px-4 md:px-6 py-3">
        <div className="max-w-[1040px] mx-auto flex flex-col gap-3">
          <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Буцах"
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-surface-container-lowest border border-outline-variant flex items-center justify-center text-on-surface hover:border-electric-cyan cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="relative flex-1 flex items-center">
              <Search
                className="w-4 h-4 text-electric-cyan-text absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Дүүрэг, газар хайх (songinohairhan duureg, zaisan, talbai, sapporo...)"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm md:text-base text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Хайлт цэвэрлэх"
                  onClick={() => setQuery('')}
                  className="absolute right-3 p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>

          {/* Category Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            {(
              [
                { id: 'all', label: `Бүгд (${stations.length})` },
                { id: 'duureg', label: '9 Дүүрэг' },
                { id: 'crowded', label: 'Олон хүнтэй газрууд' },
                { id: 'area', label: 'Ойр орчмын бүс' },
                { id: 'clean', label: 'Цэвэр агаар' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  category === tab.id
                    ? 'bg-electric-cyan text-[#0f172a] neon-glow-cyan'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Full-Screen Results Area */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5">
        <div className="max-w-[1040px] mx-auto flex flex-col gap-4">
          {/* Unrecorded Place Prediction ONLY when 0 exact/recorded matches exist */}
          {predictedPlace && (
            <button
              type="button"
              onClick={() => {
                onSelectStation(predictedPlace);
                onClose();
              }}
              className="w-full text-left bg-electric-cyan/12 hover:bg-electric-cyan/18 border border-electric-cyan/50 neon-glow-cyan rounded-2xl p-4 flex items-center justify-between gap-4 cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-electric-cyan-text flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Бүртгэлгүй газар · Ойролцоох станцууд дээр суурилсан таамаг
                </p>
                <h2 className="text-lg font-bold text-on-surface mt-1">{predictedPlace.name}</h2>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Ашигласан станц:{' '}
                  {predictedPlace.predictedSources
                    ?.map((s) => `${s.name} (AQI ${s.aqi}, ${s.weightPct}%)`)
                    .join(' · ')}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className="inline-block px-3 py-1.5 rounded-xl bg-surface-container-lowest border border-electric-cyan/45 text-base font-bold text-electric-cyan-text tabular-nums">
                  ~{predictedPlace.aqi} AQI
                </span>
              </div>
            </button>
          )}

          {/* Recorded Matches Grid */}
          {rankedMatches.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {rankedMatches.map(({ station }) => {
                const tier = getAqiTier(station.aqi);
                const assessment = evaluateForMedicalProfile(station, medicalConditions);
                const isSelected = station.id === selectedStation.id;

                return (
                  <button
                    key={station.id}
                    type="button"
                    onClick={() => {
                      onSelectStation(station);
                      onClose();
                    }}
                    className={`text-left p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? `bg-electric-cyan/10 border-electric-cyan neon-glow-cyan`
                        : `bg-surface-container-low border-outline-variant/65 hover:border-electric-cyan/45`
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: tier.dotColorHex,
                              boxShadow: `0 0 6px ${tier.dotColorHex}`,
                            }}
                          />
                          <span className="text-[11px] font-medium text-on-surface-variant">
                            {station.category === 'duureg'
                              ? 'Дүүрэг'
                              : station.category === 'crowded'
                              ? 'Олон хүнтэй газар'
                              : 'Бүс нутаг'}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-on-surface truncate mt-0.5">
                          {station.name}
                        </h3>
                        <p className="text-xs text-on-surface-variant truncate">
                          {station.fullDistrict}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-xl border text-sm font-bold tabular-nums ${tier.badgeClass}`}
                      >
                        {station.aqi}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-outline-variant/45">
                      <span
                        className={`px-2 py-0.5 rounded-lg border font-semibold ${assessment.verdictBadgeClass}`}
                      >
                        {assessment.verdictLabel}
                      </span>
                      <span className="text-on-surface-variant flex items-center gap-2 tabular-nums">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          {station.crowdLevel}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Star className="w-3.5 h-3.5 text-glowing-amber" aria-hidden="true" />
                          {station.crowdScore}
                        </span>
                      </span>
                    </div>

                    {assessment.alertLevel !== 'low' && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neon-magenta-text">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{assessment.actionHeadline}</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
