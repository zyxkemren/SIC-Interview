import { getConfig } from '@/lib/config';
import { usingRedis } from '@/lib/store';
import { json } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/health — dipanggil ESP saat menyala supaya fungsi "hangat" (menghindari cold start).
// Hanya menampilkan apa yang terkonfigurasi, tidak pernah isi API key.
export async function GET() {
  const c = getConfig();
  return json({
    ok: true,
    llm: c.llm.providers.map((p) => `${p.name}:${p.model}`),
    stt: c.stt.apiKey ? c.stt.model : null,
    tts: c.tts.order.filter((n) => n !== 'fish' || (c.tts.fish.apiKey && c.tts.fish.voiceId)),
    store: usingRedis() ? 'upstash' : 'memory (hanya untuk dev)',
    deviceKey: Boolean(c.deviceKey),
  });
}
