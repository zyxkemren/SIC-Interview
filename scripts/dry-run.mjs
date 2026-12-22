// Tes alur penuh tanpa API asli: npm run dry
import assert from 'node:assert/strict';
import { startSession, handleTurn, similarity } from '../lib/interview/engine.js';
import { cleanTranscript } from '../lib/providers/stt.js';
import { turnContentScore } from '../lib/interview/metrics.js';

let ok = 0;
const check = (name, fn) => {
  fn();
  ok++;
  console.log(`  ✓ ${name}`);
};

function fakeStore() {
  const m = new Map();
  const locks = new Set();
  const clone = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
  return {
    getSession: async (id) => clone(m.get(`s:${id}`)),
    saveSession: async (s) => void m.set(`s:${s.id}`, clone(s)),
    getResult: async (id) => clone(m.get(`r:${id}`)),
    saveResult: async (r) => void m.set(`r:${r.id}`, clone(r)),
    putSpeech: async () => {},
    lock: async (id) => (locks.has(id) ? false : (locks.add(id), true)),
    unlock: async (id) => void locks.delete(id),
    getTurnEval: async (id, i) => clone(m.get(`e:${id}:${i}`)),
    saveTurnEval: async (id, i, ev) => void m.set(`e:${id}:${i}`, clone(ev)),
  };
}

const QUESTIONS = [
  'Ceritakan proyek terbesar yang pernah kamu kerjakan dengan React?',
  'Bagaimana kamu menguji kode sebelum dirilis ke pengguna?',
  'Pernah berbeda pendapat dengan rekan satu tim soal desain? Apa yang kamu lakukan?',
  'Kenapa kamu memilih jalur frontend dibanding backend?',
  'Apa target belajar kamu tahun depan?',
];

function fakeChat(state) {
  let qi = 0;
  return async ({ messages }) => {
    state.calls++;
    const sys = messages[0].content;
    const user = typeof messages[1].content === 'string' ? messages[1].content : '';
    if (sys.includes('mengekstrak profil lowongan')) {
      return { data: { title: 'Frontend Developer', company: 'Kaca Corp', level: 'junior', requirements: ['React', 'testing'], skills: ['kerja tim'], summary: 'x' } };
    }
    if (sys.includes('Nilai SATU jawaban')) {
      state.evals++;
      if (state.badEvalOnce) {
        state.badEvalOnce = false;
        return { data: { relevance: 'lima' } };
      }
      return { data: { relevance: 4, structure: 3, evidence: 3, clarity: 4, etiquette: 4, feedback: 'Cukup jelas.', betterAnswerTip: 'Tambah angka hasil.' } };
    }
    if (sys.includes('Tulis catatan akhir')) {
      state.summaryInput = user;
      return { data: { summary: 'Ringkasan.', strengths: ['a', 'b'], improvements: ['c'], etiquetteFeedback: 'Sopan.' } };
    }
    // pertanyaan / maksud
    state.lastQuestionPrompt = sys;
    const latest = (user.match(/J terbaru: (.*)$/s) || [])[1] || '';
    if (/diulang/.test(latest)) return { data: { intent: 'repeat', say: 'Boleh, aku ulangi ya. Pertanyaan tadi?', question: 'Pertanyaan tadi?' } };
    if (/maksudnya/i.test(latest)) return { data: { intent: 'clarify', say: 'Maksudku, ceritakan satu proyek saja. Proyek apa yang paling berkesan?', question: 'Proyek apa yang paling berkesan?' } };
    if (sys.includes('Pertanyaan terakhir sudah diajukan')) return { data: { intent: 'answer', say: '', question: '' } };
    if (state.dupOnce && qi > 0) {
      state.dupOnce = false;
      return { data: { intent: 'answer', say: QUESTIONS[0], question: QUESTIONS[0], kind: 'new', topic: 'React' } };
    }
    const q = sys.includes('pertanyaan TERAKHIR') ? 'Pertanyaan terakhir dari aku, apa rencanamu lima tahun ke depan?' : QUESTIONS[qi++ % QUESTIONS.length];
    return { data: { intent: 'answer', say: q, question: q, kind: 'new', topic: qi === 1 ? 'React' : 'testing' } };
  };
}

