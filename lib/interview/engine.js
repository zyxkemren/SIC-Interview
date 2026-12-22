import { createHash } from 'node:crypto';
import { newId, log } from '../util.js';
import { PHRASES, BANK, jobFromTextMessages, jobFromImageMessages, nextQuestionMessages, turnEvalMessages, summaryMessages } from './prompts.js';
import {
  speechMetrics,
  overallScore,
  visionSummary,
  mlSummary,
  normalizeTurnEval,
  turnContentScore,
  etiquetteScore,
  speechSummary,
} from './metrics.js';

const GENERIC_JOB = {
  title: 'Posisi umum (fresh graduate)',
  company: null,
  level: 'fresh graduate',
  requirements: ['komunikasi', 'kerja sama tim', 'problem solving'],
  skills: ['komunikasi', 'adaptasi', 'manajemen waktu'],
  summary: 'Latihan interview kerja umum.',
};

const FALLBACK_QUESTIONS = [
  'Coba kenalin diri kamu dulu, terus ceritain kenapa tertarik sama posisi ini.',
  'Pernah nggak, kamu ketemu masalah yang lumayan sulit? Terus gimana kamu ngadepinnya?',
  'Menurut kamu, kelebihanmu yang paling kepake buat kerjaan ini apa? Kasih satu contoh ya.',
  'Coba ceritain pengalaman kerja bareng tim. Waktu itu peranmu apa?',
  ...BANK.slice(1),
];

const FALLBACK_CLOSING = 'Kenapa kami harus milih kamu dibanding kandidat lain?';
const MAX_CLARIFY = 2; // berapa kali satu pertanyaan boleh diulang/dijelaskan atas permintaan kandidat
const MAX_SAY_WORDS = 55;

export class HttpError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}

const nowMs = (deps) => (deps.now ? deps.now() : Date.now());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wordCount = (t) => String(t || '').split(/\s+/).filter(Boolean).length;

// jalankan di latar setelah respon terkirim (next/server `after`); tanpa itu (tes) langsung jalan tanpa ditunggu
function background(deps, fn) {
  const run = () => fn().catch((e) => log('session', `latar gagal: ${e.message}`));
  if (deps.after) deps.after(run);
  else deps.pending = Promise.all([deps.pending, run()]);
}

function timing(deps, s) {
  const elapsedSec = s.interviewStartedAt != null ? Math.round((nowMs(deps) - s.interviewStartedAt) / 1000) : 0;
  return { elapsedSec, targetSec: s.targetSec, timeLeftSec: Math.max(0, s.targetSec - elapsedSec) };
}

/** Simpan teks yang akan diucapkan, kembalikan URL MP3-nya (dibuat saat URL diakses). */
async function speak(deps, text) {
  const id = newId(10);
  await deps.store.putSpeech(id, text);
  return { text, url: `${deps.baseUrl}/api/tts/${id}.mp3` };
}

export async function startSession(deps) {
  const cfg = deps.config.interview;
  const s = {
    id: newId(6),
    createdAt: nowMs(deps),
    phase: 'job',
    targetSec: Math.round(cfg.targetMinutes * 60),
    interviewStartedAt: null,
    job: null,
    current: null,
    turns: [],
    vision: [],
    ml: [],
    misses: 0,
    clarify: 0,
    endedEarly: false,
  };
  await deps.store.saveSession(s, cfg.sessionTtlSec);
  log('session', `${s.id} mulai`);
  return { sessionId: s.id, phase: 'job', say: await speak(deps, PHRASES.intro) };
}

// penanda satu kiriman: nomor giliran dari alat (x-turn), atau sidik isi audio/foto.
// body kosong tanpa x-turn tidak bisa dibedakan, jadi tidak dicek.
function requestKey(input) {
  if (input.seq !== undefined && input.seq !== null && input.seq !== '') return `seq:${input.seq}`;
  if (input.buf?.length) return `sha:${createHash('sha1').update(input.buf).digest('hex').slice(0, 16)}`;
  return null;
}

