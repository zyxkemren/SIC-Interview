// Rekaman mentah untuk dataset filler (ketentuan "AUDIO DATASET FILLER - kata kaca").
// Sampel diambil lewat AudioWorklet (Float32, kanal 0), dipotong ±0,5 dtk di sekitar jawaban,
// di-resample ke 16 kHz lewat OfflineAudioContext (ada low-pass bawaan), lalu dibungkus WAV PCM 16-bit.
// Audio tidak dinormalisasi, difilter, atau diubah volumenya.

export const MIC_MENTAH = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };

const PADDING = 0.5; // detik sebelum & sesudah jawaban
const TAHAN = 0.25; // suara harus bertahan selama ini supaya dianggap mulai bicara

const KODE_WORKLET = `
class Ambil extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      for (let i = 0; i < ch.length; i++) {
        this.buf[this.n++] = ch[i];
        if (this.n === this.buf.length) { this.port.postMessage(this.buf); this.buf = new Float32Array(1024); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('kk-ambil', Ambil);
`;

/** Status olahan browser setelah izin mic: true kalau browser tetap memproses suara. */
export function cekOlahan(track) {
  const s = track?.getSettings?.() || {};
  const olahan = ['echoCancellation', 'noiseSuppression', 'autoGainControl'].some((k) => s[k] === true);
  const { echoCancellation, noiseSuppression, autoGainControl, sampleRate, channelCount } = s;
  return { olahan, settings: { echoCancellation, noiseSuppression, autoGainControl, sampleRate, channelCount } };
}

export function namaBrowser() {
  if (typeof navigator === 'undefined') return '';
  const merek = navigator.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).filter((b) => !/Not.?A.?Brand/i.test(b));
  if (merek?.length) return merek.join(', ');
  const ua = navigator.userAgent;
  return /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ua.slice(0, 60);
}

export const browserDisarankan = () => typeof navigator !== 'undefined' && /Chrome\/|Edg\//.test(navigator.userAgent) && !/OPR\//.test(navigator.userAgent);

/**
 * Pasang perekam di AudioContext yang sudah ada. Sampel dikumpulkan sampai selesai() dipanggil.
 * @param {number} ambang RMS (0..1) yang dianggap bicara, sama dengan deteksi giliran
 */
export async function pasangPerekam(ctx, sumber, ambang) {
  const url = URL.createObjectURL(new Blob([KODE_WORKLET], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const node = new AudioWorkletNode(ctx, 'kk-ambil', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
  const senyap = ctx.createGain();
  senyap.gain.value = 0; // node harus tersambung ke tujuan supaya diproses, tapi tidak boleh terdengar
  sumber.connect(node).connect(senyap).connect(ctx.destination);

  const rate = ctx.sampleRate;
  const potongan = [];
  let total = 0;
  let aktif = true;
  let kerasSejak = -1; // indeks sampel awal deretan blok keras
  let mulai = -1; // awal jawaban (sampel)
  let akhir = -1; // akhir blok keras terakhir (sampel)

  node.port.onmessage = (e) => {
    if (!aktif) return;
    const b = e.data;
    potongan.push(b);
    let s = 0;
    for (let i = 0; i < b.length; i++) s += b[i] * b[i];
    const keras = Math.sqrt(s / b.length) > ambang;
    if (keras) {
      if (kerasSejak < 0) kerasSejak = total;
      if (mulai < 0 && total + b.length - kerasSejak >= TAHAN * rate) mulai = kerasSejak;
      if (mulai >= 0) akhir = total + b.length;
    } else {
      kerasSejak = -1;
    }
    total += b.length;
  };

  return {
    rate,
    /** Berhenti merekam. Hasil: sampel jawaban ±0,5 dtk, atau null kalau tidak ada suara. */
    selesai() {
      aktif = false;
      node.port.onmessage = null;
      try { sumber.disconnect(node); } catch {}
      if (mulai < 0) return null;
      const a = Math.max(0, mulai - Math.round(PADDING * rate));
      const z = Math.min(total, akhir + Math.round(PADDING * rate));
      const out = new Float32Array(z - a);
      let pos = 0;
      for (const b of potongan) {
        const lo = Math.max(a, pos), hi = Math.min(z, pos + b.length);
        if (hi > lo) out.set(b.subarray(lo - pos, hi - pos), lo - a);
        pos += b.length;
        if (pos >= z) break;
      }
      return { data: out, rate };
    },
  };
}

/** Resample ke 16 kHz (OfflineAudioContext memakai filter anti-aliasing) lalu bungkus jadi WAV PCM 16-bit mono. */
export async function keWav16k({ data, rate }) {
  let x = data;
  if (rate !== 16000) {
    const panjang = Math.ceil((data.length * 16000) / rate);
    const off = new OfflineAudioContext(1, panjang, 16000);
    const buf = new AudioBuffer({ length: data.length, sampleRate: rate, numberOfChannels: 1 });
    buf.copyToChannel(data, 0);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    x = (await off.startRendering()).getChannelData(0);
  }
  const n = x.length;
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const tulis = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  tulis(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tulis(8, 'WAVE');
  tulis(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tulis(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, x[i])); // hanya membatasi rentang, tidak mengubah volume
    v.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true);
  }
  return { blob: new Blob([v.buffer], { type: 'audio/wav' }), durasi: n / 16000 };
}
