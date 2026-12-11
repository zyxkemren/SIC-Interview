// Mesin interview tanpa state di memori: tiap request membaca sesi dari store, memprosesnya, lalu menyimpan lagi.
// Cocok untuk Vercel (setiap request bisa ditangani instance berbeda).
//
// deps: { chat, transcribe, store, config, baseUrl }

import { newId, log } from '../util.js';
import { PHRASES, jobFromTextMessages, jobFromImageMessages, nextQuestionMessages, evaluationMessages } from './prompts.js';
import { speechMetrics, overallScore, visionSummary, mlSummary } from './metrics.js';

const GENERIC_JOB = {
  title: 'Posisi umum (fresh graduate)',
  company: null,
  level: 'fresh graduate',
  requirements: ['komunikasi', 'kerja sama tim', 'problem solving'],
  skills: ['komunikasi', 'adaptasi', 'manajemen waktu'],
  summary: 'Latihan interview kerja umum.',
};

const FALLBACK_QUESTIONS = [
  'Silakan perkenalkan diri kamu dan ceritakan kenapa tertarik dengan posisi ini.',
  'Ceritakan pengalaman saat kamu menghadapi masalah sulit, dan apa yang kamu lakukan.',
  'Apa kelebihan utama kamu yang relevan untuk pekerjaan ini? Berikan contoh nyata.',
  'Ceritakan pengalaman bekerja dalam tim. Apa peran kamu di sana?',
];

const FALLBACK_CLOSING = 'Kenapa kami harus memilih kamu dibanding kandidat lain?';

export class HttpError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}

/** Simpan teks yang akan diucapkan, kembalikan URL MP3-nya (dibuat saat URL diakses). */
const nowMs = (deps) => (deps.now ? deps.now() : Date.now());

function timing(deps, s) {
  const elapsedSec = s.interviewStartedAt ? Math.round((nowMs(deps) - s.interviewStartedAt) / 1000) : 0;
  return { elapsedSec, targetSec: s.targetSec, timeLeftSec: Math.max(0, s.targetSec - elapsedSec) };
}

async function speak(deps, text) {
  const id = newId(10);
  await deps.store.putSpeech(id, text);
  return { text, url: `${deps.baseUrl}/api/tts/${id}.mp3` };
}

// ---------------------------------------------------------------------------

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
    endedEarly: false,
  };
  await deps.store.saveSession(s, cfg.sessionTtlSec);
  log('session', `${s.id} mulai`);
  return { sessionId: s.id, phase: 'job', say: await speak(deps, PHRASES.intro) };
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
 */
