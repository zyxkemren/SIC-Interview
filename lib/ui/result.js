// Data tampilan untuk halaman hasil (/r/[id]): ring skor, teks judul, catatan aspek, format waktu.

const TZ = 'Asia/Jakarta';

// Garis ring "meliuk" ala Material 3 Expressive (viewBox 240x240, pusat 120,120).
// phase menggeser gelombang, dipakai untuk animasi mengalir di komponen Ring.
function wave(r, amp, k, a0, a1, n, phase = 0) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const rr = r + amp * Math.sin(k * a + phase);
    d += `${i ? 'L' : 'M'}${(120 + rr * Math.cos(a)).toFixed(2)} ${(120 + rr * Math.sin(a)).toFixed(2)} `;
  }
  return d.trim();
}

const TOP = -Math.PI / 2;
const GAP = 0.16; // jarak antara ujung progress dan track abu-abu
const clampScore = (s) => Math.max(0, Math.min(100, Number(s) || 0));

export function progressPath(score, phase = 0) {
  const v = clampScore(score);
  if (v <= 0) return '';
  return wave(89, 3, 12, TOP, TOP + (2 * Math.PI * v) / 100, Math.max(24, Math.round(3 * v)), phase);
}

// radius 86 = lekukan terdalam ring berwarna, supaya abu-abunya kelihatan nyambung
export function trackPath(score) {
  const v = clampScore(score);
  const start = v > 0 ? TOP + (2 * Math.PI * v) / 100 + GAP : TOP;
  const end = TOP + 2 * Math.PI - (v > 0 ? GAP : 0);
  return end - start > 0.02 ? wave(86, 0, 0, start, end, 60) : '';
}

export function formatDate(iso) {
  const d = new Date(iso);
  const date = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
  const time = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  return { date, time, both: `${date} · ${time}` };
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  if (s < 60) return `${s} detik`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r && m < 3 ? `${m} menit ${r} detik` : `${Math.round(s / 60)} menit`;
}

const ASPECT_META = [
  { key: 'content', name: 'Isi jawaban', src: 'Dinilai AI' },
  { key: 'etiquette', name: 'Adab menjawab', src: 'Dinilai AI' },
  { key: 'eyeContact', name: 'Kontak mata', src: 'Kamera cermin' },
  { key: 'filler', name: 'Kata pengisi', src: 'Mikrofon cermin' },
];

function band(v, good, mid, low) {
  return v >= 80 ? good : v >= 60 ? mid : low;
}

function aspectNote(key, v, r) {
  if (typeof v !== 'number') {
    if (key === 'filler') return 'Belum cukup data: butuh minimal 5 detik bicara.';
    if (key === 'eyeContact') return 'Kamera belum mengirim data arah pandang.';
    return 'Penilaian belum tersedia.';
  }
  if (key === 'content') return band(v, 'Relevan dan terstruktur', 'Cukup relevan, contohnya bisa lebih jelas', 'Belum menjawab inti pertanyaan');
  if (key === 'etiquette') return band(v, 'Salam, sopan, tidak memotong', 'Cukup sopan, masih bisa lebih rapi', 'Perhatikan salam dan bahasa');
  if (key === 'eyeContact') return `${v}% waktu menatap kamera`;
  if (key === 'filler') {
    const count = r.ml?.fillerCount;
    const sec = r.ml?.speechSec;
    if (typeof count === 'number' && sec > 0) {
      const perMin = (count * 60) / sec;
      return `"eee/emm" ${perMin < 10 ? perMin.toFixed(1).replace('.', ',').replace(',0', '') : Math.round(perMin)}× per menit`;
    }
    return band(v, 'Jarang ada "eee/emm"', 'Kadang ada "eee/emm"', 'Sering ada "eee/emm"');
  }
  return '';
}

export function aspects(r) {
  return ASPECT_META.map((a) => {
    const v = r.scores?.[a.key];
    const val = typeof v === 'number' ? Math.round(v) : null;
    return { ...a, val, note: aspectNote(a.key, val, r) };
  });
}

// Judul singkat di bawah ring
export function headline(r, list) {
  if (r.endedEarly) return 'Awal yang bagus, coba lagi sampai selesai.';
  const s = r.scores?.overall ?? 0;
  const scored = list.filter((a) => a.val !== null);
  const low = scored.length ? scored.reduce((m, a) => (a.val < m.val ? a : m)) : null;
  const opener = s >= 85 ? 'Mantap!' : s >= 70 ? 'Bagus!' : s >= 50 ? 'Lumayan.' : 'Ayo latihan lagi.';
  if (!low || low.val >= 85) return s >= 85 ? 'Mantap! Semua aspek sudah kuat.' : `${opener} Pertahankan.`;
  return `${opener} Tinggal poles ${low.name.toLowerCase()}.`;
}

const END_TEXT = {
  no_answer: 'kamu tidak menjawab beberapa kali',
  left: 'kamu meninggalkan cermin',
  stopped: 'sesi dihentikan',
};

export function endedText(r) {
  const answered = r.turns?.filter((t) => t.answer).length ?? 0;
  const at = r.turns?.length ?? 0;
  const why = END_TEXT[r.endReason] || 'sesi tidak selesai';
  return `Sesi berhenti di pertanyaan ${at} karena ${why}. Skor di bawah hanya dari ${answered} jawaban yang sempat masuk.`;
}

export function scoreTone(v) {
  if (typeof v !== 'number' || v === 0) return 'n';
  return v >= 85 ? 'g' : v >= 75 ? 'b' : 't';
}
