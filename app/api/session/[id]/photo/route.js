import { store, setRaw, getRaw, delRaw } from '@/lib/store';
import { getConfig } from '@/lib/config';
import { json, checkDevice } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/session/:id/photo  (dari ESP32-CAM, butuh x-device-key)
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

// GET /api/session/:id/photo  (dipakai halaman hasil, cukup tahu id sesi)
export async function GET(_req, { params }) {
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) return new Response(null, { status: 400 });
  const b64 = await getRaw(`photo:${id}`);
  if (!b64) return new Response(null, { status: 404 });
  return new Response(Buffer.from(b64, 'base64'), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' },
  });
}

// DELETE /api/session/:id/photo  (tombol "Hapus foto" di halaman hasil)
export async function DELETE(_req, { params }) {
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) return json({ error: 'id salah' }, 400);
  await delRaw(`photo:${id}`);
  return json({ ok: true });
}