export async function handleTurn(deps, id, input) {
  const cfg = deps.config.interview;
  const s = await deps.store.getSession(id);
  if (!s) throw new HttpError(404, 'sesi tidak ditemukan / kedaluwarsa');
  if (s.phase === 'done') return { phase: 'done', result: { url: s.resultUrl, score: s.score } };

  if (input.end) return endFromDevice(deps, s, input.end);

  // ----- Fase 1: menentukan posisi pekerjaan -----
  if (s.phase === 'job') {
    const { job, caption, fallback } = await resolveJob(deps, input);
    s.job = job;
    s.phase = 'answer';
    s.interviewStartedAt = nowMs(deps);
    const q = await nextQuestion(deps, s);
    s.current = q;
    await deps.store.saveSession(s, cfg.sessionTtlSec);

    const intro =
      (fallback ? PHRASES.noJobHeard + ' ' : '') +
      `Kita latihan interview untuk posisi ${job.title}${job.company ? ` di ${job.company}` : ''}. ` +
      `Wawancara ini sekitar ${Math.round(s.targetSec / 60)} menit. Jawab dengan santai, ya. `;
    return {
      phase: 'answer',
      job,
      caption,
      question: { index: 1, final: q.final, text: q.question },
      time: timing(deps, s),
      say: await speak(deps, intro + q.say),
    };
  }

  // ----- Fase 2: menjawab pertanyaan -----
  let stt = { text: '', segments: [] };
  if (input.kind === 'audio' && input.buf?.length) {
    try {
      stt = await deps.transcribe(input.buf, input.mime);
    } catch (err) {
      log('session', `STT gagal: ${err.message}`);
    }
  }
  const hasAnswer = Boolean(stt.text && stt.text.trim());

  // Tidak ada jawaban: ulangi pertanyaan yang sama (tidak dihitung sebagai giliran),
  // dan kalau diam terus, cukupkan sesi di sini.
  if (!hasAnswer) {
    s.misses = (s.misses || 0) + 1;
    if (s.misses < cfg.maxNoAnswer) {
      await deps.store.saveSession(s, cfg.sessionTtlSec);
      return {
        phase: 'answer',
        retry: true,
        caption: '',
        question: { index: s.turns.length + 1, final: Boolean(s.current.final), text: s.current.question },
        time: timing(deps, s),
        say: await speak(deps, PHRASES.reask(s.current.question, s.misses)),
      };
    }
    s.endedEarly = true;
  } else {
    s.misses = 0;
  }

  const answeredFinal = Boolean(s.current.final);
  s.turns.push({
    index: s.turns.length + 1,
    question: s.current.question,
    kind: s.current.kind,
    topic: s.current.topic,
    answer: stt.text,
    metrics: speechMetrics(stt),
    fillerCount: hasAnswer && input.ml?.models?.filler ? Number(input.ml.fillerCount) || 0 : null,
  });
  if (input.vision && hasAnswer) s.vision.push(input.vision);
  if (input.ml && hasAnswer) s.ml.push(input.ml);

  if (!s.endedEarly && !answeredFinal && !input.finish) {
    const q = await nextQuestion(deps, s);
    s.current = q;
    await deps.store.saveSession(s, cfg.sessionTtlSec);
    return {
      phase: 'answer',
      caption: stt.text,
      question: { index: s.turns.length + 1, final: q.final, text: q.question },
      time: timing(deps, s),
      say: await speak(deps, q.say),
    };
  }

  // ----- Selesai: penilaian -----
  const result = await finishSession(deps, s);

  return {
    phase: 'done',
    caption: stt.text,
    result: { url: result.url, score: result.scores.overall },
    endedEarly: s.endedEarly,
    say: await speak(
      deps,
      s.endedEarly
        ? PHRASES.endedEarly
        : `Sesi selesai, terima kasih sudah berlatih! Skor keseluruhan kamu ${result.scores.overall}. Scan kode QR di layar untuk melihat detailnya.`,
    ),
  };
}

// ---------------------------------------------------------------------------

async function finishSession(deps, s) {
  const cfg = deps.config.interview;
  const result = await buildResult(deps, s);
  result.url = `${deps.baseUrl}/r/${result.id}`;
  await deps.store.saveResult(result, cfg.resultTtlSec);
  if (deps.store.indexResult) await deps.store.indexResult(result.id).catch(() => {});
  s.phase = 'done';
  s.resultUrl = result.url;
  s.score = result.scores.overall;
  await deps.store.saveSession(s, cfg.sessionTtlSec);
  log('session', `${s.id} selesai, skor ${s.score}`);
  return result;
}

// sesi ditutup dari alat; kalau udah ada jawaban tetap dinilai
async function endFromDevice(deps, s, reason) {
  s.endedEarly = reason !== 'timeout';
  s.endReason = String(reason).slice(0, 20);
  if (!s.turns.length) {
    s.phase = 'done';
    await deps.store.saveSession(s, deps.config.interview.sessionTtlSec);
    log('session', `${s.id} ditutup alat (${s.endReason}), belum ada jawaban`);
    return { phase: 'done' };
  }
  const result = await finishSession(deps, s);
  return { phase: 'done', result: { url: result.url, score: result.scores.overall } };
}

