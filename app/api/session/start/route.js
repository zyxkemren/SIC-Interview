import { startSession } from '@/lib/interview/engine';
import { realDeps } from '@/lib/deps';
import { json, checkDevice, baseUrl } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/session/start  → { sessionId, phase: "job", say: { text, url } }
export async function POST(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  try {
    return json(await startSession(realDeps(baseUrl(req))));
  } catch (err) {
    console.error(err);
    return json({ error: err.message }, 500);
  }
}
