import { FILLERS } from '@/lib/interview/prompts';
import { json, baseUrl } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/fillers — daftar klip tanggapan singkat suara Ratih.
// ESP mengunduh semuanya SEKALI saat menyala (simpan di LittleFS), lalu memutar salah satunya
// tepat setelah kandidat selesai bicara, sambil menunggu pertanyaan berikutnya.
export async function GET(req) {
  const base = baseUrl(req);
  return json({ fillers: FILLERS.map((f) => ({ ...f, url: `${base}/api/fillers/${f.id}.mp3` })) });
}
