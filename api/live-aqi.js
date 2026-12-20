/**
 * @typedef {{ fetchedAt: number; payload: Record<string, unknown> }} LiveAqiCache
 * @typedef {{
 *   icao: string;
 *   name: string;
 *   temp: number;
 *   feelsLike: number;
 *   dewPoint: number | null;
 *   humidity: number | null;
 *   windMs: number;
 *   windDir: string;
 *   pressureHpa: number | null;
 *   visibilityKm: number | null;
 *   condition: string;
 *   reportTime: string;
 *   rawMetar: string;
 * }} MetarStationReading
 * @typedef {{
 *   date: string;
 *   tempDay: number | null;
 *   tempNight: number | null;
 *   phenoDay: string;
 *   phenoNight: string;
 *   windDay: number | null;
 *   windNight: number | null;
 *   precipProbDay: number | null;
 *   precipProbNight: number | null;
 * }} NamemForecastDay
 * @typedef {{
 *   city: string;
 *   days: NamemForecastDay[];
 * }} NamemStationForecast
 * @typedef {{
 *   date: string;
 *   high: number | null;
 *   low: number | null;
 *   condition: string;
 *   nightCondition?: string;
 *   windMs: number | null;
 *   precipProbDay: number | null;
 *   source: string;
 * }} OfficialForecastDay
 */

/** @type {LiveAqiCache | null} */
let liveCache = null;
const LIVE_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * @param {unknown} v
 * @returns {number | null}
 */
