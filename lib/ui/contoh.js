// Data contoh untuk /r/contoh (tombol "Contoh hasil" di halaman utama). Bukan sesi sungguhan dan tidak tersimpan di Redis.
export const CONTOH_ID = 'contoh';

const turns = [
  {
    question: 'Ceritakan tentang dirimu dan kenapa tertarik dengan posisi ini.',
    answer: 'Selamat siang, saya lulusan SMK jurusan RPL. Saya tertarik karena suka membangun aplikasi yang dipakai banyak orang.',
    score: 84, feedback: 'Pembukaan jelas, motivasinya bisa lebih spesifik.', tip: 'Sebutkan satu alasan spesifik kenapa perusahaan ini, bukan hanya bidangnya.',
    eyeContactPct: 78, fillerCount: 2, metrics: { wpm: 118 },
  },
  {
    question: 'Pengalaman apa yang paling relevan dengan posisi ini?',
    answer: 'Waktu magang, saya membuat dashboard stok untuk toko. Waktu pengecekan stok turun dari dua jam jadi sekitar dua puluh menit.',
    score: 90, feedback: 'Contoh proyek kuat dan ada hasil yang terukur.', tip: 'Pertahankan angka hasil seperti ini, lalu tambahkan peranmu di dalam tim.',
    eyeContactPct: 75, fillerCount: 0, metrics: { wpm: 124 },
  },
  {
    question: 'Bagaimana kamu menangani dua tenggat yang bertabrakan?',
    answer: 'Eee... biasanya saya, emm, bikin daftar prioritas dulu, terus saya kabari pihak yang terdampak kalau ada yang harus mundur.',
    score: 81, feedback: 'Langkahnya masuk akal, tapi banyak jeda di awal jawaban.', tip: 'Ambil napas dua detik sebelum menjawab, lalu buka dengan kesimpulan.',
    eyeContactPct: 63, fillerCount: 4, metrics: { wpm: 109 },
  },
].map((t, i) => ({ index: i + 1, ...t }));

export const CONTOH = {
  id: CONTOH_ID,
  createdAt: '2026-12-21T07:30:00.000Z',
  durationSec: 300,
  endedEarly: false,
  endReason: null,
  job: { title: 'Junior Web Developer', company: '' },
  summary: 'Jawabanmu runtut dan didukung contoh nyata. Fokus berikutnya: kontak mata saat berpikir.',
  etiquetteFeedback: '',
  strengths: ['Jawaban runtut dan mudah diikuti', 'Contoh proyek disertai hasil yang terukur', 'Sopan: ada salam pembuka'],
  improvements: ['Tatap kamera lebih lama saat berpikir', 'Ganti "eee" dengan jeda diam sebentar'],
  ml: { fillerCount: 6, speechSec: 180 },
  scores: { overall: 82, content: 85, etiquette: 90, eyeContact: 72, filler: 80 },
  turns,
};
