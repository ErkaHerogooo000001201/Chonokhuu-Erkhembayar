import { ThinkingLevel } from '@google/genai';
import { getAiClient, parseJsonBody } from './_client.js';

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export default async function handler(req, res) {
  if (req.method && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        code: 'AI_UNCONFIGURED',
        error: 'AI үйлчилгээ идэвхжээгүй байна.',
      });
      return;
    }

    const body = await parseJsonBody(req);
    /** @type {Array<{ role: 'user' | 'assistant'; text: string }> | undefined} */
    const messages = Array.isArray(body.messages) ? body.messages : undefined;
    const selectedStation =
      body.selectedStation && typeof body.selectedStation === 'object' ? body.selectedStation : undefined;
    /** @type {string[] | undefined} */
    const medicalConditions = Array.isArray(body.medicalConditions) ? body.medicalConditions : undefined;
    /** @type {Array<{ name: string; aqi: number; crowdLevel?: string; category?: string }> | undefined} */
    const stationsSummary = Array.isArray(body.stationsSummary) ? body.stationsSummary : undefined;
    const stream = Boolean(body.stream);

    if (!messages || messages.length === 0) {
      res.status(400).json({ error: 'Мессеж хоосон байна.' });
      return;
    }

    const cleanSpots = (stationsSummary ?? [])
      .filter((s) => s && typeof s.aqi === 'number' && s.aqi <= 75)
      .sort((a, b) => a.aqi - b.aqi)
      .slice(0, 5)
      .map((s) => `${s.name} (AQI ${s.aqi})`)
      .join(', ');

    const pollutedSpots = (stationsSummary ?? [])
      .filter((s) => s && typeof s.aqi === 'number' && s.aqi >= 150)
      .sort((a, b) => b.aqi - a.aqi)
      .slice(0, 5)
      .map((s) => `${s.name} (AQI ${s.aqi})`)
      .join(', ');

    const medicalList =
      medicalConditions && medicalConditions.length > 0
        ? medicalConditions.join(', ')
        : 'Онцгой эмгэггүй';

    const systemInstruction = `Улаанбаатарын агаарын чанар, эрүүл мэндийн туслах. Монгол кирилл, Англи галиг, Англи асуултад товч, тодорхой Монголоор хариул (Англиар асуувал Англиар).
Өгөгдөл:
- Байршил: ${selectedStation?.name ?? 'Улаанбаатар'} (${selectedStation?.fullDistrict ?? ''}) · AQI ${selectedStation?.aqi ?? 50}, PM2.5 ${selectedStation?.pm25 ?? 15} µg/m³, ${selectedStation?.temp ?? -15}°C, Салхи ${selectedStation?.wind ?? 2} м/с${selectedStation?.isPredicted ? ' (таамаг)' : ''}
- Эрүүл мэндийн горим: ${medicalList}
- Цэвэр бүсүүд: ${cleanSpots || 'Зайсан, Гачуурт, Нисэх'}
- Өндөр бохирдолтой: ${pollutedSpots || 'Байхгүй'}
Дүрэм:
1. Зөвлөгөө нь хэрэглэгчийн өвчин (${medicalList}) ба өнөөдрийн AQI (${selectedStation?.aqi ?? 50})-аас хамаарч өөр өөр, бодит байх.
2. Маск, агаар цэвэршүүлэгч зэрэг ганц бүтээгдэхүүн бүү давтаж санал болго; гарах цаг, хөдөлгөөний хязгаар, шинж тэмдэг хянах, цэвэр бүс сонгоход төвлөр.
3. 3–5 товч өгүүлбэрт багтаа.`;

    // Keep only recent 8 turns for ultra-fast latency
    const recentMessages = messages.slice(-8);
    const contents = recentMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text ?? '') }],
    }));

    if (stream) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const streamResp = await ai.models.generateContentStream({
        model: 'gemini-3.5-flash-lite',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });

      for await (const chunk of streamResp) {
        if (chunk.text) {
          res.write(chunk.text);
        }
      }
      res.end();
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    });

    const reply = response.text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'AI-аас хоосон хариу ирлээ.' });
      return;
    }

    res.status(200).json({ reply });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI серверт алдаа гарлаа.';
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(500).json({ error: message });
  }
}