function makeDeps() {
  const state = { calls: 0, evals: 0, now: 0 };
  const deps = {
    chat: fakeChat(state),
    transcribe: async (buf) => {
      const t = buf.toString();
      if (t.startsWith('SILENT')) return { text: '', segments: [] };
      return { text: t, segments: [{ start: 0, end: 10, text: t }] };
    },
    store: fakeStore(),
    config: { interview: { targetMinutes: 5, closingBufferSec: 90, hardMaxQuestions: 30, maxNoAnswer: 3, sessionTtlSec: 1, resultTtlSec: 1 } },
    baseUrl: 'http://test',
    now: () => state.now,
  };
  return { deps, state };
}

const audio = (t) => ({ kind: 'audio', buf: Buffer.from(t), mime: 'audio/wav' });

console.log('STT');
check('gema prompt Whisper dianggap diam', () => {
  assert.equal(cleanTranscript({ text: 'Ehm, jadi, eh, saya... hmm, menurut saya, ya, begitu.', segments: [] }).text, '');
});
check('cuma "ehm" dianggap diam', () => assert.equal(cleanTranscript({ text: 'Ehm... eh.', segments: [] }).text, ''));
check('segmen no-speech dibuang', () => {
  const r = cleanTranscript({
    text: 'Saya lulusan informatika. Terima kasih telah menonton',
    segments: [
      { start: 0, end: 3, text: 'Saya lulusan informatika.', no_speech_prob: 0.1, avg_logprob: -0.3, compression_ratio: 1.2 },
      { start: 3, end: 6, text: 'Terima kasih telah menonton', no_speech_prob: 0.9, avg_logprob: -1.3, compression_ratio: 1.1 },
    ],
  });
  assert.equal(r.text, 'Saya lulusan informatika.');
});
check('"apa?" tetap lolos (biar Wanca bisa mengulang)', () => assert.equal(cleanTranscript({ text: 'Apa?', segments: [] }).text, 'Apa?'));

console.log('Skor');
check('rumus skor isi', () => {
  assert.equal(turnContentScore({ relevance: 5, structure: 5, evidence: 5, clarity: 5 }), 100);
  assert.equal(turnContentScore({ relevance: 4, structure: 3, evidence: 3, clarity: 4 }), 61);
  assert.ok(turnContentScore({ relevance: 1, structure: 5, evidence: 5, clarity: 5 }) <= 20);
});
check('deteksi pertanyaan mirip', () => {
  assert.ok(similarity('Ceritakan proyek terbesar yang pernah kamu kerjakan dengan React?', 'Tadi kamu cerita, proyek terbesar yang kamu kerjakan dengan React itu apa?') >= 0.7);
  assert.ok(similarity('Bagaimana kamu menguji kode?', 'Kenapa memilih frontend?') < 0.3);
});

