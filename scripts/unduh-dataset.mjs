// Unduh semua rekaman dataset filler dari server ke folder lokal.
//
//   DEVICE_KEY=xxx node scripts/unduh-dataset.mjs https://sic-hub.vercel.app [folder-tujuan]
//
// Hasil: <tujuan>/A/<id>.wav, <tujuan>/B/<id>.wav, metadata.csv, metadata.jsonl.
// File yang sudah ada dilewati, jadi aman dijalankan berulang.

import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const tujuan = process.argv[3] || 'dataset-unduh/filler';
const headers = { 'x-device-key': process.env.DEVICE_KEY || '' };

const res = await fetch(`${base}/api/dataset`, { headers });
if (!res.ok) {
  console.error(`gagal mengambil daftar: ${res.status} ${await res.text()}`);
  process.exit(1);
}
const { diterima, grade } = await res.json();
console.log(`${diterima.length} rekaman di server`, grade);

let baru = 0;
for (const e of diterima) {
  const file = path.join(tujuan, e.kualitas.grade, `${e.id}.wav`);
  try {
    await access(file);
    continue;
  } catch {}
  const r = await fetch(`${base}/api/dataset/berkas?path=${encodeURIComponent(e.path)}`, { headers });
  if (!r.ok) {
    console.warn(`lewati ${e.id}: ${r.status}`);
    continue;
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  baru++;
  process.stdout.write(`\r${baru} file baru`);
}

const kolom = ['id', 'grade', 'file', 'dibuat', 'durasiDtk', 'suaraDtk', 'levelDbfs', 'noiseDbfs', 'snrDb', 'atas4kDb', 'dcOffset', 'processed', 'sesi', 'pertanyaan', 'posisi', 'transkrip', 'browser', 'mic'];
const sel = (v) => (v === undefined || v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const baris = diterima.map((e) => [e.id, e.kualitas.grade, `${e.kualitas.grade}/${e.id}.wav`, e.dibuat, ...['durasiDtk', 'suaraDtk', 'levelDbfs', 'noiseDbfs', 'snrDb', 'atas4kDb', 'dcOffset', 'processed'].map((k) => e.kualitas.metrik[k]), e.sessionId, e.pertanyaan, e.posisi, e.transkrip, e.browser, e.mic].map(sel).join(','));
await mkdir(tujuan, { recursive: true });
await writeFile(path.join(tujuan, 'metadata.csv'), `${kolom.join(',')}\n${baris.join('\n')}\n`);
await writeFile(path.join(tujuan, 'metadata.jsonl'), diterima.map((e) => JSON.stringify(e)).join('\n') + '\n');
console.log(`\nselesai: ${baru} file baru, metadata di ${tujuan}/metadata.csv`);
