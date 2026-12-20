import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { db } from './_firebase.js';

export const ADVICE_RULES = [
  {
    min: 0,
    max: 50,
    level: 'Сайн',
    mask: 'Хэрэггүй',
    warn: '—',
  },
  {
    min: 51,
    max: 100,
    level: 'Дунд',
    mask: 'Мэдрэмтгий хүн энгийн маск',
    warn: 'Амьсгалын өвчтэй хүн',
  },
  {
    min: 101,
    max: 150,
    level: 'Мэдрэмтгий бүлэгт муу',
    mask: 'KN95',
    warn: 'Хүүхэд, өндөр настан, жирэмсэн эх',
  },
  {
    min: 151,
    max: 200,
    level: 'Муу',
    mask: 'Заавал KN95 / N95',
    warn: 'Бүгд — гадаа удаан бүү бай',
  },
  {
    min: 201,
    max: 300,
    level: 'Маш муу',
    mask: 'Заавал N95, гадаа гарахаа цөөл',
    warn: 'Бүгд — цонх хаа, агаар цэвэршүүлэгч',
  },
  {
    min: 301,
    max: Infinity,
    level: 'Аюултай',
    mask: 'Заавал N95, гэртээ бай',
    warn: 'Бүгд — гадуур хөдөлгөөн хийхгүй',
  },
];

/**
 * @param {number} aqi
 */
export function getAdviceRule(aqi) {
  const num = Number.isFinite(Number(aqi)) ? Math.max(0, Math.round(Number(aqi))) : 0;
  for (const rule of ADVICE_RULES) {
    if (num >= rule.min && num <= rule.max) {
      return rule;
    }
  }
  return ADVICE_RULES[ADVICE_RULES.length - 1];
}

function getUlaanbaatarDateHourParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ulaanbaatar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  /** @type {Record<string, string>} */
  const map = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const rawHour = map.hour === '24' ? '00' : String(map.hour || shifted.getUTCHours()).padStart(2, '0');
  return {
    year: map.year || String(shifted.getUTCFullYear()),
    month: map.month || String(shifted.getUTCMonth() + 1).padStart(2, '0'),
    day: map.day || String(shifted.getUTCDate()).padStart(2, '0'),
    hour: rawHour,
  };
}

/**
 * @param {unknown} ts
 * @returns {string}
 */
