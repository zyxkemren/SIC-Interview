import { getConfig } from '../config.js';
import { fetchWithTimeout, log } from '../util.js';

// Kalimat "halusinasi" Whisper saat audionya hening/berisik.
const HALLUCINATIONS = [
  /terima kasih (telah|sudah) menonton/i,
  /jangan lupa (like|subscribe)/i,
  /^\s*(terima kasih\.?|thank you\.?)\s*$/i,
  /subtitle(s)? by/i,
];

const EXT = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' };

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
  // Supaya Whisper tidak membuang "eh", "em" — dipakai untuk menilai gaya bicara.
  form.append('prompt', 'Ehm, jadi, eh, saya... hmm, menurut saya, ya, begitu.');

  const t0 = Date.now();
  const res = await fetchWithTimeout(
    `${cfg.baseURL}/audio/transcriptions`,
    { method: 'POST', headers: { Authorization: `Bearer ${cfg.apiKey}` }, body: form },
    cfg.timeoutMs,
  );
  if (!res.ok) throw new Error(`STT HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  log('stt', `ok ${Date.now() - t0}ms`);

  let text = (data.text || '').trim();
  if (HALLUCINATIONS.some((re) => re.test(text))) text = '';
  return {
    text,
    duration: data.duration ?? 0,
    segments: (data.segments || []).map((s) => ({ start: s.start, end: s.end, text: s.text })),
  };
}