function toFiniteNum(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const parsed = Number(v.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * @param {number | null | undefined} deg
 * @returns {string}
 */
function windDegToMn(deg) {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return 'Тогтуун';
  const dirs = ['Х', 'ЗХ', 'З', 'ЗӨ', 'Ө', 'БӨ', 'Б', 'БХ'];
  const idx = ((Math.round(deg / 45) % 8) + 8) % 8;
  return dirs[idx] ?? 'БХ';
}

/**
 * @param {number} tempC
 * @param {number} windMs
 * @returns {number}
 */
function computeFeelsLike(tempC, windMs) {
  const vKmh = windMs * 3.6;
  if (tempC <= 10 && vKmh >= 4.8) {
    const wc =
      13.12 +
      0.6215 * tempC -
      11.37 * Math.pow(vKmh, 0.16) +
      0.3965 * tempC * Math.pow(vKmh, 0.16);
    return Math.round(wc);
  }
  return Math.round(tempC);
}

/**
 * @param {number} tempC
 * @param {number | null} dewpC
 * @returns {number | null}
 */
function computeRelativeHumidity(tempC, dewpC) {
  if (dewpC === null || !Number.isFinite(dewpC)) return null;
  const es = Math.exp((17.625 * tempC) / (243.04 + tempC));
  const e = Math.exp((17.625 * dewpC) / (243.04 + dewpC));
  if (es <= 0) return null;
  return Math.max(5, Math.min(100, Math.round((e / es) * 100)));
}

/**
 * @param {string} rawOb
 * @param {string | undefined} cover
 * @returns {string}
 */
function parseMetarConditionMn(rawOb, cover) {
  const upper = rawOb.toUpperCase();
  /** @type {string} */
  let sky = 'Цэлмэг';
  if (upper.includes('OVC') || cover === 'OVC') sky = 'Үүлэрхэг';
  else if (upper.includes('BKN') || cover === 'BKN') sky = 'Үүлшинэ';
  else if (upper.includes('SCT') || upper.includes('FEW') || cover === 'SCT' || cover === 'FEW') {
    sky = 'Багавтар үүлтэй';
  } else if (upper.includes('NSC') || upper.includes('CLR') || upper.includes('CAVOK') || cover === 'CLR') {
    sky = 'Цэлмэг';
  }

  /** @type {string[]} */
  const wx = [];
  if (/\b[-+]?BLSN\b|\b[-+]?DRSN\b/.test(upper)) wx.push('Цасан шуурга');
  else if (/\b-SN\b/.test(upper)) wx.push('Ялимгүй цас');
  else if (/\b(\+?SN|SHSN|SG)\b/.test(upper)) wx.push('Цастай');
  if (/\b[-+]?(RA|DZ|SHRA)\b/.test(upper)) wx.push('Бороотой');
  if (/\b(FG|FZFG)\b/.test(upper)) wx.push('Өтгөн манан');
  else if (/\bBR\b/.test(upper)) wx.push('Сийрэг манан');
  if (/\b(FU|HZ)\b/.test(upper)) wx.push('Утаатай');

  return wx.length > 0 ? `${sky} · ${wx.join(', ')}` : sky;
}

/**
 * @param {string} wmoText
 * @returns {string}
 */
function translateWmoWeatherMn(wmoText) {
  const t = wmoText.trim().toLowerCase();
  if (!t) return 'Цэлмэг';
  if (t.includes('snow')) return 'Цастай';
  if (t.includes('rain') || t.includes('shower')) return 'Бороотой';
  if (t.includes('partly cloudy')) return 'Багавтар үүлтэй';
  if (t.includes('cloudy') || t.includes('overcast')) return 'Үүлэрхэг';
  if (t.includes('fog') || t.includes('mist')) return 'Манантай';
  if (t.includes('sunny') || t.includes('clear')) return 'Цэлмэг';
  return wmoText.trim();
}

/**
 * @template T
 * @param {string} url
 * @param {number} [timeoutMs]
 * @returns {Promise<T | null>}
 */
async function fetchJsonWithTimeout(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'UBAirQualityMonitor/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return /** @type {T} */ (await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {string} url
 * @param {number} [timeoutMs]
 * @returns {Promise<string | null>}
 */
async function fetchTextWithTimeout(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'UBAirQualityMonitor/1.0',
        Accept: 'application/xml, text/xml, text/plain, */*',
      },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Extract single XML tag text inside a chunk, returning '' on self-closing or missing tag.
 * @param {string} xmlChunk
 * @param {string} tag
 * @returns {string}
 */
function readXmlTag(xmlChunk, tag) {
  const re = new RegExp(`<${tag}>([^<]*)</${tag}>`);
  const match = re.exec(xmlChunk);
  return match && match[1] ? match[1].trim() : '';
}

/**
 * Parse official NAMEM (weather.gov.mn/api/get/forecasts) XML for Capital (Нийслэл) stations.
 * @param {string} xmlText
 * @returns {NamemStationForecast[]}
 */
function parseNamemXml(xmlText) {
  /** @type {NamemStationForecast[]} */
  const results = [];
  const blockRe = /<forecast5day>([\s\S]*?)<\/forecast5day>/g;
  /** @type {RegExpExecArray | null} */
  let blockMatch;

  while ((blockMatch = blockRe.exec(xmlText)) !== null) {
    const block = blockMatch[1] ?? '';
    const province = readXmlTag(block, 'province');
    const city = readXmlTag(block, 'city');
    if (province !== 'Нийслэл' && city !== 'Улаанбаатар') {
      continue;
    }

    /** @type {NamemForecastDay[]} */
    const days = [];
    const weatherRe = /<weather>([\s\S]*?)<\/weather>/g;
    /** @type {RegExpExecArray | null} */
    let wMatch;
    while ((wMatch = weatherRe.exec(block)) !== null) {
      const wXml = wMatch[1] ?? '';
      const date = readXmlTag(wXml, 'date');
      if (!date) continue;
      days.push({
        date,
        tempDay: toFiniteNum(readXmlTag(wXml, 'temperatureDay')),
        tempNight: toFiniteNum(readXmlTag(wXml, 'temperatureNight')),
        phenoDay: readXmlTag(wXml, 'phenoDay'),
        phenoNight: readXmlTag(wXml, 'phenoNight'),
        windDay: toFiniteNum(readXmlTag(wXml, 'windDay')),
        windNight: toFiniteNum(readXmlTag(wXml, 'windNight')),
        precipProbDay: toFiniteNum(readXmlTag(wXml, 'Percentage_Precipitation_Day')),
        precipProbNight: toFiniteNum(readXmlTag(wXml, 'Percentage_Precipitation_Night')),
      });
    }

    if (city && days.length > 0) {
      results.push({ city, days });
    }
  }

  return results;
}

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const rawForce = Array.isArray(req.query?.force) ? req.query.force[0] : req.query?.force;
    const force = rawForce === '1';

    if (!force && liveCache && Date.now() - liveCache.fetchedAt < LIVE_CACHE_TTL_MS) {
      res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
      res.status(200).json(liveCache.payload);
      return;
    }

    // Coordinates: UB Center, Bayankhoshuu/SKhD, Bayanzurkh East, Zaisan/Khan-Uul, Nalaikh, Baganuur, Bagakhangai
    const aqUrl =
      'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=47.9188,47.9598,47.9167,47.8842,47.7681,47.7819,47.3490&longitude=106.9176,106.8050,106.9700,106.9154,107.2606,108.3522,107.4840&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone&hourly=us_aqi,pm2_5&timezone=Asia%2FUlaanbaatar&forecast_days=1';
    const weatherUrl =
      'https://api.open-meteo.com/v1/forecast?latitude=47.9188&longitude=106.9176&current=temperature_2m,apparent_temperature,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,weather_code&hourly=temperature_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max&timezone=Asia%2FUlaanbaatar&forecast_days=7';
    const namemForecastUrl = 'https://weather.gov.mn/api/get/forecasts';
    const wmoUlaanbaatarUrl = 'https://worldweather.wmo.int/en/json/229_en.json';
    const metarUbUrl = 'https://aviationweather.gov/api/data/metar?ids=ZMUB,ZMCK&format=json';

    /**
     * @typedef {{
     *   latitude: number;
     *   longitude: number;
     *   current?: {
     *     time?: string;
     *     us_aqi?: number | null;
     *     pm2_5?: number | null;
     *     pm10?: number | null;
     *     nitrogen_dioxide?: number | null;
     *     sulphur_dioxide?: number | null;
     *     carbon_monoxide?: number | null;
     *     ozone?: number | null;
     *   };
     *   hourly?: { time?: string[]; us_aqi?: Array<number | null>; pm2_5?: Array<number | null> };
     * }} OpenMeteoAqEntry
     *
     * @typedef {{
     *   icaoId?: string;
     *   reportTime?: string;
     *   temp?: number | null;
     *   dewp?: number | null;
     *   wdir?: number | string | null;
     *   wspd?: number | null;
     *   visib?: number | string | null;
     *   altim?: number | null;
     *   rawOb?: string;
     *   cover?: string;
     * }} RawMetarEntry
     *
     * @typedef {{
     *   city?: {
     *     forecast?: {
     *       issueDate?: string;
     *       forecastDay?: Array<{
     *         forecastDate?: string;
     *         weather?: string;
     *         minTemp?: string | number;
     *         maxTemp?: string | number;
     *       }>;
     *     };
     *   };
     * }} WmoCityPayload
     */

    const [aqRaw, weatherRaw, namemXmlRaw, wmoRaw, metarRaw] = await Promise.all([
      fetchJsonWithTimeout(aqUrl),
      fetchJsonWithTimeout(weatherUrl),
      fetchTextWithTimeout(namemForecastUrl),
      fetchJsonWithTimeout(wmoUlaanbaatarUrl),
      fetchJsonWithTimeout(metarUbUrl),
    ]);

    /** @type {OpenMeteoAqEntry[]} */
    const aqList = Array.isArray(aqRaw) ? aqRaw : aqRaw ? [aqRaw] : [];
    const openMeteoAq = aqList.map((entry) => {
      const aqi = toFiniteNum(entry.current?.us_aqi);
      const pm25 = toFiniteNum(entry.current?.pm2_5);
      const pm10 = toFiniteNum(entry.current?.pm10);
      const no2 = toFiniteNum(entry.current?.nitrogen_dioxide);
      const so2 = toFiniteNum(entry.current?.sulphur_dioxide);
      const co = toFiniteNum(entry.current?.carbon_monoxide);
      const o3 = toFiniteNum(entry.current?.ozone);
      return {
        lat: entry.latitude,
        lon: entry.longitude,
        aqi: Math.round(aqi ?? 0),
        pm25: Math.round(pm25 ?? 0),
        pm10: Math.round(pm10 ?? 0),
        no2: Math.round(no2 ?? 0),
        so2: Math.round(so2 ?? 0),
        co: Number((co ?? 0).toFixed(1)),
        o3: Math.round(o3 ?? 0),
        time: entry.current?.time ?? '',
      };
    });

    // Parse Official NAMEM XML (weather.gov.mn)
    const namemStations = namemXmlRaw ? parseNamemXml(namemXmlRaw) : [];
    const namemUb =
      namemStations.find((s) => s.city === 'Улаанбаатар') ??
      namemStations.find((s) => s.city === 'Буянт-Ухаа') ??
      namemStations[0] ??
      null;

    // Parse Official WMO WWIS JSON (229_en.json)
    const wmoCity = /** @type {WmoCityPayload | null} */ (wmoRaw);
    const wmoForecastDays = wmoCity?.city?.forecast?.forecastDay ?? [];
    const wmoIssueDate = wmoCity?.city?.forecast?.issueDate ?? null;

    // Parse Official Ulaanbaatar METAR (ZMUB / ZMCK)
    const metarEntries = Array.isArray(metarRaw) ? /** @type {RawMetarEntry[]} */ (metarRaw) : [];
    /** @type {MetarStationReading[]} */
    const metarStations = [];
    for (const m of metarEntries) {
      const icao = typeof m.icaoId === 'string' ? m.icaoId.toUpperCase() : '';
      const tempVal = toFiniteNum(m.temp);
      if (!icao || tempVal === null) continue;

      const rawOb = typeof m.rawOb === 'string' ? m.rawOb : '';
      const dewpVal = toFiniteNum(m.dewp);
      const mpsMatch = /\b(?:VRB|\d{3})(\d{2,3})(?:G\d{2,3})?MPS\b/.exec(rawOb);
      const ktMatch = /\b(?:VRB|\d{3})(\d{2,3})(?:G\d{2,3})?KT\b/.exec(rawOb);
      const wspdKnots = toFiniteNum(m.wspd);
      const windMs = mpsMatch && mpsMatch[1]
        ? Math.max(0, Number(mpsMatch[1]))
        : ktMatch && ktMatch[1]
        ? Math.round(Number(ktMatch[1]) * 0.514444)
        : wspdKnots !== null
        ? Math.round(wspdKnots * 0.514444)
        : 1;

      const windDir =
        m.wdir === 'VRB'
          ? 'Хувьсах'
          : windDegToMn(toFiniteNum(m.wdir));

      const visMetersMatch = /\s(\d{4})\s/.exec(rawOb);
      const visibMiles = toFiniteNum(m.visib);
      const visibilityKm =
        visMetersMatch && visMetersMatch[1]
          ? Number(
              (Number(visMetersMatch[1]) === 9999 ? 10 : Number(visMetersMatch[1]) / 1000).toFixed(1)
            )
          : visibMiles !== null
          ? Number((visibMiles * 1.60934).toFixed(1))
          : null;

      const humidity = computeRelativeHumidity(tempVal, dewpVal);
      const pressureHpa = toFiniteNum(m.altim);
      const tempRounded = Math.round(tempVal);
      const feelsLike = computeFeelsLike(tempVal, windMs);
      const condition = parseMetarConditionMn(rawOb, m.cover);
      const stationName =
        icao === 'ZMUB'
          ? 'Улаанбаатар · Буянт-Ухаа (ZMUB)'
          : icao === 'ZMCK'
          ? 'Чингис хаан ОУНБ (ZMCK)'
          : `Улаанбаатар (${icao})`;

      metarStations.push({
        icao,
        name: stationName,
        temp: tempRounded,
        feelsLike,
        dewPoint: dewpVal !== null ? Math.round(dewpVal) : null,
        humidity,
        windMs,
        windDir,
        pressureHpa: pressureHpa !== null ? Math.round(pressureHpa) : null,
        visibilityKm,
        condition,
        reportTime: typeof m.reportTime === 'string' ? m.reportTime : '',
        rawMetar: rawOb,
      });
    }

    // Prefer ZMUB (city valley Buyant-Ukhaa) as primary city airport observation over outer valley ZMCK
    metarStations.sort((a, b) => (a.icao === 'ZMUB' ? -1 : b.icao === 'ZMUB' ? 1 : 0));
    const primaryMetar = metarStations[0] ?? null;

    /** @type {OfficialForecastDay[]} */
    const officialForecastDays =
      namemUb && namemUb.days.length > 0
        ? namemUb.days.map((d) => ({
            date: d.date,
            high: d.tempDay,
            low: d.tempNight,
            condition: d.phenoDay || d.phenoNight || 'Цэлмэг',
            nightCondition: d.phenoNight || undefined,
            windMs: d.windDay ?? d.windNight ?? null,
            precipProbDay: d.precipProbDay,
            source: 'ЦУОШГ (weather.gov.mn)',
          }))
        : wmoForecastDays.map((d) => ({
            date: d.forecastDate ?? '',
            high: toFiniteNum(d.maxTemp),
            low: toFiniteNum(d.minTemp),
            condition: translateWmoWeatherMn(d.weather ?? ''),
            windMs: null,
            precipProbDay: null,
            source: 'WMO / ЦУОШГ',
          }));

    /** @type {Array<{ name: string; org: string; url: string }>} */
    const officialSources = [];
    if (namemStations.length > 0) {
      officialSources.push({
        name: 'ЦУОШГ (weather.gov.mn)',
        org: 'Цаг уур, орчны шинжилгээний газар',
        url: 'https://weather.gov.mn',
      });
    }
    if (primaryMetar) {
      officialSources.push({
        name: `METAR (${metarStations.map((s) => s.icao).join(', ')})`,
        org: 'Иргэний нисэхийн метео ажиглалт',
        url: 'https://aviationweather.gov',
      });
    }
    if (wmoForecastDays.length > 0) {
      officialSources.push({
        name: 'WMO WWIS (#229)',
        org: 'Дэлхийн цаг уурын байгууллага',
        url: 'https://worldweather.wmo.int/en/city.html?cityId=229',
      });
    }

    const sourceTags = [];
    if (namemStations.length > 0) sourceTags.push('ЦУОШГ');
    if (primaryMetar) sourceTags.push('ZMUB METAR');
    if (wmoForecastDays.length > 0 && namemStations.length === 0) sourceTags.push('WMO #229');
    if (weatherRaw || openMeteoAq.length > 0) sourceTags.push('Open-Meteo');

    const officialWeather =
      primaryMetar || officialForecastDays.length > 0 || namemStations.length > 0
        ? {
            city: 'Улаанбаатар',
            observedAt: primaryMetar?.reportTime || null,
            forecastIssuedAt: wmoIssueDate,
            sources: officialSources,
            current: primaryMetar
              ? {
                  stationCode: primaryMetar.icao,
                  stationName: primaryMetar.name,
                  temp: primaryMetar.temp,
                  feelsLike: primaryMetar.feelsLike,
                  dewPoint: primaryMetar.dewPoint,
                  humidity: primaryMetar.humidity,
                  windMs: primaryMetar.windMs,
                  windDir: primaryMetar.windDir,
                  pressureHpa: primaryMetar.pressureHpa,
                  visibilityKm: primaryMetar.visibilityKm,
                  condition: primaryMetar.condition,
                  rawMetar: primaryMetar.rawMetar,
                }
              : null,
            metarStations,
            namemStations,
            forecastDays: officialForecastDays,
          }
        : null;

    const centerAq = aqList[0];

    const payload = {
      sourceLabel:
        sourceTags.length > 0
          ? `${sourceTags.join(' & ')} бодит цагийн мэдээлэл`
          : 'Open-Meteo бодит цагийн мэдээлэл',
      fetchedAtIso: new Date().toISOString(),
      officialStations: [],
      openMeteoAq,
      hourlyAir: centerAq?.hourly ?? null,
      weather: weatherRaw ?? null,
      officialWeather,
    };

    if (openMeteoAq.length > 0 || weatherRaw || officialWeather) {
      liveCache = { fetchedAt: Date.now(), payload };
      res.setHeader(
        'Cache-Control',
        force ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600'
      );
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }

    res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Цаг агаарын мэдээлэл татахад алдаа гарлаа.';
    res.status(500).json({ error: message });
  }
}
