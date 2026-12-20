import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  type AirApiStationSummary,
  getAqiTier,
  safeParseJson,
} from '../data/airQuality';
import { getUlaanbaatarHourBucket } from '../utils/time';

export interface StationInsightData {
  key: string;
  text: string;
  level: string;
  station: string;
  stationUid: string;
  aqi: number;
  avgAqi: number;
  mask: string;
  warn: string;
  cached: boolean;
  createdAt: string;
}

interface AiInsightCardProps {
  stationUid: string | null;
  selectedAreaName?: string;
  waqiStations: AirApiStationSummary[];
  isGpsActive?: boolean;
  gpsDistanceKm?: number | null;
  isLocatingGps: boolean;
  gpsError: string | null;
  onLocateMe: () => void;
  onSelectWaqiStation?: (uid: string) => void;
  compact?: boolean;
}

const sessionInsightCache = new Map<string, StationInsightData>();
const inFlightInsightRequests = new Map<string, Promise<StationInsightData>>();

async function fetchInsightShared(
  uid: string,
  cacheKey: string,
  skipMemoryCache: boolean
): Promise<StationInsightData> {
  if (!skipMemoryCache) {
    const cached = sessionInsightCache.get(cacheKey);
    if (cached) return cached;
  }

  const existing = !skipMemoryCache ? inFlightInsightRequests.get(cacheKey) : undefined;
  if (existing) return existing;

  const promise = (async () => {
    const res = await fetch(`/api/insight?station=${encodeURIComponent(uid)}`);
    const parsed = await safeParseJson<StationInsightData & { error?: string }>(res);
    if (!res.ok || !parsed.ok || !parsed.data || !parsed.data.text) {
      throw new Error(
        parsed.data?.error ||
          'Тухайн станцын AI зөвлөгөөг татаж чадсангүй. Дахин оролдоно уу.'
      );
    }
    sessionInsightCache.set(cacheKey, parsed.data);
    return parsed.data;
  })();

  inFlightInsightRequests.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    if (inFlightInsightRequests.get(cacheKey) === promise) {
      inFlightInsightRequests.delete(cacheKey);
    }
  }
}

