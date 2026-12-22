// Penyimpanan rekaman dataset filler.
// - Di Vercel: Vercel Blob (privat). Butuh env BLOB_READ_WRITE_TOKEN (otomatis ada setelah Blob store dihubungkan ke project).
// - Lokal (npm run dev) tanpa token Blob: folder ./dataset/filler/<grade>/ di repo, plus metadata.jsonl.
// Daftar rekaman disimpan di Redis (atau memori kalau Redis belum diset).

import { mkdir, writeFile, appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pushList, getList } from '@/lib/store';

const KUNCI = 'dataset:filler';
const KUNCI_TOLAK = 'dataset:ditolak';
const FOLDER = path.join(process.cwd(), 'dataset', 'filler');

export function tempat() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return 'blob';
  if (!process.env.VERCEL) return 'lokal';
  return null; // di Vercel tanpa Blob: tidak ada tempat menyimpan file
}

export async function simpanRekaman(id, wav, entri) {
  const t = tempat();
  const nama = `dataset/filler/${entri.kualitas.grade}/${id}.wav`;
  if (t === 'blob') {
    const { put } = await import('@vercel/blob');
    await put(nama, wav, { access: 'private', contentType: 'audio/wav', addRandomSuffix: false });
    await put(nama.replace(/\.wav$/, '.json'), JSON.stringify(entri, null, 2), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
  } else if (t === 'lokal') {
    const dir = path.join(FOLDER, entri.kualitas.grade);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${id}.wav`), wav);
    await appendFile(path.join(FOLDER, 'metadata.jsonl'), `${JSON.stringify({ ...entri, path: nama })}\n`);
  } else {
    throw new Error('penyimpanan dataset belum diset (hubungkan Vercel Blob ke project)');
  }
  const lengkap = { ...entri, path: nama, tempat: t };
  await pushList(KUNCI, JSON.stringify(lengkap), 20000);
  return lengkap;
}

export const catatTolak = (entri) => pushList(KUNCI_TOLAK, JSON.stringify(entri), 2000);

export async function daftar(n = 20000) {
  const parse = (xs) => xs.map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
  return { diterima: parse(await getList(KUNCI, n)), ditolak: parse(await getList(KUNCI_TOLAK, 200)) };
}

/** Isi file WAV untuk diunduh (hanya path di dalam dataset/filler). */
export async function bacaRekaman(nama) {
  if (!/^dataset\/filler\/[ABC]\/[A-Za-z0-9_-]+\.wav$/.test(nama)) return null;
  if (tempat() === 'blob') {
    const { get } = await import('@vercel/blob');
    const r = await get(nama, { access: 'private' });
    return r?.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
  }
  try {
    return await readFile(path.join(process.cwd(), nama));
  } catch {
    return null;
  }
}
