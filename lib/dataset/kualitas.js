// Cek kualitas rekaman dataset filler (ketentuan "AUDIO DATASET FILLER - kata kaca").
// Input: Buffer file WAV. Output: syarat wajib, metrik, grade A/B/C, dan diterima atau tidak.
// Dipakai di server; tidak mengubah audio sama sekali.

const RATE = 16000;
const FRAME = 320; // 20 ms
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -120);
const r1 = (x) => Math.round(x * 10) / 10;
const k1 = (x) => String(r1(x)).replace('.', ','); // angka untuk pesan, pakai koma

/** Baca header WAV. Hanya menerima chunk fmt + data biasa (RIFF/WAVE). */
export function bacaWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let fmt = null;
  let data = null;
  for (let p = 12; p + 8 <= buf.length; ) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(p + 8), channels: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') data = buf.subarray(p + 8, Math.min(buf.length, p + 8 + size));
    p += 8 + size + (size % 2);
  }
  if (!fmt || !data) return null;
  return { ...fmt, data };
}

// FFT radix-2 sederhana (in-place) untuk cek energi di atas 4 kHz
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(a * k), s = Math.sin(a * k);
        const xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s;
        const xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c;
        re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi;
        re[i + k] += xr; im[i + k] += xi;
      }
    }
  }
}

const GRADE = ['A', 'B', 'C'];
const buruk = (...g) => GRADE[Math.max(...g.map((x) => GRADE.indexOf(x)))];

/**
 * @param {Buffer} buf  isi file WAV
 * @param {{processed?: boolean}} meta
 */
