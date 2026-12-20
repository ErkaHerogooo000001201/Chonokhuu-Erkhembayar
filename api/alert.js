import { timingSafeEqual } from 'node:crypto';
import { sendNotification, setVapidDetails } from 'web-push';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './_firebase.js';

const COOLDOWN_MS = 6 * 60 * 60 * 1000;
const ALERT_THRESHOLD_AQI = 151;
const SAFE_HOST_PATTERN = /^[a-zA-Z0-9.-]+(?::\d+)?$/;

/** @type {Record<string, string>} */
const ADVICE_BY_LEVEL = {
  'Муу': 'Гарахдаа заавал KN95 маск зүүгээрэй.',
  'Маш муу': 'N95 маск зүүж, гадаа гарахаа цөөлөөрэй. Цонхоо хаа.',
  'Аюултай': 'Гэртээ байгаарай, хүүхдээ гадаа бүү гарга.',
};

/**
 * @param {number} aqi
 * @returns {string}
 */
function getAlertLevel(aqi) {
  const num = Number.isFinite(Number(aqi)) ? Math.max(0, Math.round(Number(aqi))) : 0;
  if (num <= 50) return 'Сайн';
  if (num <= 100) return 'Дунд';
  if (num <= 150) return 'Мэдрэмтгий бүлэгт муу';
  if (num <= 200) return 'Муу';
  if (num <= 300) return 'Маш муу';
  return 'Аюултай';
}

/**
 * @param {string} level
 * @returns {number}
 */
function getLevelRank(level) {
  switch (level) {
    case 'Аюултай':
      return 6;
    case 'Маш муу':
      return 5;
    case 'Муу':
      return 4;
    case 'Мэдрэмтгий бүлэгт муу':
      return 3;
    case 'Дунд':
      return 2;
    default:
      return 1;
  }
}

/**
 * @param {string} provided
 * @param {string} expected
 * @returns {boolean}
 */
function secretsMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * @param {Date} date
 * @returns {number}
 */
function getUlaanbaatarHour(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ulaanbaatar',
    hour: '2-digit',
    hour12: false,
  });
  const hourStr = formatter.format(date);
  const parsed = Number(hourStr === '24' ? '0' : hourStr);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * @param {unknown} ts
 * @returns {number}
 */