/**
 * Satu giliran. input:
 *   { kind: 'audio', buf, mime }   rekaman suara (jawaban / deskripsi posisi)
 *   { kind: 'image', buf, mime }   foto poster lowongan (hanya di fase 'job')
 *   { kind: 'none' }               tidak ada suara terdeteksi
 *   vision?: { eyeContactPct, composure, faceVisiblePct }  ringkasan dari ESP32-CAM untuk jawaban ini
 *   ml?:     isi header x-ml (hasil model on-device per jawaban)
 *   finish?: true kalau alat bilang waktu sesi sudah habis → jawaban ini yang terakhir
 *   end?:    'no_answer' | 'left' | 'stopped' | 'timeout' → sesi ditutup dari alat, tanpa suara balasan
 *   seq?:    nomor giliran dari alat (header x-turn), untuk mengenali kiriman ulang
 *
 * Kiriman ulang (alat timeout lalu kirim lagi) mendapat balasan yang sama, tidak diproses dua kali.
 */
export async function handleTurn(deps, id, input) {
  const key = requestKey(input);
  const first = await deps.store.getSession(id);
  if (!first) throw new HttpError(404, 'sesi tidak ditemukan / kedaluwarsa');
  if (key && first.lastKey === key && first.lastReply) return { ...first.lastReply, replay: true };

  let locked = deps.store.lock ? await deps.store.lock(id) : true;
  if (!locked) {
    // request yang sama (atau sebelumnya) masih diproses; tunggu hasilnya
    const until = Date.now() + 100000;
    while (!locked && Date.now() < until) {
      await sleep(700);
      const s = await deps.store.getSession(id);
      if (key && s?.lastKey === key && s.lastReply) return { ...s.lastReply, replay: true };
      locked = await deps.store.lock(id);
    }
    if (!locked) throw new HttpError(409, 'giliran sebelumnya masih diproses');
  }

  try {
    const s = await deps.store.getSession(id);
    if (key && s.lastKey === key && s.lastReply) return { ...s.lastReply, replay: true };
    const out = await processTurn(deps, s, input);
    if (key) {
      s.lastKey = key;
      s.lastReply = out;
    }
    await deps.store.saveSession(s, deps.config.interview.sessionTtlSec);
    return out;
  } finally {
    if (deps.store.unlock) await deps.store.unlock(id).catch(() => {});
  }
}

async function processTurn(deps, s, input) {
  const cfg = deps.config.interview;
  if (s.phase === 'done') return { phase: 'done', result: { url: s.resultUrl, score: s.score } };
  if (input.end) return endFromDevice(deps, s, input.end);
  if (s.phase === 'job') return jobTurn(deps, s, input);

  let stt = { text: '', segments: [] };
  if (input.kind === 'audio' && input.buf?.length) {
    try {
      stt = await deps.transcribe(input.buf, input.mime);
    } catch (err) {
      log('session', `STT gagal: ${err.message}`);
    }
  }
  const hasAnswer = Boolean(stt.text && stt.text.trim());

  if (!hasAnswer) {
    if (input.finish) return closeSession(deps, s, '');
    s.misses = (s.misses || 0) + 1;
    if (s.misses < cfg.maxNoAnswer) {
      return {
        phase: 'answer',
        retry: true,
        caption: '',
        question: questionView(s, s.current.question),
        time: timing(deps, s),
        say: await speak(deps, PHRASES.reask(s.current.question, s.misses)),
      };
    }
    s.endedEarly = true;
    pushTurn(s, input, stt, false);
    return closeSession(deps, s, '');
  }
  s.misses = 0;

  const answeredFinal = Boolean(s.current.final);
  const pending = { question: s.current.question, answer: stt.text };
  const canClarify = (s.clarify || 0) < MAX_CLARIFY && !input.finish;

  // pertanyaan terakhir: cek maksud hanya kalau jawabannya pendek (biar penutup tidak lambat)
  let q = null;
  if (!answeredFinal && !input.finish) q = await nextQuestion(deps, s, { pending });
  else if (answeredFinal && canClarify && wordCount(stt.text) <= 12) q = await nextQuestion(deps, s, { pending, afterFinal: true });

  if (q && canClarify && (q.intent === 'repeat' || q.intent === 'clarify') && q.say) {
    s.clarify = (s.clarify || 0) + 1;
    log('session', `${s.id} kandidat minta ${q.intent}`);
    return {
      phase: 'answer',
      retry: true,
      caption: stt.text,
      question: questionView(s, q.question || s.current.question),
      time: timing(deps, s),
      say: await speak(deps, q.say),
    };
  }

  const turn = pushTurn(s, input, stt, true);
  scheduleTurnEval(deps, s, turn);

  if (answeredFinal || input.finish) return closeSession(deps, s, stt.text);

  // maksud sudah jelas "menjawab" tapi model gagal membuat pertanyaan → pakai cadangan
  if (!q || q.intent !== 'answer' || !q.question) q = await nextQuestion(deps, s);
  s.current = q;
  s.clarify = 0;
  return {
    phase: 'answer',
    caption: stt.text,
    question: questionView(s, q.question),
    time: timing(deps, s),
    say: await speak(deps, q.say),
  };
}

