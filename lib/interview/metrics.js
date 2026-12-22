// "kayak", "gitu", "sih" sengaja tidak dihitung: itu kata biasa dalam bahasa lisan
const FILLERS = ['eh', 'ehm', 'em', 'emm', 'hmm', 'hm', 'mm', 'anu', 'apa ya', 'gimana ya', 'uh', 'um', 'aa', 'eee'];
const fillerRe = new RegExp(`(^|[\\s,.!?])(${FILLERS.map((f) => f.replace(/ /g, '\\s+')).join('|')})(?=[\\s,.!?]|$)`, 'gi');

/** Metrik cara bicara satu jawaban, dari transkrip + timestamp segmen Whisper. */
export function speechMetrics({ text = '', segments = [] }) {
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const sec = segments.length ? Math.max(segments.at(-1).end - segments[0].start, 0.001) : 0.001;
  const fillers = (text.match(fillerRe) || []).length;

  let longPauses = 0;
  for (let i = 1; i < segments.length; i++) if (segments[i].start - segments[i - 1].end >= 2) longPauses++;

  return {
    words,
    durationSec: words ? +sec.toFixed(1) : 0,
    wpm: words ? Math.round((words / sec) * 60) : 0,
    fillers,
    fillersPerMin: words ? +((fillers / sec) * 60).toFixed(1) : 0,
    longPauses,
  };
}

/**
 * Rata-rata data visi per jawaban yang dikirim ESP (dihitung model on-device di ESP32-CAM).
 * Tiap item: { eyeContactPct, composure, faceVisiblePct }
 */
export function visionSummary(list) {
  const ok = list.filter((v) => v && typeof v.eyeContactPct === 'number');
  if (!ok.length) return null;
  const avg = (k) => Math.round(ok.reduce((s, v) => s + (Number(v[k]) || 0), 0) / ok.length);
  return {
    eyeContactPct: avg('eyeContactPct'),
    composureScore: ok.some((v) => typeof v.composure === 'number') ? avg('composure') : null,
    faceVisiblePct: ok.some((v) => typeof v.faceVisiblePct === 'number') ? avg('faceVisiblePct') : null,
  };
}

// gabungan x-ml semua jawaban
export function mlSummary(list) {
  const ok = list.filter((m) => m && typeof m === 'object');
  if (!ok.length) return null;
  const gaze = { natap: 0, lirik: 0, nunduk: 0, none: 0 };
  let speechMs = 0;
  let fillerCount = 0;
  const models = {};
  for (const m of ok) {
    for (const k of Object.keys(gaze)) gaze[k] += Number(m.gaze?.[k]) || 0;
    speechMs += Number(m.speechMs) || 0;
    fillerCount += Number(m.fillerCount) || 0;
    for (const [k, v] of Object.entries(m.models || {})) models[k] = models[k] || Boolean(v);
  }
  const face = gaze.natap + gaze.lirik + gaze.nunduk;
  return {
    models,
    gaze,
    eyeContactPct: face ? Math.round((gaze.natap * 100) / face) : null,
    speechSec: Math.round(speechMs / 1000),
    fillerCount: models.filler ? fillerCount : null,
    fillerScore: models.filler ? fillerScore(fillerCount, speechMs) : null,
  };
}

// sama dengan firmware (FILLER_PENALTY 10), butuh minimal 5 detik bicara
export function fillerScore(count, speechMs) {
  if (!(speechMs >= 5000)) return null;
  const perMin = (count * 60000) / speechMs;
  return Math.min(100, Math.max(0, Math.round(100 - 10 * perMin)));
}

/** Skor akhir = rata-rata semua aspek yang ada nilainya (yang null gak dihitung). */
export function overallScore(aspects) {
  const vals = Object.values(aspects).filter((v) => typeof v === 'number');
  if (!vals.length) return 0;
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
}

// bobot kriteria isi per jawaban (level 1-5 dari evaluator)
export const CONTENT_WEIGHTS = { relevance: 0.3, structure: 0.25, evidence: 0.3, clarity: 0.15 };

const level = (v) => {
  const n = Math.round(Number(v));
  return n >= 1 && n <= 5 ? n : null;
};
const pct = (l) => (l - 1) * 25;

/** Rapikan output evaluator satu jawaban; null kalau bentuknya tidak bisa dipakai. */
export function normalizeTurnEval(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const levels = {};
  for (const k of [...Object.keys(CONTENT_WEIGHTS), 'etiquette']) levels[k] = level(raw[k]);
  if (Object.keys(CONTENT_WEIGHTS).some((k) => levels[k] === null)) return null;
  return {
    levels,
    feedback: String(raw.feedback || '').slice(0, 400),
    tip: String(raw.betterAnswerTip || raw.tip || '').slice(0, 300),
  };
}

/** Skor isi satu jawaban (0-100) dari level rubrik. Kalau tidak relevan sama sekali, maksimal 20. */
export function turnContentScore(levels) {
  let s = 0;
  for (const [k, w] of Object.entries(CONTENT_WEIGHTS)) s += w * pct(levels[k]);
  if (levels.relevance === 1) s = Math.min(s, 20);
  return Math.round(s);
}

/** Skor adab: rata-rata level adab semua jawaban yang ada isinya. */
export function etiquetteScore(evals) {
  const ls = evals.map((e) => e?.levels?.etiquette).filter((v) => typeof v === 'number');
  if (!ls.length) return null;
  return Math.round(ls.reduce((a, b) => a + pct(b), 0) / ls.length);
}

const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** Ringkasan bicara dari transkrip, untuk konteks catatan akhir (bukan untuk skor). */
export function speechSummary(turns) {
  const answered = turns.filter((t) => t.metrics?.words);
  return {
    wpm: avg(answered.map((t) => t.metrics.wpm)),
    longPauses: answered.reduce((a, t) => a + (t.metrics.longPauses || 0), 0),
  };
}
