import { Router } from "express";
import { AnalyzeImageBody, SpeakTextBody } from "@workspace/api-zod";

const router = Router();

const ELEVENLABS_VOICE_ID = "s3TPKV1kjDlVtZbl4Ksh";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

const ANALYSIS_PROMPT = `You are an expert gut health advisor with deep knowledge of how diet choices manifest visually in stool characteristics. Look at the image and decide: is this a stool sample?

If NOT a stool sample, respond with ONLY this JSON:
{"isPoop": false, "description": "<one sentence describing what the image actually shows>"}

If it IS a stool sample, classify it precisely using the Bristol Stool Scale:

Type 1 — Separate hard lumps, like small stones or pellets. Very difficult to pass.
Type 2 — Sausage-shaped but lumpy and hard throughout.
Type 3 — Sausage-shaped with cracks on the surface.
Type 4 — Smooth, soft sausage or snake shape. This is the ideal.
Type 5 — Soft blobs with defined edges. Still has clear shape.
Type 6 — Fluffy, ragged, mushy pieces. Some form but no defined shape.
Type 7 — Entirely liquid or watery. No solid pieces at all. Think thin soup, curry sauce, or pourable liquid. If it flows and has no structure, it is Type 7 — not Type 6.

Also examine the visual appearance for dietary indicators:
- Very dark brown or nearly black colour → indicates "red_meat" (heme iron pigmentation from beef/lamb digestion)
- Oily sheen, greasy or slick surface texture → indicates "fried_foods" or "processed_foods"
- Extremely hard, compact, pebble-like → indicates "low_fiber" and often "red_meat" or "processed_foods"
- Pale tan, clay, or yellowish colour → indicates "high_dairy" (poor bile mixing from excess fat)
- Soft, mushy, poorly formed with no oily sheen → indicates "processed_foods" (refined carbs, additives)
- Watery, very loose with urgency pattern → indicates "processed_foods" or "alcohol"
- Healthy mid-brown, well-formed → no specific indicator needed (healthy diet)

Write a summary with exactly two short paragraphs. Do not label them. Do not use brackets, step numbers, hashtags, or formal structure.

Paragraph 1: What is causing this type of stool right now. Cover the detected dietary factors (reference specific foods you detected), hydration, and lifestyle. Be specific and direct.

Paragraph 2: What to eat and do to improve. Name specific foods and habits. Write it as natural, friendly advice — not a list, just plain sentences.

Keep the entire summary under 120 words. Conversational tone, like a knowledgeable friend.

Also provide five short diet tips as plain text strings — no emoji, no numbering, no bullet characters.

The foodIndicators array should contain ONLY applicable values from: "red_meat", "processed_foods", "low_fiber", "high_dairy", "fried_foods", "alcohol". Include only what is clearly supported by the visual evidence. Use an empty array if the stool looks healthy.

Respond with ONLY this JSON (no markdown, no code fences):
{"isPoop": true, "rank": <1-7>, "description": "<paragraph 1>\\n\\n<paragraph 2>", "dietaryAdvice": ["<tip 1>", "<tip 2>", "<tip 3>", "<tip 4>", "<tip 5>"], "foodIndicators": [<detected indicators>]}`;

router.post("/vision/analyze", async (req, res) => {
  const parsed = AnalyzeImageBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request: missing imageBase64 or mimeType" });
  }

  const { imageBase64, mimeType } = parsed.data;

  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    return res.status(500).json({ error: "Groq API key is not configured" });
  }

  try {
    const groqRes = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_VISION_MODEL,
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
              { type: "text", text: ANALYSIS_PROMPT },
            ],
          },
        ],
        max_tokens: 600,
        temperature: 0.2,
      }),
    });

    if (!groqRes.ok) {
      const errorText = await groqRes.text();
      req.log.error({ status: groqRes.status, body: errorText }, "Groq vision API failed");
      if (groqRes.status === 401) return res.status(500).json({ error: "Invalid Groq API key — please update it in Secrets" });
      if (groqRes.status === 429) return res.status(500).json({ error: "Groq rate limit reached — please try again in a moment" });
      return res.status(500).json({ error: "Image analysis failed — please try again" });
    }

    const data = (await groqRes.json()) as { choices?: { message?: { content?: string } }[] };
    const rawContent = data.choices?.[0]?.message?.content?.trim();
    if (!rawContent) return res.status(500).json({ error: "AI returned an empty response — please try again" });

    const jsonStr = rawContent.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

    try {
      const ai = JSON.parse(jsonStr) as {
        isPoop?: unknown;
        rank?: unknown;
        description?: unknown;
        dietaryAdvice?: unknown;
        foodIndicators?: unknown;
      };

      const isPoop = Boolean(ai.isPoop);
      const summary = typeof ai.description === "string" && ai.description.trim()
        ? ai.description.trim()
        : rawContent;

      if (!isPoop) {
        req.log.info("Image identified as non-stool");
        return res.json({ isPoop: false, summary });
      }

      const rank = Number(ai.rank);
      const bristolRank = Number.isInteger(rank) && rank >= 1 && rank <= 7 ? rank : 4;
      const dietaryAdvice = Array.isArray(ai.dietaryAdvice)
        ? (ai.dietaryAdvice as unknown[]).filter((x): x is string => typeof x === "string")
        : [];
      const VALID_INDICATORS = new Set(["red_meat","processed_foods","low_fiber","high_dairy","fried_foods","alcohol"]);
      const foodIndicators = Array.isArray(ai.foodIndicators)
        ? (ai.foodIndicators as unknown[]).filter((x): x is string => typeof x === "string" && VALID_INDICATORS.has(x))
        : [];

      req.log.info({ model: GROQ_VISION_MODEL, bristolRank, foodIndicators }, "Bristol analysis succeeded");
      return res.json({ isPoop: true, summary, bristolRank, dietaryAdvice, foodIndicators });
    } catch {
      req.log.warn({ rawContent }, "Failed to parse Bristol JSON, falling back");
      return res.json({ isPoop: true, summary: rawContent, bristolRank: 4, dietaryAdvice: [] });
    }
  } catch (err) {
    req.log.error({ err }, "Groq vision analysis failed");
    return res.status(500).json({ error: "Image analysis failed — please try again" });
  }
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
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      },
    );

    if (!elevenLabsRes.ok) {
      const errorText = await elevenLabsRes.text();
      req.log.error({ status: elevenLabsRes.status, body: errorText }, "ElevenLabs TTS failed");
      if (elevenLabsRes.status === 401) return res.status(500).json({ error: "Invalid ElevenLabs API key" });
      if (elevenLabsRes.status === 422) return res.status(500).json({ error: "Voice ID not found" });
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
