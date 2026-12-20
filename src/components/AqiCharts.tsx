import { useId, useState } from 'react';
import type { AirReadingPoint } from '../contexts/FirebaseContext';
import {
  CityAirSummary,
  MedicalConditionId,
  Station,
  evaluateForMedicalProfile,
  getAqiTier,
  getHourlySeriesForStation,
} from '../data/airQuality';

interface HourlyAqiChartProps {
  station: Station;
  medicalConditions: MedicalConditionId[];
}

export function HourlyAqiChart({ station, medicalConditions }: HourlyAqiChartProps) {
  const chartUid = useId().replace(/:/g, '');
  const lineGradId = `${chartUid}-line`;
  const areaGradId = `${chartUid}-area`;
  const series = getHourlySeriesForStation(station);
  const assessment = evaluateForMedicalProfile(station, medicalConditions);
  const [hoveredIdx, setHoveredIdx] = useState<number>(Math.min(7, series.length - 1));

  const maxAqi = Math.max(250, ...series.map((p) => p.aqi), assessment.dangerLimit + 20);
  const width = 620;
  const height = 180;
  const padLeft = 36;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number) =>
    series.length > 1 ? padLeft + (idx / (series.length - 1)) * plotW : padLeft + plotW / 2;
  const getY = (val: number) => padTop + plotH - (Math.min(val, maxAqi) / maxAqi) * plotH;

  const linePath = series
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.aqi).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${getX(series.length - 1).toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const safeLineY = getY(assessment.safeLimit);
  const activePoint = series[hoveredIdx] ?? series[series.length - 1];

  return (
    <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 md:p-5 flex flex-col justify-between gap-3 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/45">
        <div>
          <h2 className="text-base font-bold text-on-surface">Станцын дэлгэрэнгүй график</h2>
          <p className="text-xs text-on-surface-variant">
            {station.name} · 24 цагийн өөрчлөлт (Хязгаар: ≤ {assessment.safeLimit})
          </p>
        </div>
        {activePoint && (
          <div className="flex items-center gap-2 text-xs tabular-nums">
            <span className="px-2 py-1 rounded-lg bg-surface-container border border-outline-variant/60 text-on-surface-variant">
              {activePoint.hour}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 font-bold text-electric-cyan-text">
              AQI {activePoint.aqi}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-neon-magenta/15 border border-neon-magenta/40 font-bold text-neon-magenta-text">
              PM2.5: {activePoint.pm25}
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          role="img"
          aria-label={`${station.name} 24 цагийн агаарын чанарын график`}
        >
          <defs>
            <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--neon-cyan)" />
              <stop offset="60%" stopColor="var(--neon-magenta)" />
              <stop offset="100%" stopColor="var(--neon-coral)" />
            </linearGradient>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--neon-cyan)" stopOpacity="0.28" />
              <stop offset="55%" stopColor="var(--neon-magenta)" stopOpacity="0.1" />
              <stop offset="100%" stopColor="var(--neon-magenta)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 50, 100, 150, 200, 250].map((tick) => {
            if (tick > maxAqi) return null;
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--color-outline-variant)"
                  strokeOpacity="0.45"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--color-on-surface-variant)"
                  className="tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          <line
            x1={padLeft}
            y1={safeLineY}
            x2={width - padRight}
            y2={safeLineY}
            stroke="var(--neon-coral)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            strokeOpacity="0.85"
          />
          <text
            x={width - padRight}
            y={Math.max(12, safeLineY - 5)}
            textAnchor="end"
            fontSize="10"
            fontWeight="700"
            fill="var(--neon-magenta-text)"
          >
            Хязгаар ({assessment.safeLimit})
          </text>

          <path d={areaPath} fill={`url(#${areaGradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={`url(#${lineGradId})`}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {series.map((pt, idx) => {
            const cx = getX(idx);
            const cy = getY(pt.aqi);
            const isHovered = idx === hoveredIdx;
            return (
              <g
                key={pt.hour}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={cx - plotW / series.length / 2}
                  y={padTop}
                  width={plotW / series.length}
                  height={plotH + padBottom}
                  fill="transparent"
                />
                {isHovered && (
                  <>
                    <line
                      x1={cx}
                      y1={padTop}
                      x2={cx}
                      y2={padTop + plotH}
                      stroke="var(--neon-cyan)"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={9}
                      fill="var(--neon-cyan)"
                      fillOpacity="0.22"
                    />
                  </>
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5 : 3}
                  fill={
                    isHovered ? 'var(--neon-cyan)' : 'var(--color-surface-container-lowest)'
                  }
                  stroke={isHovered ? '#ffffff' : 'var(--neon-cyan-text)'}
                  strokeWidth="2"
                />
                {idx % 2 === 0 && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill={
                      isHovered
                        ? 'var(--neon-cyan-text)'
                        : 'var(--color-on-surface-variant)'
                    }
                    fontWeight={isHovered ? '700' : '400'}
                    className="tabular-nums"
                  >
                    {pt.hour}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

interface PlacesComparisonChartProps {
  stations: Station[];
  selectedStationId: string;
  medicalConditions: MedicalConditionId[];
  onSelectStation: (station: Station) => void;
}

export function PlacesComparisonChart({
  stations,
  selectedStationId,
  medicalConditions,
  onSelectStation,
}: PlacesComparisonChartProps) {
  const [tab, setTab] = useState<'all' | 'duureg' | 'crowded' | 'area'>('all');

  const items = [...stations]
    .filter((s) => (tab === 'all' ? true : s.category === tab))
    .sort((a, b) => a.aqi - b.aqi);

  const maxAqi = Math.max(...items.map((s) => s.aqi), 220);

  return (
    <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 md:p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/45">
        <div>
          <h2 className="text-base md:text-lg font-bold text-on-surface">
            Бүх бүс ба газруудын харьцуулалт ({items.length})
          </h2>
          <p className="text-xs text-on-surface-variant">
            9 дүүрэг, алдартай газрууд ба ойр орчмын бүсүүдийн бодит индекс
          </p>
        </div>
        <div className="flex items-center gap-1 bg-surface-container p-1 rounded-xl">
          {(
            [
              { id: 'all', label: `Бүгд (${stations.length})` },
              { id: 'duureg', label: '9 Дүүрэг' },
              { id: 'crowded', label: 'Олон хүнтэй' },
              { id: 'area', label: 'Бүсүүд' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setTab(btn.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                tab === btn.id
                  ? 'bg-electric-cyan text-[#0f172a]'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-h-[340px] overflow-y-auto pr-1 flex flex-col gap-2">
        {items.map((place) => {
          const tier = getAqiTier(place.aqi);
          const assessment = evaluateForMedicalProfile(place, medicalConditions);
          const pct = Math.max(8, Math.round((place.aqi / maxAqi) * 100));
          const isSelected = place.id === selectedStationId;

          return (
            <button
              key={place.id}
              type="button"
              onClick={() => onSelectStation(place)}
              className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-electric-cyan/10 border-electric-cyan/50 neon-glow-cyan'
                  : 'hover:bg-surface-container border-transparent'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                <span className="font-semibold text-on-surface truncate flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: tier.dotColorHex,
                      boxShadow: `0 0 6px ${tier.dotColorHex}`,
                    }}
                  />
                  <span className="truncate">{place.name}</span>
                  <span className="text-on-surface-variant font-normal">
                    · {place.crowdLevel}
                  </span>
                </span>
                <span className="shrink-0 flex items-center gap-2 tabular-nums">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${assessment.verdictBadgeClass}`}
                  >
                    {assessment.verdictLabel}
                  </span>
                  <span className={`font-bold min-w-[2rem] text-right ${tier.neonTextClass}`}>
                    {place.aqi}
                  </span>
                </span>
              </div>
              <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: tier.dotColorHex,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface ReadingsHistoryMiniChartProps {
  readings: AirReadingPoint[];
  citySummary?: CityAirSummary | null;
}

export function ReadingsHistoryMiniChart({
  readings,
  citySummary = null,
}: ReadingsHistoryMiniChartProps) {
  const miniUid = useId().replace(/:/g, '');
  const areaGradId = `${miniUid}-readings-area`;
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const firstReading = readings[0] ?? null;
  const latestReading = readings.length > 0 ? (readings[readings.length - 1] ?? null) : null;
  const displayIdx =
    activeIdx !== null && activeIdx < readings.length
      ? activeIdx
      : Math.max(0, readings.length - 1);
  const focusPoint = readings[displayIdx] ?? null;

  const displayAvg = focusPoint?.avgAqi ?? citySummary?.avgAqi ?? null;
  const displayTier = displayAvg !== null ? getAqiTier(displayAvg) : null;

  const width = 320;
  const height = 104;
  const padX = 12;
  const padTop = 14;
  const padBottom = 18;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(
    180,
    ...(readings.length > 0 ? readings.map((r) => r.avgAqi + 25) : [180])
  );
  const minVal = 0;

  const getX = (idx: number) =>
    readings.length > 1 ? padX + (idx / (readings.length - 1)) * plotW : padX + plotW / 2;
  const getY = (val: number) =>
    padTop + plotH - ((val - minVal) / Math.max(1, maxVal - minVal)) * plotH;

  const linePath =
    readings.length >= 2
      ? readings
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.avgAqi).toFixed(1)}`)
          .join(' ')
      : '';
  const areaPath =
    readings.length >= 2
      ? `${linePath} L ${getX(readings.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(
          1
        )} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const minAvg = readings.length > 0 ? Math.min(...readings.map((r) => r.avgAqi)) : null;
  const maxAvg = readings.length > 0 ? Math.max(...readings.map((r) => r.avgAqi)) : null;

  return (
    <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-4 md:p-5 flex flex-col justify-between gap-3 h-full">
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-outline-variant/45">
        <div>
          <h2 className="text-sm font-bold text-on-surface">24 цагийн түүх (Хотын дундаж)</h2>
          <p className="text-[11px] text-on-surface-variant">
            {readings.length > 0
              ? `Firestore readings · ${readings.length} бичлэг`
              : 'Сүүлийн 24 цагийн дундаж AQI'}
          </p>
        </div>
        {displayAvg !== null && displayTier && (
          <div className="flex flex-col items-end shrink-0">
            <span className={`text-lg font-bold tabular-nums leading-none ${displayTier.neonTextClass}`}>
              {displayAvg}
            </span>
            <span className="text-[10px] font-semibold text-on-surface-variant mt-0.5">
              {focusPoint ? focusPoint.timeLabel : citySummary?.level || displayTier.shortLabel}
            </span>
          </div>
        )}
      </div>

      {readings.length >= 2 ? (
        <div className="flex flex-col gap-2">
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label="Сүүлийн 24 цагийн хотын дундаж AQI график"
            >
              <defs>
                <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--neon-cyan)" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="var(--neon-cyan)" stopOpacity="0" />
                </linearGradient>
              </defs>

              {[50, 100, 150].map((tick) => {
                if (tick > maxVal) return null;
                const y = getY(tick);
                return (
                  <line
                    key={tick}
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="var(--color-outline-variant)"
                    strokeOpacity="0.4"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}

              <path d={areaPath} fill={`url(#${areaGradId})`} />
              <path
                d={linePath}
                fill="none"
                stroke="var(--neon-cyan)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {readings.map((pt, idx) => {
                const cx = getX(idx);
                const cy = getY(pt.avgAqi);
                const ptTier = getAqiTier(pt.avgAqi);
                const isActive = idx === displayIdx;
                return (
                  <g
                    key={pt.id}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => setActiveIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - plotW / readings.length / 2}
                      y={0}
                      width={plotW / readings.length}
                      height={height}
                      fill="transparent"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isActive ? 4.5 : 2.5}
                      fill={ptTier.dotColorHex}
                      stroke="var(--color-surface-container-low)"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              })}

              <text
                x={padX}
                y={height - 3}
                fontSize="9.5"
                fill="var(--color-on-surface-variant)"
                className="tabular-nums"
              >
                {firstReading?.timeLabel}
              </text>
              <text
                x={width - padX}
                y={height - 3}
                textAnchor="end"
                fontSize="9.5"
                fill="var(--color-on-surface-variant)"
                className="tabular-nums"
              >
                {latestReading?.timeLabel}
              </text>
            </svg>
          </div>

          <div className="flex items-center justify-between text-[11px] text-on-surface-variant tabular-nums pt-1 border-t border-outline-variant/40">
            <span>Бага: <strong className="text-vivid-lime-text">{minAvg}</strong></span>
            <span>Их: <strong className="text-neon-magenta-text">{maxAvg}</strong></span>
            <span>
              {focusPoint?.stationCount ? `${focusPoint.stationCount} станц` : 'Дундаж'}
            </span>
          </div>
        </div>
      ) : readings.length === 1 && latestReading ? (
        <div className="rounded-xl bg-surface-container border border-outline-variant/55 p-3 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-on-surface">{latestReading.timeLabel} бичлэг</span>
            <span className="font-bold text-electric-cyan-text tabular-nums">
              AQI {latestReading.avgAqi}
            </span>
          </div>
          <p className="text-[11px] text-on-surface-variant leading-relaxed">
            {latestReading.level} · {latestReading.stationCount} станцын дундаж. Дараагийн 10 минут тутмын хэмжилт нэмэгдэхэд график зурагдана.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-surface-container border border-outline-variant/55 p-3 text-[11px] text-on-surface-variant leading-relaxed">
          {citySummary ? (
            <div className="flex flex-col gap-1">
              <span>
                Одоогийн хотын дундаж: <strong className="text-on-surface">AQI {citySummary.avgAqi}</strong> ({citySummary.level})
              </span>
              <span>Сүүлийн 24 цагийн түүх readings санд хуримтлагдаж эхэлж байна.</span>
            </div>
          ) : (
            <span>
              Сүүлийн 24 цагийн дундаж AQI түүх `/api/air` шинэчлэгдэх бүрт автоматаар хадгалагдана.
            </span>
          )}
        </div>
      )}
    </section>
  );
}

