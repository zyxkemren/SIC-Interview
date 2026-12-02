import { getConfig } from './config.js';
import { chat } from './providers/llm.js';
import { transcribe } from './providers/stt.js';
import { synthesize, synthesizeStream } from './providers/tts.js';
import { store, getRaw, setRaw } from './store.js';
import { FILLERS } from './interview/prompts.js';
import { log } from './util.js';

const mp3Headers = (extra = {}) => ({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=3600', ...extra });

/**
 * Respon MP3 untuk satu ucapan.
 * - Sudah pernah dibuat → kirim dari cache.
 * - Belum → minta Fish Audio dan ALIRKAN langsung ke ESP (streaming), sambil disimpan ke cache.
 * `after` (dari next/server) memastikan penyimpanan cache selesai walau respon sudah terkirim.
 */
export async function speechResponse(id, after) {
  const cached = await store.getAudio(id);
  if (cached) return new Response(cached, { headers: mp3Headers({ 'Content-Length': String(cached.length) }) });

  const text = await store.getSpeech(id);
  if (!text) return null;

  const out = await synthesizeStream(text);
  if (out.buf) {
    await store.putAudio(id, out.buf).catch(() => {});
    return new Response(out.buf, { headers: mp3Headers({ 'Content-Length': String(out.buf.length) }) });
  }

  // Bagi stream jadi dua: satu ke ESP, satu dikumpulkan untuk cache.
  const [toClient, toCache] = out.stream.tee();
  const saving = new Response(toCache)
    .arrayBuffer()
    .then((ab) => store.putAudio(id, Buffer.from(ab)))
    .catch((e) => log('tts', `cache gagal: ${e.message}`));
  if (after) after(() => saving);
  return new Response(toClient, { headers: mp3Headers() });
}

/** Klip tanggapan singkat ("Oke.", "Baik.", ...) — dibuat sekali, disimpan permanen per suara. */
export async function fillerAudio(fillerId) {
  const f = FILLERS.find((x) => x.id === fillerId);
  if (!f) return null;
  const key = `filler:${getConfig().tts.fish.voiceId || 'edge'}:${f.id}`;
  const b64 = await getRaw(key);
  if (b64) return Buffer.from(b64, 'base64');
  const { buf } = await synthesize(f.text);
  await setRaw(key, buf.toString('base64')).catch((e) => log('tts', `cache filler gagal: ${e.message}`));
  return buf;
}

/** Dependensi asli untuk engine. */
export function realDeps(baseUrl) {
  return { chat, transcribe, store, config: getConfig(), baseUrl };
}
