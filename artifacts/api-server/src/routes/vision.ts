import { Router } from "express";
import { AnalyzeImageBody, SpeakTextBody, ExplainImpactBody } from "@workspace/api-zod";

const router = Router();

// ── Voice & Model config ─────────────────────────────────────────────────────
const ELEVENLABS_DEFAULT_VOICE_ID = "wBXNqKUATyqu0RtYt25i"; // Adam
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const GROQ_TEXT_MODEL = "llama-3.3-70b-versatile";

// ── Analysis prompt (warm, expressive, human-first) ──────────────────────────
const ANALYSIS_PROMPT = `You are a warm, caring gut health advisor who speaks to people like a knowledgeable best friend — honest but never clinical.

Look at the image. Is this a stool sample?

If NOT a stool sample, respond with ONLY this JSON:
{"isPoop": false, "description": "<one friendly sentence describing what you actually see>"}

If it IS a stool sample, classify it on the Bristol Stool Scale using this exact two-step method:

━━━ STEP 1 — FORM (do this first, before anything else) ━━━
Look at the overall shape. Ask yourself: "Is this one piece, many pieces, mush, or liquid?"

Choose exactly ONE:
  A) ONE continuous log or sausage shape (even if curved or uneven) → go to STEP 2
  B) Multiple SEPARATE soft blobs, each with its own clearly defined edge → TYPE 5
  C) Mushy, porridge-like, ragged or fluffy pieces with NO defined log shape → TYPE 6
  D) Entirely liquid or watery with no solid matter → TYPE 7

━━━ STEP 2 — SURFACE (only if you chose A above) ━━━
Look closely at the surface texture of the single log:
  - Hard separate pellets, like rocks or rabbit droppings, almost crumbled → TYPE 1
  - One lumpy, bumpy, nodular sausage — surface looks knobbly throughout, hard → TYPE 2
  - One sausage or log with visible CRACKS or fissures on the outside, still solid one piece → TYPE 3
  - Smooth, soft, snake-like, uniform surface — zero cracks, zero lumps → TYPE 4

CRITICAL RULES (read before classifying):
• Type 3 REQUIRES a log shape PLUS surface cracks. No log = not Type 3.
• Type 6 REQUIRES the absence of any log shape — pure mush or ragged bits.
• The difference between Type 5 and Type 6: blobs with clean individual edges = 5; mush with no clean edges = 6.
• The difference between Type 3 and Type 6: cracked log = 3; shapeless mush = 6. Do NOT confuse them.
• When genuinely uncertain between two adjacent types, ALWAYS choose the LOWER number.

Also read these visual dietary clues:
- Very dark brown or nearly black → "red_meat"
- Oily sheen, greasy or slick surface → "fried_foods" or "processed_foods"
- Extremely hard, compact, pebble-like → "low_fiber"
- Pale tan, clay, or yellowish → "high_dairy"
- Soft, mushy, poorly formed → "processed_foods"
- Watery, very loose → "processed_foods" or "alcohol"
- Healthy mid-brown, well-formed → no indicator needed

Now write a personal, warm summary in exactly two short paragraphs. No labels. No bullets. No hashtags. No formal medical language.

Paragraph 1 — speak directly. Start with "So from what I'm seeing here..." or "Okay, so your gut is talking to you right now..." or similar. Name specific foods or habits you detected. Keep it real.

Paragraph 2 — give specific, loving advice with real numbers. Instead of "drink more water", say "Try hitting 64 oz of water today — that's about 8 glasses." Instead of "eat more fibre", say "Aim for 25 grams of fibre today — a cup of lentils gets you halfway there." Be warm and make them feel capable.

Keep the entire summary under 130 words.

Provide five short, punchy diet tips as plain text strings. Each tip MUST include a specific amount or number (e.g. "64 oz of water", "25 g of fibre", "2 tablespoons of chia seeds", "30-minute walk"). Conversational tone, no emoji, no numbering, no bullet characters.

The foodIndicators array must contain ONLY applicable values from: "red_meat", "processed_foods", "low_fiber", "high_dairy", "fried_foods", "alcohol". Only include what visual evidence clearly supports. Empty array if the stool looks healthy.

Respond with ONLY this JSON (no markdown, no code fences):
{"isPoop": true, "rank": <1-7>, "description": "<paragraph 1>\\n\\n<paragraph 2>", "dietaryAdvice": ["<tip 1>", "<tip 2>", "<tip 3>", "<tip 4>", "<tip 5>"], "foodIndicators": [<detected indicators>]}`;

