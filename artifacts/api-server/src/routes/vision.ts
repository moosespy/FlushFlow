import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import { AnalyzeImageBody, SpeakTextBody } from "@workspace/api-zod";

const router = Router();

const ELEVENLABS_VOICE_ID = "s3TPKV1kjDlVtZbl4Ksh";

// Models tried in order — stops at first success
// Use explicit version suffixes; -latest aliases are not supported in v1/v1beta
const GEMINI_MODELS = [
  "gemini-2.0-flash",
  "gemini-1.5-flash-002",
  "gemini-1.5-flash-001",
  "gemini-1.5-flash-8b-001",
  "gemini-1.5-pro-002",
];

function isQuotaOrAvailabilityError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    msg.includes("quota") ||
    msg.includes("429") ||
    msg.includes("not found") ||
    msg.includes("rate") ||
    msg.includes("resource_exhausted")
  );
}

router.post("/vision/analyze", async (req, res) => {
  const parsed = AnalyzeImageBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request: missing imageBase64 or mimeType" });
  }

  const { imageBase64, mimeType } = parsed.data;

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    return res.status(500).json({ error: "Gemini API key is not configured" });
  }

  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: { apiVersion: "v1" },
  });

  let lastErr: unknown = null;

  for (const modelName of GEMINI_MODELS) {
    try {
      const result = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            parts: [
              {
                inlineData: { data: imageBase64, mimeType },
              },
              {
                text: "Please describe this image in detail. Provide a clear, thorough summary of what you see — the subjects, setting, colors, mood, and any notable elements. Write it as a flowing, natural paragraph suitable to be read aloud.",
              },
            ],
          },
        ],
      });

      const summary = result.text;
      if (!summary) {
        return res.status(500).json({ error: "AI returned an empty response — please try again" });
      }

      req.log.info({ model: modelName }, "Gemini analysis succeeded");
      return res.json({ summary });
    } catch (err) {
      lastErr = err;
      if (isQuotaOrAvailabilityError(err)) {
        req.log.warn({ model: modelName, err }, "Gemini model unavailable, trying next");
        continue;
      }
      // Non-quota error — surface it immediately
      req.log.error({ err }, "Gemini vision analysis failed");
      const msg = String(err instanceof Error ? err.message : err).toLowerCase();
      if (msg.includes("api_key") || msg.includes("api key") || msg.includes("403") || msg.includes("invalid")) {
        return res.status(500).json({ error: "Invalid Gemini API key — please update it in Secrets" });
      }
      return res.status(500).json({ error: "Image analysis failed — please try again" });
    }
  }

  // All models exhausted
  req.log.error({ lastErr }, "All Gemini models exhausted");
  return res.status(500).json({
    error: "Gemini quota exceeded for all available models. Please wait a minute and try again, or add billing at console.cloud.google.com.",
  });
});

router.post("/vision/speak", async (req, res) => {
  const parsed = SpeakTextBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request: missing text" });
  }

  const { text } = parsed.data;

  const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY;
  if (!elevenLabsApiKey) {
    return res.status(500).json({ error: "ElevenLabs API key is not configured" });
  }

  try {
    const elevenLabsRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenLabsApiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      },
    );

    if (!elevenLabsRes.ok) {
      const errorText = await elevenLabsRes.text();
      req.log.error({ status: elevenLabsRes.status, body: errorText }, "ElevenLabs TTS failed");
      if (elevenLabsRes.status === 401) {
        return res.status(500).json({ error: "Invalid ElevenLabs API key — please update it in Secrets" });
      }
      if (elevenLabsRes.status === 422) {
        return res.status(500).json({ error: "Voice ID not found — please verify the voice ID is correct" });
      }
      return res.status(500).json({ error: "Text-to-speech failed — please try again" });
    }

    const audioBuffer = Buffer.from(await elevenLabsRes.arrayBuffer());
    return res.json({ audioBase64: audioBuffer.toString("base64"), mimeType: "audio/mpeg" });
  } catch (err) {
    req.log.error({ err }, "ElevenLabs TTS request failed");
    return res.status(500).json({ error: "Text-to-speech failed — please try again" });
  }
});

export default router;
