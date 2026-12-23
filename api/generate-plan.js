
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { prompt } = req.body || {};
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Missing prompt" });
  }

  const geminiKey = process.env.GOOGLE_API_VERCEL;
  const openRouterKey = process.env.API_VERCEL;

  const GEMINI_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash"
  ];
  const OPENROUTER_MODEL = "openrouter/free";

  // 1. Försök med Gemini-modellerna i tur och ordning
  if (geminiKey) {
    for (const model of GEMINI_MODELS) {
      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          }
        );

        const rawGemini = await geminiRes.text();
        if (geminiRes.ok) {
          const data = JSON.parse(rawGemini);
          const plan = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (plan) {
            return res.status(200).json({ plan, provider: `gemini:${model}` });
          }
        }
        console.warn(`Gemini (${model}) failed:`, geminiRes.status, rawGemini.slice(0, 300));
      } catch (err) {
        console.warn(`Gemini (${model}) error:`, err.message);
      }
    }
  }

  // 2. Backup: OpenRouter (openrouter/free) om Gemini misslyckas
  if (openRouterKey) {
    try {
      const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openRouterKey}`,
        },
        body: JSON.stringify({
          model: OPENROUTER_MODEL,
          max_tokens: 4000,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      const rawOr = await orRes.text();
      if (orRes.ok) {
        const data = JSON.parse(rawOr);
        const plan = data?.choices?.[0]?.message?.content;
        if (plan) {
          return res.status(200).json({ plan, provider: "openrouter/free" });
        }
      }
      console.error("OpenRouter failed:", orRes.status, rawOr.slice(0, 300));
    } catch (err) {
      console.error("OpenRouter error:", err.message);
    }
  }

  return res.status(500).json({
    error: "Could not generate study plan right now. Check API keys and models in Vercel.",
  });
}
