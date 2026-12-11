// Uji alur interview lengkap TANPA internet: LLM, STT, dan Fish Audio dipalsukan.
// Jalankan: npm run dry
process.env.FISH_API_KEY = 'test-key';
process.env.FISH_VOICE_ID = 'ratih-test-id';
process.env.TTS_ORDER = 'fish';

const { startSession, handleTurn } = await import('../lib/interview/engine.js');
const { store } = await import('../lib/store.js');
const { getConfig } = await import('../lib/config.js');
const { speechResponse, fillerAudio } = await import('../lib/deps.js');
const { composeSay } = await import('../lib/interview/engine.js');
const { nextQuestionMessages, evaluationMessages } = await import('../lib/interview/prompts.js');

// --- Fish Audio palsu: periksa request & balas MP3 dummy ---
let fishCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith('https://api.fish.audio/')) {
    fishCalls++;
    const body = JSON.parse(opts.body);
    if (opts.headers.model !== 's2.1-pro-free') throw new Error('header model salah');
    if (body.reference_id !== 'ratih-test-id' || body.format !== 'mp3') throw new Error('body Fish salah');
    // balas sebagai stream bertahap, seperti Fish asli
    const parts = ['ID3', 'fake-mp3:', body.text];
    return new Response(new ReadableStream({ pull(c) { parts.length ? c.enqueue(new TextEncoder().encode(parts.shift())) : c.close(); } }), { status: 200 });
  }
  return realFetch(url, opts);
};

let q = 0;
let clock = 1_000_000_000_000;
const advance = (sec) => { clock += sec * 1000; };
const answers = ['Ehm, saya Rina, lulusan informatika, tertarik jadi frontend developer.', 'Waktu deadline mepet, saya bagi tugas dan tim selesai tepat waktu.', 'Saya cepat belajar dan terbiasa bekerja dalam tim.', 'Saya termotivasi dan siap belajar banyak.'];
const deps = {
  config: { ...getConfig(), interview: { ...getConfig().interview, targetMinutes: 5, closingBufferSec: 60 } },
  now: () => clock,
  baseUrl: 'https://test.app',
  store,
  async chat({ messages, vision }) {
    const sys = messages[0].content;
    if (sys.includes('poster')) return { data: { title: 'Data Analyst', company: 'PT Poster', skills: ['SQL'] } };
    if (sys.includes('mengekstrak profil')) return { data: { title: 'Frontend Developer', company: 'PT Contoh', skills: ['React'] } };
    if (sys.includes('Sekarang buat pertanyaan')) return { data: { say: `Oke. Pertanyaan ${++q}?`, question: `Pertanyaan ${q}`, kind: 'new', topic: 'x' } };
    if (sys.includes('asesor')) return { data: { perQuestion: [{ index: 1, score: 80, feedback: 'Jelas', betterAnswerTip: 'Tambah angka' }], contentScore: 60, etiquetteScore: 90, etiquetteFeedback: 'Sopan.', strengths: ['jelas'], improvements: ['STAR'], summary: 'Lumayan.' } };
    throw new Error('prompt tak dikenal');
  },
  async transcribe(buf, mime) {
    if (!mime.startsWith('audio/')) throw new Error('mime salah ' + mime);
    const t = buf.toString() === 'JOB' ? 'Saya mau melamar frontend developer di PT Contoh' : answers.shift() ?? '';
    return { text: t, segments: [{ start: 0, end: 4, text: 'a' }, { start: 6.5, end: 10, text: 'b' }] };
  },
};

const assert = (c, m) => {
  console.log(c ? '✓' : '✗', m);
  if (!c) process.exitCode = 1;
};

const s0 = await startSession(deps);
assert(s0.say.url.startsWith('https://test.app/api/tts/') && s0.phase === 'job', 'start → intro + URL audio');

const sid = s0.say.url.split('/').pop().replace('.mp3', '');
const pending = [];
const r1 = await speechResponse(sid, (fn) => pending.push(fn()));
const audio = await r1.text();
await Promise.all(pending);
assert(audio.includes('Wanca') && !r1.headers.get('content-length'), 'audio dialirkan (streaming) dari Fish Audio, suara Wanca');
const r2 = await speechResponse(sid);
assert((await r2.text()) === audio && fishCalls === 1, 'permintaan kedua dari cache (Fish dipanggil sekali)');

