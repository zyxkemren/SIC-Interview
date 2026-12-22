import { json, checkDevice } from '@/lib/http';
import { bacaRekaman } from '@/lib/dataset/simpan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/dataset/berkas?path=dataset/filler/A/<id>.wav — unduh satu rekaman (butuh x-device-key)
export async function GET(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  const isi = await bacaRekaman(new URL(req.url).searchParams.get('path') || '');
  if (!isi) return json({ error: 'tidak ditemukan' }, 404);
  return new Response(isi, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } });
}
