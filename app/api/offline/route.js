import { pushList } from '@/lib/store';
import { json, checkDevice } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/offline — ringkasan sesi yang jalan tanpa internet, di-upload alat begitu online lagi.
export async function POST(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  let d;
  try {
    d = await req.json();
  } catch {
    return json({ error: 'body harus JSON' }, 400);
  }
  await pushList('offline:log', JSON.stringify({ ...d, uploadedAt: Date.now() }), 500);
  return json({ ok: true });
}
