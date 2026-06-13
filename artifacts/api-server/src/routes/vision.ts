import { Router } from "express";
import OpenAI from "openai";
import { AnalyzeImageBody, SpeakTextBody } from "@workspace/api-zod";

const router = Router();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const ELEVENLABS_VOICE_ID = "s3TPKV1kjDlVtZbl4Ksh";
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;

router.post("/vision/analyze", async (req, res) => {
  const parsed = AnalyzeImageBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const { imageBase64, mimeType } = parsed.data;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${imageBase64}`,
                detail: "high",
              },
            },
            {
              type: "text",
              text: "Please describe this image in detail. Provide a clear, thorough summary of what you see — the subjects, setting, colors, mood, and any notable elements. Write it as a flowing, natural paragraph suitable to be read aloud.",
            },
          ],
        },
      ],
    });

    const summary =
      response.choices[0]?.message?.content ??
      "Unable to generate a description for this image.";

    return res.json({ summary });
  } catch (err) {
    req.log.error({ err }, "OpenAI vision analysis failed");
    return res.status(500).json({ error: "Image analysis failed" });
  }
});

router.post("/vision/speak", async (req, res) => {
  const parsed = SpeakTextBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const { text } = parsed.data;

  if (!ELEVENLABS_API_KEY) {
    return res
      .status(500)
      .json({ error: "ElevenLabs API key is not configured" });
  }

  try {
    const elevenLabsRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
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
      req.log.error(
        { status: elevenLabsRes.status, body: errorText },
        "ElevenLabs TTS failed",
      );
      return res.status(500).json({ error: "Text-to-speech conversion failed" });
    }

    const audioBuffer = Buffer.from(await elevenLabsRes.arrayBuffer());
    const audioBase64 = audioBuffer.toString("base64");

    return res.json({ audioBase64, mimeType: "audio/mpeg" });
  } catch (err) {
    req.log.error({ err }, "ElevenLabs TTS request failed");
    return res.status(500).json({ error: "Text-to-speech conversion failed" });
  }
});

export default router;
