import { json, checkDevice } from '@/lib/http';
import { newId } from '@/lib/util';
import { cekKualitas } from '@/lib/dataset/kualitas';
import { simpanRekaman, catatTolak, daftar, tempat } from '@/lib/dataset/simpan';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAKS_BYTE = 4.4 * 1024 * 1024; // batas body request Vercel ±4,5 MB (±137 dtk audio 16 kHz)

// POST /api/dataset — body: WAV PCM 16-bit mono 16 kHz, header x-meta: JSON (encodeURIComponent)
// Server mengecek kualitas sendiri; yang lolos (grade A/B) disimpan, yang ditolak hanya dicatat alasannya.
export async function POST(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  if (!tempat()) return json({ error: 'penyimpanan dataset belum diset (hubungkan Vercel Blob ke project)' }, 503);
  const wav = Buffer.from(await req.arrayBuffer());
  if (!wav.length) return json({ error: 'body kosong' }, 400);
  if (wav.length > MAKS_BYTE) return json({ error: 'file terlalu besar' }, 413);
  let meta = {};
  try {
    meta = JSON.parse(decodeURIComponent(req.headers.get('x-meta') || '%7B%7D'));
  } catch {
    return json({ error: 'x-meta harus JSON' }, 400);
  }
  const kualitas = cekKualitas(wav, { processed: Boolean(meta.processed) });
  const id = `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${newId(6)}`;
  const entri = { id, dibuat: new Date().toISOString(), ...meta, kualitas };
  if (!kualitas.diterima) {
    await catatTolak(entri);
    return json({ ok: true, diterima: false, id, ...kualitas });
  }
  try {
    const simpan = await simpanRekaman(id, wav, entri);
    return json({ ok: true, diterima: true, id, path: simpan.path, ...kualitas });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}

// GET /api/dataset — daftar rekaman yang diterima (+ 200 penolakan terakhir), untuk skrip unduh
export async function GET(req) {
  const denied = checkDevice(req);
  if (denied) return denied;
  const d = await daftar();
  const grade = d.diterima.reduce((a, e) => ({ ...a, [e.kualitas?.grade]: (a[e.kualitas?.grade] || 0) + 1 }), {});
  return json({ tempat: tempat(), jumlah: d.diterima.length, grade, ...d });
}