async function resolveJob(deps, input) {
  try {
    if (input.kind === 'image') {
      const dataUrl = `data:${input.mime || 'image/jpeg'};base64,${input.buf.toString('base64')}`;
      const r = await deps.chat({ messages: jobFromImageMessages(dataUrl), json: true, vision: true, temperature: 0.2 });
      return { job: normalizeJob(r.data), caption: '' };
    }
    if (input.kind !== 'audio' || !input.buf?.length) throw new Error('tidak ada suara');
    const stt = await deps.transcribe(input.buf, input.mime);
    if (!stt.text) throw new Error('transkrip kosong');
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

async function nextQuestion(deps, s) {
  const index = s.turns.length;
  const t = timing(deps, s);
  const cfg = deps.config.interview;
  // Waktu hampir habis (atau batas pengaman tercapai) → pertanyaan ini adalah penutup.
  const final = index > 0 && (t.timeLeftSec <= cfg.closingBufferSec || index + 1 >= cfg.hardMaxQuestions);
  try {
    const r = await deps.chat({
      messages: nextQuestionMessages({ job: s.job, turns: s.turns, index, final, elapsedSec: t.elapsedSec, targetSec: t.targetSec }),
      json: true,
      temperature: 0.8,
    });
    const q = r.data;
    if (!q?.say) throw new Error('format pertanyaan salah');
    const question = String(q.question || q.say).trim();
    return { say: composeSay(q.say, question), question, kind: q.kind || 'new', topic: q.topic || '', final };
  } catch (err) {
    log('session', `pertanyaan fallback: ${err.message}`);
    const text = final ? FALLBACK_CLOSING : FALLBACK_QUESTIONS[index % FALLBACK_QUESTIONS.length];
    return { say: final ? `Pertanyaan terakhir dari aku. ${text}` : text, question: text, kind: 'new', topic: 'umum', final };
  }
}

async function buildResult(deps, s) {
  let ev = null;
  try {
    const r = await deps.chat({ messages: evaluationMessages({ job: s.job, turns: s.turns, endedEarly: s.endedEarly }), json: true, temperature: 0.3, maxTokens: 3000 });
    ev = r.data;
  } catch (err) {
    log('session', `evaluasi gagal: ${err.message}`);
  }

  const vision = visionSummary(s.vision);
  const ml = mlSummary(s.ml || []);
  const content = typeof ev?.contentScore === 'number' ? Math.round(ev.contentScore) : null;
  const etiquette = typeof ev?.etiquetteScore === 'number' ? Math.round(ev.etiquetteScore) : null;
  // skor penyampaian cuma dari model ML
  const eyeContact = ml?.eyeContactPct ?? vision?.eyeContactPct ?? null;
  const filler = ml?.fillerScore ?? null;
  const delivery = eyeContact;

  return {
    id: s.id,
    createdAt: new Date().toISOString(),
    durationSec: Math.round((nowMs(deps) - s.createdAt) / 1000),
    endedEarly: Boolean(s.endedEarly),
    endReason: s.endReason || null,
    job: s.job,
    scores: {
      overall: overallScore({ content, etiquette, eyeContact, filler, composure: vision?.composureScore ?? null }),
      content,
      etiquette,
      delivery,
      eyeContact,
      filler,
      composure: vision?.composureScore ?? null,
    },
    summary: ev?.summary ?? 'Penilaian isi jawaban belum tersedia.',
    etiquetteFeedback: ev?.etiquetteFeedback ?? '',
    strengths: ev?.strengths ?? [],
    improvements: ev?.improvements ?? [],
    turns: s.turns.map((t) => {
      const pq = ev?.perQuestion?.find((p) => Number(p.index) === t.index);
      return { ...t, score: pq?.score ?? null, feedback: pq?.feedback ?? '', tip: pq?.betterAnswerTip ?? '' };
    }),
    vision,
    ml,
  };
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
