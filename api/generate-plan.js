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

  // 1. Försök med Gemini först
  if (geminiKey) {
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-helium-latest:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );

      if (geminiRes.ok) {
        const data = await geminiRes.json();
        const plan = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (plan) {
          return res.status(200).json({ plan, provider: "gemini" });
        }
      }
      console.warn("Gemini failed, falling back to OpenRouter:", geminiRes.status);
    } catch (err) {
      console.warn("Gemini error, falling back to OpenRouter:", err.message);
    }
  }

  // 2. Backup: OpenRouter (API_VERCEL) om Gemini misslyckas
  if (openRouterKey) {
    try {
      const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openRouterKey}`,
        },
        body: JSON.stringify({
          model: "~google/gemini-helium-latest",
          max_tokens: 4000,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (orRes.ok) {
        const data = await orRes.json();
        const plan = data?.choices?.[0]?.message?.content;
        if (plan) {
          return res.status(200).json({ plan, provider: "openrouter" });
        }
      }
      const errText = await orRes.text();
      console.error("OpenRouter failed:", orRes.status, errText);
    } catch (err) {
      console.error("OpenRouter error:", err.message);
    }
  }

  return res.status(500).json({
    error: "Could not generate study plan right now. Check API keys in Vercel.",
  });
}