const f1 = await fillerAudio('oke');
await fillerAudio('oke');
assert(f1.toString().includes('Oke.') && fishCalls === 2, 'klip "Oke." dibuat sekali lalu dari cache');

const sys = nextQuestionMessages({ job: { title: 'x' }, turns: [], index: 0 })[0].content;
assert(sys.startsWith('Kamu adalah Wanca') && sys.includes('JANGAN membuka dengan'), 'instruksi default terpasang di prompt');

const id = s0.sessionId;
const t1 = await handleTurn(deps, id, { kind: 'audio', buf: Buffer.from('JOB'), mime: 'audio/wav' });
assert(t1.job.title === 'Frontend Developer' && t1.question.index === 1, 'fase job → profil lowongan + pertanyaan 1');

advance(60);
const t2 = await handleTurn(deps, id, { kind: 'audio', buf: Buffer.from('a1'), mime: 'audio/webm', vision: { eyeContactPct: 80, composure: 70 } });
assert(t2.question.index === 2 && t2.caption.startsWith('Ehm') && t2.question.final === false, 'jawaban 1 → pertanyaan 2 (belum penutup)');
assert(t2.time.elapsedSec === 60 && t2.time.targetSec === 300, 'info waktu ikut di respons');

const t3 = await handleTurn(deps, id, { kind: 'none' });
assert(t3.retry === true && t3.question.index === 2 && t3.question.text === t2.question.text, 'diam → pertanyaan yang sama diulang');
assert(t3.say.text.startsWith('Sepertinya belum ada jawaban') && t3.say.text.includes(t2.question.text), 'kalimat ulang memuat pertanyaan');

advance(100);
const t3b = await handleTurn(deps, id, { kind: 'audio', buf: Buffer.from('a2'), mime: 'audio/wav', vision: { eyeContactPct: 60, composure: 50 } });
assert(!t3b.retry && t3b.question.index === 3 && t3b.question.final === false, 'setelah menjawab → lanjut pertanyaan berikut');

advance(120); // sisa waktu 20 dtk ≤ 60 dtk → pertanyaan berikutnya penutup
const t4 = await handleTurn(deps, id, { kind: 'audio', buf: Buffer.from('a3'), mime: 'audio/wav' });
assert(t4.phase === 'answer' && t4.question.index === 4 && t4.question.final === true, 'waktu hampir habis → pertanyaan penutup (final)');
assert(nextQuestionMessages({ job: {}, turns: [], index: 3, final: true })[0].content.includes('pertanyaan TERAKHIR'), 'AI diberi konteks "pertanyaan terakhir"');

const t5 = await handleTurn(deps, id, { kind: 'audio', buf: Buffer.from('a4'), mime: 'audio/wav' });
assert(t5.phase === 'done' && t5.result.url === `https://test.app/r/${id}`, 'jawab pertanyaan penutup → selesai + URL hasil');

const r = await store.getResult(id);
assert(r.turns.length === 4 && !r.endedEarly, `hasil tersimpan (${r.turns.length} pertanyaan, mengikuti waktu)`);
assert(r.turns[0].metrics.longPauses === 1, 'jeda panjang terdeteksi');
console.log('   skor:', JSON.stringify(r.scores));

const again = await handleTurn(deps, id, { kind: 'none' });
assert(again.phase === 'done', 'request setelah selesai → tetap balikin hasil');

// LLM hanya mengulang jawaban tanpa bertanya → pertanyaan tetap diucapkan
assert(composeSay('Tadi kamu menyebut proyek e-commerce.', 'Apa peran kamu di proyek itu?') === 'Tadi kamu menyebut proyek e-commerce. Apa peran kamu di proyek itu?', 'say tanpa pertanyaan → pertanyaan ditambahkan');
assert(composeSay('Tadi kamu menyebut proyek X. Apa perannya?', 'Apa perannya?') === 'Tadi kamu menyebut proyek X. Apa perannya?', 'say yang sudah memuat pertanyaan tidak diubah');

// Diam terus → sesi dicukupkan
const q0 = await startSession(deps);
await handleTurn(deps, q0.sessionId, { kind: 'audio', buf: Buffer.from('JOB'), mime: 'audio/wav' });
const m1 = await handleTurn(deps, q0.sessionId, { kind: 'none' });
const m2 = await handleTurn(deps, q0.sessionId, { kind: 'none' });
assert(m1.retry && m2.retry && m2.say.text.startsWith('Masih belum terdengar'), 'diam 2x → diulang dua kali');
const m3 = await handleTurn(deps, q0.sessionId, { kind: 'none' });
const mr = await store.getResult(q0.sessionId);
assert(m3.phase === 'done' && m3.endedEarly && mr.endedEarly && mr.turns.length === 1, 'diam ke-3 → sesi dicukupkan, ada hasil');
assert(evaluationMessages({ job: {}, turns: [], endedEarly: true })[0].content.includes('dihentikan lebih awal'), 'AI diberi konteks sesi berhenti lebih awal');