function toMillis(ts) {
  if (!ts || typeof ts !== 'object') {
    if (typeof ts === 'string') {
      const parsed = Date.parse(ts);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  }
  const obj = /** @type {{ toMillis?: () => number; seconds?: number }} */ (ts);
  if (typeof obj.toMillis === 'function') return obj.toMillis();
  if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  return 0;
}

/**
 * @param {import('express').Request} req
 * @returns {string}
 */
function resolveAirEndpointUrl(req) {
  const rawForwardedHost = req.headers?.['x-forwarded-host'];
  const rawHost = Array.isArray(rawForwardedHost)
    ? rawForwardedHost[0]
    : rawForwardedHost || req.headers?.host || '';
  const host = String(rawHost).split(',')[0]?.trim() || '';

  if (!host || !SAFE_HOST_PATTERN.test(host)) {
    throw new Error('Хүчингүй host header.');
  }

  const isLocal =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('0.0.0.0');
  const proto = isLocal ? 'http' : 'https';
  return `${proto}://${host}/api/air`;
}

/**
 * @param {unknown} raw
 * @returns {string}
 */
function readQueryString(raw) {
  if (Array.isArray(raw)) return typeof raw[0] === 'string' ? raw[0].trim() : '';
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * @param {string} rawName
 * @returns {string}
 */
function cleanStationName(rawName) {
  return String(rawName || 'Улаанбаатар')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const alertSecret = process.env.ALERT_SECRET || '';
  const providedKey = readQueryString(req.query?.key);
  if (!alertSecret || !secretsMatch(providedKey, alertSecret)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const vapidSubject = (process.env.VAPID_SUBJECT || 'mailto:alerts@ub-air.vercel.app').trim();

  if (!vapidPublicKey || !vapidPrivateKey) {
    res.status(500).json({
      error: 'VAPID_PUBLIC_KEY эсвэл VAPID_PRIVATE_KEY тохируулаагүй байна.',
    });
    return;
  }

  setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const isTest = readQueryString(req.query?.test) === '1';

  try {
    // 1. Fetch fresh air quality data from /api/air
    const airUrl = resolveAirEndpointUrl(req);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    /** @type {{ avgAqi?: number; level?: string; stations?: Array<{ uid?: number | string; name?: string; aqi?: number }> }} */
    let airData;
    try {
      const airRes = await fetch(airUrl, {
        signal: controller.signal,
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!airRes.ok) {
        throw new Error(`/api/air HTTP ${airRes.status}`);
      }
      airData = await airRes.json();
    } finally {
      clearTimeout(timer);
    }

    const avgAqiRaw = Number(airData?.avgAqi);
    const avgAqi = Number.isFinite(avgAqiRaw)
      ? Math.max(0, Math.min(1000, Math.round(avgAqiRaw)))
      : 0;
    const cityLevel = getAlertLevel(avgAqi);

    /** @type {Map<string, { uid: string; name: string; aqi: number; level: string }>} */
    const stationMap = new Map();
    const rawStations = Array.isArray(airData?.stations) ? airData.stations : [];
    for (const s of rawStations) {
      if (!s || s.uid === undefined || s.uid === null) continue;
      const uid = String(s.uid).trim();
      const sAqiNum = Number(s.aqi);
      if (!uid || !Number.isFinite(sAqiNum)) continue;
      const sAqi = Math.max(0, Math.min(1000, Math.round(sAqiNum)));
      stationMap.set(uid, {
        uid,
        name: cleanStationName(s.name || 'Улаанбаатар'),
        aqi: sAqi,
        level: getAlertLevel(sAqi),
      });
    }

    // 2. Check quiet hours (07:00-22:00 Ulaanbaatar time) for non-test runs
    const ubHour = getUlaanbaatarHour(new Date());
    if (!isTest && (ubHour < 7 || ubHour >= 22)) {
      res.status(200).json({ sent: 0, removed: 0, skipped: 'quiet_hours' });
      return;
    }

    // 3. Load all push subscriptions
    const subsSnap = await getDocs(collection(db, 'pushSubs'));
    if (subsSnap.empty) {
      res.status(200).json({
        sent: 0,
        removed: 0,
        skipped: isTest ? 'no_subscribers' : 'no_subscribers',
      });
      return;
    }

    /**
     * Resolve per-subscriber target station (or city average fallback).
     * @param {Record<string, any>} subData
     */
    const resolveTarget = (subData) => {
      const subStationUid =
        typeof subData?.station === 'string'
          ? subData.station.trim()
          : typeof subData?.station === 'number'
            ? String(subData.station)
            : '';
      const matched = subStationUid ? stationMap.get(subStationUid) : undefined;
      if (matched) {
        return {
          aqi: matched.aqi,
          level: matched.level,
          stationName: matched.name,
        };
      }
      return {
        aqi: avgAqi,
        level: cityLevel,
        stationName: null,
      };
    };

    // 4. For non-test alerts, filter by per-subscriber AQI >= 151 and enforce 6h/level-change rule
    const stateRef = doc(db, 'alerts', 'state');
    let lastLevel = '';
    let lastSentMs = 0;

    if (!isTest) {
      try {
        const stateSnap = await getDoc(stateRef);
        if (stateSnap.exists()) {
          const stateData = stateSnap.data();
          lastLevel = typeof stateData?.lastLevel === 'string' ? stateData.lastLevel : '';
          lastSentMs = toMillis(stateData?.lastSentAt);
        }
      } catch (stateReadErr) {
        console.warn('Firestore alerts/state read warning:', stateReadErr);
      }

      const eligibleDocs = subsSnap.docs.filter((d) => resolveTarget(d.data()).aqi >= ALERT_THRESHOLD_AQI);
      if (eligibleDocs.length === 0) {
        res.status(200).json({ sent: 0, removed: 0, skipped: 'aqi_below_threshold' });
        return;
      }

      let highestLevel = cityLevel;
      let highestRank = 0;
      for (const d of eligibleDocs) {
        const t = resolveTarget(d.data());
        const r = getLevelRank(t.level);
        if (r > highestRank) {
          highestRank = r;
          highestLevel = t.level;
        }
      }

      const sameLevel = lastLevel === highestLevel;
      const withinCooldown = lastSentMs > 0 && Date.now() - lastSentMs < COOLDOWN_MS;
      if (sameLevel && withinCooldown) {
        res.status(200).json({ sent: 0, removed: 0, skipped: 'cooldown_active' });
        return;
      }
    }

    // 5. Deliver Web Push messages
    let sent = 0;
    let removed = 0;
    let recordedLevel = cityLevel;
    let highestSentRank = 0;

    for (const subDoc of subsSnap.docs) {
      const data = subDoc.data();
      const endpoint = typeof data?.endpoint === 'string' ? data.endpoint.trim() : '';
      const p256dh = typeof data?.keys?.p256dh === 'string' ? data.keys.p256dh.trim() : '';
      const auth = typeof data?.keys?.auth === 'string' ? data.keys.auth.trim() : '';

      if (!endpoint.startsWith('https://') || !p256dh || !auth) {
        try {
          await deleteDoc(subDoc.ref);
          removed += 1;
        } catch (delErr) {
          console.warn('Failed to remove invalid push subscription:', delErr);
        }
        continue;
      }

      const target = resolveTarget(data);
      if (!isTest && target.aqi < ALERT_THRESHOLD_AQI) {
        continue;
      }

      const advice = ADVICE_BY_LEVEL[target.level] || '';
      const payload = isTest
        ? {
            title: `Агаар: ${target.level}`,
            body: target.stationName
              ? `Туршилт: ${target.stationName} орчимд AQI ${target.aqi} — ${target.level}`
              : `Туршилт: AQI ${target.aqi} — ${target.level}`,
            url: '/',
          }
        : {
            title: `Агаар: ${target.level}`,
            body: target.stationName
              ? `${target.stationName} орчимд AQI ${target.aqi} — ${target.level}. ${advice}`.trim()
              : `Хотын дундаж AQI ${target.aqi}. ${advice}`.trim(),
            url: '/',
          };

      try {
        await sendNotification(
          {
            endpoint,
            keys: { p256dh, auth },
          },
          JSON.stringify(payload)
        );
        sent += 1;
        const rank = getLevelRank(target.level);
        if (rank > highestSentRank) {
          highestSentRank = rank;
          recordedLevel = target.level;
        }
      } catch (pushErr) {
        const statusCode =
          pushErr && typeof pushErr === 'object' && 'statusCode' in pushErr
            ? Number(/** @type {{ statusCode?: unknown }} */ (pushErr).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          try {
            await deleteDoc(subDoc.ref);
            removed += 1;
          } catch (delErr) {
            console.warn('Failed to delete expired push subscription:', delErr);
          }
        } else {
          console.warn('Web push send warning:', statusCode || pushErr);
        }
      }
    }

    // 6. Record alert state in alerts/state (only on real alert runs so tests do not trigger cooldown)
    if (!isTest && sent > 0) {
      try {
        await setDoc(stateRef, {
          lastLevel: recordedLevel,
          lastSentAt: serverTimestamp(),
          sent,
        });
      } catch (stateWriteErr) {
        console.warn('Firestore alerts/state write warning:', stateWriteErr);
      }
    }

    res.status(200).json({ sent, removed, skipped: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Alert илгээхэд алдаа гарлаа.';
    console.error('api/alert error:', err);
    res.status(500).json({ error: message });
  }
}
