import { useId, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CloudSnow,
  Compass,
  Droplets,
  ExternalLink,
  Eye,
  Gauge,
  Radio,
  Sun,
  TrendingDown,
  TrendingUp,
  Wind,
} from 'lucide-react';
import {
  OfficialWeatherData,
  Station,
  StatsRange,
  formatPressureMmHg,
  getAqiTier,
  getHistoryStatsSeries,
  getHourlySeriesForStation,
  getWeeklyForecastForStation,
  getWindStrengthLabel,
} from '../data/airQuality';
import { formatUlaanbaatarShortFromIso } from '../utils/time';

interface WeatherViewProps {
  stations: Station[];
  selectedStation: Station;
  officialWeather?: OfficialWeatherData | null;
}

function formatUbShortTime(isoStr?: string | null): string {
  return formatUlaanbaatarShortFromIso(isoStr);
}

export function WeatherView({
  stations,
  selectedStation,
  officialWeather = null,
}: WeatherViewProps) {
  const statsUid = useId().replace(/:/g, '');
  const statsLineGradId = `${statsUid}-line`;
  const statsAreaGradId = `${statsUid}-area`;
  const hourly = getHourlySeriesForStation(selectedStation);
  const weekly = getWeeklyForecastForStation(selectedStation);

  const [selectedHourIdx, setSelectedHourIdx] = useState<number>(Math.min(7, hourly.length - 1));
  const [statsRange, setStatsRange] = useState<StatsRange>('7d');
  const [selectedNamemCity, setSelectedNamemCity] = useState<string>('Улаанбаатар');

  const namemStations = officialWeather?.namemStations ?? [];
  const activeNamemStation = useMemo(() => {
    if (namemStations.length === 0) return null;
    return (
      namemStations.find((s) => s.city === selectedNamemCity) ??
      namemStations.find((s) => s.city === 'Улаанбаатар') ??
      namemStations[0] ??
      null
    );
  }, [namemStations, selectedNamemCity]);

  const statsBundle = useMemo(
    () => getHistoryStatsSeries(selectedStation, statsRange),
    [selectedStation, statsRange]
  );

  const districtComparison = useMemo(
    () =>
      stations
        .filter((s) => s.category === 'duureg')
        .sort((a, b) => a.aqi - b.aqi),
    [stations]
  );

  // Hourly Temperature Chart geometry
  const minTemp = Math.min(...hourly.map((h) => h.temp)) - 2;
  const maxTemp = Math.max(...hourly.map((h) => h.temp)) + 2;
  const tempRange = Math.max(1, maxTemp - minTemp);

  const width = 620;
  const height = 160;
  const padL = 34;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const getX = (i: number) =>
    hourly.length > 1 ? padL + (i / (hourly.length - 1)) * plotW : padL + plotW / 2;
  const getTempY = (t: number) => padT + plotH - ((t - minTemp) / tempRange) * plotH;

  const tempPath = hourly
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getTempY(h.temp).toFixed(1)}`)
    .join(' ');

  // History Stats Chart geometry
  const statMaxAqi = Math.max(220, ...statsBundle.points.map((p) => p.aqi));
  const statW = 540;
  const statH = 175;
  const sPadL = 34;
  const sPadR = 16;
  const sPadT = 20;
  const sPadB = 28;
  const sPlotW = statW - sPadL - sPadR;
  const sPlotH = statH - sPadT - sPadB;
  const getStatX = (i: number) =>
    statsBundle.points.length > 1
      ? sPadL + (i / (statsBundle.points.length - 1)) * sPlotW
      : sPadL + sPlotW / 2;
  const getStatY = (val: number) => sPadT + sPlotH - (val / statMaxAqi) * sPlotH;

  const statLinePath = statsBundle.points
    .map(
      (pt, i) => `${i === 0 ? 'M' : 'L'} ${getStatX(i).toFixed(1)} ${getStatY(pt.aqi).toFixed(1)}`
    )
    .join(' ');
  const statAreaPath = `${statLinePath} L ${getStatX(statsBundle.points.length - 1).toFixed(1)} ${(
    sPadT + sPlotH
  ).toFixed(1)} L ${getStatX(0).toFixed(1)} ${(sPadT + sPlotH).toFixed(1)} Z`;

  const isWindFavorable = selectedStation.wind >= 3;
  const activeHourPoint = hourly[selectedHourIdx] ?? hourly[0];

  return (
    <div className="flex-1 w-full max-w-md md:max-w-[1160px] mx-auto px-4 md:px-5 pt-6 pb-28 md:pb-12 flex flex-col gap-6">
      {/* Header + Forecast Trend Pill */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-on-surface-variant">
            {selectedStation.fullDistrict} · Шинэчилсэн: {selectedStation.updatedAt}
            {selectedStation.sourceNote ? ` · ${selectedStation.sourceNote}` : ''}
          </p>
          <h1 className="text-[28px] md:text-[32px] leading-[38px] font-bold tracking-[-0.02em] text-on-surface mt-0.5">
            Цаг агаар, Урьдчилсан мэдээ & Статистик
          </h1>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold self-start md:self-auto ${
            isWindFavorable
              ? 'bg-vivid-lime/15 border-vivid-lime/45 text-vivid-lime-text neon-glow-lime'
              : 'bg-glowing-amber/15 border-glowing-amber/45 text-glowing-amber-text neon-glow-amber'
          }`}
        >
          {isWindFavorable ? (
            <TrendingDown className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {isWindFavorable
              ? 'Салхитай тул оройдоо агаар сийрэгжих хандлагатай'
              : 'Салхи тогтуун тул оройдоо утаа өтгөрөх төлөвтэй'}
          </span>
        </div>
      </section>

      {/* Current Weather Hero + Hourly Temp/Wind Graphic */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-surface-container-low/95 border border-glowing-amber/45 neon-glow-amber rounded-2xl p-5 md:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-electric-cyan-text">
                {selectedStation.name}
              </p>
              <div className="text-[60px] leading-[64px] font-bold text-on-surface tracking-tight tabular-nums mt-1">
                {selectedStation.temp}°C
              </div>
              <p className="text-base font-semibold text-on-surface mt-1">
                {selectedStation.weatherCondition}
              </p>
              <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                Мэдрэгдэх температур: {selectedStation.feelsLike}°C
              </p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-glowing-amber/15 border border-glowing-amber/45 text-glowing-amber-text flex items-center justify-center shrink-0">
              {selectedStation.weatherCondition.includes('цас') ? (
                <CloudSnow className="w-7 h-7" aria-hidden="true" />
              ) : (
                <Sun className="w-7 h-7" aria-hidden="true" />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-outline-variant/45">
            <div className="flex items-center gap-2.5">
              <Wind className="w-4 h-4 text-vivid-lime-text shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs text-on-surface-variant">Салхи</p>
                <p className="text-sm font-bold text-on-surface tabular-nums">
                  {selectedStation.wind} м/с · {getWindStrengthLabel(selectedStation.wind)} ({selectedStation.windDir})
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Droplets className="w-4 h-4 text-electric-cyan-text shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs text-on-surface-variant">Чийгшил</p>
                <p className="text-sm font-bold text-on-surface tabular-nums">
                  {selectedStation.humidity}%
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Gauge className="w-4 h-4 text-deep-violet-text shrink-0" aria-hidden="true" />
              <div title={`Агаарын даралт (${selectedStation.pressure} гПа)`}>
                <p className="text-xs text-on-surface-variant">Даралт</p>
                <p className="text-sm font-bold text-on-surface tabular-nums">
                  {formatPressureMmHg(selectedStation.pressure)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Eye className="w-4 h-4 text-neon-magenta-text shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs text-on-surface-variant">Үзэгдэх орчин</p>
                <p className="text-sm font-bold text-on-surface tabular-nums">
                  {selectedStation.visibilityKm} км
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Hourly Temperature & Wind Graphic */}
        <div className="lg:col-span-7 bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                Цаг тутмын температур ба салхи
              </h2>
              <p className="text-xs text-on-surface-variant">
                Шөнөдөө температур буурч, салхи тогтуун болох үед утаа нэмэгддэг
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-electric-cyan-text shrink-0">
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>{selectedStation.windDir}</span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none"
            role="img"
            aria-label="Цаг тутмын температур ба салхины график"
          >
            {hourly.map((h, i) => {
              const cx = getX(i);
              const barH = Math.min(48, h.wind * 11);
              return (
                <rect
                  key={`wind-${h.hour}`}
                  x={cx - 8}
                  y={padT + plotH - barH}
                  width={16}
                  height={barH}
                  rx={4}
                  fill="var(--neon-lime)"
                  fillOpacity="0.28"
                />
              );
            })}

            <path
              d={tempPath}
              fill="none"
              stroke="var(--neon-cyan)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {hourly.map((h, i) => {
              const cx = getX(i);
              const cy = getTempY(h.temp);
              return (
                <g key={h.hour}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r="3.5"
                    fill="var(--color-surface-container-lowest)"
                    stroke="var(--neon-cyan)"
                    strokeWidth="2"
                  />
                  {i % 2 === 0 && (
                    <>
                      <text
                        x={cx}
                        y={cy - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="var(--color-on-surface)"
                        className="tabular-nums"
                      >
                        {h.temp}°
                      </text>
                      <text
                        x={cx}
                        y={height - 6}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--color-on-surface-variant)"
                        className="tabular-nums"
                      >
                        {h.hour}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-xs text-on-surface-variant pt-1 border-t border-outline-variant/45">
            <span className="text-electric-cyan-text font-medium">Шугам: Температур (°C)</span>
            <span className="text-vivid-lime-text font-medium">Багана: Салхины хурд (м/с)</span>
          </div>
        </div>
      </section>

      {/* Албан ёсны цаг агаарын мэдээ (ЦУОШГ weather.gov.mn · WMO #229 · METAR ZMUB/ZMCK) */}
      {officialWeather && (
        <section className="bg-surface-container-low/95 border border-electric-cyan/40 rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 border-b border-outline-variant/45">
            <div>
              <h2 className="text-base md:text-lg font-bold text-on-surface flex items-center gap-2">
                <Building2 className="w-4 h-4 text-electric-cyan-text shrink-0" aria-hidden="true" />
                Улаанбаатарын албан ёсны цаг агаарын эх сурвалжууд
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Монгол Улсын ЦУОШГ (weather.gov.mn), Дэлхийн цаг уурын байгууллага (WMO) ба нисэхийн метео ажиглалт
              </p>
            </div>
            {officialWeather.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {officialWeather.sources.map((src) => (
                  <a
                    key={src.name}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-electric-cyan-text hover:underline"
                  >
                    <span>{src.name}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Live METAR Synoptic Stations (ZMUB & ZMCK) */}
          {officialWeather.metarStations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {officialWeather.metarStations.map((metar) => (
                <div
                  key={metar.icao}
                  className="rounded-xl bg-surface-container border border-outline-variant/60 p-4 flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-electric-cyan-text flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{metar.name}</span>
                      </p>
                      <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                        Ажиглалт: {formatUbShortTime(metar.reportTime)} (УБ цаг) · {metar.condition}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-2xl font-bold text-on-surface tabular-nums">
                        {metar.temp}°C
                      </span>
                      <p className="text-[11px] text-on-surface-variant tabular-nums">
                        Мэдрэгдэх {metar.feelsLike}°C
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-outline-variant/40 text-xs tabular-nums">
                    <div>
                      <span className="text-[11px] text-on-surface-variant block">Салхи</span>
                      <span className="font-bold text-on-surface">
                        {metar.windMs} м/с · {metar.windDir}
                      </span>
                    </div>
                    <div title={metar.pressureHpa !== null ? `${metar.pressureHpa} гПа` : undefined}>
                      <span className="text-[11px] text-on-surface-variant block">Даралт</span>
                      <span className="font-bold text-on-surface">
                        {metar.pressureHpa !== null ? formatPressureMmHg(metar.pressureHpa) : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-on-surface-variant block">Үзэгдэлт</span>
                      <span className="font-bold text-on-surface">
                        {metar.visibilityKm !== null ? `${metar.visibilityKm} км` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-on-surface-variant block">Шүүдэр цэг</span>
                      <span className="font-bold text-on-surface">
                        {metar.dewPoint !== null ? `${metar.dewPoint}°C` : '—'}
                        {metar.humidity !== null ? ` (${metar.humidity}%)` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Official NAMEM (weather.gov.mn) Capital Zone Selector + 5-day Official Table */}
          {activeNamemStation && (
            <div className="flex flex-col gap-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface">
                  ЦУОШГ · Нийслэлийн бүсийн 5 хоногийн албан ёсны мэдээ
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {namemStations.map((ns) => {
                    const isSelectedCity = ns.city === activeNamemStation.city;
                    return (
                      <button
                        key={ns.city}
                        type="button"
                        onClick={() => setSelectedNamemCity(ns.city)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                          isSelectedCity
                            ? 'bg-electric-cyan text-[#0f172a] border-electric-cyan'
                            : 'bg-surface-container text-on-surface-variant border-outline-variant/55 hover:text-on-surface'
                        }`}
                      >
                        {ns.city}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {activeNamemStation.days.slice(0, 5).map((d) => (
                  <div
                    key={`${activeNamemStation.city}-${d.date}`}
                    className="rounded-xl bg-surface-container border border-outline-variant/55 p-3 flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <span className="font-bold text-on-surface tabular-nums">
                        {d.date.slice(5).replace('-', '.')}
                      </span>
                      {d.precipProbDay !== null && d.precipProbDay > 0 && (
                        <span className="text-[11px] font-semibold text-electric-cyan-text tabular-nums">
                          {d.precipProbDay}% хур
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-on-surface-variant truncate">
                      {d.phenoDay || d.phenoNight || 'Цэлмэг'}
                    </p>
                    <div className="flex items-baseline justify-between gap-1 pt-1 border-t border-outline-variant/35 tabular-nums">
                      <span className="text-sm font-bold text-on-surface">
                        {d.tempDay !== null ? `${d.tempDay}°` : '—'}
                        <span className="text-xs font-normal text-on-surface-variant">
                          {' '}
                          / {d.tempNight !== null ? `${d.tempNight}°` : '—'}
                        </span>
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        {d.windDay ?? d.windNight ?? '—'} м/с
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Цагийн урьдчилсан мэдээ (Interactive Hourly Neon Cards Strip) */}
      <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-outline-variant/45">
          <div>
            <h2 className="text-base md:text-lg font-bold text-on-surface">
              Цагийн урьдчилсан мэдээ
            </h2>
            <p className="text-xs text-on-surface-variant">
              Цаг дээр дарж тухайн цагийн AQI болон салхины хүлээгдэж буй төлөвийг харна уу
            </p>
          </div>
          {activeHourPoint && (
            <div className="flex items-center gap-2 text-xs tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 font-bold text-electric-cyan-text">
                {activeHourPoint.hour} · AQI {activeHourPoint.aqi}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant/55 text-on-surface-variant">
                Салхи {activeHourPoint.wind} м/с
              </span>
            </div>
          )}
        </div>

        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar snap-x">
          {hourly.map((pt, idx) => {
            const ptTier = getAqiTier(pt.aqi);
            const isSelected = idx === selectedHourIdx;
            return (
              <button
                key={pt.hour}
                type="button"
                onClick={() => setSelectedHourIdx(idx)}
                className={`snap-start shrink-0 min-w-[92px] p-3 rounded-2xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-electric-cyan/12 border-electric-cyan neon-glow-cyan'
                    : 'bg-surface-container border-outline-variant/55 hover:border-electric-cyan/45'
                }`}
              >
                <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                  {pt.hour}
                </span>
                <span className="text-base font-bold text-on-surface tabular-nums">
                  {pt.temp}°C
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-bold tabular-nums ${ptTier.badgeClass}`}
                >
                  AQI {pt.aqi}
                </span>
                <span className="text-[10px] text-on-surface-variant tabular-nums">
                  {pt.wind} м/с
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 7 хоногийн урьдчилсан мэдээ (Gradient Range Bars) */}
      <section className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/45">
          <h2 className="text-base md:text-lg font-bold text-on-surface">
            7 хоногийн урьдчилсан мэдээ
          </h2>
          {officialWeather && (
            <span className="text-xs text-on-surface-variant">
              1–5 дахь өдөр: ЦУОШГ · 6–7 дахь өдөр: Open-Meteo
            </span>
          )}
        </div>
        <div className="divide-y divide-outline-variant/40">
          {weekly.map((day) => {
            const tier = getAqiTier(day.expectedAqi);
            const minRange = Math.max(12, Math.round(day.expectedAqi * 0.72));
            const maxRange = Math.min(350, Math.round(day.expectedAqi * 1.18));
            const fillWidthPct = Math.max(18, Math.min(100, Math.round((day.expectedAqi / 240) * 100)));
            return (
              <div
                key={day.day}
                className="py-3 grid grid-cols-12 items-center gap-2.5 text-sm"
              >
                <span className="col-span-3 md:col-span-2 font-bold text-on-surface">
                  {day.day}
                </span>
                <div className="col-span-4 md:col-span-3 min-w-0">
                  <span className="block text-xs md:text-sm text-on-surface-variant truncate">
                    {day.condition}
                  </span>
                  {(day.source || (day.precipProb !== null && day.precipProb !== undefined && day.precipProb > 0)) && (
                    <span className="block text-[11px] text-on-surface-variant/80 truncate tabular-nums">
                      {day.source ?? ''}
                      {day.precipProb !== null && day.precipProb !== undefined && day.precipProb > 0
                        ? ` · Хур ${day.precipProb}%`
                        : ''}
                    </span>
                  )}
                </div>
                <div className="hidden md:flex col-span-3 items-center gap-2">
                  <span className="text-[11px] text-on-surface-variant tabular-nums w-7">
                    {minRange}
                  </span>
                  <div className="flex-1 h-2 bg-surface-container-highest rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-aqi-good via-glowing-amber to-neon-magenta"
                      style={{ width: `${fillWidthPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-on-surface-variant tabular-nums w-7 text-right">
                    {maxRange}
                  </span>
                </div>
                <span className="col-span-2 text-right font-bold text-on-surface tabular-nums">
                  {day.high}° / {day.low}°
                </span>
                <div className="col-span-3 md:col-span-2 flex justify-end">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg border text-xs font-bold tabular-nums ${tier.badgeClass}`}
                  >
                    AQI ~{day.expectedAqi}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Түүх ба Статистик (Interactive 7 хоног / 1 сар / 1 жил Analytics) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-on-surface flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-electric-cyan-text" aria-hidden="true" />
              Түүх ба Статистик
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">{statsBundle.subtitle}</p>
          </div>
          <div className="flex items-center gap-1 bg-surface-container p-1 rounded-xl border border-outline-variant/55">
            {(
              [
                { id: '7d', label: '7 хоног' },
                { id: '1m', label: '1 сар' },
                { id: '1y', label: '1 жил' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatsRange(btn.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  statsRange === btn.id
                    ? 'bg-electric-cyan text-[#0f172a] neon-glow-cyan'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7-col: Neon Trend SVG Chart */}
          <div className="lg:col-span-7 bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-on-surface">
                {selectedStation.name} · Дундаж чиг хандлага
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-electric-cyan/15 border border-electric-cyan/40 text-xs font-bold text-electric-cyan-text tabular-nums">
                Дундаж AQI {statsBundle.avgAqi}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${statW} ${statH}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label="Түүхэн AQI статистик график"
            >
              <defs>
                <linearGradient id={statsLineGradId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--neon-cyan)" />
                  <stop offset="50%" stopColor="var(--neon-violet)" />
                  <stop offset="100%" stopColor="var(--neon-magenta)" />
                </linearGradient>
                <linearGradient id={statsAreaGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--neon-cyan)" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="var(--neon-magenta)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 50, 100, 150, 200].map((tick) => {
                if (tick > statMaxAqi) return null;
                const y = getStatY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={sPadL}
                      y1={y}
                      x2={statW - sPadR}
                      y2={y}
                      stroke="var(--color-outline-variant)"
                      strokeDasharray="3 3"
                      strokeOpacity="0.45"
                    />
                    <text
                      x={sPadL - 6}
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

              <path d={statAreaPath} fill={`url(#${statsAreaGradId})`} />
              <path
                d={statLinePath}
                fill="none"
                stroke={`url(#${statsLineGradId})`}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {statsBundle.points.map((pt, i) => {
                const cx = getStatX(i);
                const cy = getStatY(pt.aqi);
                const dotFill =
                  pt.highlight === 'min'
                    ? 'var(--neon-lime)'
                    : pt.highlight === 'max'
                    ? 'var(--neon-magenta)'
                    : 'var(--neon-cyan)';
                return (
                  <g key={pt.label}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={pt.highlight ? 5 : 3.5}
                      fill={dotFill}
                      stroke="var(--color-surface-container-low)"
                      strokeWidth="2"
                    />
                    <text
                      x={cx}
                      y={cy - 9}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--color-on-surface)"
                      className="tabular-nums"
                    >
                      {pt.aqi}
                    </text>
                    <text
                      x={cx}
                      y={statH - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--color-on-surface-variant)"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right 5-col: 2x2 Summary Stat Cards */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-surface-container-low/95 border border-vivid-lime/45 neon-glow-lime p-4 flex flex-col justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface-variant">
                Хамгийн цэвэр үе
              </span>
              <span className="text-base font-bold text-vivid-lime-text tabular-nums">
                {statsBundle.cleanestLabel}
              </span>
            </div>
            <div className="rounded-2xl bg-surface-container-low/95 border border-neon-magenta/45 neon-glow-magenta p-4 flex flex-col justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface-variant">
                Хамгийн бохир үе
              </span>
              <span className="text-base font-bold text-neon-magenta-text tabular-nums">
                {statsBundle.dirtiestLabel}
              </span>
            </div>
            <div className="rounded-2xl bg-surface-container-low/95 border border-electric-cyan/45 neon-glow-cyan p-4 flex flex-col justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface-variant">
                Дундаж нарийн тоос (PM2.5)
              </span>
              <span className="text-xl font-bold text-electric-cyan-text tabular-nums">
                {statsBundle.avgPm25} мкг/м³
              </span>
            </div>
            <div className="rounded-2xl bg-surface-container-low/95 border border-glowing-amber/45 neon-glow-amber p-4 flex flex-col justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface-variant">
                Цэвэр агаарын хувь
              </span>
              <span className="text-xl font-bold text-glowing-amber-text tabular-nums">
                {statsBundle.cleanHoursPct}%
              </span>
            </div>
          </div>
        </div>

        {/* Дүүргүүдийн харьцуулалт */}
        <div className="bg-surface-container-low/95 border border-outline-variant/65 rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
              <Activity className="w-4 h-4 text-electric-cyan-text" aria-hidden="true" />
              9 дүүргийн харьцуулалт (Одоогийн байдлаар)
            </h3>
            <span className="text-xs text-on-surface-variant">Цэвэрээс их рүү</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {districtComparison.map((dist) => {
              const dTier = getAqiTier(dist.aqi);
              const barPct = Math.max(10, Math.min(100, Math.round((dist.aqi / 240) * 100)));
              return (
                <div key={dist.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-on-surface">{dist.name}</span>
                    <span className={`font-bold tabular-nums ${dTier.neonTextClass}`}>
                      AQI {dist.aqi} · {dTier.shortLabel}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: dTier.dotColorHex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
