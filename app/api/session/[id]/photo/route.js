import { store, setRaw } from '@/lib/store';
import { getConfig } from '@/lib/config';
import { json, checkDevice } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/session/:id/photo — foto wajah awal sesi (JPEG dari ESP32-CAM, ±15 KB), buat dokumentasi.
export async function POST(req, { params }) {
  const denied = checkDevice(req);
  if (denied) return denied;
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) return json({ error: 'id salah' }, 400);
  if (!(await store.getSession(id))) return json({ error: 'sesi tidak ditemukan' }, 404);
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > 200 * 1024 || buf[0] !== 0xff || buf[1] !== 0xd8) return json({ error: 'bukan JPEG' }, 400);
  await setRaw(`photo:${id}`, buf.toString('base64'), getConfig().interview.resultTtlSec);
  return json({ ok: true, bytes: buf.length });
}