const questionView = (s, text) => ({ index: s.turns.length + 1, final: Boolean(s.current?.final), text });

function pushTurn(s, input, stt, hasAnswer) {
  const turn = {
    index: s.turns.length + 1,
    question: s.current.question,
    kind: s.current.kind,
    topic: s.current.topic,
    answer: stt.text,
    metrics: speechMetrics(stt),
    fillerCount: hasAnswer && input.ml?.models?.filler ? Number(input.ml.fillerCount) || 0 : null,
    eyeContactPct: hasAnswer ? turnEyeContact(input) : null,
  };
  s.turns.push(turn);
  if (input.vision && hasAnswer) s.vision.push(input.vision);
  if (input.ml && hasAnswer) s.ml.push(input.ml);
  return turn;
}

async function jobTurn(deps, s, input) {
  const cfg = deps.config.interview;
  const r = await resolveJob(deps, input);
  if (r.silent) {
    s.misses = (s.misses || 0) + 1;
    if (s.misses < cfg.maxNoAnswer) {
      return { phase: 'job', retry: true, caption: '', say: await speak(deps, PHRASES.jobReask) };
    }
  }
  const { job, caption } = r;
  const fallback = r.fallback || r.silent;
  s.misses = 0;
  s.job = job;
  s.phase = 'answer';
  s.interviewStartedAt = nowMs(deps);
  const q = await nextQuestion(deps, s);
  s.current = q;
  s.clarify = 0;

  const intro =
    (fallback ? PHRASES.noJobHeard + ' ' : '') +
    `Siap, kita latihan buat posisi ${job.title}${job.company ? ` di ${job.company}` : ''} ya. ` +
    `Kurang lebih ${Math.round(s.targetSec / 60)} menit, santai aja. `;
  return {
    phase: 'answer',
    job,
    caption,
    question: { index: 1, final: q.final, text: q.question },
    time: timing(deps, s),
    say: await speak(deps, intro + q.say),
  };
}

async function closeSession(deps, s, caption) {
  const result = await finishSession(deps, s);
  return {
    phase: 'done',
    caption,
    result: { url: result.url, score: result.scores.overall },
    endedEarly: s.endedEarly,
    say: await speak(
      deps,
      s.endedEarly
        ? PHRASES.endedEarly
        : `Sesi kita selesai sampai sini. Terima kasih udah latihan bareng aku! Skor kamu kali ini ${result.scores.overall}. Detailnya bisa kamu lihat lewat kode QR di layar.`,
    ),
  };
}

async function endFromDevice(deps, s, reason) {
  s.endedEarly = reason !== 'timeout';
  s.endReason = String(reason).slice(0, 20);
  if (!s.turns.length) {
    s.phase = 'done';
    log('session', `${s.id} ditutup alat (${s.endReason}), belum ada jawaban`);
    return { phase: 'done' };
  }
  const result = await finishSession(deps, s);
  return { phase: 'done', result: { url: result.url, score: result.scores.overall } };
}