// ── Analyze image ─────────────────────────────────────────────────────────────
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
        max_tokens: 650,
        temperature: 0.1,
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

// ── Text to speech ────────────────────────────────────────────────────────────
router.post("/vision/speak", async (req, res) => {
  const parsed = SpeakTextBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request: missing text" });
  }

  const { text, voiceId } = parsed.data;
  const resolvedVoiceId = voiceId ?? ELEVENLABS_DEFAULT_VOICE_ID;

  const elevenLabsApiKey = process.env.ELEVENLABS_API_KEY;
  if (!elevenLabsApiKey) {
    return res.status(500).json({ error: "ElevenLabs API key is not configured" });
  }

  try {
    const elevenLabsRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${resolvedVoiceId}`,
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
            stability: 0.3,
            similarity_boost: 0.85,
            style: 0.5,
            use_speaker_boost: true,
          },
        }),
      },
    );

    if (!elevenLabsRes.ok) {
      const errorText = await elevenLabsRes.text();
      req.log.error({ status: elevenLabsRes.status, body: errorText }, "ElevenLabs TTS failed");
      if (elevenLabsRes.status === 401) return res.status(500).json({ error: "Invalid ElevenLabs API key — please re-enter it in Secrets" });
      if (elevenLabsRes.status === 422) return res.status(500).json({ error: "Voice configuration error" });
      return res.status(500).json({ error: "Text-to-speech failed — please try again" });
    }

    const audioBuffer = Buffer.from(await elevenLabsRes.arrayBuffer());
    return res.json({ audioBase64: audioBuffer.toString("base64"), mimeType: "audio/mpeg" });
  } catch (err) {
    req.log.error({ err }, "ElevenLabs TTS request failed");
    return res.status(500).json({ error: "Text-to-speech failed — please try again" });
  }
});

// ── Explain eco impact ────────────────────────────────────────────────────────
const CO2_LABELS: Record<string, string> = {
  red_meat:        "red meat (beef/lamb produce ~27 kg CO₂ per kg)",
  fried_foods:     "fried foods (deep-frying uses high-emission cooking oils plus energy)",
  high_dairy:      "dairy-heavy meals (cheese and cream are some of the most carbon-dense foods)",
  processed_foods: "processed / ultra-processed foods (manufacturing, packaging, and refrigeration chains)",
  low_fiber:       "low-fibre / refined grain meals (intensive monoculture farming footprint)",
  alcohol:         "alcohol (brewing, fermentation, and global distribution emissions)",
};

router.post("/vision/explain-impact", async (req, res) => {
  const parsed = ExplainImpactBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }

  const { foodIndicators, totalCo2, scanCount } = parsed.data;

  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    return res.status(500).json({ error: "Groq API key not configured" });
  }

  const detectedList = foodIndicators
    .map((ind) => CO2_LABELS[ind])
    .filter(Boolean)
    .join("; ");

  const prompt = `You are a warm, conversational gut health and sustainability advisor.

The user has completed ${scanCount} gut health scan${scanCount !== 1 ? "s" : ""} and the AI detected these dietary markers from their stool appearance: ${detectedList || "no specific indicators (healthy diet signs)"}.

Based on that, we estimated they saved a total of ${totalCo2.toFixed(1)} kg of CO₂ by being aware of and reducing these foods.

Write a brief, human, first-person explanation (2-3 short sentences) of HOW we arrived at that number. Don't just list the foods — explain the science behind WHY those foods have high carbon footprints, and how the stool appearance tells us about diet. Keep it casual, warm, and surprisingly interesting. No bullet points. No markdown. Just a short, flowing paragraph a real friend would say.`;

  try {
    const groqRes = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groqKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_TEXT_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 200,
        temperature: 0.6,
      }),
    });

    if (!groqRes.ok) {
      req.log.error({ status: groqRes.status }, "Groq explain-impact failed");
      return res.status(500).json({ error: "Could not generate explanation" });
    }

    const data = (await groqRes.json()) as { choices?: { message?: { content?: string } }[] };
    const explanation = data.choices?.[0]?.message?.content?.trim() ?? "";
    return res.json({ explanation });
  } catch (err) {
    req.log.error({ err }, "explain-impact request failed");
    return res.status(500).json({ error: "Could not generate explanation" });
  }
});

export default router;
