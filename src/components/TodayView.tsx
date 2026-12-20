import { useMemo, useState } from 'react';
import {
  ChevronRight,
  CloudSun,
  ExternalLink,
  Map as MapIcon,
  Maximize2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldPlus,
  Sparkles,
  Wind,
} from 'lucide-react';
import type { AirReadingPoint } from '../contexts/FirebaseContext';
import {
  AQI_SCALE_SEGMENTS,
  type AirApiStationSummary,
  CityAirSummary,
  MedicalConditionId,
  Station,
  TabId,
  WaqiStatus,
  evaluateForMedicalProfile,
  getAqiTier,
  getScaleMarkerPercent,
  getStationPollutants,
  getWindStrengthLabel,
  predictUnrecordedPlace,
  scoreStationMatch,
} from '../data/airQuality';
import { AiInsightCard } from './AiInsightCard';
import { HourlyAqiChart, ReadingsHistoryMiniChart } from './AqiCharts';
import { SponsoredAdCard } from './SponsoredAdCard';

interface TodayViewProps {
  stations: Station[];
  selectedStation: Station;
  medicalConditions: MedicalConditionId[];
  dateKey: string;
  readings24h?: AirReadingPoint[];
  citySummary?: CityAirSummary | null;
  waqiStatus?: WaqiStatus | null;
  waqiError?: string | null;
  activeInsightUid: string | null;
  waqiStations: AirApiStationSummary[];
  isGpsActive: boolean;
  gpsDistanceKm: number | null;
  isLocatingGps: boolean;
  gpsError: string | null;
  onLocateMe: () => void;
  onSelectInsightUid: (uid: string) => void;
  onRefreshDaily: () => void;
  onSelectStation: (station: Station) => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenMedicalModal: () => void;
  onOpenSearch: (initialQuery?: string) => void;
}

type SidebarFilter = 'all' | 'duureg' | 'crowded' | 'area';

const QUICK_DISTRICT_IDS = [
  'sukhbaatar_duureg',
  'bayanzurkh_duureg',
  'khan_uul_duureg',
  'zaisan_hill',
];

