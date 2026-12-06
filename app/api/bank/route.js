import { store } from '@/lib/store';
import { BANK } from '@/lib/interview/prompts';
import { newId } from '@/lib/util';
import { json, checkDevice, baseUrl } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/bank — pertanyaan umum untuk mode offline. ESP mengunduh teks + MP3-nya sekali ke flash.
// URL audio berlaku 1 jam (cukup, karena ESP langsung mengunduh semuanya).
export async function GET(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  const base = baseUrl(req);
  const questions = await Promise.all(
    BANK.map(async (text) => {
      const id = newId(10);
      await store.putSpeech(id, text);
      return { text, url: `${base}/api/tts/${id}.mp3` };
    }),
  );
  return json({ questions });
}
