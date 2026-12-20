import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './_firebase.js';

const CACHE_TTL_MS = 10 * 60 * 1000;
const RULES_WRITE_MIN_INTERVAL_MS = 5 * 60 * 1000;
const MAX_STATION_AGE_MS = 12 * 60 * 60 * 1000;
const FRESH_BATCH_WINDOW_MS = 60 * 60 * 1000;
// Covers all 9 UB districts including Bayankhoshuu, Gachuurt, Urgakh Naran, Nalaikh, Baganuur, Bagakhangai
const UB_BOUNDS = '47.30,106.55,48.10,108.45';

/**
 * Aligned with US EPA / Mongolian AQI level names used across api/insight.js, api/alert.js, and UI.
 * @param {number} aqi
 * @returns {string}
 */
export function getAqiLevel(aqi) {
  const num = Number.isFinite(Number(aqi)) ? Math.max(0, Math.round(Number(aqi))) : 0;
  if (num <= 50) return 'Сайн';
  if (num <= 100) return 'Дунд';
  if (num <= 150) return 'Мэдрэмтгий бүлэгт муу';
  if (num <= 200) return 'Муу';
  if (num <= 300) return 'Маш муу';
  return 'Аюултай';
}

const UB_OFFSET_MS = 8 * 60 * 60 * 1000;
const FUTURE_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Normalize epoch milliseconds so WAQI's local-as-UTC timestamps (which appear +8h in the future
 * for Asia/Ulaanbaatar) never show up as a future update time.
 * @param {number} ms
 * @param {number} [nowMs]
 * @returns {number}
 */
function normalizeStationEpochMs(ms, nowMs = Date.now()) {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  if (ms > nowMs + FUTURE_SKEW_TOLERANCE_MS) {
    const shifted = ms - UB_OFFSET_MS;
    if (shifted <= nowMs + FUTURE_SKEW_TOLERANCE_MS && nowMs - shifted <= 24 * 60 * 60 * 1000) {
      return shifted;
    }
    return nowMs;
  }
  return ms;
}

/**
 * Parse a WAQI timestamp string, attaching a timezone offset when the string has none
 * (because Node runs in UTC while WAQI emits Ulaanbaatar local wall-clock strings).
 * @param {unknown} raw
 * @param {string} [tzOffset]
 * @returns {number}
 */
function toMillis(raw, tzOffset = '+08:00') {
  if (!raw) return 0;
  if (typeof raw === 'object') {
    const obj = /** @type {{ toMillis?: () => number; seconds?: number }} */ (raw);
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
    return 0;
  }
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const normalized = hasExplicitTz
    ? trimmed
    : `${trimmed.replace(' ', 'T')}${tzOffset}`;
  const parsed = Date.parse(normalized);
  if (Number.isFinite(parsed)) return parsed;
  const fallback = Date.parse(trimmed);
  return Number.isFinite(fallback) ? fallback : 0;
}

/**
 * @param {unknown} raw
 * @returns {number | null}
 */
