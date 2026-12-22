import { getConfig } from '../config.js';
import { fetchWithTimeout, log } from '../util.js';

// Kalimat "halusinasi" Whisper saat audionya hening/berisik.
const HALLUCINATIONS = [
  /terima kasih (telah|sudah) menonton/i,
  /jangan lupa (like|subscribe)/i,
  /^\s*(terima kasih\.?|thank you\.?)\s*$/i,
  /subtitle(s)? by/i,
];

// Supaya Whisper tidak membuang "eh", "em" — dipakai untuk menilai gaya bicara.
// Kalau audionya hening, Whisper kadang malah mengeluarkan ulang kalimat ini, jadi dicek di bawah.
const PROMPT = 'Ehm, jadi, eh, saya... hmm, menurut saya, ya, begitu.';

// jawaban yang isinya cuma ini dianggap tidak menjawab
const NOISE_WORDS = new Set(['eh', 'ehm', 'em', 'emm', 'hmm', 'hm', 'mm', 'uh', 'um', 'aa', 'ah', 'eee', 'ee', 'oh', 'jadi', 'begitu']);

const EXT = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' };

const words = (t) =>
  String(t)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

const PROMPT_WORDS = new Set(words(PROMPT));

// segmen yang menurut Whisper sendiri kemungkinan bukan suara orang (ambang sama dengan default Whisper)
const badSegment = (s) =>
  (s.no_speech_prob > 0.6 && s.avg_logprob < -1) || s.compression_ratio > 2.4 || s.avg_logprob < -1.6;

/** true kalau teks cuma gema prompt atau cuma bunyi pengisi */
export function isEmptyAnswer(text) {
  const w = words(text);
  if (!w.length) return true;
  if (w.every((x) => NOISE_WORDS.has(x))) return true;
  const fromPrompt = w.filter((x) => PROMPT_WORDS.has(x)).length;
  return w.length <= PROMPT_WORDS.size + 2 && fromPrompt / w.length >= 0.7;
}

/**
 * Speech-to-text lewat Groq Whisper.
 * @param {Buffer} audio
 * @param {string} mime  mis. audio/wav, audio/webm
 */
export async function transcribe(audio, mime = 'audio/wav') {
  const cfg = getConfig().stt;
  if (!cfg.apiKey) throw new Error('GROQ_API_KEY belum diisi');
  const type = mime.split(';')[0].trim();

  const form = new FormData();
  form.append('file', new Blob([audio], { type }), `answer.${EXT[type] || 'wav'}`);
  form.append('model', cfg.model);
  form.append('language', cfg.language);
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');
  form.append('prompt', PROMPT);

  const t0 = Date.now();
  const res = await fetchWithTimeout(
    `${cfg.baseURL}/audio/transcriptions`,
    { method: 'POST', headers: { Authorization: `Bearer ${cfg.apiKey}` }, body: form },
    cfg.timeoutMs,
  );
  if (!res.ok) throw new Error(`STT HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  log('stt', `ok ${Date.now() - t0}ms`);
  return cleanTranscript(data);
}

export function cleanTranscript(data) {
  const raw = data.segments || [];
  const kept = raw.filter((s) => !badSegment(s));
  let text = (kept.length === raw.length ? data.text || '' : kept.map((s) => s.text).join(' ')).trim();
  if (kept.length < raw.length) log('stt', `${raw.length - kept.length} segmen dibuang (bukan suara)`);

  if (HALLUCINATIONS.some((re) => re.test(text)) || isEmptyAnswer(text)) text = '';
  return {
    text,
    duration: data.duration ?? 0,
    segments: text ? kept.map((s) => ({ start: s.start, end: s.end, text: s.text })) : [],
  };
}
