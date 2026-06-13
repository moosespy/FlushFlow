import { Router } from "express";
import { AnalyzeImageBody, SpeakTextBody } from "@workspace/api-zod";

const router = Router();

const ELEVENLABS_VOICE_ID = "s3TPKV1kjDlVtZbl4Ksh";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

const ANALYSIS_PROMPT = `You are a clinical stool analysis AI. Your first job is to determine whether the image contains a human or animal stool/poop sample.

STEP 1 — Is this a stool sample?
Look carefully at the image. A stool sample is organic fecal matter. If the image shows anything else (a chair, food, dirt, a person, an animal that is not producing stool, etc.), it is NOT a stool sample.

STEP 2 — If NOT a stool sample:
Respond with ONLY this JSON (no markdown, no code fences):
{"isPoop": false, "description": "<one sentence describing what the image actually shows>"}

STEP 3 — If it IS a stool sample, classify using the Bristol Stool Scale:
- Type 1: Separate hard lumps like nuts — severe constipation
- Type 2: Sausage-shaped but lumpy — mild constipation
- Type 3: Like a sausage with cracks on the surface — normal
- Type 4: Smooth sausage or snake shape — ideal and healthy
- Type 5: Soft blobs with clear edges — lacking fibre
- Type 6: Fluffy, mushy pieces with ragged edges — mild diarrhoea
- Type 7: Entirely watery with no solid pieces — severe diarrhoea

Then respond with ONLY this JSON (no markdown, no code fences):
{"isPoop": true, "rank": <integer 1-7>, "description": "<2-3 engaging sentences about the sample, its Bristol type, and what it indicates about gut health>", "dietaryAdvice": ["<actionable tip 1>", "<actionable tip 2>", "<actionable tip 3>", "<actionable tip 4>", "<actionable tip 5>"]}

Make dietary advice specific to the Bristol type and genuinely useful.`;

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
      const parsed = JSON.parse(jsonStr) as {
        isPoop?: unknown;
        rank?: unknown;
        description?: unknown;
        dietaryAdvice?: unknown;
      };

      const isPoop = Boolean(parsed.isPoop);
      const summary = typeof parsed.description === "string" && parsed.description.trim()
        ? parsed.description.trim()
        : rawContent;

      if (!isPoop) {
        req.log.info("Image identified as non-stool");
        return res.json({ isPoop: false, summary });
      }

      const rank = Number(parsed.rank);
      const bristolRank = Number.isInteger(rank) && rank >= 1 && rank <= 7 ? rank : 4;
      const dietaryAdvice = Array.isArray(parsed.dietaryAdvice)
        ? (parsed.dietaryAdvice as unknown[]).filter((x): x is string => typeof x === "string")
        : [];

      req.log.info({ model: GROQ_VISION_MODEL, bristolRank }, "Bristol analysis succeeded");
      return res.json({ isPoop: true, summary, bristolRank, dietaryAdvice });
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
      if (elevenLabsRes.status === 401) return res.status(500).json({ error: "Invalid ElevenLabs API key — please update it in Secrets" });
      if (elevenLabsRes.status === 422) return res.status(500).json({ error: "Voice ID not found — please verify the voice ID is correct" });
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