async function finishSession(deps, s) {
  const cfg = deps.config.interview;
  const result = await buildResult(deps, s);
  result.url = `${deps.baseUrl}/r/${result.id}`;
  await deps.store.saveResult(result, cfg.resultTtlSec);
  if (deps.store.indexResult) await deps.store.indexResult(result.id).catch(() => {});
  s.phase = 'done';
  s.resultUrl = result.url;
  s.score = result.scores.overall;
  log('session', `${s.id} selesai, skor ${s.score}`);
  background(deps, () => writeSummary(deps, s, result));
  return result;
}

async function resolveJob(deps, input) {
  try {
    if (input.kind === 'image') {
      const dataUrl = `data:${input.mime || 'image/jpeg'};base64,${input.buf.toString('base64')}`;
      const r = await deps.chat({ messages: jobFromImageMessages(dataUrl), json: true, vision: true, temperature: 0.2 });
      return { job: normalizeJob(r.data), caption: '' };
    }
    if (input.kind !== 'audio' || !input.buf?.length) return { silent: true, job: GENERIC_JOB, caption: '' };
    const stt = await deps.transcribe(input.buf, input.mime);
    if (!stt.text) return { silent: true, job: GENERIC_JOB, caption: '' };
    const r = await deps.chat({ messages: jobFromTextMessages(stt.text), json: true, temperature: 0.2 });
    return { job: normalizeJob(r.data), caption: stt.text };
  } catch (err) {
    log('session', `posisi fallback: ${err.message}`);
    return { job: GENERIC_JOB, caption: '', fallback: true };
  }
}

const normText = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Pastikan yang DIUCAPKAN selalu memuat pertanyaannya.
 * LLM kadang hanya mengulang jawaban kandidat di "say" dan menaruh pertanyaan di "question" saja.
 */
export function composeSay(say, question) {
  const s = String(say).trim();
  if (!question || s.includes('?') || normText(s).includes(normText(question))) return s;
  return `${s} ${question}`;
}

const STOP = new Set(['kamu', 'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'apa', 'ini', 'itu', 'dengan', 'bisa', 'tadi', 'ya', 'ceritakan', 'bagaimana', 'saat', 'pernah']);
const keyWords = (t) => new Set(normText(t).split(' ').filter((w) => w.length > 2 && !STOP.has(w)));

/** kemiripan dua pertanyaan (0-1), dipakai untuk mencegah pertanyaan berulang */
export function similarity(a, b) {
  const A = keyWords(a);
  const B = keyWords(b);
  if (!A.size || !B.size) return 0;
  let same = 0;
  for (const w of A) if (B.has(w)) same++;
  return same / Math.min(A.size, B.size);
}

const isDuplicate = (q, asked) => asked.some((p) => similarity(q, p) >= 0.7);

function topics(s) {
  const covered = [...new Set(s.turns.map((t) => t.topic).filter(Boolean))];
  const c = covered.map(normText).join(' | ');
  const all = [...(s.job?.requirements || []), ...(s.job?.skills || [])];
  const remaining = [...new Set(all)].filter((x) => {
    const n = normText(x);
    return n && !c.includes(n) && !covered.some((t) => n.includes(normText(t)));
  });
  return { covered, remaining: remaining.slice(0, 10) };
}

function trimSay(say, question) {
  if (wordCount(say) <= MAX_SAY_WORDS) return say;
  return wordCount(question) <= MAX_SAY_WORDS ? question : say;
}

/**
 * Minta pertanyaan berikutnya dari LLM.
 * Dengan `pending`, model sekalian menentukan maksud jawaban terbaru (answer / repeat / clarify).
 * `afterFinal`: pertanyaan terakhir sudah diajukan, cuma cek maksud.
 */
async function nextQuestion(deps, s, { pending = null, afterFinal = false } = {}) {
  const cfg = deps.config.interview;
  const index = s.turns.length + (pending ? 1 : 0);
  const t = timing(deps, s);
  const final = index > 0 && (t.timeLeftSec <= cfg.closingBufferSec || index + 1 >= cfg.hardMaxQuestions);
  const asked = [...s.turns.map((x) => x.question), ...(pending ? [pending.question] : [])];
  const base = { job: s.job, turns: s.turns, pending, index, final, afterFinal, elapsedSec: t.elapsedSec, targetSec: t.targetSec, ...topics(s) };

  let avoid = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await deps.chat({ messages: nextQuestionMessages({ ...base, avoid }), json: true, temperature: 0.8 });
      const q = r.data || {};
      const intent = ['repeat', 'clarify'].includes(q.intent) ? q.intent : 'answer';
      const question = String(q.question || q.say || '').trim();

      if (intent !== 'answer') {
        if (!q.say) throw new Error('format klarifikasi salah');
        const text = question || pending?.question || '';
        return { intent, say: trimSay(composeSay(q.say, text), text), question: text };
      }
      if (afterFinal) return { intent };
      if (!q.say || !question) throw new Error('format pertanyaan salah');
      if (isDuplicate(question, asked)) {
        log('session', `pertanyaan mirip yang lama, minta ulang: ${question}`);
        avoid = [question];
        continue;
      }
      return { intent, say: trimSay(composeSay(q.say, question), question), question, kind: q.kind === 'followup' ? 'followup' : 'new', topic: String(q.topic || '').slice(0, 60), final };
    } catch (err) {
      log('session', `pertanyaan gagal: ${err.message}`);
      break;
    }
  }
  if (afterFinal) return { intent: 'answer' };
  return { intent: 'answer', ...fallbackQuestion(index, final, asked) };
}

