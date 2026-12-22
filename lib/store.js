// Penyimpanan sesi & hasil.
// Di Vercel: Upstash Redis lewat REST (tanpa SDK). Lokal tanpa Upstash: memori (hilang saat server restart).
const URL_ = () => process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const TOKEN = () => process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

export const usingRedis = () => Boolean(URL_() && TOKEN());

async function redis(...args) {
  const res = await fetch(URL_(), {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  const data = await res.json();
  if (data.error) throw new Error(`Redis: ${data.error}`);
  return data.result;
}

// --- fallback memori (untuk `npm run dev` tanpa Upstash) ---
const mem = (globalThis.__sicMem ??= new Map());
function memGet(key) {
  const it = mem.get(key);
  if (!it) return null;
  if (it.exp && Date.now() > it.exp) {
    mem.delete(key);
    return null;
  }
  return it.val;
}

export async function getRaw(key) {
  return usingRedis() ? redis('GET', key) : memGet(key);
}

export async function setRaw(key, val, ttlSec) {
  if (usingRedis()) {
    const args = ['SET', key, val];
    if (ttlSec) args.push('EX', String(ttlSec));
    return redis(...args);
  }
  mem.set(key, { val, exp: ttlSec ? Date.now() + ttlSec * 1000 : 0 });
}

export async function delRaw(key) {
  if (usingRedis()) return redis('DEL', key);
  mem.delete(key);
}

export async function getJSON(key) {
  const v = await getRaw(key);
  return v ? JSON.parse(v) : null;
}

export const setJSON = (key, obj, ttlSec) => setRaw(key, JSON.stringify(obj), ttlSec);

export async function pushList(key, val, max = 1000) {
  if (usingRedis()) {
    await redis('LPUSH', key, val);
    return redis('LTRIM', key, '0', String(max - 1));
  }
  const arr = memGet(key) || [];
  arr.unshift(val);
  mem.set(key, { val: arr.slice(0, max), exp: 0 });
}

export async function getList(key, n = 100) {
  if (usingRedis()) return (await redis('LRANGE', key, '0', String(n - 1))) || [];
  return (memGet(key) || []).slice(0, n);
}

// kunci sederhana: true kalau berhasil dapat kunci
export async function tryLock(key, ttlSec) {
  if (usingRedis()) return (await redis('SET', key, '1', 'NX', 'EX', String(ttlSec))) === 'OK';
  if (memGet(key)) return false;
  mem.set(key, { val: '1', exp: Date.now() + ttlSec * 1000 });
  return true;
}

/** Bentuk yang dipakai engine (bisa diganti versi palsu saat tes). */
export const store = {
  getSession: (id) => getJSON(`sess:${id}`),
  saveSession: (s, ttl) => setJSON(`sess:${s.id}`, s, ttl),
  getResult: (id) => getJSON(`result:${id}`),
  saveResult: (r, ttl) => setJSON(`result:${r.id}`, r, ttl),
  indexResult: (id) => pushList('results:index', id, 500),
  lock: (id, ttl = 90) => tryLock(`lock:${id}`, ttl),
  unlock: (id) => delRaw(`lock:${id}`),
  getTurnEval: (id, index) => getJSON(`eval:${id}:${index}`),
  saveTurnEval: (id, index, ev) => setJSON(`eval:${id}:${index}`, ev, 60 * 60 * 3),
  putSpeech: (id, text) => setRaw(`tts:${id}`, text, 60 * 60),
  getSpeech: (id) => getRaw(`tts:${id}`),
  putAudio: (id, buf) => setRaw(`audio:${id}`, buf.toString('base64'), 60 * 60),
  getAudio: async (id) => {
    const b64 = await getRaw(`audio:${id}`);
    return b64 ? Buffer.from(b64, 'base64') : null;
  },
};
