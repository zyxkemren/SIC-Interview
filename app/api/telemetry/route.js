import { setRaw, pushList } from '@/lib/store';
import { json, checkDevice } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/telemetry, dibaca dashboard dari tele:last & tele:log
export async function POST(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  let d;
  try {
    d = await req.json();
  } catch {
    return json({ error: 'body harus JSON' }, 400);
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return json({ error: 'body harus objek' }, 400);
  const row = JSON.stringify({ ...d, ts: Date.now() });
  await Promise.all([setRaw('tele:last', row, 60 * 60), pushList('tele:log', row, 3000)]);
  return json({ ok: true });
}
