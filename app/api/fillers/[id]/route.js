import { fillerAudio } from '@/lib/deps';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/fillers/<id>.mp3 — dibuat sekali lewat Fish Audio, lalu disimpan permanen.
export async function GET(_req, { params }) {
  const { id: raw } = await params;
  const id = raw.replace(/\.mp3$/, '');
  try {
    const buf = await fillerAudio(id);
    if (!buf) return new Response('not found', { status: 404 });
    return new Response(buf, {
      headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(buf.length), 'Cache-Control': 'public, max-age=86400' },
    });
  } catch (err) {
    console.error(err);
    return new Response(`TTS error: ${err.message}`, { status: 502 });
  }
}
