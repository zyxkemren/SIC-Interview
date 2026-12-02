import { randomBytes } from 'node:crypto';

export function log(tag, ...args) {
  console.log(`[${tag}]`, ...args);
}

export async function fetchWithTimeout(url, opts = {}, ms = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`timeout ${ms}ms: ${url}`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const newId = (n = 8) => randomBytes(n).toString('base64url');

export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