console.log('Alur sesi');
{
  const { deps, state } = makeDeps();
  const { sessionId: id } = await startSession(deps);

  let r = await handleTurn(deps, id, { kind: 'none' });
  check('fase job diam → ditanya ulang dulu', () => assert.equal(r.phase, 'job') || assert.ok(r.retry));

  r = await handleTurn(deps, id, audio('Saya mau latihan untuk frontend developer'));
  check('posisi terbaca, pertanyaan 1 keluar', () => {
    assert.equal(r.phase, 'answer');
    assert.equal(r.job.title, 'Frontend Developer');
    assert.equal(r.question.index, 1);
  });

  r = await handleTurn(deps, id, audio('Maaf kak, bisa diulang?'));
  let s = await deps.store.getSession(id);
  check('minta diulang → tidak dihitung jawaban', () => {
    assert.ok(r.retry);
    assert.equal(s.turns.length, 0);
    assert.match(r.say.text, /ulangi/);
  });

  r = await handleTurn(deps, id, audio('Maksudnya gimana kak?'));
  check('minta penjelasan → dijelaskan, tetap pertanyaan 1', () => {
    assert.ok(r.retry);
    assert.equal(r.question.index, 1);
  });

  r = await handleTurn(deps, id, audio('Lagi lagi diulang dong'));
  s = await deps.store.getSession(id);
  check('batas klarifikasi 2x → kiriman ke-3 dianggap jawaban', () => {
    assert.ok(!r.retry);
    assert.equal(s.turns.length, 1);
  });

  const ans = audio('Saya membuat dashboard React untuk UMKM, waktu muat turun 40 persen.');
  state.dupOnce = true;
  r = await handleTurn(deps, id, { ...ans, seq: 7 });
  const callsAfter = state.calls;
  const r2 = await handleTurn(deps, id, { ...ans, seq: 7 });
  s = await deps.store.getSession(id);
  check('kiriman ulang dapat balasan sama, tidak diproses dua kali', () => {
    assert.ok(r2.replay);
    assert.equal(r2.say.text, r.say.text);
    assert.equal(s.turns.length, 2);
    assert.equal(state.calls, callsAfter);
  });
  check('pertanyaan duplikat diganti', () => assert.notEqual(r.question.text, QUESTIONS[0]));
  check('topik yang sudah dibahas dikirim ke Wanca', () => assert.match(state.lastQuestionPrompt, /SUDAH dibahas: React/));

  // dua kali diam di tengah, lalu menjawab lagi
  r = await handleTurn(deps, id, audio('SILENT 1'));
  check('diam ke-1 → pertanyaan diulang', () => assert.ok(r.retry));
  r = await handleTurn(deps, id, audio('Saya pakai Jest dan Playwright, cakupan tes 80 persen.'));
  check('menjawab lagi → lanjut', () => assert.ok(!r.retry && r.phase === 'answer'));

  // waktu hampir habis → pertanyaan penutup
  state.now = 4 * 60 * 1000;
  r = await handleTurn(deps, id, audio('Saya pernah berbeda pendapat soal warna tombol, kami uji A/B dan sepakat.'));
  check('sisa waktu ≤ 90 dtk → pertanyaan terakhir', () => assert.ok(r.question.final));

  state.badEvalOnce = true;
  r = await handleTurn(deps, id, audio('Lima tahun lagi saya ingin jadi tech lead yang membimbing junior.'));
  check('jawab pertanyaan terakhir → selesai dengan skor', () => {
    assert.equal(r.phase, 'done');
    assert.equal(typeof r.result.score, 'number');
    assert.match(r.say.text, /Skor kamu kali ini \d+/);
  });

  await deps.pending;
  const res = await deps.store.getResult(id);
  check('skor isi = rata-rata skor per jawaban dari rubrik', () => {
    assert.equal(res.scores.content, 61);
    assert.equal(res.scores.etiquette, 75);
    assert.ok(res.turns.every((t) => t.score === 61 && t.levels));
  });
  check('evaluasi yang bentuknya salah diulang sekali', () => assert.ok(res.turns.at(-1).score === 61));
  check('ringkasan disusulkan, data sensor ikut ke prompt', () => {
    assert.equal(res.summaryPending, false);
    assert.equal(res.summary, 'Ringkasan.');
    assert.match(state.summaryInput, /kecepatan bicara/);
  });
}

{
  const { deps } = makeDeps();
  const { sessionId: id } = await startSession(deps);
  await handleTurn(deps, id, audio('Posisi admin'));
  await handleTurn(deps, id, audio('SILENT a'));
  await handleTurn(deps, id, { kind: 'none' });
  const r = await handleTurn(deps, id, audio('SILENT c'));
  await deps.pending;
  const res = await deps.store.getResult(id);
  check('diam 3x → sesi dicukupkan, skor isi 0', () => {
    assert.equal(r.phase, 'done');
    assert.ok(r.endedEarly);
    assert.equal(res.scores.content, 0);
    assert.equal(res.turns[0].score, 0);
  });
}

{
  const { deps } = makeDeps();
  const { sessionId: id } = await startSession(deps);
  await handleTurn(deps, id, audio('Posisi admin'));
  await handleTurn(deps, id, audio('Saya rapi dan teliti dalam mengelola arsip.'));
  const r = await handleTurn(deps, id, { kind: 'none', finish: true });
  const s = await deps.store.getSession(id);
  check('waktu habis di alat + diam → selesai tanpa giliran kosong', () => {
    assert.equal(r.phase, 'done');
    assert.equal(s.turns.length, 1);
  });
}

{
  const { deps, state } = makeDeps();
  const slow = deps.chat;
  const { sessionId: id } = await startSession(deps);
  await handleTurn(deps, id, audio('Posisi admin'));
  deps.chat = async (o) => (await new Promise((r) => setTimeout(r, 300)), slow(o));
  const a = audio('Saya mengatur jadwal rapat untuk 20 orang setiap minggu.');
  const [r1, r2] = await Promise.all([handleTurn(deps, id, a), handleTurn(deps, id, a)]);
  const s = await deps.store.getSession(id);
  check('kiriman ulang bersamaan menunggu dan dapat balasan sama', () => {
    assert.equal(s.turns.length, 1);
    assert.equal(r1.say.text, r2.say.text);
    assert.ok(r1.replay || r2.replay);
  });
}

console.log(`\n${ok} cek lolos`);
