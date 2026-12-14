// Génère une image : modèles OpenAI d'abord, puis Lovable AI en secours.
// Chaque échec est gardé pour que le rapport explique la vraie cause.
const DALLE_SIZE = { "1024x1536": "1024x1792", "1536x1024": "1792x1024", "1024x1024": "1024x1024" };
const RATIO = { "1024x1536": 1, "1536x1024": 1, "1024x1024": 1 };

async function fromUrl(url) {
  if (url.startsWith("data:")) return Buffer.from(url.split(",")[1], "base64");
  const r = await fetch(url);
  if (!r.ok) throw new Error(`téléchargement ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function lovableImage(prompt, size) {
  if (!process.env.LOVABLE_API_KEY) throw new Error("clé Lovable absente");
  const { generateImage: gw } = await import("@lovable.dev/ai-gateway");
  const r = await gw({ model: "openai/gpt-image-2.5-sunburst", prompt, size: RATIO[size] ? size : "1024x1024" });
  const b64 = r?.data?.[0]?.b64_json;
  if (!b64) throw new Error("réponse sans image");
  return Buffer.from(b64, "base64");
}

export async function generateImage(prompt, size = "1024x1024") {
  const errors = [];
  const key = process.env.OPENAI_API_KEY;
  if (key) {
    const attempts = [
      { model: "gpt-image-1", size, quality: "medium" },
      { model: "gpt-image-1-mini", size, quality: "medium" },
      { model: "dall-e-3", size: DALLE_SIZE[size] ?? "1024x1024" },
    ];
    for (const a of attempts) {
      try {
        const r = await fetch("https://api.openai.com/v1/images/generations", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ ...a, prompt }),
        });
        const text = await r.text();
        if (!r.ok) { errors.push(`${a.model} [${r.status}] ${text.slice(0, 200)}`); if (/insufficient_quota|invalid_api_key/.test(text)) break; continue; }
        const d = JSON.parse(text)?.data?.[0];
        if (d?.b64_json) return Buffer.from(d.b64_json, "base64");
        if (d?.url) return await fromUrl(d.url);
        errors.push(`${a.model}: réponse sans image`);
      } catch (e) { errors.push(`${a.model}: ${e.message}`); }
    }
  }
  try { return await lovableImage(prompt, size); }
  catch (e) { errors.push(`lovable: ${e.message}`); }
  throw new Error(`Création d'image impossible : ${errors.join(" | ")}`);
}