function fallbackQuestion(index, final, asked) {
  if (final) {
    const text = isDuplicate(FALLBACK_CLOSING, asked) ? 'Rencanamu ke depan apa, dan posisi ini ngebantu kamu ke sana gimana?' : FALLBACK_CLOSING;
    return { say: `Terakhir nih, sebelum kita selesai. ${text}`, question: text, kind: 'new', topic: 'penutup', final };
  }
  const pool = index === 0 ? FALLBACK_QUESTIONS : FALLBACK_QUESTIONS.slice(1);
  const text = pool.find((x) => !isDuplicate(x, asked)) || pool[index % pool.length];
  return { say: text, question: text, kind: 'new', topic: 'umum', final };
}

// ===== penilaian =====

/** Nilai satu jawaban; hasil disimpan per giliran supaya akhir sesi tinggal menjumlah. */
async function evaluateTurn(deps, s, turn) {
  if (!turn.answer) return null;
  const cached = deps.store.getTurnEval ? await deps.store.getTurnEval(s.id, turn.index).catch(() => null) : null;
  if (cached) return cached;

  const prev = s.turns.filter((t) => t.index < turn.index);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await deps.chat({ messages: turnEvalMessages({ job: s.job, turn, prev }), json: true, temperature: attempt ? 0.1 : 0.2, maxTokens: 800 });
      const ev = normalizeTurnEval(r.data);
      if (!ev) throw new Error('bentuk penilaian salah');
      ev.score = turnContentScore(ev.levels);
      if (deps.store.saveTurnEval) await deps.store.saveTurnEval(s.id, turn.index, ev).catch(() => {});
      return ev;
    } catch (err) {
      log('session', `penilaian P${turn.index} gagal: ${err.message}`);
    }
  }
  return null;
}

function scheduleTurnEval(deps, s, turn) {
  const snap = { id: s.id, job: s.job, turns: s.turns.slice(0, turn.index) };
  background(deps, () => evaluateTurn(deps, snap, turn));
}

