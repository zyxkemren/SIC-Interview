import { getConfig } from '../config.js';
import { fetchWithTimeout, log } from '../util.js';

/**
 * TTS dengan fallback Fish Audio (suara Wanca) → Edge TTS.
 *
 * Versi STREAMING: kalau Fish berhasil, audio langsung dialirkan ke ESP sambil masih dibuat,
 * jadi suara mulai terdengar ~0,5 detik lebih cepat dibanding menunggu file MP3 selesai.
 * @returns {Promise<{stream?: ReadableStream, buf?: Buffer, provider: string}>}
 */
export async function synthesizeStream(text) {
  const cfg = getConfig().tts;
  let lastErr;
  for (const name of cfg.order) {
    const t0 = Date.now();
    try {
      if (name === 'fish') {
        const res = await fishRequest(text, cfg);
        log('tts', `fish mulai stream ${Date.now() - t0}ms`);
        return { stream: res.body, provider: 'fish' };
      }
      if (name === 'edge') {
        const buf = await edgeTts(text, cfg);
        log('tts', `edge ok ${Date.now() - t0}ms`);
        return { buf, provider: 'edge' };
      }
    } catch (err) {
      lastErr = err;
      log('tts', `${name} gagal: ${err.message}`);
    }
  }
  throw lastErr ?? new Error('Tidak ada provider TTS');
}

/** Versi buffer penuh (dipakai untuk klip pendek / cache). */
export async function synthesize(text) {
  const out = await synthesizeStream(text);
  if (out.buf) return out;
  const buf = Buffer.from(await new Response(out.stream).arrayBuffer());
  if (!buf.length) throw new Error('audio kosong');
  return { buf, provider: out.provider };
}

async function fishRequest(text, cfg) {
  const { apiKey, voiceId, model } = cfg.fish;
  if (!apiKey) throw new Error('FISH_API_KEY belum diisi');
  if (!voiceId) throw new Error('FISH_VOICE_ID belum diisi');

  const res = await fetchWithTimeout(
    'https://api.fish.audio/v1/tts',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', model },
      body: JSON.stringify({
        text,
        reference_id: voiceId,
        format: 'mp3',
        mp3_bitrate: 64, // file kecil → cepat diunduh & ringan untuk ESP32
        normalize: true,
        latency: 'balanced',
      }),
    },
    cfg.timeoutMs,
  );
  if (!res.ok || !res.body) throw new Error(`Fish HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
}

async function edgeTts(text, cfg) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
  const tts = new MsEdgeTTS();
  await tts.setMetadata(cfg.edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const safe = text.replace(/&/g, ' dan ').replace(/[<>]/g, ' ');
  const result = await tts.toStream(safe);
  const stream = result.audioStream ?? result;

  const buf = await new Promise((resolve, reject) => {
    const chunks = [];
    let done = false;
    const finish = () => !done && ((done = true), resolve(Buffer.concat(chunks)));
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', finish);
    stream.on('close', finish);
    stream.on('error', reject);
  });
  try {
    tts.close();
  } catch {}
  if (!buf.length) throw new Error('audio kosong');
  return buf;
}