function toFinitePositiveOrZero(raw) {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Extract exact pollutant sub-indices from WAQI /feed/ iaqi object without altering values.
 * @param {any} rawIaqi
 */
function parseIaqi(rawIaqi) {
  if (!rawIaqi || typeof rawIaqi !== 'object') return null;
  /** @type {Record<string, number>} */
  const out = {};
  for (const key of ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3']) {
    const val = toFinitePositiveOrZero(rawIaqi[key]?.v);
    if (val !== null) {
      out[key] = Number.isInteger(val) ? val : Number(val.toFixed(1));
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Parse a WAQI /feed/ data object into a normalized station record preserving exact WAQI numbers.
 * @param {any} d
 * @param {number} [fallbackUid]
 */
function parseWaqiFeedPayload(d, fallbackUid = 0) {
  if (!d || typeof d !== 'object') return null;
  const aqiNum = Number(d.aqi);
  if (!Number.isFinite(aqiNum) || aqiNum < 0 || aqiNum > 1000) return null;

  const tzOffset =
    typeof d.time?.tz === 'string' && /^[+-]\d{2}:?\d{2}$/.test(d.time.tz.trim())
      ? d.time.tz.trim()
      : '+08:00';
  const parsedFromStrings = toMillis(d.time?.iso, tzOffset) || toMillis(d.time?.s, tzOffset);
  const fallbackV =
    typeof d.time?.v === 'number' && Number.isFinite(d.time.v) ? d.time.v * 1000 : 0;
  const epochMs = normalizeStationEpochMs(parsedFromStrings || fallbackV);
  const timeIso =
    epochMs > 0
      ? new Date(epochMs).toISOString()
      : typeof d.time?.iso === 'string'
        ? d.time.iso
        : '';

  const uidNum = Number(d.idx);
  const uid = Number.isFinite(uidNum) && uidNum > 0 ? Math.round(uidNum) : fallbackUid;
  const geo = Array.isArray(d.city?.geo) ? d.city.geo : null;
  const lat = geo ? Number(geo[0]) : NaN;
  const lon = geo ? Number(geo[1]) : NaN;
  const aqi = Math.round(aqiNum);

  return {
    uid,
    name:
      typeof d.city?.name === 'string' && d.city.name.trim()
        ? d.city.name.trim().slice(0, 120)
        : '',
    aqi,
    level: getAqiLevel(aqi),
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    dominentpol: typeof d.dominentpol === 'string' ? d.dominentpol.slice(0, 16) : '',
    iaqi: parseIaqi(d.iaqi),
    timeIso,
    epochMs,
  };
}

/**
 * Fetch exact feed from WAQI endpoint (/feed/@uid/ or /feed/ulaanbaatar/).
 * @param {string} targetPath
 * @param {string} token
 * @param {number} [fallbackUid]
 */
async function fetchWaqiFeed(targetPath, token, fallbackUid = 0) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const url = `https://api.waqi.info/feed/${targetPath}/?token=${encodeURIComponent(token)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json || json.status !== 'ok' || !json.data) return null;
    return parseWaqiFeedPayload(json.data, fallbackUid);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {Array<{ uid: number; name: string; aqi: number; level: string; lat: number; lon: number; updatedAt: string; dominentpol?: string; iaqi?: Record<string, number> | null }>} stations
 */
function summarizeStations(stations) {
  const sortedAsc = [...stations].sort((a, b) => a.aqi - b.aqi);
  const sortedDesc = [...stations].sort((a, b) => b.aqi - a.aqi);
  return {
    cleanest3: sortedAsc.slice(0, 3),
    dirtiest3: sortedDesc.slice(0, 3),
  };
}

/**
 * Compute citywide average preferring the newest fresh batch of monitors when available.
 * @param {Array<{ aqi: number; updatedAt: string }>} stations
 */
function computeFreshAverageAqi(stations) {
  if (stations.length === 0) return 0;
  const nowMs = Date.now();
  const withMs = stations.map((s) => ({
    aqi: s.aqi,
    ms: normalizeStationEpochMs(toMillis(s.updatedAt), nowMs),
  }));
  const maxMs = withMs.reduce((max, s) => (s.ms > max ? s.ms : max), 0);
  const fresh =
    maxMs > 0
      ? withMs.filter((s) => s.ms > 0 && maxMs - s.ms <= FRESH_BATCH_WINDOW_MS)
      : withMs;
  const pool = fresh.length >= 2 ? fresh : withMs;
  return Math.max(
    0,
    Math.min(1000, Math.round(pool.reduce((sum, s) => sum + s.aqi, 0) / pool.length))
  );
}

/**
 * @param {any} cachedData
 * @param {number} cachedUpdatedAtMs
 */
function formatCachedResponse(cachedData, cachedUpdatedAtMs, waqiStatus = 'ok') {
  const cachedStations = Array.isArray(cachedData.stations)
    ? cachedData.stations.map((/** @type {any} */ s) => {
        const aqi = Math.max(0, Math.min(1000, Math.round(Number(s?.aqi ?? 0))));
        const ms = normalizeStationEpochMs(toMillis(s?.updatedAt));
        return {
          ...s,
          aqi,
          level: getAqiLevel(aqi),
          updatedAt: ms > 0 ? new Date(ms).toISOString() : String(s?.updatedAt || ''),
        };
      })
    : [];
  const freshAvg =
    cachedStations.length > 0
      ? computeFreshAverageAqi(cachedStations)
      : Number(cachedData.avgAqi ?? 0);
  const { cleanest3, dirtiest3 } = summarizeStations(cachedStations);
  return {
    stations: cachedStations,
    avgAqi: freshAvg,
    level: getAqiLevel(freshAvg),
    cleanest3,
    dirtiest3,
    stationCount: cachedStations.length,
    updatedAt: cachedUpdatedAtMs
      ? new Date(cachedUpdatedAtMs).toISOString()
      : new Date().toISOString(),
    cached: true,
    waqiStatus,
  };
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

    const cacheRef = doc(db, 'cache', 'latest');
    let cachedSnap = null;
    let cachedUpdatedAtMs = 0;

    try {
      cachedSnap = await getDoc(cacheRef);
      if (cachedSnap.exists()) {
        const cachedData = cachedSnap.data();
        cachedUpdatedAtMs = toMillis(cachedData.updatedAt);

        if (!force && cachedUpdatedAtMs > 0 && Date.now() - cachedUpdatedAtMs < CACHE_TTL_MS) {
          res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
          res.status(200).json(formatCachedResponse(cachedData, cachedUpdatedAtMs, 'ok'));
          return;
        }
      }
    } catch (cacheReadErr) {
      console.warn('Firestore cache/latest read warning:', cacheReadErr);
    }

    const token = (process.env.WAQI_TOKEN || '').trim();
    if (!token) {
      if (cachedSnap && cachedSnap.exists()) {
        res
          .status(200)
          .json(formatCachedResponse(cachedSnap.data(), cachedUpdatedAtMs, 'token_missing'));
        return;
      }

      res.status(503).json({
        code: 'WAQI_TOKEN_MISSING',
        waqiStatus: 'token_missing',
        error: 'WAQI_TOKEN тохируулаагүй байна.',
      });
      return;
    }

    const waqiUrl = `https://api.waqi.info/map/bounds/?latlng=${UB_BOUNDS}&token=${encodeURIComponent(
      token
    )}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let waqiJson;
    let cityFeedRaw = null;
    try {
      const [waqiRes, cityRes] = await Promise.all([
        fetch(waqiUrl, { signal: controller.signal }),
        fetchWaqiFeed('ulaanbaatar', token),
      ]);
      cityFeedRaw = cityRes;
      if (!waqiRes.ok) {
        throw new Error(`WAQI HTTP ${waqiRes.status}`);
      }
      waqiJson = await waqiRes.json();
    } finally {
      clearTimeout(timer);
    }

    if (waqiJson && waqiJson.status === 'error') {
      const errDetail = String(waqiJson.data || '');
      const isInvalidKey = /invalid\s*key/i.test(errDetail);
      res.status(isInvalidKey ? 401 : 502).json({
        code: isInvalidKey ? 'WAQI_TOKEN_INVALID' : 'WAQI_API_ERROR',
        waqiStatus: 'error',
        error: isInvalidKey
          ? 'WAQI_TOKEN буруу эсвэл хүчингүй байна.'
          : `WAQI API алдаа: ${errDetail || 'тодорхойгүй'}`,
      });
      return;
    }

    if (!waqiJson || waqiJson.status !== 'ok' || !Array.isArray(waqiJson.data)) {
      throw new Error('WAQI API буруу өгөгдөл буцаалаа.');
    }

    const baseBoundsStations = waqiJson.data
      .filter((/** @type {any} */ item) => item && item.aqi !== '-' && item.aqi !== '' && item.aqi != null)
      .map((/** @type {any} */ item) => {
        const aqiNum = Number(item.aqi);
        const lat = Number(item.lat);
        const lon = Number(item.lon);
        const uidNum = Number(item.uid);
        if (!Number.isFinite(aqiNum) || aqiNum < 0 || aqiNum > 1000) return null;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        if (!Number.isFinite(uidNum) || uidNum <= 0) return null;
        const rawTime = String(item.station?.time || '');
        const parsedMs = normalizeStationEpochMs(toMillis(rawTime));
        return {
          uid: Math.round(uidNum),
          name: String(item.station?.name || 'Улаанбаатар станц').slice(0, 120),
          aqi: Math.round(aqiNum),
          lat,
          lon,
          updatedAt: parsedMs > 0 ? new Date(parsedMs).toISOString() : rawTime,
          epochMs: parsedMs,
        };
      })
      .filter((/** @type {any} */ item) => item !== null)
      .slice(0, 40);

    // Ensure the official Ulaanbaatar city feed monitor is also represented if present
    if (
      cityFeedRaw &&
      cityFeedRaw.uid > 0 &&
      cityFeedRaw.lat !== null &&
      cityFeedRaw.lon !== null &&
      !baseBoundsStations.some((s) => s.uid === cityFeedRaw.uid)
    ) {
      baseBoundsStations.unshift({
        uid: cityFeedRaw.uid,
        name: cityFeedRaw.name || 'Ulaanbaatar',
        aqi: cityFeedRaw.aqi,
        lat: cityFeedRaw.lat,
        lon: cityFeedRaw.lon,
        updatedAt: cityFeedRaw.timeIso,
        epochMs: cityFeedRaw.epochMs,
      });
    }

    // Fetch exact /feed/@uid/ for every station so AQI, iaqi, dominentpol, and timestamp match WAQI verbatim
    const enrichedResults = await Promise.all(
      baseBoundsStations.map(async (base) => {
        const feed =
          cityFeedRaw && cityFeedRaw.uid === base.uid
            ? cityFeedRaw
            : await fetchWaqiFeed(`@${base.uid}`, token, base.uid);
        const finalAqi = feed ? feed.aqi : base.aqi;
        const finalTimeIso = feed?.timeIso || base.updatedAt;
        const finalEpochMs = feed?.epochMs || base.epochMs;
        return {
          uid: base.uid,
          name: feed?.name || base.name,
          aqi: finalAqi,
          level: getAqiLevel(finalAqi),
          lat: feed?.lat ?? base.lat,
          lon: feed?.lon ?? base.lon,
          updatedAt: finalTimeIso,
          epochMs: finalEpochMs,
          dominentpol: feed?.dominentpol || '',
          iaqi: feed?.iaqi || null,
        };
      })
    );

    // Exclude dead/multi-day offline monitors (>12h) when fresh stations exist
    const nowMs = Date.now();
    const freshOnly = enrichedResults.filter(
      (s) =>
        s.epochMs > 0 &&
        s.epochMs <= nowMs + FUTURE_SKEW_TOLERANCE_MS &&
        nowMs - s.epochMs <= MAX_STATION_AGE_MS
    );
    const activePool = freshOnly.length > 0 ? freshOnly : enrichedResults;

    const stations = activePool.map(({ epochMs: _epochMs, ...rest }) => rest);

    if (stations.length === 0) {
      if (cachedSnap && cachedSnap.exists()) {
        res
          .status(200)
          .json(formatCachedResponse(cachedSnap.data(), cachedUpdatedAtMs, 'error'));
        return;
      }

      res.status(502).json({
        waqiStatus: 'error',
        error: 'WAQI станцын хүчинтэй мэдээлэл олдсонгүй.',
      });
      return;
    }

    const avgAqi = cityFeedRaw ? cityFeedRaw.aqi : computeFreshAverageAqi(stations);
    const level = getAqiLevel(avgAqi);
    const { cleanest3, dirtiest3 } = summarizeStations(stations);

    const canWriteCache =
      !cachedUpdatedAtMs || Date.now() - cachedUpdatedAtMs > RULES_WRITE_MIN_INTERVAL_MS;

    if (canWriteCache) {
      try {
        await setDoc(cacheRef, {
          stations,
          avgAqi,
          level,
          updatedAt: serverTimestamp(),
        });
      } catch (cacheWriteErr) {
        console.warn('Firestore cache/latest write warning:', cacheWriteErr);
      }

      try {
        await addDoc(collection(db, 'readings'), {
          avgAqi,
          level,
          stationCount: stations.length,
          at: serverTimestamp(),
        });
      } catch (readingWriteErr) {
        console.warn('Firestore readings write warning:', readingWriteErr);
      }
    }

    res.setHeader('Cache-Control', force ? 'no-store' : 'public, s-maxage=120, stale-while-revalidate=300');
    res.status(200).json({
      stations,
      avgAqi,
      level,
      cityFeed: cityFeedRaw
        ? {
            uid: cityFeedRaw.uid,
            name: cityFeedRaw.name,
            aqi: cityFeedRaw.aqi,
            level: cityFeedRaw.level,
            dominentpol: cityFeedRaw.dominentpol,
            iaqi: cityFeedRaw.iaqi,
            updatedAt: cityFeedRaw.timeIso,
          }
        : null,
      cleanest3,
      dirtiest3,
      stationCount: stations.length,
      updatedAt: new Date().toISOString(),
      cached: false,
      waqiStatus: 'ok',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Агаарын чанарын мэдээлэл татахад алдаа гарлаа.';
    res.status(500).json({ waqiStatus: 'error', error: message });
  }
}