async function buildResult(deps, s) {
  const evals = await Promise.all(s.turns.map((t) => evaluateTurn(deps, s, t)));

  const turns = s.turns.map((t, i) => {
    const ev = evals[i];
    const score = !t.answer ? 0 : ev ? ev.score : null;
    return { ...t, score, levels: ev?.levels ?? null, feedback: ev?.feedback ?? (t.answer ? '' : 'Pertanyaan ini tidak dijawab.'), tip: ev?.tip ?? '' };
  });

  const scored = turns.map((t) => t.score).filter((v) => typeof v === 'number');
  const anyEval = evals.some(Boolean);
  // semua jawaban kosong → 0; ada jawaban tapi penilaiannya gagal semua → null (tidak ikut rata-rata)
  const usable = anyEval || !s.turns.some((t) => t.answer);
  const content = usable && scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
  const etiquette = etiquetteScore(evals);

  const vision = visionSummary(s.vision);
  const ml = mlSummary(s.ml || []);
  const eyeContact = ml?.eyeContactPct ?? vision?.eyeContactPct ?? null;
  const filler = ml?.fillerScore ?? null;
  const composure = vision?.composureScore ?? null;

  return {
    id: s.id,
    createdAt: new Date().toISOString(),
    durationSec: Math.round((nowMs(deps) - s.createdAt) / 1000),
    endedEarly: Boolean(s.endedEarly),
    endReason: s.endReason || null,
    job: s.job,
    scores: {
      overall: overallScore({ content, etiquette, eyeContact, filler, composure }),
      content,
      etiquette,
      delivery: eyeContact,
      eyeContact,
      filler,
      composure,
    },
    summary: '',
    summaryPending: true,
    etiquetteFeedback: '',
    strengths: [],
    improvements: [],
    turns,
    vision,
    ml,
    speech: speechSummary(s.turns),
  };
}

const strList = (v) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 3) : []);

/** Catatan akhir dari Wanca; ditulis setelah skor terkirim ke alat. */
async function writeSummary(deps, s, result) {
  const sc = result.scores;
  const scores = {
    'skor akhir': sc.overall,
    'isi jawaban': sc.content,
    'adab menjawab': sc.etiquette,
    'kontak mata': sc.eyeContact != null ? `${sc.eyeContact}%` : null,
    'kata pengisi (skor)': sc.filler,
  };
  const sensor = {
    'jumlah kata pengisi terdeteksi': result.ml?.fillerCount,
    'kecepatan bicara rata-rata': result.speech?.wpm ? `sekitar ${result.speech.wpm} kata/menit` : null,
    'jeda panjang (2 detik atau lebih)': result.speech?.longPauses || null,
  };

  let ev = null;
  try {
    const r = await deps.chat({ messages: summaryMessages({ job: s.job, turns: result.turns, scores, sensor, endedEarly: result.endedEarly }), json: true, temperature: 0.4, maxTokens: 1200 });
    ev = r.data;
  } catch (err) {
    log('session', `ringkasan gagal: ${err.message}`);
  }

  const latest = (await deps.store.getResult(result.id).catch(() => null)) || result;
  latest.summary = typeof ev?.summary === 'string' ? ev.summary : '';
  latest.strengths = strList(ev?.strengths);
  latest.improvements = strList(ev?.improvements);
  latest.etiquetteFeedback = typeof ev?.etiquetteFeedback === 'string' ? ev.etiquetteFeedback : '';
  latest.summaryPending = false;
  await deps.store.saveResult(latest, deps.config.interview.resultTtlSec);
}

function normalizeJob(j) {
  if (!j || typeof j !== 'object' || !j.title) return GENERIC_JOB;
  return {
    title: String(j.title),
    company: j.company && j.company !== 'null' ? String(j.company) : null,
    level: j.level || 'tidak disebut',
    requirements: Array.isArray(j.requirements) ? j.requirements.slice(0, 8) : [],
    skills: Array.isArray(j.skills) ? j.skills.slice(0, 10) : [],
    summary: j.summary || '',
  };
}

// kontak mata untuk satu jawaban: dari hitungan model gaze (x-ml), kalau tidak ada pakai ringkasan visi
function turnEyeContact(input) {
  const g = input.ml?.gaze;
  if (g) {
    const face = (Number(g.natap) || 0) + (Number(g.lirik) || 0) + (Number(g.nunduk) || 0);
    if (face > 0) return Math.round(((Number(g.natap) || 0) * 100) / face);
  }
  const v = input.vision?.eyeContactPct;
  return typeof v === 'number' ? Math.round(v) : null;
}