export function AiInsightCard({
  stationUid,
  selectedAreaName,
  waqiStations,
  isGpsActive = false,
  gpsDistanceKm = null,
  isLocatingGps,
  gpsError,
  onLocateMe,
  onSelectWaqiStation,
  compact = false,
}: AiInsightCardProps) {
  const [insight, setInsight] = useState<StationInsightData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const activeUidRef = useRef<string | null>(stationUid);
  activeUidRef.current = stationUid;

  const matchedWaqiAqi = stationUid
    ? waqiStations.find((w) => String(w.uid) === stationUid)?.aqi ?? ''
    : '';

  const buildCacheKey = useCallback(
    (uid: string) => `${uid}:${getUlaanbaatarHourBucket()}:${matchedWaqiAqi}`,
    [matchedWaqiAqi]
  );

  const loadInsight = useCallback(
    async (uid: string, skipMemoryCache = false) => {
      const cacheKey = buildCacheKey(uid);
      if (!skipMemoryCache && sessionInsightCache.has(cacheKey)) {
        setInsight(sessionInsightCache.get(cacheKey) ?? null);
        setError(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const data = await fetchInsightShared(uid, cacheKey, skipMemoryCache);
        if (!mountedRef.current || activeUidRef.current !== uid) return;
        setInsight(data);
        setError(null);
      } catch (err: unknown) {
        if (!mountedRef.current || activeUidRef.current !== uid) return;
        setInsight(null);
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Сүлжээний алдаа гарлаа. Дахин оролдоно уу.'
        );
      } finally {
        if (mountedRef.current && activeUidRef.current === uid) {
          setIsLoading(false);
        }
      }
    },
    [buildCacheKey]
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!stationUid) {
      setInsight(null);
      setError(null);
      setIsLoading(false);
      return;
    }
    void loadInsight(stationUid, false);
  }, [stationUid, loadInsight]);

  const handleManualRetry = () => {
    if (!stationUid) return;
    sessionInsightCache.delete(buildCacheKey(stationUid));
    void loadInsight(stationUid, true);
  };

  const activeTier = insight ? getAqiTier(insight.aqi) : null;
  const avgDiff = insight ? insight.aqi - insight.avgAqi : 0;

  return (
    <section
      aria-label="AI зөвлөгөө"
      className={`rounded-2xl bg-surface-container-low/95 border border-electric-cyan/45 neon-glow-cyan flex flex-col gap-3 ${
        compact ? 'p-3.5' : 'p-4 md:p-5'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/45">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-electric-cyan/15 border border-electric-cyan/40 flex items-center justify-center shrink-0 text-electric-cyan-text">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm md:text-base font-bold text-on-surface flex items-center gap-1.5">
              <span>AI зөвлөгөө</span>
              {isGpsActive && (
                <span className="text-[10px] font-semibold text-vivid-lime-text">
                  · GPS{gpsDistanceKm !== null ? ` (${gpsDistanceKm} км)` : ''}
                </span>
              )}
            </h2>
            <p className="text-[11px] text-on-surface-variant truncate">
              {insight
                ? `${insight.station}`
                : selectedAreaName
                  ? `${selectedAreaName} орчмын станц`
                  : 'Станц бүрээр тооцоолсон зөвлөгөө'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isLocatingGps}
            onClick={onLocateMe}
            title="GPS-ээр хамгийн ойр станцыг олно (таны байршлыг хадгалахгүй)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 ${
              isGpsActive
                ? 'bg-vivid-lime/15 border-vivid-lime/50 text-vivid-lime-text'
                : 'bg-electric-cyan/15 border-electric-cyan/45 text-electric-cyan-text hover:bg-electric-cyan/25'
            }`}
          >
            {isLocatingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isLocatingGps ? 'Хайж байна...' : 'Миний байршил'}</span>
          </button>

          {stationUid && (
            <button
              type="button"
              aria-label="AI зөвлөгөө дахин шалгах"
              disabled={isLoading}
              onClick={handleManualRetry}
              className="w-8 h-8 rounded-xl bg-surface-container border border-outline-variant/60 flex items-center justify-center text-on-surface-variant hover:text-electric-cyan-text hover:border-electric-cyan/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {/* GPS status notice */}
      {gpsError && (
        <div className="flex items-start gap-2 rounded-xl bg-aqi-unhealthy/10 border border-hot-coral/35 px-3 py-2 text-xs text-neon-magenta-text">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{gpsError}</span>
        </div>
      )}

      {/* Optional WAQI station selector when multiple live cache/latest stations exist */}
      {!compact && waqiStations.length > 1 && onSelectWaqiStation && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          <span className="text-[11px] font-medium text-on-surface-variant shrink-0 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-electric-cyan-text" aria-hidden="true" />
            Станц:
          </span>
          {waqiStations.slice(0, 8).map((st) => {
            const uidStr = String(st.uid);
            const active = uidStr === stationUid;
            return (
              <button
                key={uidStr}
                type="button"
                onClick={() => onSelectWaqiStation(uidStr)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                    : 'bg-surface-container border-outline-variant/60 text-on-surface-variant hover:text-on-surface hover:border-electric-cyan/45'
                }`}
              >
                {st.name.split(',')[0]} · {st.aqi}
              </button>
            );
          })}
        </div>
      )}

      {/* Body Content */}
      {!stationUid ? (
        <div className="rounded-xl bg-surface-container border border-outline-variant/50 p-3.5 text-xs text-on-surface-variant leading-relaxed">
          <p className="font-semibold text-on-surface">
            Станцын бодит кэш өгөгдөл хүлээгдэж байна
          </p>
          <p className="mt-1">
            «Миний байршил» товч эсвэл газрын зураг дээрх станц дээр дарж тухайн байршлын AI
            зөвлөгөөг харна уу.
          </p>
        </div>
      ) : isLoading ? (
        <div className="flex flex-col gap-2 py-1" role="status" aria-live="polite">
          <div className="h-3.5 w-3/4 rounded bg-surface-container-highest animate-pulse" />
          <div className="h-3.5 w-full rounded bg-surface-container-highest animate-pulse" />
          <div className="h-3.5 w-5/6 rounded bg-surface-container-highest animate-pulse" />
        </div>
      ) : error ? (
        <div className="rounded-xl bg-aqi-unhealthy/10 border border-hot-coral/40 p-3 flex items-start justify-between gap-3 text-xs text-neon-magenta-text">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{error}</p>
          </div>
          <button
            type="button"
            onClick={handleManualRetry}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-hot-coral/45 font-bold hover:opacity-90 cursor-pointer"
          >
            Дахин
          </button>
        </div>
      ) : insight ? (
        <div className="flex flex-col gap-3">
          {/* Station AQI vs City Average Meta Row */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-0.5 rounded-lg border font-bold tabular-nums ${
                activeTier?.badgeClass ?? ''
              }`}
            >
              AQI {insight.aqi} · {insight.level}
            </span>
            <span className="text-on-surface-variant tabular-nums">
              Хотын дундаж: <strong className="text-on-surface">{insight.avgAqi}</strong>
              {avgDiff >= 5
                ? ` (+${avgDiff})`
                : avgDiff <= -5
                  ? ` (${avgDiff})`
                  : ' (ойролцоо)'}
            </span>
          </div>

          {/* 3-Sentence AI Advice Text */}
          <p className="text-sm leading-relaxed text-on-surface">{insight.text}</p>

          {/* Code-Computed Protection Rule Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-outline-variant/40 text-xs">
            <div className="rounded-xl bg-surface-container border border-outline-variant/55 px-3 py-2 flex items-start gap-2">
              <ShieldCheck
                className="w-4 h-4 text-electric-cyan-text shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Маск
                </p>
                <p className="font-bold text-on-surface leading-snug">{insight.mask}</p>
              </div>
            </div>
            <div className="rounded-xl bg-surface-container border border-outline-variant/55 px-3 py-2 flex items-start gap-2">
              <AlertCircle
                className="w-4 h-4 text-glowing-amber-text shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Анхаарах бүлэг
                </p>
                <p className="font-bold text-on-surface leading-snug">{insight.warn}</p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
