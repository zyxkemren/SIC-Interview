import { after } from 'next/server';
import { speechResponse } from '@/lib/deps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/tts/<id>.mp3 — diputar langsung oleh ESP32 (ESP32-audioI2S: audio.connecttohost(url)).
// Audio dialirkan (streaming) begitu Fish Audio mulai menghasilkan suara.
// Tanpa kunci perangkat karena id-nya acak & hanya berlaku 1 jam.
export async function GET(_req, { params }) {
  const { id: raw } = await params;
  const id = raw.replace(/\.mp3$/, '');
  if (!/^[\w-]+$/.test(id)) return new Response('bad id', { status: 400 });
  try {
    const res = await speechResponse(id, after);
    return res ?? new Response('not found', { status: 404 });
  } catch (err) {
    console.error(err);
    return new Response(`TTS error: ${err.message}`, { status: 502 });
  }
}