export function cekKualitas(buf, meta = {}) {
  const wajib = [];
  const tolak = (s) => wajib.push(s);
  const w = bacaWav(buf);
  if (!w) return { diterima: false, grade: 'C', alasan: ['bukan file WAV yang valid'], metrik: {} };
  if (w.format !== 1 || w.bits !== 16 || w.channels !== 1 || w.rate !== RATE) {
    return { diterima: false, grade: 'C', alasan: [`format harus WAV PCM 16-bit mono 16000 Hz (dapat: format ${w.format}, ${w.bits}-bit, ${w.channels} kanal, ${w.rate} Hz)`], metrik: {} };
  }

  const n = Math.floor(w.data.length / 2);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = w.data.readInt16LE(i * 2) / 32768;
  const durasi = n / RATE;

  // clipping, DC offset, deretan nol di tengah rekaman
  let clip = 0, sum = 0, nol = 0, nolMaks = 0;
  const awal = x.findIndex((v) => v !== 0);
  let akhir = n - 1;
  while (akhir > 0 && x[akhir] === 0) akhir--;
  for (let i = 0; i < n; i++) {
    const v = x[i];
    if (Math.abs(v) >= 0.99) clip++;
    sum += v;
    if (i > awal && i < akhir && v === 0) { nol++; if (nol > nolMaks) nolMaks = nol; } else nol = 0;
  }
  const rata = sum / Math.max(1, n);
  const dc = Math.abs(rata);
  // untuk analisis saja: buang DC supaya tidak terhitung sebagai energi (file tetap apa adanya)
  for (let i = 0; i < n; i++) x[i] -= rata;
  const clipPct = (clip / Math.max(1, n)) * 100;

  // energi per frame 20 ms
  const nf = Math.floor(n / FRAME);
  const fdb = new Float32Array(nf);
  for (let f = 0; f < nf; f++) {
    let e = 0;
    for (let i = f * FRAME; i < (f + 1) * FRAME; i++) e += x[i] * x[i];
    fdb[f] = db(Math.sqrt(e / FRAME));
  }
  const urut = Array.from(fdb).sort((a, b) => a - b);
  const noise = urut.length ? urut[Math.floor(urut.length * 0.1)] : -120; // p10 frame
  // frame bersuara: jauh di atas noise latar dan tidak sekadar desis
  const ambang = Math.max(noise + 10, -60);
  const suara = [];
  for (let f = 0; f < nf; f++) if (fdb[f] >= ambang) suara.push(f);
  const suaraDetik = (suara.length * FRAME) / RATE;
  let eSuara = 0;
  for (const f of suara) for (let i = f * FRAME; i < (f + 1) * FRAME; i++) eSuara += x[i] * x[i];
  const level = suara.length ? db(Math.sqrt(eSuara / (suara.length * FRAME))) : -120;
  const snr = level - noise;

  // energi di atas 4 kHz pada frame bersuara (FFT 512, maksimal 400 frame)
  let atas = 0, total = 0;
  const N = 512;
  const langkah = Math.max(1, Math.floor(suara.length / 400));
  for (let s = 0; s < suara.length; s += langkah) {
    const mulai = suara[s] * FRAME;
    if (mulai + N > n) continue;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = x[mulai + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      total += p;
      const hz = (k * RATE) / N;
      if (hz >= 4300 && hz <= 7600) atas += p; // sedikit di atas 4 kHz supaya pita transisi filter tidak ikut terhitung
    }
  }
  const atasDb = total > 0 ? 10 * Math.log10(Math.max(atas, 1e-20) / total) : -120; // porsi energi > 4 kHz, dB

  // syarat wajib
  if (durasi < 2 || durasi > 180) tolak(`durasi ${k1(durasi)} dtk (harus 2–180 dtk)`);
  if (suaraDetik < 2 || suaraDetik < durasi * 0.3) tolak(`bagian bersuara ${k1(suaraDetik)} dtk (${Math.round((suaraDetik / Math.max(durasi, 0.001)) * 100)}%), harus ≥ 2 dtk dan ≥ 30%`);
  if (clipPct >= 0.1) tolak(`clipping ${clipPct.toFixed(2).replace('.', ',')}% sampel (harus < 0,1%)`);
  if (nolMaks > RATE * 0.05) tolak(`ada deretan nol ${Math.round((nolMaks / RATE) * 1000)} ms di tengah rekaman`);
  if (snr < 10) tolak(`SNR ${k1(snr)} dB (harus ≥ 10 dB)`);

  // grade per parameter, grade akhir = yang terburuk
  const g = {
    level: level >= -35 && level <= -15 ? 'A' : (level >= -45 && level < -35) || (level > -15 && level <= -10) ? 'B' : 'C',
    noise: noise <= -55 ? 'A' : noise <= -45 ? 'B' : 'C',
    snr: snr >= 20 ? 'A' : snr >= 10 ? 'B' : 'C',
    atas4k: atasDb > -35 ? 'A' : 'C', // "hampir tidak ada" = kurang dari ±0,03% energi
    olahan: meta.processed ? 'B' : 'A',
    dc: dc < 0.01 ? 'A' : dc <= 0.05 ? 'B' : 'C',
  };
  const grade = buruk(...Object.values(g));
  const alasan = [...wajib];
  const label = { level: 'level bicara', noise: 'noise latar', snr: 'SNR', atas4k: 'energi di atas 4 kHz', olahan: 'olahan browser', dc: 'DC offset' };
  for (const [k, v] of Object.entries(g)) if (v === 'C') alasan.push(`${label[k]} masuk grade C`);

  return {
    diterima: wajib.length === 0 && grade !== 'C',
    grade: wajib.length ? 'C' : grade,
    alasan,
    gradePer: g,
    metrik: {
      durasiDtk: r1(durasi), suaraDtk: r1(suaraDetik), suaraPct: Math.round((suaraDetik / Math.max(durasi, 0.001)) * 100),
      levelDbfs: r1(level), noiseDbfs: r1(noise), snrDb: r1(snr), clipPct: Number(clipPct.toFixed(3)),
      nolMaksMs: Math.round((nolMaks / RATE) * 1000), atas4kDb: r1(atasDb), dcOffset: Number(dc.toFixed(4)), processed: Boolean(meta.processed),
    },
  };
}
