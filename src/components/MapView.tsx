import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Leaf,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import mapDesktopImg from '../assets/images/ub-map-desktop.png';
import mapMobileImg from '../assets/images/ub-map-mobile.png';
import {
  type AirApiStationSummary,
  MedicalConditionId,
  Station,
  TabId,
  evaluateForMedicalProfile,
  getAqiTier,
  predictPollutionAtMapPoint,
  predictUnrecordedPlace,
  scoreStationMatch,
} from '../data/airQuality';
import { AiInsightCard } from './AiInsightCard';
import { PlacesComparisonChart } from './AqiCharts';
import { getUlaanbaatarParts } from '../utils/time';

interface MapViewProps {
  stations: Station[];
  selectedStation: Station;
  medicalConditions: MedicalConditionId[];
  activeInsightUid: string | null;
  waqiStations: AirApiStationSummary[];
  isGpsActive: boolean;
  gpsDistanceKm: number | null;
  isLocatingGps: boolean;
  gpsError: string | null;
  onLocateMe: () => void;
  onSelectInsightUid: (uid: string) => void;
  onSelectStation: (station: Station) => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenSearch: (initialQuery?: string) => void;
}

type PlaceFilter = 'all' | 'duureg' | 'crowded' | 'area' | 'clean';

const DEFAULT_ZOOM = 1.25;
const MIN_ZOOM = 1.15;
const MAX_ZOOM = 3.5;

interface InteractiveMapStageProps {
  imageSrc: string;
  altText: string;
  pins: Station[];
  selectedStationId: string;
  isMobileLayout: boolean;
  zoom: number;
  tapPredictMode: boolean;
  onZoomChange: (nextZoom: number) => void;
  onSelectStation: (station: Station) => void;
  onPredictAtPoint: (pos: { top: number; left: number }, isMobile: boolean) => void;
}