export function TodayView({
  stations,
  selectedStation,
  medicalConditions,
  dateKey,
  readings24h = [],
  citySummary = null,
  waqiStatus = null,
  waqiError = null,
  activeInsightUid,
  waqiStations,
  isGpsActive,
  gpsDistanceKm,
  isLocatingGps,
  gpsError,
  onLocateMe,
  onSelectInsightUid,
  onRefreshDaily,
  onSelectStation,
  onNavigateTab,
  onOpenMedicalModal,
  onOpenSearch,
}: TodayViewProps) {
  const [quickSearch, setQuickSearch] = useState('');
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('all');

  const tier = getAqiTier(selectedStation.aqi);
  const assessment = evaluateForMedicalProfile(selectedStation, medicalConditions);
  const markerPercent = getScaleMarkerPercent(selectedStation.aqi);
  const pollutants = useMemo(() => getStationPollutants(selectedStation), [selectedStation]);
  const hasExactWaqiPm25 = Boolean(
    selectedStation.isExactWaqi &&
      typeof selectedStation.waqiIaqi?.pm25 === 'number' &&
      Number.isFinite(selectedStation.waqiIaqi.pm25)
  );
  const domKey = selectedStation.dominentpol?.toLowerCase() || '';
  const domLabels: Record<string, string> = {
    pm25: 'PM2.5',
    pm10: 'PM10',
    no2: 'NO₂',
    so2: 'SO₂',
    co: 'CO',
    o3: 'O₃',
  };
  const rawDomVal =
    domKey && selectedStation.waqiIaqi
      ? selectedStation.waqiIaqi[domKey as keyof typeof selectedStation.waqiIaqi]
      : undefined;
  const hasExactDomVal = Boolean(
    selectedStation.isExactWaqi &&
      !hasExactWaqiPm25 &&
      typeof rawDomVal === 'number' &&
      Number.isFinite(rawDomVal)
  );
  const pm25DisplayLabelMobile = hasExactWaqiPm25
    ? 'Нарийн тоос'
    : hasExactDomVal
    ? `Гол (${domLabels[domKey] ?? domKey.toUpperCase()})`
    : 'Нарийн тоос';
  const pm25DisplayLabelDesktop = hasExactWaqiPm25
    ? 'Нарийн тоос (PM2.5)'
    : hasExactDomVal
    ? `Гол бохирд. (${domLabels[domKey] ?? domKey.toUpperCase()})`
    : 'Нарийн тоос (PM2.5)';
  const pm25DisplayValue: number | string = hasExactWaqiPm25
    ? selectedStation.waqiIaqi!.pm25!
    : selectedStation.isExactWaqi
    ? hasExactDomVal
      ? rawDomVal!
      : '—'
    : selectedStation.pm25;
  const pm25DisplayUnit = hasExactWaqiPm25 || hasExactDomVal
    ? 'AQI'
    : selectedStation.isExactWaqi
    ? ''
    : 'мкг/м³';
  const pm25DisplayTitle = hasExactWaqiPm25
    ? 'WAQI PM2.5 дэд индекс (aqicn.org-той яг ижил)'
    : hasExactDomVal
    ? `Энэ WAQI станц PM2.5 илгээгээгүй · гол бохирдуулагч ${domLabels[domKey] ?? domKey.toUpperCase()}`
    : selectedStation.isExactWaqi
    ? 'Энэ WAQI станц PM2.5 хэмжилт илгээгээгүй байна'
    : '1 куб метр агаар дахь нарийн тоосонцрын жин (микрограмм)';
  const showWaqiTokenBanner = waqiStatus === 'token_missing' || waqiStatus === 'token_invalid';
  const waqiBannerMessage =
    waqiError?.trim() ||
    (waqiStatus === 'token_invalid'
      ? 'WAQI_TOKEN хүчингүй байна. Бодит WAQI үзүүлэлт татахын тулд зөв түлхүүрээ тохируулна уу.'
      : 'WAQI_TOKEN тохируулаагүй тул бодит станцын үзүүлэлт татагдаагүй байна.');

  const quickDistricts = useMemo(
    () =>
      QUICK_DISTRICT_IDS.map((id) => stations.find((s) => s.id === id)).filter(
        (s): s is Station => Boolean(s)
      ),
    [stations]
  );

  const cleanestThree = useMemo(
    () =>
      [...stations]
        .filter((s) => !s.isOuterDistrict)
        .sort((a, b) => a.aqi - b.aqi)
        .slice(0, 3),
    [stations]
  );

  const mobileSearchMatches = useMemo(() => {
    const q = quickSearch.trim();
    if (!q) return [];
    return stations
      .map((s) => ({ station: s, score: scoreStationMatch(s, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.station.aqi - b.station.aqi)
      .map((x) => x.station)
      .slice(0, 8);
  }, [stations, quickSearch]);

  const predictedMobilePlace = useMemo(() => {
    const q = quickSearch.trim();
    if (q.length < 2 || mobileSearchMatches.length > 0) return null;
    return predictUnrecordedPlace(q, stations);
  }, [quickSearch, mobileSearchMatches.length, stations]);

  const desktopList = useMemo(() => {
    const q = quickSearch.trim();
    if (!q) {
      if (sidebarFilter === 'all') return stations;
      return stations.filter((s) => s.category === sidebarFilter);
    }
    return stations
      .map((s) => ({ station: s, score: scoreStationMatch(s, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.station.aqi - b.station.aqi)
      .map((x) => x.station);
  }, [stations, quickSearch, sidebarFilter]);

  const predictedDesktopPlace = useMemo(() => {
    const q = quickSearch.trim();
    if (q.length < 2 || desktopList.length > 0) return null;
    return predictUnrecordedPlace(q, stations);
  }, [quickSearch, desktopList.length, stations]);

  return (
    <>
      {/* MOBILE FIRST SCREEN — White Neon / Neon Dark Card Hierarchy */}
      <div className="md:hidden flex-1 flex flex-col">
        <div className="flex-1 px-4 pt-4 pb-24 flex flex-col gap-4">
          {/* Compact Search Bar + Full-Screen Search Button */}
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1 flex items-center">
              <Search
                className="w-4 h-4 text-electric-cyan-text absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                onKeyDown={(e) => {
                  const firstMatch = mobileSearchMatches[0];
                  if (e.key === 'Enter' && firstMatch) {
                    onSelectStation(firstMatch);
                    setQuickSearch('');
                  }
                }}
                placeholder="Дүүрэг, газар хайх (songinohairhan, zaisan...)"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/75 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
              />
            </div>
            <button
              type="button"
              aria-label="Бүх газрын хайлт нээх"
              onClick={() => onOpenSearch(quickSearch)}
              className="shrink-0 w-10 h-10 rounded-xl bg-surface-container-low border border-outline-variant/75 flex items-center justify-center text-electric-cyan-text hover:border-electric-cyan cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            </button>

            {(mobileSearchMatches.length > 0 || predictedMobilePlace) && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-surface-container-low border border-electric-cyan/50 neon-glow-cyan rounded-xl shadow-xl divide-y divide-outline-variant/45 overflow-hidden">
                {mobileSearchMatches.map((place) => {
                  const res = evaluateForMedicalProfile(place, medicalConditions);
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => {
                        onSelectStation(place);
                        setQuickSearch('');
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-surface-container"
                    >
                      <span className="text-sm font-medium text-on-surface truncate pr-2">
                        {place.name}
                      </span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-md border text-xs font-bold tabular-nums ${res.verdictBadgeClass}`}
                      >
                        {place.aqi} · {res.verdictLabel}
                      </span>
                    </button>
                  );
                })}
                {predictedMobilePlace && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStation(predictedMobilePlace);
                      setQuickSearch('');
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-left bg-electric-cyan/10"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-[11px] font-bold text-electric-cyan-text flex items-center gap-1">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        Ойролцоогоос таамаглах
                      </p>
                      <p className="text-sm font-semibold text-on-surface truncate">
                        {predictedMobilePlace.name}
                      </p>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded-md border border-electric-cyan/45 bg-surface-container-lowest text-xs font-bold tabular-nums text-electric-cyan-text">
                      ~{predictedMobilePlace.aqi}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {showWaqiTokenBanner && (
            <div
              role="alert"
              className="rounded-xl bg-aqi-sensitive/12 border border-aqi-sensitive/45 px-3.5 py-2.5 flex items-center gap-2 text-xs text-on-surface"
            >
              <ShieldAlert className="w-4 h-4 text-aqi-sensitive shrink-0" aria-hidden="true" />
              <span className="leading-snug">{waqiBannerMessage}</span>
            </div>
          )}

          {/* 2x2 Quick District Cards */}
          <section className="grid grid-cols-2 gap-2.5">
            {quickDistricts.map((dist) => {
              const distTier = getAqiTier(dist.aqi);
              const isSelected = dist.id === selectedStation.id;
              return (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => onSelectStation(dist)}
                  className={`text-left p-3 rounded-2xl border bg-surface-container-low transition-all cursor-pointer ${
                    isSelected
                      ? distTier.neonCardBorderClass
                      : 'border-outline-variant/60 hover:border-electric-cyan/45'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-on-surface truncate">
                      {dist.name.replace(' дүүрэг', '').replace(' толгой', '')}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: distTier.dotColorHex,
                        boxShadow: `0 0 8px ${distTier.dotColorHex}`,
                      }}
                    />
                  </div>
                  <div className="flex items-baseline justify-between mt-1.5">
                    <span className={`text-xl font-bold tabular-nums ${distTier.neonTextClass}`}>
                      {dist.aqi}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">{distTier.shortLabel}</span>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Mobile Hero AQI Card */}
          <section
            className={`rounded-2xl bg-surface-container-low border p-4 flex flex-col items-center text-center gap-2 ${tier.neonCardBorderClass}`}
          >
            <div className="flex items-center justify-center gap-1.5 w-full">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: tier.dotColorHex,
                  boxShadow: `0 0 10px ${tier.dotColorHex}`,
                }}
              />
              <h1 className="text-lg font-bold tracking-tight text-on-surface truncate">
                {selectedStation.name}
              </h1>
              <button
                type="button"
                aria-label="Өнөөдрийн мэдээлэл шинэчлэх"
                onClick={onRefreshDaily}
                className="p-1 rounded-lg text-on-surface-variant hover:text-electric-cyan-text cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[11px] text-on-surface-variant">
              {selectedStation.fullDistrict} · {selectedStation.updatedAt}
            </p>
            {selectedStation.sourceNote && (
              <p className="text-[11px] font-semibold text-electric-cyan-text truncate max-w-full">
                {selectedStation.sourceNote}
              </p>
            )}
            {citySummary?.cityFeed && (
              <p className="text-[10px] text-on-surface-variant tabular-nums">
                Улаанбаатар (WAQI #{citySummary.cityFeed.uid}): AQI {citySummary.cityFeed.aqi}
              </p>
            )}
            <a
              href="https://www.iqair.com/mongolia/ulaanbaatar"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-electric-cyan-text hover:underline"
            >
              <span>IQAir-аар харьцуулах</span>
              <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            </a>
            <div
              className={`text-[56px] leading-[60px] font-bold tracking-[-0.03em] tabular-nums my-0.5 ${tier.neonTextClass}`}
            >
              {selectedStation.aqi}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className={`px-3 py-0.5 rounded-full border text-xs font-bold ${tier.badgeClass}`}>
                {tier.fullLabel}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${assessment.verdictBadgeClass}`}
              >
                {assessment.verdictLabel}
              </span>
            </div>
          </section>

          {/* Disease & AQI Tailored Alert Banner */}
          {assessment.alertLevel !== 'low' && (
            <div className="bg-aqi-unhealthy/12 border border-hot-coral/50 glow-urgent rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-neon-magenta-text">
              <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-bold">{assessment.actionHeadline}</p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {assessment.stayLimitText}
                </p>
              </div>
            </div>
          )}

          {/* Per-Station AI Insight Card ("AI зөвлөгөө") with GPS nearest station */}
          <AiInsightCard
            stationUid={activeInsightUid}
            selectedAreaName={selectedStation.name}
            waqiStations={waqiStations}
            isGpsActive={isGpsActive}
            gpsDistanceKm={gpsDistanceKm}
            isLocatingGps={isLocatingGps}
            gpsError={gpsError}
            onLocateMe={onLocateMe}
            onSelectWaqiStation={onSelectInsightUid}
          />

          <SponsoredAdCard aqi={selectedStation.aqi} />

          {/* 3-Column Metrics */}
          <section className="grid grid-cols-3 gap-2.5">
            <div
              className="bg-surface-container-low border border-electric-cyan/40 rounded-2xl p-3 flex flex-col gap-0.5"
              title={pm25DisplayTitle}
            >
              <span className="text-[11px] font-medium text-on-surface-variant truncate">
                {pm25DisplayLabelMobile}
              </span>
              <span className="text-sm font-bold text-electric-cyan-text tabular-nums">
                {pm25DisplayValue} {pm25DisplayUnit}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('weather')}
              className="text-left bg-surface-container-low border border-glowing-amber/40 rounded-2xl p-3 flex flex-col gap-0.5 cursor-pointer"
            >
              <span className="text-[11px] font-medium text-on-surface-variant">Температур</span>
              <span className="text-sm font-bold text-glowing-amber-text tabular-nums">
                {selectedStation.temp}°C
              </span>
            </button>
            <div className="bg-surface-container-low border border-vivid-lime/40 rounded-2xl p-3 flex flex-col gap-0.5">
              <span className="text-[11px] font-medium text-on-surface-variant">Салхи</span>
              <span className="text-sm font-bold text-vivid-lime-text tabular-nums">
                {selectedStation.wind} м/с · {getWindStrengthLabel(selectedStation.wind)}
              </span>
            </div>
          </section>

          {/* 6-Color Scale Bar */}
          <section className="bg-surface-container-low border border-outline-variant/65 rounded-2xl p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
              <span>Агаарын чанарын шатлал</span>
              <span className="font-bold text-on-surface tabular-nums">
                {selectedStation.aqi} / 500
              </span>
            </div>
            <div className="relative py-1">
              <div className="grid grid-cols-6 gap-0.5 h-2 w-full rounded-full overflow-hidden">
                {AQI_SCALE_SEGMENTS.map((seg) => (
                  <div key={seg.id} className={seg.barClass} />
                ))}
              </div>
              <div
                className="absolute top-0 -translate-x-1/2 flex flex-col items-center transition-all duration-300"
                style={{ left: `${markerPercent}%` }}
              >
                <div className="w-1.5 h-4 bg-on-surface rounded-full border border-surface shadow-sm" />
              </div>
            </div>
            <div className="grid grid-cols-6 gap-0.5 text-center">
              {AQI_SCALE_SEGMENTS.map((seg) => (
                <span
                  key={seg.id}
                  className={`text-[10px] truncate ${
                    seg.id === tier.id
                      ? 'text-on-surface font-bold'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {seg.label}
                </span>
              ))}
            </div>
          </section>

          {/* 24h Average AQI History Mini Chart (Firestore readings) */}
          <ReadingsHistoryMiniChart readings={readings24h} citySummary={citySummary} />

          {/* 6-Card Multi-Pollutant Grid */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Бохирдуулагчийн задрал
              </h2>
              <span className="text-[11px] text-on-surface-variant">6 төрөл</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {pollutants.map((item) => (
                <div
                  key={item.id}
                  title={item.unitHint}
                  className={`rounded-2xl bg-surface-container-low border p-3 flex flex-col gap-1.5 ${item.borderClass}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-on-surface">{item.code}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${item.badgeClass}`}
                    >
                      {item.statusLabel}
                    </span>
                  </div>
                  <p className="text-[10px] text-on-surface-variant truncate">{item.plainName}</p>
                  <div className="flex items-baseline gap-1">
                    <span className={`text-lg font-bold tabular-nums ${item.textClass}`}>
                      {item.value}
                    </span>
                    <span className="text-[10px] text-on-surface-variant">{item.unit}</span>
                  </div>
                  <div className="h-1 w-full bg-surface-container-highest rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.barClass}`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-on-surface-variant tabular-nums">
                    {item.safeLimitNote}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Concise Advice Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('advice')}
            className="w-full text-left bg-surface-container-low border border-deep-violet/45 neon-glow-violet rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-deep-violet/15 border border-deep-violet/40 flex items-center justify-center shrink-0 text-deep-violet-text">
              <ShieldPlus className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="flex-1 text-sm leading-snug text-on-surface">{assessment.summaryAdvice}</p>
            <ChevronRight className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* DESKTOP FIRST SCREEN — Neon 12-Col Bento Dashboard */}
      <div className="hidden md:block max-w-[1280px] w-full mx-auto px-5 py-6">
        <div className="grid grid-cols-12 gap-5 items-start">
          {/* Left 3 Columns: Станцууд Sidebar */}
          <aside className="col-span-3 bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 flex flex-col gap-3 sticky top-20">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/45">
              <h2 className="text-base font-bold text-on-surface">
                {quickSearch.trim() ? 'Хайлтын илэрц' : `Станцууд (${desktopList.length})`}
              </h2>
              <button
                type="button"
                onClick={() => onOpenSearch(quickSearch)}
                className="text-xs font-semibold text-electric-cyan-text hover:underline cursor-pointer"
              >
                Бүтэн хайлт →
              </button>
            </div>

            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 text-electric-cyan-text absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                onKeyDown={(e) => {
                  const firstMatch = desktopList[0];
                  if (e.key === 'Enter' && firstMatch) {
                    onSelectStation(firstMatch);
                  }
                }}
                placeholder="Хайх (songinohairhan, zaisan...)"
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/75 text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
              />
            </div>

            {!quickSearch.trim() && (
              <div className="grid grid-cols-4 gap-1 bg-surface-container p-1 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'Бүгд' },
                    { id: 'duureg', label: 'Дүүрэг' },
                    { id: 'crowded', label: 'Төв' },
                    { id: 'area', label: 'Бүс' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSidebarFilter(f.id)}
                    className={`py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      sidebarFilter === f.id
                        ? 'bg-electric-cyan text-[#0f172a]'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {predictedDesktopPlace && (
              <button
                type="button"
                onClick={() => onSelectStation(predictedDesktopPlace)}
                className="w-full text-left p-2.5 rounded-xl bg-electric-cyan/12 border border-electric-cyan/45 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-electric-cyan-text flex items-center gap-1">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Шууд таамаг
                  </p>
                  <p className="text-xs font-semibold text-on-surface truncate">
                    {predictedDesktopPlace.name}
                  </p>
                </div>
                <span className="text-xs font-bold tabular-nums text-electric-cyan-text shrink-0">
                  ~{predictedDesktopPlace.aqi}
                </span>
              </button>
            )}

            <ul className="divide-y divide-outline-variant/35 max-h-[540px] overflow-y-auto pr-1">
              {desktopList.map((station) => {
                const isSelected = station.id === selectedStation.id;
                const stTier = getAqiTier(station.aqi);
                return (
                  <li key={station.id} className="py-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectStation(station)}
                      className={`w-full flex items-center justify-between py-2 px-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-electric-cyan/12 border-electric-cyan/50 font-semibold neon-glow-cyan'
                          : 'border-transparent hover:bg-surface-container'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 pr-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: stTier.dotColorHex,
                            boxShadow: `0 0 8px ${stTier.dotColorHex}`,
                          }}
                        />
                        <span className="text-sm text-on-surface truncate">
                          {station.name.replace(' дүүрэг', '')}
                        </span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-on-surface-variant">
                          {stTier.shortLabel}
                        </span>
                        <span
                          className={`text-sm font-bold tabular-nums w-8 text-right ${stTier.neonTextClass}`}
                        >
                          {station.aqi}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Right 9 Columns: Hero + Station Chart + 6-Card Multi-Pollutant Grid + Lower Bento */}
          <div className="col-span-9 flex flex-col gap-5">
            {showWaqiTokenBanner && (
              <div
                role="alert"
                className="rounded-xl bg-aqi-sensitive/12 border border-aqi-sensitive/45 px-4 py-2.5 flex items-center gap-2.5 text-xs text-on-surface"
              >
                <ShieldAlert className="w-4 h-4 text-aqi-sensitive shrink-0" aria-hidden="true" />
                <span>{waqiBannerMessage}</span>
              </div>
            )}

            {/* Hero Summary Card */}
            <section
              className={`bg-surface-container-low/95 border rounded-2xl p-5 ${tier.neonCardBorderClass}`}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: tier.dotColorHex,
                        boxShadow: `0 0 10px ${tier.dotColorHex}`,
                      }}
                    />
                    <span className="font-semibold text-on-surface">{selectedStation.name}</span>
                    <span>· {selectedStation.fullDistrict} · {selectedStation.updatedAt}</span>
                    {selectedStation.sourceNote && (
                      <span className="text-[11px] text-electric-cyan-text font-semibold">
                        · {selectedStation.sourceNote}
                      </span>
                    )}
                    {citySummary?.cityFeed && (
                      <span className="text-[11px] text-on-surface-variant tabular-nums">
                        · Улаанбаатар (WAQI #{citySummary.cityFeed.uid}): AQI {citySummary.cityFeed.aqi}
                      </span>
                    )}
                    <a
                      href="https://www.iqair.com/mongolia/ulaanbaatar"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-electric-cyan-text hover:underline"
                    >
                      <span>· IQAir</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={onRefreshDaily}
                      title={`Өнөөдрийн (${dateKey}) шинэ мэдээлэл татах`}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-electric-cyan/12 border border-electric-cyan/35 hover:bg-electric-cyan/20 text-[11px] text-electric-cyan-text font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Шинэчлэх</span>
                    </button>
                  </div>

                  <div className="flex items-baseline gap-3.5 mt-2">
                    <h1
                      className={`text-[64px] leading-[68px] font-bold tracking-[-0.03em] tabular-nums ${tier.neonTextClass}`}
                    >
                      {selectedStation.aqi}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full border text-xs font-bold ${tier.badgeClass}`}
                      >
                        {tier.fullLabel}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full border text-xs font-bold ${assessment.verdictBadgeClass}`}
                      >
                        {assessment.verdictLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Metrics Cards */}
                <div className="flex items-center gap-3">
                  <div
                    className="px-3.5 py-2.5 rounded-xl bg-surface-container border border-electric-cyan/40"
                    title={pm25DisplayTitle}
                  >
                    <p className="text-[11px] text-on-surface-variant">{pm25DisplayLabelDesktop}</p>
                    <p className="text-lg font-bold text-electric-cyan-text tabular-nums">
                      {pm25DisplayValue}{' '}
                      <span className="text-[11px] font-normal text-on-surface-variant">
                        {pm25DisplayUnit}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('weather')}
                    className="text-left px-3.5 py-2.5 rounded-xl bg-surface-container border border-glowing-amber/40 hover:border-glowing-amber cursor-pointer transition-colors"
                  >
                    <p className="text-[11px] text-on-surface-variant flex items-center gap-1">
                      <CloudSun className="w-3.5 h-3.5 text-glowing-amber-text" aria-hidden="true" />
                      <span>Температур</span>
                    </p>
                    <p className="text-lg font-bold text-glowing-amber-text tabular-nums">
                      {selectedStation.temp}°C
                    </p>
                  </button>
                  <div className="px-3.5 py-2.5 rounded-xl bg-surface-container border border-vivid-lime/40">
                    <p className="text-[11px] text-on-surface-variant flex items-center gap-1">
                      <Wind className="w-3.5 h-3.5 text-vivid-lime-text" aria-hidden="true" />
                      <span>Салхи · {getWindStrengthLabel(selectedStation.wind)}</span>
                    </p>
                    <p className="text-lg font-bold text-vivid-lime-text tabular-nums">
                      {selectedStation.wind} м/с
                    </p>
                  </div>
                </div>
              </div>

              {/* Disease & AQI Tailored Alert Banner */}
              {assessment.alertLevel !== 'low' && (
                <div className="mt-4 px-4 py-2.5 rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/50 glow-urgent text-neon-magenta-text flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 font-bold min-w-0">
                    <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{assessment.actionHeadline}</span>
                  </div>
                  <span className="text-on-surface-variant font-medium shrink-0">
                    {assessment.stayLimitText}
                  </span>
                </div>
              )}

              {/* 6-Color Scale Bar */}
              <div className="mt-4">
                <div className="relative h-2 w-full rounded-full overflow-hidden flex">
                  {AQI_SCALE_SEGMENTS.map((seg) => (
                    <div key={seg.id} className={`h-full flex-1 ${seg.barClass}`} />
                  ))}
                </div>
                <div className="relative w-full h-2.5">
                  <div
                    className="absolute -top-2.5 -translate-x-1/2 w-2 h-4 bg-on-surface rounded-full border border-surface shadow transition-all duration-300"
                    style={{ left: `${markerPercent}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-medium text-on-surface-variant tabular-nums">
                  <span>0</span>
                  <span>50</span>
                  <span>100</span>
                  <span>150</span>
                  <span>200</span>
                  <span>300+</span>
                </div>
              </div>
            </section>

            {/* Per-Station AI Insight Card ("AI зөвлөгөө") */}
            <AiInsightCard
              stationUid={activeInsightUid}
              selectedAreaName={selectedStation.name}
              waqiStations={waqiStations}
              isGpsActive={isGpsActive}
              gpsDistanceKm={gpsDistanceKm}
              isLocatingGps={isLocatingGps}
              gpsError={gpsError}
              onLocateMe={onLocateMe}
              onSelectWaqiStation={onSelectInsightUid}
            />

            <SponsoredAdCard aqi={selectedStation.aqi} />

            {/* 24h Station Detail Chart + 24h City Average Readings History Mini Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-8">
                <HourlyAqiChart station={selectedStation} medicalConditions={medicalConditions} />
              </div>
              <div className="lg:col-span-4">
                <ReadingsHistoryMiniChart readings={readings24h} citySummary={citySummary} />
              </div>
            </div>

            {/* 6-Card Multi-Pollutant Breakdown Grid */}
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-on-surface">
                  Бохирдуулагчийн нарийвчилсан үзүүлэлт (6 төрөл)
                </h2>
                <span className="text-xs text-on-surface-variant">
                  {selectedStation.name} · Бодит цаг
                </span>
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
                {pollutants.map((item) => (
                  <div
                    key={item.id}
                    title={item.unitHint}
                    className={`rounded-2xl bg-surface-container-low/95 border p-3.5 flex flex-col justify-between gap-1.5 ${item.borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-on-surface">{item.code}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${item.badgeClass}`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant truncate">{item.plainName}</p>
                    <div className="flex items-baseline gap-1">
                      <span className={`text-xl font-bold tabular-nums ${item.textClass}`}>
                        {item.value}
                      </span>
                      <span className="text-[11px] text-on-surface-variant">{item.unit}</span>
                    </div>
                    <div className="h-1.5 w-full bg-surface-container-highest rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.barClass}`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-on-surface-variant tabular-nums">
                      {item.safeLimitNote}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Lower 2-Column Bento: Зөвлөгөө + Газрын зураг & Цэвэр бүсүүд */}
            <div className="grid grid-cols-12 gap-5 items-stretch">
              <section className="col-span-6 bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant/45">
                    <h2 className="text-base font-bold text-on-surface">Зөвлөгөө ба Эрсдэл</h2>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('advice')}
                      className="text-xs font-semibold text-electric-cyan-text hover:underline cursor-pointer"
                    >
                      Дэлгэрэнгүй →
                    </button>
                  </div>
                  <ol className="mt-3 space-y-2.5 text-[13px] leading-snug text-on-surface">
                    {assessment.adviceItems.map((item, idx) => {
                      const badgeColors = [
                        'bg-electric-cyan/15 text-electric-cyan-text border-electric-cyan/40',
                        'bg-neon-magenta/15 text-neon-magenta-text border-neon-magenta/40',
                        'bg-deep-violet/15 text-deep-violet-text border-deep-violet/40',
                      ];
                      return (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span
                            className={`w-5 h-5 rounded-md border text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${badgeColors[idx % 3]}`}
                          >
                            {idx + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="mt-3 text-xs text-neon-magenta-text bg-aqi-unhealthy/10 border border-hot-coral/35 rounded-xl px-3 py-2">
                    {assessment.warningText}
                  </p>
                </div>

                <div className="pt-3 border-t border-outline-variant/45 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={onOpenMedicalModal}
                    className="text-on-surface-variant hover:text-electric-cyan-text truncate cursor-pointer text-left"
                  >
                    Горим:{' '}
                    <strong className="text-on-surface">
                      {assessment.activeConditionLabels.length > 0
                        ? assessment.activeConditionLabels[0]
                        : 'Энгийн'}
                    </strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('ai')}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-electric-cyan text-[#0f172a] font-bold hover:opacity-90 cursor-pointer"
                  >
                    AI Туслахаас асуух
                  </button>
                </div>
              </section>

              <section className="col-span-6 bg-surface-container-low/95 border border-vivid-lime/40 neon-glow-lime rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between pb-2.5 border-b border-outline-variant/45">
                    <h2 className="text-base font-bold text-on-surface flex items-center gap-2">
                      <MapIcon className="w-4 h-4 text-vivid-lime-text" aria-hidden="true" />
                      Газрын зураг & Цэвэр 3 бүс
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('map')}
                      className="text-xs font-semibold text-vivid-lime-text hover:underline cursor-pointer"
                    >
                      Зураг нээх →
                    </button>
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    {cleanestThree.map((place, idx) => {
                      const plTier = getAqiTier(place.aqi);
                      return (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => onSelectStation(place)}
                          className="w-full p-2.5 rounded-xl bg-surface-container border border-outline-variant/55 hover:border-vivid-lime/55 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 h-5 rounded-md bg-vivid-lime/15 border border-vivid-lime/40 text-vivid-lime-text text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-on-surface truncate">
                                {place.name}
                              </p>
                              <p className="text-[11px] text-on-surface-variant truncate">
                                {place.fullDistrict}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-lg border text-xs font-bold tabular-nums ${plTier.badgeClass}`}
                          >
                            AQI {place.aqi}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('map')}
                  className="w-full py-2.5 px-4 rounded-xl bg-vivid-lime/15 border border-vivid-lime/45 text-vivid-lime-text text-xs font-bold hover:bg-vivid-lime/25 transition-colors cursor-pointer"
                >
                  Интерактив газрын зураг дээр бүх {stations.length} цэгийг харах
                </button>
              </section>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
