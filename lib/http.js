import { getConfig } from './config.js';

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

/** Tolak request yang tidak membawa kunci perangkat yang benar (header x-device-key). */
export function checkDevice(req) {
  const { deviceKey } = getConfig();
  if (!deviceKey) return null; // belum diset → terbuka (hanya untuk development!)
  if (req.headers.get('x-device-key') === deviceKey) return null;
  return json({ error: 'unauthorized' }, 401);
}

/** URL publik aplikasi, untuk link audio & QR. */
export function baseUrl(req) {
  return getConfig().publicBaseUrl || new URL(req.url).origin;
}