function InteractiveMapStage({
  imageSrc,
  altText,
  pins,
  selectedStationId,
  isMobileLayout,
  zoom,
  tapPredictMode,
  onZoomChange,
  onSelectStation,
  onPredictAtPoint,
}: InteractiveMapStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: 0,
  });

  const clampPan = useCallback(
    (x: number, y: number, targetZoom: number) => {
      const el = viewportRef.current;
      if (!el) return { x, y };
      const rect = el.getBoundingClientRect();
      const maxX = Math.max(0, ((targetZoom - 1) * rect.width) / 2);
      const maxY = Math.max(0, ((targetZoom - 1) * rect.height) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    []
  );

  useEffect(() => {
    setPan((prev) => clampPan(prev.x, prev.y, zoom));
  }, [zoom, clampPan]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((zoom + delta).toFixed(2))));
      onZoomChange(next);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [zoom, onZoomChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const targetEl = e.target as HTMLElement;
    if (targetEl.closest('[data-pin="true"]')) return;

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: 0,
    };

    if (!tapPredictMode) {
      setIsDragging(true);
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    dragRef.current.moved = Math.hypot(dx, dy);

    if (tapPredictMode && dragRef.current.moved < 6) return;
    const clamped = clampPan(dragRef.current.originX + dx, dragRef.current.originY + dy, zoom);
    setPan(clamped);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasTap = dragRef.current.moved < 6;
    dragRef.current.active = false;
    setIsDragging(false);

    if (dragRef.current.pointerId !== null) {
      try {
        if (e.currentTarget.hasPointerCapture(dragRef.current.pointerId)) {
          e.currentTarget.releasePointerCapture(dragRef.current.pointerId);
        }
      } catch {
        // ignore
      }
    }

    if (tapPredictMode && wasTap && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const xPct = Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));
      onPredictAtPoint(
        { top: Number(yPct.toFixed(1)), left: Number(xPct.toFixed(1)) },
        isMobileLayout
      );
    }
  };

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className={`w-full h-full overflow-hidden touch-none select-none relative ${
        tapPredictMode
          ? 'cursor-crosshair'
          : isDragging
          ? 'cursor-grabbing'
          : 'cursor-grab'
      }`}
    >
      <div
        ref={stageRef}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: 'center center',
        }}
        className={`w-full h-full relative ${
          isDragging ? '' : 'transition-transform duration-150 ease-out'
        }`}
      >
        <img
          alt={altText}
          draggable={false}
          className="w-full h-full object-cover select-none pointer-events-none dark:invert dark:hue-rotate-180 dark:brightness-75 dark:contrast-125 dark:opacity-80 transition-[filter] duration-300"
          src={imageSrc}
        />
        <div className="hidden dark:block pointer-events-none absolute inset-0 bg-gradient-to-t from-surface-dim/55 via-transparent to-surface-dim/35" />

        {pins.map((station) => {
          const stTier = getAqiTier(station.aqi);
          const isSelected = station.id === selectedStationId;
          const pos = isMobileLayout ? station.mobilePos : station.desktopPos;
          return (
            <button
              key={station.id}
              data-pin="true"
              type="button"
              aria-label={`${station.name} AQI ${station.aqi}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectStation(station);
              }}
              style={{
                top: `${pos.top}%`,
                left: `${pos.left}%`,
                transform: `translate(-50%, -50%) scale(${(1 / Math.sqrt(zoom)).toFixed(3)})`,
              }}
              className={`absolute border-2 flex items-center justify-center gap-1.5 font-bold tabular-nums transition-all duration-150 cursor-pointer ${
                isMobileLayout
                  ? 'w-9 h-9 rounded-full text-xs'
                  : 'px-2.5 py-1 rounded-full text-xs'
              } ${stTier.neonPinClass} ${station.isPredicted ? 'border-dashed' : ''} ${
                isSelected ? 'ring-2 ring-electric-cyan scale-110 z-20' : 'hover:scale-105 z-10'
              }`}
            >
              <span>{station.aqi}</span>
              {!isMobileLayout && (
                <span className="font-semibold max-w-[115px] truncate">{station.name}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MapView({
  stations,
  selectedStation,
  medicalConditions,
  activeInsightUid,
  waqiStations,
  isGpsActive,
  gpsDistanceKm,
  isLocatingGps,
  gpsError,
  onLocateMe,
  onSelectInsightUid,
  onSelectStation,
  onNavigateTab,
  onOpenSearch,
}: MapViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<PlaceFilter>('all');
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM);
  const [tapPredictMode, setTapPredictMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const filteredPlaces = useMemo(() => {
    const q = searchQuery.trim();
    return stations
      .filter((place) => {
        if (filter === 'duureg' && place.category !== 'duureg') return false;
        if (filter === 'crowded' && place.category !== 'crowded') return false;
        if (filter === 'area' && place.category !== 'area') return false;
        if (filter === 'clean' && place.aqi > 75) return false;
        return scoreStationMatch(place, q) > 0;
      })
      .sort((a, b) => {
        if (q) {
          const diff = scoreStationMatch(b, q) - scoreStationMatch(a, q);
          if (diff !== 0) return diff;
        }
        return a.aqi - b.aqi;
      });
  }, [stations, searchQuery, filter]);

  const predictedSearchResult = useMemo(() => {
    const q = searchQuery.trim();
    if (q.length < 2 || filteredPlaces.length > 0) return null;
    return predictUnrecordedPlace(q, stations);
  }, [searchQuery, filteredPlaces.length, stations]);

  const allNineDistricts = useMemo(
    () => stations.filter((s) => s.category === 'duureg'),
    [stations]
  );

  const cleanestThree = useMemo(
    () =>
      [...stations]
        .sort((a, b) => a.aqi - b.aqi)
        .slice(0, 3),
    [stations]
  );

  const lastUpdatedLabel = useMemo(() => {
    const dated = stations
      .map((s) => s.updatedAt?.trim())
      .filter((ts): ts is string => Boolean(ts && /^\d{4}\.\d{2}\.\d{2}/.test(ts)));
    if (dated.length > 0) {
      return dated.reduce((latest, cur) => (cur > latest ? cur : latest));
    }
    return selectedStation.updatedAt?.trim() || '';
  }, [stations, selectedStation.updatedAt]);

  const lastUpdatedShort = useMemo(() => {
    if (!lastUpdatedLabel) return '';
    const match = lastUpdatedLabel.match(/^(\d{4})\.(\d{2})\.(\d{2})\s*·\s*(\d{2}:\d{2})$/);
    if (!match) return lastUpdatedLabel;
    const [, y, m, d, hm] = match;
    const ubNow = getUlaanbaatarParts(new Date());
    const todayMatch =
      ubNow.year === y &&
      ubNow.month === m &&
      ubNow.day === d;
    return todayMatch ? hm : `${m}.${d} ${hm}`;
  }, [lastUpdatedLabel]);

  const selectedTier = getAqiTier(selectedStation.aqi);
  const selectedAssessment = evaluateForMedicalProfile(selectedStation, medicalConditions);

  const handleZoomDelta = (delta: number) => {
    setZoom((prev) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((prev + delta).toFixed(2)))));
  };

  const handlePredictAtPoint = (pos: { top: number; left: number }, isMobile: boolean) => {
    const predicted = predictPollutionAtMapPoint(
      pos,
      pos,
      isMobile ? 'Сонгосон цэгийн таамаг' : 'Газрын зургийн цэгийн таамаг',
      'Ойролцоох 3 станцаас тооцоолов',
      stations
    );
    onSelectStation(predicted);
    setTapPredictMode(false);
  };

  const mapPinsToRender = useMemo(() => {
    const inner = filteredPlaces.filter((p) => !p.isOuterDistrict);
    if (selectedStation.isPredicted && !inner.some((p) => p.id === selectedStation.id)) {
      return [...inner, selectedStation];
    }
    return inner;
  }, [filteredPlaces, selectedStation]);

  return (
    <>
      {/* FULL-SCREEN MAP OVERLAY */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 w-screen h-dvh bg-surface flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Бүтэн дэлгэцийн газрын зураг"
        >
          <div className="bg-surface-container-low/95 backdrop-blur-md border-b border-outline-variant/60 px-3 md:px-5 py-2.5 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => onOpenSearch(searchQuery)}
              className="flex-1 max-w-md flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-xs md:text-sm text-on-surface-variant hover:border-electric-cyan text-left cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0 text-electric-cyan-text" aria-hidden="true" />
              <span className="truncate">
                {searchQuery ? searchQuery : 'Бүх дүүрэг, газар хайх (songinohairhan, zaisan...)'}
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setTapPredictMode((v) => !v)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  tapPredictMode
                    ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                    : 'bg-surface-container-lowest text-on-surface border-outline-variant'
                }`}
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {tapPredictMode ? 'Цэг дарна уу' : 'Цэгээр таамаглах'}
                </span>
              </button>

              <button
                type="button"
                aria-label="Бүтэн дэлгэцээс гарах"
                onClick={() => setIsFullscreen(false)}
                className="px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-xs font-semibold text-on-surface flex items-center gap-1.5 hover:border-electric-cyan cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Буцах</span>
              </button>
            </div>
          </div>

          <div className="relative flex-1 overflow-hidden bg-surface-dim">
            <InteractiveMapStage
              imageSrc={mapDesktopImg}
              altText="Улаанбаатар хотын бүтэн дэлгэцийн газрын зураг"
              pins={mapPinsToRender}
              selectedStationId={selectedStation.id}
              isMobileLayout={false}
              zoom={zoom}
              tapPredictMode={tapPredictMode}
              onZoomChange={setZoom}
              onSelectStation={onSelectStation}
              onPredictAtPoint={handlePredictAtPoint}
            />

            {lastUpdatedLabel && (
              <div
                className="absolute left-4 top-4 z-30 px-2.5 py-1 rounded-lg bg-surface-container-low/90 backdrop-blur-md border border-outline-variant/65 flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant shadow-sm pointer-events-none tabular-nums"
                title={`Сүүлд шинэчилсэн (УБ цаг): ${lastUpdatedLabel}`}
              >
                <Clock className="w-3 h-3 text-electric-cyan-text shrink-0" aria-hidden="true" />
                <span>Шинэчилсэн: {lastUpdatedLabel}</span>
              </div>
            )}

            <div className="absolute right-4 top-4 z-30 flex flex-col gap-1.5 bg-surface-container-low/95 backdrop-blur-md border border-outline-variant/70 rounded-xl p-1.5 shadow-lg">
              <button
                type="button"
                aria-label="Томруулах"
                onClick={() => handleZoomDelta(0.4)}
                disabled={zoom >= MAX_ZOOM}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-bold text-center text-electric-cyan-text tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Жижигрүүлэх"
                onClick={() => handleZoomDelta(-0.4)}
                disabled={zoom <= MIN_ZOOM}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Анхны хэмжээнд буцаах"
                onClick={() => setZoom(DEFAULT_ZOOM)}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`absolute left-3 right-3 bottom-3 md:left-4 md:right-auto md:w-[390px] z-30 bg-surface-container-low/95 backdrop-blur-md border rounded-2xl p-4 shadow-xl flex flex-col gap-2 ${selectedTier.neonCardBorderClass}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-on-surface-variant truncate">
                    {selectedStation.fullDistrict}
                  </p>
                  <h3 className="text-base font-bold text-on-surface truncate">
                    {selectedStation.name}
                  </h3>
                </div>
                <span
                  className={`shrink-0 px-2.5 py-0.5 rounded-lg border text-xs font-bold tabular-nums ${selectedTier.badgeClass}`}
                >
                  AQI {selectedStation.aqi}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`px-2 py-0.5 rounded-md border font-semibold ${selectedAssessment.verdictBadgeClass}`}
                >
                  {selectedAssessment.verdictLabel}
                </span>
                <span className="text-on-surface-variant">
                  Хөл хөдөлгөөн:{' '}
                  <strong className="text-on-surface">{selectedStation.crowdLevel}</strong> (
                  {selectedStation.crowdScore}/5)
                </span>
              </div>

              {selectedAssessment.alertLevel !== 'low' && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-neon-magenta-text bg-aqi-unhealthy/15 border border-hot-coral/40 rounded-xl px-2.5 py-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{selectedAssessment.actionHeadline}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE MAP VIEW */}
      <div className="md:hidden flex-1 flex flex-col pb-24">
        <div className="bg-surface-container-low border-b border-outline-variant/55 px-4 py-3 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 flex items-center">
              <Search
                className="w-4 h-4 text-electric-cyan-text absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Хайх (Кирилл / Angli galig: songinohairhan...)"
                className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Хайлт цэвэрлэх"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 p-1 text-on-surface-variant"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenSearch(searchQuery)}
              className="shrink-0 px-3 py-2.5 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Бүтэн хайлт
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {(
              [
                { id: 'all', label: `Бүгд (${stations.length})` },
                { id: 'duureg', label: '9 Дүүрэг' },
                { id: 'crowded', label: 'Олон хүнтэй' },
                { id: 'area', label: 'Бүсүүд' },
                { id: 'clean', label: 'Цэвэр' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-electric-cyan text-[#0f172a]'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Zoomable & Draggable Mobile Map Canvas */}
        <div className="relative w-full h-[380px] border-b border-outline-variant bg-surface-dim overflow-hidden">
          <InteractiveMapStage
            imageSrc={mapMobileImg}
            altText="Улаанбаатар хотын газрын зураг"
            pins={mapPinsToRender}
            selectedStationId={selectedStation.id}
            isMobileLayout={true}
            zoom={zoom}
            tapPredictMode={tapPredictMode}
            onZoomChange={setZoom}
            onSelectStation={onSelectStation}
            onPredictAtPoint={handlePredictAtPoint}
          />

          {lastUpdatedShort && (
            <div
              className="absolute top-3 left-3 z-20 px-2 py-1 rounded-lg bg-surface-container-low/88 backdrop-blur-md border border-outline-variant/60 flex items-center gap-1 text-[10px] font-medium text-on-surface-variant shadow-sm pointer-events-none tabular-nums"
              title={`Сүүлд шинэчилсэн (УБ цаг): ${lastUpdatedLabel}`}
            >
              <Clock className="w-3 h-3 text-electric-cyan-text shrink-0" aria-hidden="true" />
              <span className="truncate max-w-[155px]">Шинэчилсэн: {lastUpdatedShort}</span>
            </div>
          )}

          <button
            type="button"
            aria-label="Бүтэн дэлгэцээр харах"
            onClick={() => setIsFullscreen(true)}
            className="absolute top-3 right-3 z-20 px-2.5 py-2 rounded-xl bg-surface-container-low/90 backdrop-blur-md border border-outline-variant flex items-center gap-1.5 text-xs font-semibold text-on-surface shadow"
          >
            <Maximize2 className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
            <span>Бүтэн дэлгэц</span>
          </button>

          <div className="absolute right-3 bottom-3 z-20 flex flex-col gap-1.5">
            <button
              type="button"
              aria-label="Томруулах"
              onClick={() => handleZoomDelta(0.4)}
              className="w-10 h-10 rounded-xl bg-surface-container-low/90 backdrop-blur-md border border-outline-variant flex items-center justify-center text-on-surface shadow"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Жижигрүүлэх"
              onClick={() => handleZoomDelta(-0.4)}
              className="w-10 h-10 rounded-xl bg-surface-container-low/90 backdrop-blur-md border border-outline-variant flex items-center justify-center text-on-surface shadow"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Анхны хэмжээ"
              onClick={() => setZoom(DEFAULT_ZOOM)}
              className="w-10 h-10 rounded-xl bg-surface-container-low/90 backdrop-blur-md border border-outline-variant flex items-center justify-center text-on-surface shadow"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTapPredictMode((v) => !v)}
            className={`absolute left-3 bottom-3 z-20 px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow ${
              tapPredictMode
                ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                : 'bg-surface-container-low/90 backdrop-blur-md text-on-surface border-outline-variant'
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tapPredictMode ? 'Газрын зураг дээр дарна уу' : 'Цэгээр таамаглах'}</span>
          </button>
        </div>

        {/* Mobile Details & Cleanest 3 Stations Sheet */}
        <div className="px-4 pt-4 flex flex-col gap-4">
          {predictedSearchResult && (
            <button
              type="button"
              onClick={() => onSelectStation(predictedSearchResult)}
              className="w-full text-left bg-electric-cyan/12 border border-electric-cyan/45 rounded-2xl p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-electric-cyan-text flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Бүртгэлгүй газар · Ойролцоогоос таамагласан
                </p>
                <p className="text-sm font-bold text-on-surface truncate mt-0.5">
                  {predictedSearchResult.name}
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {predictedSearchResult.predictedSources
                    ?.map((s) => `${s.name} (${s.aqi})`)
                    .join(' · ')}
                </p>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-xl bg-surface-container-lowest border border-electric-cyan/45 text-sm font-bold text-electric-cyan-text tabular-nums">
                ~{predictedSearchResult.aqi}
              </span>
            </button>
          )}

          {/* Selected Station Evaluation */}
          <section
            className={`bg-surface-container-low border rounded-2xl p-4 flex flex-col gap-2.5 ${selectedTier.neonCardBorderClass}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-on-surface-variant truncate">
                  {selectedStation.fullDistrict}
                </p>
                <h2 className="text-lg font-bold text-on-surface">{selectedStation.name}</h2>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-xl border text-xs font-bold tabular-nums ${selectedTier.badgeClass}`}
              >
                AQI {selectedStation.aqi}
              </span>
            </div>

            <p className="text-xs text-on-surface-variant">{selectedStation.placeSummary}</p>

            {selectedAssessment.alertLevel !== 'low' && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/40 text-neon-magenta-text text-xs">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">{selectedAssessment.actionHeadline}</p>
                  <p className="text-on-surface-variant mt-0.5">{selectedAssessment.actionDetail}</p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span
                className={`px-2.5 py-1 rounded-lg border font-bold ${selectedAssessment.verdictBadgeClass}`}
              >
                {selectedAssessment.verdictLabel}
              </span>
              <span className="text-on-surface-variant">
                Хөл хөдөлгөөн:{' '}
                <strong className="text-on-surface">{selectedStation.crowdLevel}</strong> (
                {selectedStation.crowdScore}/5)
              </span>
            </div>
          </section>

          {/* Per-Station AI Insight Card synced with tapped station on map */}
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
            compact
          />

          {/* Хамгийн цэвэр 3 станц Glassmorphic Sheet */}
          <section className="bg-surface-container-low/95 backdrop-blur-md border border-vivid-lime/45 neon-glow-lime rounded-2xl p-4">
            <h3 className="text-sm font-bold text-on-surface mb-2.5 flex items-center gap-2">
              <Leaf className="w-4 h-4 text-vivid-lime-text" aria-hidden="true" />
              Хамгийн цэвэр 3 станц
            </h3>
            <div className="flex flex-col gap-2">
              {cleanestThree.map((place) => {
                const stTier = getAqiTier(place.aqi);
                return (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => onSelectStation(place)}
                    className="w-full p-2.5 rounded-xl bg-surface-container border border-outline-variant/55 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">{place.name}</p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {place.fullDistrict}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-lg border text-xs font-bold tabular-nums ${stTier.badgeClass}`}
                    >
                      {place.aqi} · {stTier.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 9 Districts Quick Strip */}
          <section className="bg-surface-container-low border border-outline-variant/65 rounded-2xl p-4">
            <h3 className="text-sm font-bold text-on-surface mb-2">9 дүүрэг (Шууд сонгох)</h3>
            <div className="grid grid-cols-2 gap-2">
              {allNineDistricts.map((d) => {
                const stTier = getAqiTier(d.aqi);
                const isSelected = d.id === selectedStation.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectStation(d)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-electric-cyan bg-electric-cyan/12'
                        : 'border-outline-variant/60 bg-surface-container hover:border-electric-cyan/50'
                    }`}
                  >
                    <p className="text-xs font-semibold text-on-surface truncate">
                      {d.name.replace(' дүүрэг', '')}
                    </p>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded border text-[11px] font-bold tabular-nums ${stTier.badgeClass}`}
                    >
                      {d.aqi}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* All Filtered Results */}
          <section className="bg-surface-container-low border border-outline-variant/65 rounded-2xl p-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/45">
              <h3 className="text-base font-bold text-on-surface">
                Үнэлгээтэй газрууд ({filteredPlaces.length})
              </h3>
              <span className="text-xs text-on-surface-variant">Цэвэр нь эхэнд</span>
            </div>

            {filteredPlaces.length === 0 ? (
              <p className="py-5 text-center text-sm text-on-surface-variant">
                Дээрх шууд таамаглал дээр дарж ойролцоох үзүүлэлтийг харна уу.
              </p>
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {filteredPlaces.map((place) => {
                  const plTier = getAqiTier(place.aqi);
                  const assessment = evaluateForMedicalProfile(place, medicalConditions);
                  const isSelected = place.id === selectedStation.id;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => onSelectStation(place)}
                      className={`w-full py-3 flex items-center justify-between gap-3 text-left ${
                        isSelected ? 'bg-electric-cyan/10 -mx-2 px-2 rounded-xl' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-on-surface truncate">
                          {place.name}
                        </p>
                        <p className="text-xs text-on-surface-variant truncate">
                          {place.crowdLevel} · {place.crowdScore}/5
                        </p>
                      </div>
                      <div className="flex flex-col items-end shrink-0 gap-1">
                        <span className={`text-xs font-bold tabular-nums ${plTier.neonTextClass}`}>
                          AQI {place.aqi}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${assessment.verdictBadgeClass}`}
                        >
                          {assessment.verdictLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* DESKTOP EXPANDED MAP VIEW */}
      <div className="hidden md:block max-w-[1280px] w-full mx-auto px-5 py-6">
        <div className="grid grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns */}
          <div className="col-span-8 flex flex-col gap-4">
            {/* Search + Category Filter */}
            <div className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-3 flex items-center justify-between gap-3">
              <div className="relative flex-1 flex items-center">
                <Search
                  className="w-4 h-4 text-electric-cyan-text absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Газар, дүүрэг хайх (songinohairhan duureg, zaisan, sapporo...)"
                  className="w-full pl-9 pr-9 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/75 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Хайлт цэвэрлэх"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 bg-surface-container p-1 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'Бүгд' },
                    { id: 'duureg', label: '9 Дүүрэг' },
                    { id: 'crowded', label: 'Олон хүнтэй' },
                    { id: 'area', label: 'Бүсүүд' },
                    { id: 'clean', label: 'Цэвэр' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      filter === tab.id
                        ? 'bg-electric-cyan text-[#0f172a]'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prediction Banner for Unrecorded Places */}
            {predictedSearchResult && (
              <button
                type="button"
                onClick={() => onSelectStation(predictedSearchResult)}
                className="w-full text-left bg-electric-cyan/12 hover:bg-electric-cyan/18 border border-electric-cyan/50 neon-glow-cyan rounded-2xl px-4 py-3 flex items-center justify-between gap-4 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-electric-cyan-text flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Шууд бүртгэлгүй газрын таамаглал
                  </p>
                  <p className="text-sm font-semibold text-on-surface mt-0.5">
                    {predictedSearchResult.name} — Ойролцоох станцууд:{' '}
                    {predictedSearchResult.predictedSources
                      ?.map((s) => `${s.name} (${s.aqi})`)
                      .join(', ')}
                  </p>
                </div>
                <span className="shrink-0 px-3 py-1 rounded-xl bg-surface-container-lowest border border-electric-cyan/45 text-sm font-bold text-electric-cyan-text tabular-nums">
                  Таамаг AQI ~{predictedSearchResult.aqi}
                </span>
              </button>
            )}

            {/* Smooth Mouse-Draggable & Wheel-Zoomable Neon Map Canvas */}
            <div className="relative h-[540px] rounded-2xl overflow-hidden border border-outline-variant/75 neon-glow-cyan bg-surface-dim">
              <InteractiveMapStage
                imageSrc={mapDesktopImg}
                altText="Улаанбаатар хотын газрын зураг"
                pins={mapPinsToRender}
                selectedStationId={selectedStation.id}
                isMobileLayout={false}
                zoom={zoom}
                tapPredictMode={tapPredictMode}
                onZoomChange={setZoom}
                onSelectStation={onSelectStation}
                onPredictAtPoint={handlePredictAtPoint}
              />

              {lastUpdatedLabel && (
                <div
                  className="absolute top-3 left-3 z-30 px-2.5 py-1 rounded-lg bg-surface-container-low/88 backdrop-blur-md border border-outline-variant/65 flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant shadow-sm pointer-events-none tabular-nums"
                  title={`Сүүлд шинэчилсэн (УБ цаг): ${lastUpdatedLabel}`}
                >
                  <Clock className="w-3 h-3 text-electric-cyan-text shrink-0" aria-hidden="true" />
                  <span>Шинэчилсэн: {lastUpdatedLabel}</span>
                </div>
              )}

              {/* Desktop Map Toolbar */}
              <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5 bg-surface-container-low/95 backdrop-blur-md border border-outline-variant/70 rounded-xl p-1 shadow-lg">
                <button
                  type="button"
                  aria-label="Жижигрүүлэх"
                  onClick={() => handleZoomDelta(-0.4)}
                  disabled={zoom <= MIN_ZOOM}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-electric-cyan-text tabular-nums px-1.5">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Томруулах"
                  onClick={() => handleZoomDelta(0.4)}
                  disabled={zoom >= MAX_ZOOM}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-container disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Анхны хэмжээнд буцаах"
                  title="Байрлал шинэчлэх"
                  onClick={() => setZoom(DEFAULT_ZOOM)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-5 bg-outline-variant/60 mx-0.5" />
                <button
                  type="button"
                  aria-label="Бүтэн дэлгэц"
                  title="Бүтэн дэлгэц"
                  onClick={() => setIsFullscreen(true)}
                  className="px-2.5 h-8 rounded-lg flex items-center gap-1 text-xs font-semibold text-on-surface hover:bg-surface-container cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
                  <span>Бүтэн</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setTapPredictMode((v) => !v)}
                className={`absolute left-3 bottom-3 z-30 px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer ${
                  tapPredictMode
                    ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                    : 'bg-surface-container-low/95 backdrop-blur-md text-on-surface border-outline-variant/70 hover:border-electric-cyan'
                }`}
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                <span>
                  {tapPredictMode
                    ? 'Газрын зургийн дурын цэг дээр дарж таамаглана уу'
                    : 'Дурын цэгийн бохирдол таамаглах'}
                </span>
              </button>
            </div>

            {/* 9 Districts + Cleanest 3 Glassmorphic Neon Strip */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4">
                <h3 className="text-sm font-bold text-on-surface mb-2.5">9 дүүрэг</h3>
                <div className="grid grid-cols-2 gap-2">
                  {allNineDistricts.map((d) => {
                    const stTier = getAqiTier(d.aqi);
                    const isSelected = d.id === selectedStation.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onSelectStation(d)}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-electric-cyan bg-electric-cyan/12'
                            : 'border-outline-variant/60 bg-surface-container hover:border-electric-cyan/50'
                        }`}
                      >
                        <span className="text-xs font-semibold text-on-surface truncate">
                          {d.name.replace(' дүүрэг', '')}
                        </span>
                        <span
                          className={`shrink-0 px-1.5 py-0.5 rounded-md border text-[11px] font-bold tabular-nums ${stTier.badgeClass}`}
                        >
                          {d.aqi}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-surface-container-low/95 backdrop-blur-md border border-vivid-lime/45 neon-glow-lime rounded-2xl p-4">
                <h3 className="text-sm font-bold text-on-surface mb-2.5 flex items-center gap-1.5">
                  <Leaf className="w-4 h-4 text-vivid-lime-text" aria-hidden="true" />
                  Хамгийн цэвэр 3 станц
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {cleanestThree.map((place) => {
                    const stTier = getAqiTier(place.aqi);
                    return (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => onSelectStation(place)}
                        className="flex flex-col justify-between p-2.5 rounded-xl border border-outline-variant/60 bg-surface-container hover:border-vivid-lime/60 text-left cursor-pointer transition-colors"
                      >
                        <span className="text-xs font-semibold text-on-surface truncate">
                          {place.name}
                        </span>
                        <span
                          className={`mt-1.5 self-start px-2 py-0.5 rounded-md border text-[11px] font-bold tabular-nums ${stTier.badgeClass}`}
                        >
                          {place.aqi} · {stTier.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <PlacesComparisonChart
              stations={stations}
              selectedStationId={selectedStation.id}
              medicalConditions={medicalConditions}
              onSelectStation={onSelectStation}
            />
          </div>

          {/* Right 4 Columns: Selected Place Rating + All Places List */}
          <aside className="col-span-4 flex flex-col gap-4">
            <section
              className={`bg-surface-container-low/95 border rounded-2xl p-5 flex flex-col gap-3 ${selectedTier.neonCardBorderClass}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-on-surface-variant flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-electric-cyan-text" aria-hidden="true" />
                    <span className="truncate">{selectedStation.fullDistrict}</span>
                  </p>
                  <h2 className="text-xl font-bold text-on-surface mt-0.5">
                    {selectedStation.name}
                  </h2>
                </div>
                <span
                  className={`shrink-0 px-3 py-1 rounded-xl border text-xs font-bold tabular-nums ${selectedTier.badgeClass}`}
                >
                  AQI {selectedStation.aqi} · {selectedTier.shortLabel}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-on-surface-variant">
                {selectedStation.placeSummary}
              </p>

              {selectedStation.isPredicted && selectedStation.predictedSources && (
                <div className="p-3 rounded-xl bg-electric-cyan/12 border border-electric-cyan/35 text-xs">
                  <p className="font-bold text-electric-cyan-text mb-1">
                    Ойролцоох станцуудын жин:
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-on-surface">
                    {selectedStation.predictedSources.map((src) => (
                      <span key={src.name} className="tabular-nums">
                        {src.name}: {src.aqi} ({src.weightPct}%)
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedAssessment.alertLevel !== 'low' && (
                <div className="p-3 rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/40 text-neon-magenta-text text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">{selectedAssessment.actionHeadline}</p>
                    <p className="mt-0.5 text-on-surface-variant">
                      {selectedAssessment.actionDetail}
                    </p>
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/60 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-on-surface-variant">
                    Танд өгөх үнэлгээ
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-xs font-bold ${selectedAssessment.verdictBadgeClass}`}
                  >
                    {selectedAssessment.verdictLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-on-surface-variant">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                    Хөл хөдөлгөөн:{' '}
                    <strong className="text-on-surface">{selectedStation.crowdLevel}</strong>
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    <Star className="w-3.5 h-3.5 text-glowing-amber" aria-hidden="true" />
                    <strong className="text-on-surface">{selectedStation.crowdScore}</strong>/5
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Хугацаа:{' '}
                    <strong className="text-on-surface">{selectedAssessment.stayLimitText}</strong>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateTab('ai')}
                className="w-full py-2.5 px-4 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold hover:opacity-90 transition-opacity cursor-pointer"
              >
                AI-аас энэ газрын талаар асуух
              </button>
            </section>

            {/* Per-Station AI Insight Card synced with clicked station on map */}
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
              compact
            />

            {/* Directory of all 23 places */}
            <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between pb-2 border-b border-outline-variant/45">
                <h3 className="text-base font-bold text-on-surface">
                  Бүх дүүрэг ба газрууд ({filteredPlaces.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onOpenSearch(searchQuery)}
                  className="text-xs font-semibold text-electric-cyan-text hover:underline cursor-pointer"
                >
                  Бүтэн дэлгэцээр →
                </button>
              </div>

              <div className="max-h-[420px] overflow-y-auto divide-y divide-outline-variant/35 pr-1">
                {filteredPlaces.map((place) => {
                  const plTier = getAqiTier(place.aqi);
                  const assessment = evaluateForMedicalProfile(place, medicalConditions);
                  const isSelected = place.id === selectedStation.id;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => onSelectStation(place)}
                      className={`w-full py-2.5 px-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-electric-cyan/12 border border-electric-cyan/40'
                          : 'hover:bg-surface-container border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: plTier.dotColorHex,
                            boxShadow: `0 0 6px ${plTier.dotColorHex}`,
                          }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-on-surface truncate">
                            {place.name}
                          </p>
                          <p className="text-[11px] text-on-surface-variant truncate">
                            {place.category === 'duureg'
                              ? 'Дүүрэг'
                              : place.category === 'crowded'
                              ? 'Олон хүнтэй'
                              : 'Бүс'}{' '}
                            · {place.crowdLevel} ({place.crowdScore}/5)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[11px] font-semibold ${assessment.verdictBadgeClass}`}
                        >
                          {assessment.verdictLabel}
                        </span>
                        <span
                          className={`text-sm font-bold tabular-nums w-8 text-right ${plTier.neonTextClass}`}
                        >
                          {place.aqi}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}
