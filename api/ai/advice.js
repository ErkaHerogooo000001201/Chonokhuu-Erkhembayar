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
    const selectedStation =
      body.selectedStation && typeof body.selectedStation === 'object' ? body.selectedStation : undefined;
    /** @type {string[] | undefined} */
    const medicalConditions = Array.isArray(body.medicalConditions) ? body.medicalConditions : undefined;
    const stayLimitText = typeof body.stayLimitText === 'string' ? body.stayLimitText : '';
    const customQuestion = typeof body.customQuestion === 'string' ? body.customQuestion : '';
    const stream = Boolean(body.stream);

    const medicalList =
      medicalConditions && medicalConditions.length > 0
        ? medicalConditions.join(', ')
        : 'Онцгой эмгэггүй';

    const prompt = customQuestion.trim()
      ? `Хэрэглэгчийн асуулт: "${customQuestion.trim()}"`
      : 'Энэ байршлын өнөөдрийн AQI болон миний эрүүл мэндийн нөхцөлд тохирсон өдөр тутмын зөвлөгөө (гадаа гарах цаг, анхаарах шинж тэмдэг, орлуулж очих цэвэр газар) өгнө үү.';

    const systemInstruction = `Улаанбаатарын агаарын бохирдлын эрүүл мэндийн зөвлөх.
Өгөгдөл:
- Байршил: ${selectedStation?.name ?? 'Улаанбаатар'} · AQI ${selectedStation?.aqi ?? 50}, PM2.5 ${selectedStation?.pm25 ?? 15} µg/m³, ${selectedStation?.temp ?? -15}°C, Салхи ${selectedStation?.wind ?? 2} м/с
- Эрүүл мэндийн горим: ${medicalList}
- Хугацааны хязгаар: ${stayLimitText}
Заавар:
- Монголоор 3–4 товч цэгцтэй зөвлөгөө өг.
- Зөвлөгөөг хэрэглэгчийн өвчин (${medicalList}) ба өнөөдрийн AQI (${selectedStation?.aqi ?? 50})-д яг тааруулан өөр өөрөөр бич.
- Маск, агаар цэвэршүүлэгч зэрэг ганц бүтээгдэхүүн бүү давтаж санал болго; өдөр тутмын бодит эрүүл мэндийн алхмууд өг.`;

    if (stream) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const streamResp = await ai.models.generateContentStream({
        model: 'gemini-3.5-flash-lite',
        contents: prompt,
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
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    });

    const advice = response.text?.trim();
    if (!advice) {
      res.status(502).json({ error: 'AI зөвлөгөө хоосон байна.' });
      return;
    }

    res.status(200).json({ advice });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI зөвлөгөө авахад алдаа гарлаа.';
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(500).json({ error: message });
  }
}
