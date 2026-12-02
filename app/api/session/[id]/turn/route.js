import { handleTurn, HttpError } from '@/lib/interview/engine';
import { realDeps } from '@/lib/deps';
import { json, checkDevice, baseUrl } from '@/lib/http';
import { pcm16ToWav } from '@/lib/wav';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120; // penilaian akhir bisa makan waktu

/**
 * POST /api/session/:id/turn
 * Body (pilih salah satu, maks 4,5 MB):
 *   audio/wav                     rekaman WAV
 *   audio/pcm                     PCM 16-bit mono mentah (+ header x-sample-rate, default 16000)
 *   audio/webm, audio/mpeg, ...   format lain yang didukung Whisper
 *   image/jpeg                    foto poster lowongan (hanya di fase "job")
 *   (kosong)                      tidak ada suara terdeteksi
 * Header opsional x-vision: {"eyeContactPct":72,"composure":80,"faceVisiblePct":95}
 */
export async function POST(req, { params }) {
  const denied = checkDevice(req);
  if (denied) return denied;
  const { id } = await params;

  try {
    const type = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const buf = Buffer.from(await req.arrayBuffer());

    let input;
    if (!buf.length) input = { kind: 'none' };
    else if (type.startsWith('image/')) input = { kind: 'image', buf, mime: type };
    else if (['audio/pcm', 'audio/l16', 'application/octet-stream'].includes(type)) {
      const rate = Number(req.headers.get('x-sample-rate')) || 16000;
      input = { kind: 'audio', buf: pcm16ToWav(buf, rate), mime: 'audio/wav' };
    } else input = { kind: 'audio', buf, mime: type || 'audio/wav' };

    const v = req.headers.get('x-vision');
    if (v) {
      try {
        input.vision = JSON.parse(v);
      } catch {}
    }

    const t0 = Date.now();
    const out = await handleTurn(realDeps(baseUrl(req)), id, input);
    return json({ ...out, serverMs: Date.now() - t0 });
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: err.message }, 500);
  }
}