// Poster
const p0 = await startSession(deps);
const p1 = await handleTurn(deps, p0.sessionId, { kind: 'image', buf: Buffer.from('jpg'), mime: 'image/jpeg' });
assert(p1.job.title === 'Data Analyst', 'foto poster → profil dari LLM vision');

// Sesi tidak ada
try {
  await handleTurn(deps, 'ngawur', { kind: 'none' });
  assert(false, '404');
} catch (e) {
  assert(e.status === 404, 'sesi tidak dikenal → 404');
}

// Firmware: x-ml, x-finish, x-end
answers.push('Jawaban satu yang cukup jelas.', 'Jawaban dua.', 'Jawaban tiga.');
const mlh = { models: { filler: false, pace: false, gaze: true }, eyeContactPct: 75, gaze: { natap: 30, lirik: 10, nunduk: 0, none: 2 }, speechMs: 20000 };
const d0 = await startSession(deps);
await handleTurn(deps, d0.sessionId, { kind: 'audio', buf: Buffer.from('JOB'), mime: 'audio/wav' });
const d1 = await handleTurn(deps, d0.sessionId, { kind: 'audio', buf: Buffer.from('a1'), mime: 'audio/wav', ml: mlh, finish: true });
const dr = await store.getResult(d0.sessionId);
assert(d1.phase === 'done' && dr.ml.gaze.natap === 30 && dr.scores.eyeContact === 75, 'x-finish → langsung selesai, data x-ml masuk hasil');

const x0 = await startSession(deps);
const x1 = await handleTurn(deps, x0.sessionId, { kind: 'none', end: 'left' });
assert(x1.phase === 'done' && !x1.result, 'x-end sebelum ada jawaban → ditutup tanpa hasil');

const y0 = await startSession(deps);
await handleTurn(deps, y0.sessionId, { kind: 'audio', buf: Buffer.from('JOB'), mime: 'audio/wav' });
await handleTurn(deps, y0.sessionId, { kind: 'audio', buf: Buffer.from('a1'), mime: 'audio/wav', ml: mlh });
const y2 = await handleTurn(deps, y0.sessionId, { kind: 'none', end: 'stopped' });
const yr = await store.getResult(y0.sessionId);
assert(y2.phase === 'done' && yr.endReason === 'stopped' && yr.turns.length === 1, 'x-end setelah menjawab → tetap dinilai');

// skor kata pengisi dari model filler ikut skor akhir
answers.push('Jawaban pertama.', 'Jawaban kedua.');
const mlf = { models: { filler: true, pace: false, gaze: true }, gaze: { natap: 8, lirik: 2, nunduk: 0, none: 0 }, fillerCount: 2, speechMs: 30000 };
const f0 = await startSession(deps);
await handleTurn(deps, f0.sessionId, { kind: 'audio', buf: Buffer.from('JOB'), mime: 'audio/wav' });
await handleTurn(deps, f0.sessionId, { kind: 'audio', buf: Buffer.from('a1'), mime: 'audio/wav', ml: mlf });
await handleTurn(deps, f0.sessionId, { kind: 'audio', buf: Buffer.from('a2'), mime: 'audio/wav', ml: { ...mlf, fillerCount: 1 }, finish: true });
const fr = await store.getResult(f0.sessionId);
console.log('   skor:', JSON.stringify(fr.scores), 'ml:', JSON.stringify(fr.ml));
assert(fr.ml.fillerCount === 3 && fr.scores.filler === 70, 'filler 3x dalam 60 dtk bicara → skor kata pengisi 70');
assert(fr.scores.overall === Math.round((60 + 90 + 80 + 70) / 4), 'skor akhir = rata-rata isi, adab, kontak mata, kata pengisi');
assert(fr.turns[0].fillerCount === 2 && fr.turns[1].fillerCount === 1, 'jumlah filler tersimpan per jawaban');
assert(dr.scores.filler === null && dr.ml.fillerCount === null, 'model filler mati → aspek kata pengisi tidak dihitung');

