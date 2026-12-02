import { getConfig } from '../config.js';
import { fetchWithTimeout, log } from '../util.js';

/**
 * Panggil LLM dengan fallback otomatis sesuai LLM_ORDER (default: Groq → Gemini).
 * @param {object} o
 * @param {Array} o.messages   format OpenAI chat
 * @param {boolean} [o.json]   minta output JSON → hasil di .data
 * @param {boolean} [o.vision] hanya provider yang bisa baca gambar
 */
export async function chat({ messages, json = false, vision = false, temperature = 0.7, maxTokens = 2000 }) {
  const cfg = getConfig().llm;
  const providers = cfg.providers.filter((p) => !vision || p.vision);
  if (!providers.length) {
    throw new Error(vision ? 'Tidak ada LLM vision (isi GEMINI_API_KEY)' : 'Tidak ada LLM (isi GROQ_API_KEY / GEMINI_API_KEY)');
  }

  let lastErr;
  for (const p of providers) {
    const t0 = Date.now();
    try {
      const body = { model: p.model, messages, temperature, max_tokens: maxTokens };
      if (json) body.response_format = { type: 'json_object' };
      if (/gpt-oss/.test(p.model)) body.reasoning_effort = 'low';

      const res = await fetchWithTimeout(
        `${p.baseURL}/chat/completions`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${p.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        cfg.timeoutMs,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('respon kosong');
      log('llm', `${p.name} ok ${Date.now() - t0}ms`);
      return { text, data: json ? parseJsonLoose(text) : undefined, provider: p.name };
    } catch (err) {
      lastErr = err;
      log('llm', `${p.name} gagal: ${err.message}`);
    }
  }
  throw lastErr;
}

export function parseJsonLoose(text) {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const a = cleaned.indexOf('{');
    const b = cleaned.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(cleaned.slice(a, b + 1));
    throw new Error(`Bukan JSON valid: ${text.slice(0, 200)}`);
  }
}
