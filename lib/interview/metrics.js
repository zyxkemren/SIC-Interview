import { clamp } from '../util.js';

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

/** Skor cara menyampaikan (0–100) dari semua jawaban. */
export function deliveryScore(list) {
  const answered = list.filter((m) => m.words > 0);
  if (!answered.length) return 0;
  const avg = (k) => answered.reduce((s, m) => s + m[k], 0) / answered.length;

  const wpm = avg('wpm');
  // Tempo ideal bicara bahasa Indonesia saat interview ~110–160 kata/menit
  const pace = wpm < 110 ? 100 - (110 - wpm) * 1.2 : wpm > 160 ? 100 - (wpm - 160) * 1.2 : 100;
  const filler = 100 - avg('fillersPerMin') * 8;
  const pauses = 100 - avg('longPauses') * 10;
  const length = clamp((avg('durationSec') / 30) * 100); // < 30 dtk dianggap kurang elaborasi

  return Math.round(clamp(pace) * 0.35 + clamp(filler) * 0.3 + clamp(pauses) * 0.15 + length * 0.2);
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

/** Skor akhir berbobot; komponen yang tidak ada (null) tidak ikut dihitung. */
export function overallScore({ content, delivery, vision }) {
  const parts = [
    { v: content, w: 0.5 },
    { v: delivery, w: 0.2 },
    { v: vision?.eyeContactPct, w: 0.2 },
    { v: vision?.composureScore, w: 0.1 },
  ].filter((p) => typeof p.v === 'number');
  if (!parts.length) return 0;
  const wsum = parts.reduce((s, p) => s + p.w, 0);
  return Math.round(parts.reduce((s, p) => s + p.v * p.w, 0) / wsum);
}
