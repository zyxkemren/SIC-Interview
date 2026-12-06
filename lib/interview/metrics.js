const FILLERS = ['eh', 'ehm', 'em', 'emm', 'hmm', 'hm', 'anu', 'apa ya', 'gimana ya', 'kayak', 'gitu', 'sih', 'uh', 'um', 'aa', 'eee'];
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

/**
 * Gabungan header x-ml semua jawaban. Hitungan arah pandang dijumlah, % kontak mata dihitung
 * ulang dari total frame (bukan rata-rata per jawaban, biar jawaban pendek gak terlalu berbobot).
 */
export function mlSummary(list) {
  const ok = list.filter((m) => m && typeof m === 'object');
  if (!ok.length) return null;
  const gaze = { natap: 0, lirik: 0, nunduk: 0, none: 0 };
  let speechMs = 0;
  const models = {};
  for (const m of ok) {
    for (const k of Object.keys(gaze)) gaze[k] += Number(m.gaze?.[k]) || 0;
    speechMs += Number(m.speechMs) || 0;
    for (const [k, v] of Object.entries(m.models || {})) models[k] = models[k] || Boolean(v);
  }
  const face = gaze.natap + gaze.lirik + gaze.nunduk;
  return {
    models,
    gaze,
    eyeContactPct: face ? Math.round((gaze.natap * 100) / face) : null,
    speechSec: Math.round(speechMs / 1000),
  };
}

/** Skor akhir berbobot; komponen yang tidak ada (null) tidak ikut dihitung. */
export function overallScore({ content, eyeContact, composure }) {
  const parts = [
    { v: content, w: 0.6 },
    { v: eyeContact, w: 0.3 },
    { v: composure, w: 0.1 },
  ].filter((p) => typeof p.v === 'number');
  if (!parts.length) return 0;
  const wsum = parts.reduce((s, p) => s + p.w, 0);
  return Math.round(parts.reduce((s, p) => s + p.v * p.w, 0) / wsum);
}