function toIsoString(ts) {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof ts === 'object') {
    const obj = /** @type {{ toMillis?: () => number; seconds?: number }} */ (ts);
    if (typeof obj.toMillis === 'function') return new Date(obj.toMillis()).toISOString();
    if (typeof obj.seconds === 'number') return new Date(obj.seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

/**
 * @param {number} stationAqi
 * @param {number} avgAqi
 * @returns {string}
 */
function describeCityComparison(stationAqi, avgAqi) {
  const diff = stationAqi - avgAqi;
  if (diff >= 5) return `хотын дундаж (${avgAqi})-аас ${diff} нэгжээр их`;
  if (diff <= -5) return `хотын дундаж (${avgAqi})-аас ${Math.abs(diff)} нэгжээр бага`;
  return `хотын дундаж (${avgAqi})-тай ойролцоо`;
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
    const rawStation = Array.isArray(req.query?.station)
      ? req.query.station[0]
      : req.query?.station;
    const stationParam = typeof rawStation === 'string' ? rawStation.trim() : '';

    if (!stationParam || stationParam.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(stationParam)) {
      res.status(400).json({ error: 'station параметр шаардлагатай (станцын uid).' });
      return;
    }

    // 1. Read cache/latest from Firestore and locate the requested station
    const cacheSnap = await getDoc(doc(db, 'cache', 'latest'));
    if (!cacheSnap.exists()) {
      res.status(400).json({ error: 'Станцын мэдээлэл (cache/latest) олдсонгүй.' });
      return;
    }

    const cacheData = cacheSnap.data();
    const stations = Array.isArray(cacheData?.stations) ? cacheData.stations : [];
    const foundStation = stations.find(
      (/** @type {any} */ s) => s && s.uid !== undefined && s.uid !== null && String(s.uid) === stationParam
    );

    if (!foundStation) {
      res.status(400).json({ error: 'Тухайн station uid cache/latest дотор олдсонгүй.' });
      return;
    }

    const stationUid = String(foundStation.uid);
    const stationName = String(foundStation.name || 'Улаанбаатар станц')
      .trim()
      .slice(0, 140);
    const rawStationAqi = Number(foundStation.aqi);
    const stationAqi = Number.isFinite(rawStationAqi)
      ? Math.max(0, Math.min(1000, Math.round(rawStationAqi)))
      : 0;
    const rawAvgAqi = Number(cacheData?.avgAqi);
    const avgAqi = Number.isFinite(rawAvgAqi)
      ? Math.max(0, Math.min(1000, Math.round(rawAvgAqi)))
      : stationAqi;
    const rule = getAdviceRule(stationAqi);

    // 2. Build deterministic cache key: YYYY-MM-DD-HH-<uid>-<level>
    const { year, month, day, hour } = getUlaanbaatarDateHourParts();
    const key = `${year}-${month}-${day}-${hour}-${stationUid}-${rule.level}`;
    const insightRef = doc(db, 'insights', key);

    try {
      const cachedSnap = await getDoc(insightRef);
      if (cachedSnap.exists()) {
        const cached = cachedSnap.data();
        const cachedText = typeof cached?.text === 'string' ? cached.text.trim() : '';
        if (cachedText.length > 0) {
          const cachedLevel = typeof cached?.level === 'string' ? cached.level : rule.level;
          const cachedRule = ADVICE_RULES.find((r) => r.level === cachedLevel) ?? rule;
          res.status(200).json({
            key,
            text: cachedText,
            level: cachedRule.level,
            station: String(cached.station || stationName),
            stationUid,
            aqi: stationAqi,
            avgAqi,
            mask: cachedRule.mask,
            warn: cachedRule.warn,
            cached: true,
            createdAt: toIsoString(cached.createdAt),
          });
          return;
        }
      }
    } catch (insightReadErr) {
      console.warn('Firestore insights read warning:', insightReadErr);
    }

    // 3. Not cached -> call Gemini Flash-Lite once with ONLY this station + matching rule row
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!apiKey) {
      res.status(503).json({
        code: 'AI_UNCONFIGURED',
        error: 'GEMINI_API_KEY тохируулаагүй байна.',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const comparison = describeCityComparison(stationAqi, avgAqi);

    const systemInstruction = [
      'Та Улаанбаатарын агаарын чанарын шууд зөвлөгөө бичигч.',
      'Зөвхөн өгөгдсөн станцын тоо, түвшин болон маск/анхааруулгын дүрмийг яг баримтал. Түвшин, AQI тоо, маскны төрлийг огт өөрчлөхгүй, шинээр зохиохгүй.',
      'Монгол хэлээр, хэрэглэгч рүү "та" гэж хандсан ЯГ 3 богино өгүүлбэр бич (жагсаалт, дугаарлалт, markdown бүү ашигла):',
      '1-р өгүүлбэр: Одоо ямар байна — тухайн станц орчимд AQI болон түвшин ямар байгаа, хотын дунджаас их эсвэл бага эсэхийг хэл.',
      '2-р өгүүлбэр: Юу хийх — өгөгдсөн дүрмийн маскны төрөл болон анхаарах бүлэг (хүүхэд, өндөр настан, амьсгалын өвчтэй хүн гэх мэт)-д шууд зөвлөгөө өг.',
      '3-р өгүүлбэр: Хэзээ — Улаанбаатарт өглөө (07:00–10:00) болон орой (18:00–23:00) утаа өтгөрч, өдрийн 12:00–16:00 цагт агаар харьцангуй цэвэр байдгийг харгалзан өнөөдөр гадуур гарах, цонх онгойлгох тохиромжтой цагийг зөвлө.',
      'Хэлбэр: шууд ээлтэй зөвлөгөө ("заавал KN95 маск зүүгээрэй"), айлгахгүй, урт тайлбаргүй.',
    ].join('\n');

    const userPrompt = [
      `Станц: ${stationName}`,
      `AQI: ${stationAqi}`,
      `Түвшин: ${rule.level}`,
      `Хотын дундаж AQI: ${avgAqi} (${comparison})`,
      `Зөвлөгөөний дүрэм — Маск: ${rule.mask} | Хэнд анхааруулах: ${rule.warn}`,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: userPrompt,
      config: {
        systemInstruction,
        maxOutputTokens: 200,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    });

    const generatedText = (response.text || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!generatedText) {
      res.status(502).json({ error: 'AI зөвлөгөө хоосон ирлээ.' });
      return;
    }

    // 4. Save to Firestore insights/{key} and return
    try {
      await setDoc(insightRef, {
        text: generatedText,
        level: rule.level,
        station: stationName,
        createdAt: serverTimestamp(),
      });
    } catch (insightWriteErr) {
      console.warn('Firestore insights write warning:', insightWriteErr);
    }

    res.status(200).json({
      key,
      text: generatedText,
      level: rule.level,
      station: stationName,
      stationUid,
      aqi: stationAqi,
      avgAqi,
      mask: rule.mask,
      warn: rule.warn,
      cached: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI зөвлөгөө авахад алдаа гарлаа.';
    res.status(500).json({ error: message });
  }
}
