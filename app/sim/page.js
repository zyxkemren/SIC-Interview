'use client';

// Simulator cermin: alur yang sama dengan ESP32, pakai mic & speaker browser.
// Mode otomatis: setelah Wanca selesai bertanya, mic langsung merekam; begitu kamu diam,
// jawaban langsung dikirim, klip "Oke." diputar, dan pertanyaan berikutnya menyusul.

import { useEffect, useRef, useState } from 'react';
import { Brand } from '../r/[id]/parts';
import { Count, Motion, ScrollFade } from '../r/[id]/ui';
import { useTiltKaca } from '@/lib/ui/tilt';
import { MIC_MENTAH, cekOlahan, namaBrowser, browserDisarankan, pasangPerekam, keWav16k } from './rekam-dataset';
import { SH } from '@/lib/ui/shapes';
import '../r/result.css';
import '../home.css';
import './sim.css';

const SPEECH_LEVEL = 0.02; // ambang RMS (0–1) dianggap bicara; naikkan kalau ruangan bising
const NO_SPEECH_MS = 12000; // tidak bicara sama sekali selama ini → kirim kosong
const MAX_ANSWER_MS = 120000;
const BAR = 33; // jumlah batang gelombang di layar cermin (ganjil, supaya ada batang tengah)

const kurang = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const tinggi = (rms) => Math.min(1, Math.sqrt(rms * 14)); // RMS mic → 0..1 untuk tampilan

const Ikon = ({ children, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

/* ---------- Wanca: maskot yang bereaksi sesuai keadaan cermin ---------- */
function Wanca({ keadaan, level = 0 }) {
  const svg = useRef(null);
  const mata = useRef(null);
  // mata melirik ke arah kursor (kecuali saat berpikir, matanya ke atas)
  useEffect(() => {
    if (kurang()) return;
    let raf = 0;
    let tx = 0, ty = 0, x = 0, y = 0;
    const gerak = (e) => {
      const b = svg.current?.getBoundingClientRect();
      if (!b) return;
      tx = Math.max(-1, Math.min(1, (e.clientX - (b.left + b.width / 2)) / 320)) * 30;
      ty = Math.max(-1, Math.min(1, (e.clientY - (b.top + b.height / 2)) / 280)) * 22;
    };
    const tick = () => {
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      if (mata.current) mata.current.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', gerak);
    raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener('pointermove', gerak); cancelAnimationFrame(raf); };
  }, []);
  return (
    <svg ref={svg} className="sm-wanca" data-k={keadaan} viewBox="0 0 380 380" aria-hidden="true" style={{ '--lv': level.toFixed(3) }}>
      <g className="sm-w-badan">
        <path className="m3big" d={SH.cookie9} />
        <g className="sm-w-muka">
          <g ref={mata}>
            <g className="sm-w-mata">
              <ellipse cx="142" cy="180" rx="17" ry="26" /><ellipse cx="238" cy="180" rx="17" ry="26" />
            </g>
            <path className="sm-w-senyum" d="M120 189 Q142 156 164 189 M216 189 Q238 156 260 189" />
          </g>
          <ellipse className="sm-w-pipi" cx="104" cy="228" rx="19" ry="12" /><ellipse className="sm-w-pipi" cx="276" cy="228" rx="19" ry="12" />
          <ellipse className="sm-w-mulut" cx="190" cy="240" rx="20" ry="16" />
          <path className="sm-w-garis" d="M170 236 Q190 252 210 236" />
        </g>
      </g>
    </svg>
  );
}

/* gelombang suara: batang simetris, puncaknya di tengah, tingginya mengikuti suara mic */
function Gelombang({ tinggi: h }) {
  const t = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  const c = (BAR - 1) / 2;
  return (
    <div className="ly-gelombang sm-gel">
      {Array.from({ length: BAR }, (_, i) => {
        const d = (i - c) / (BAR * 0.2);
        const amplop = Math.exp(-d * d); // lonceng: tinggi di tengah, rendah di pinggir
        const getar = 0.72 + 0.28 * Math.sin(i * 1.9 + t * 9) * Math.sin(i * 0.7 - t * 5); // sedikit hidup, tetap simetris kasarnya
        return <i key={i} style={{ height: `${(1.46 + h * amplop * getar * 24).toFixed(2)}cqw` }} />;
      })}
    </div>
  );
}

/* QR hasil yang benar-benar bisa di-scan, dengan gaya layar alat: titik putih bulat dan penanda sudut rounded */
const DI_PENANDA = (n, x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
function QR({ url }) {
  const [q, setQ] = useState(null);
  useEffect(() => {
    let batal = false;
    import('qrcode-generator').then(({ default: qrcode }) => {
      if (batal) return;
      const abs = new URL(url, window.location.origin).href; // url relatif kalau PUBLIC_BASE_URL kosong
      const g = qrcode(0, 'M');
      g.addData(abs);
      g.make();
      const n = g.getModuleCount();
      let d = '';
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          if (!g.isDark(y, x) || DI_PENANDA(n, x, y)) continue;
          d += `M${x + 0.08} ${y + 0.5}a.42 .42 0 1 0 .84 0a.42 .42 0 1 0 -.84 0`;
        }
      }
      setQ({ n, d, abs });
    });
    return () => { batal = true; };
  }, [url]);
  if (!q) return <span className="sm-qrkode" />;
  const { n } = q;
  return (
    <a className="sm-qrkode" href={q.abs} target="_blank" rel="noreferrer" aria-label="Buka hasil sesi">
      <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`}>
        <path d={q.d} />
        {[[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.9" fill="none" stroke="currentColor" strokeWidth="1" />
            <rect x={x + 2} y={y + 2} width="3" height="3" rx="0.9" />
          </g>
        ))}
      </svg>
    </a>
  );
}

/* ---------- layar kaca: sama dengan tampilan di alat (kelas ly-* dari halaman utama) ---------- */
function Layar({ keadaan, say, question, gelombang, detik, result, lirik }) {
  // sesi selesai: skor dulu, lalu QR untuk membuka hasil (seperti di alat)
  const [qr, setQr] = useState(false);
  useEffect(() => {
    setQr(false);
    if (keadaan !== 'selesai' || !result) return;
    const t = setTimeout(() => setQr(true), 5000);
    return () => clearTimeout(t);
  }, [keadaan, result]);
  const no = question?.index;
  const layar = keadaan === 'dengar' || keadaan === 'proses' ? 'dengar' : keadaan === 'selesai' && result ? (qr ? 'qr' : 'skor') : 'tanya';
  return (
    <div className="ly" key={layar === 'tanya' ? `t${say}` : layar}>
      {layar === 'tanya' && (
        <div className="ly-tanya">
          <div className="ly-atas">
            {no ? Array.from({ length: Math.min(no, 6) }, (_, i) => <i key={i} className={i === Math.min(no, 6) - 1 ? 'kini' : ''} />) : <i />}
            {no ? <b>{question.final ? 'Akhir' : no}</b> : null}
          </div>
          <p className={say.length > 120 ? 'panjang' : ''}>{say.split(' ').map((k, i) => <span key={i} style={{ '--i': Math.min(i, 40) }}>{k} </span>)}</p>
        </div>
      )}
      {layar === 'dengar' && (
        <div className="ly-dengar" data-proses={keadaan === 'proses' || undefined}>
          <b>{keadaan === 'proses' ? 'Memproses…' : `${Math.floor(detik / 60)}:${String(detik % 60).padStart(2, '0')}`}</b>
          <Gelombang tinggi={keadaan === 'proses' ? 0 : gelombang} />
          {lirik && keadaan === 'dengar' && (
            <span className="ly-pil">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
              Coba lihat ke kamera
            </span>
          )}
        </div>
      )}
      {layar === 'skor' && (
        <div className="ly-skor sm-skor"><div><span>Skor akhir</span><Count to={result.score} className="ly-angka" /></div></div>
      )}
      {layar === 'qr' && (
        <div className="ly-qr sm-qr">
          <QR url={result.url} />
          <div><b>Sesi selesai</b><span>Scan untuk lihat hasilmu</span></div>
        </div>
      )}
    </div>
  );
}

/* kalimat muncul kata demi kata, dari buram ke jelas */
function Kalimat({ teks }) {
  return (
    <p className="sm-kalimat" key={teks}>
      {teks.split(' ').map((k, i) => <span key={i} style={{ '--i': Math.min(i, 40) }}>{k} </span>)}
    </p>
  );
}

function Saklar({ label, checked, onChange, ket }) {
  return (
    <label className="sm-saklar">
      <span><b>{label}</b>{ket && <small>{ket}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}

function Geser({ label, nilai, min, max, step = 1, value, onChange, disabled }) {
  return (
    <label className="sm-geser" data-off={disabled || undefined}>
      <span><b>{label}</b><output>{nilai}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(+e.target.value)}
        style={{ '--p': `${((value - min) / (max - min)) * 100}%` }} />
    </label>
  );
}

const TAHAP = [['job', 'Sebut posisi'], ['answer', 'Wawancara'], ['done', 'Selesai']];

export default function Sim() {
  const [key, setKey] = useState('');
  const [sessionId, setSessionId] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [say, setSay] = useState('Tekan "Mulai sesi" untuk memulai.');
  const [question, setQuestion] = useState(null);
  const [caption, setCaption] = useState('');
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('siap');
  const [level, setLevel] = useState(0);
  const [auto, setAuto] = useState(true);
  const [silenceMs, setSilenceMs] = useState(1500);
  const [vision, setVision] = useState({ on: false, eye: 75, composure: 70 });
  const [logs, setLogs] = useState([]);
  const [gelombang, setGelombang] = useState(0); // tinggi suara yang dihaluskan, 0..1
  const [detik, setDetik] = useState(0);
  const [dataset, setDataset] = useState({ on: true, olahan: null, hasil: [] });
  const questionRef = useRef(null);
  const posisiRef = useRef('');
  questionRef.current = question;

  const sessionRef = useRef(null);
  const phaseRef = useRef('idle');
  const recRef = useRef(null);
  const fillersRef = useRef([]);
  const settingsRef = useRef({});
  const logId = useRef(0);
  const kacaRef = useRef(null);
  useTiltKaca(kacaRef);
  settingsRef.current = { auto, silenceMs, vision, key, dataset: dataset.on };

  const log = (s) => {
    logId.current += 1;
    const id = logId.current;
    setLogs((l) => [{ id, t: new Date().toLocaleTimeString('id-ID', { hour12: false }).replace(/\./g, ':'), s }, ...l].slice(0, 80));
  };

  useEffect(() => {
    try {
      setKey(localStorage.getItem('deviceKey') || '');
      setDataset((s) => ({ ...s, on: localStorage.getItem('datasetOn') !== '0', browserLain: !browserDisarankan() }));
    } catch {}
    // Muat klip tanggapan sekali di awal (ESP: unduh ke LittleFS saat menyala)
    fetch('/api/fillers')
      .then((r) => r.json())
      .then((d) => {
        fillersRef.current = d.fillers.map((f) => {
          const a = new Audio(f.url);
          a.preload = 'auto';
          return a;
        });
        log(`${d.fillers.length} klip tanggapan dimuat`);
      })
      .catch(() => log('gagal memuat klip tanggapan'));
  }, []);

  async function call(path, opts = {}) {
    const t0 = performance.now();
    const res = await fetch(path, { method: 'POST', ...opts, headers: { 'x-device-key': settingsRef.current.key, ...(opts.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    log(`${path.replace(/^\/api/, '')} → ${res.status} (${Math.round(performance.now() - t0)} ms)`);
    if (!res.ok) throw new Error(data.error || res.status);
    return data;
  }

  function handle(d, tEnd) {
    if (phaseRef.current === 'job' && d.phase === 'answer' && d.caption) posisiRef.current = d.caption;
    phaseRef.current = d.phase;
    setPhase(d.phase);
    if (d.caption !== undefined) setCaption(d.caption);
    if (d.question) setQuestion(d.question);
    if (d.result) setResult(d.result);
    if (!d.say) return;
    setSay(d.say.text);
    setStatus('Wanca berbicara');
    const a = new Audio(d.say.url);
    a.onplaying = () => tEnd && log(`jeda dari selesai bicara → suara pertanyaan: ${((performance.now() - tEnd) / 1000).toFixed(1)} dtk`);
    a.onended = () => {
      if (phaseRef.current === 'done') return setStatus('selesai');
      if (settingsRef.current.auto) listen();
      else setStatus('tekan tombol mic untuk menjawab');
    };
    a.onerror = () => log('audio gagal diputar');
    a.play().catch((e) => log(`audio: ${e.message}`));
  }

  async function start() {
    try {
      localStorage.setItem('deviceKey', key);
    } catch {}
    setResult(null);
    setQuestion(null);
    posisiRef.current = '';
    setCaption('');
    try {
      const d = await call('/api/session/start');
      sessionRef.current = d.sessionId;
      setSessionId(d.sessionId);
      handle(d);
    } catch (err) {
      setSay(`Error: ${err.message}`);
      setStatus('error');
    }
  }

  async function send(body, contentType, tEnd) {
    setStatus('memproses…');
    const headers = {};
    if (contentType) headers['Content-Type'] = contentType;
    const v = settingsRef.current.vision;
    if (v.on && phaseRef.current === 'answer') {
      headers['x-vision'] = JSON.stringify({ eyeContactPct: v.eye, composure: v.composure, faceVisiblePct: 100 });
    }
    try {
      const d = await call(`/api/session/${sessionRef.current}/turn`, { body, headers });
      handle(d, tEnd);
      return d;
    } catch (err) {
      setSay(`Error: ${err.message}`);
      setStatus('error');
      return null;
    }
  }

  /** Kirim rekaman satu jawaban ke dataset. Tidak menghambat wawancara; hasil cek kualitas masuk ke kartu Dataset. */
  async function unggahDataset(wavP, meta, jawabanP) {
    try {
      const [{ blob, durasi }, d] = await Promise.all([wavP, jawabanP]);
      const lengkap = { ...meta, durasiDtk: Math.round(durasi * 10) / 10, transkrip: d?.caption || '' };
      const res = await fetch('/api/dataset', {
        method: 'POST',
        body: blob,
        headers: { 'Content-Type': 'audio/wav', 'x-device-key': settingsRef.current.key, 'x-meta': encodeURIComponent(JSON.stringify(lengkap)) },
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(r.error || res.status);
      log(`dataset → ${r.diterima ? `disimpan, grade ${r.grade}` : `ditolak: ${r.alasan[0]}`}`);
      setDataset((s) => ({ ...s, hasil: [{ id: r.id, ...r, pertanyaan: meta.pertanyaan }, ...s.hasil].slice(0, 30) }));
    } catch (err) {
      log(`dataset gagal: ${err.message}`);
      setDataset((s) => ({ ...s, hasil: [{ id: `x${Date.now()}`, gagal: err.message, pertanyaan: meta.pertanyaan }, ...s.hasil].slice(0, 30) }));
    }
  }

  function playFiller() {
    const list = fillersRef.current;
    if (!list.length) return;
    const a = list[Math.floor(Math.random() * list.length)];
    a.currentTime = 0;
    a.play().catch(() => {});
  }

  /** Rekam + deteksi selesai bicara (meniru yang nanti dilakukan ESP32-S3). */
  async function listen() {
    if (recRef.current) return;
    let stream;
    try {
      // mode dataset: mic mentah tanpa olahan browser (dipakai juga untuk jawaban ke server)
      const rekamDataset = settingsRef.current.dataset;
      stream = await navigator.mediaDevices.getUserMedia({ audio: rekamDataset ? MIC_MENTAH : { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      log(`mic tidak bisa dipakai: ${err.message}`);
      setStatus('error');
      return;
    }
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const sumber = ctx.createMediaStreamSource(stream);
    sumber.connect(analyser);
    const data = new Float32Array(analyser.fftSize);

    // rekaman mentah untuk dataset (hanya saat giliran user bicara, berhenti begitu jawaban selesai)
    let perekam = null;
    let metaDataset = null;
    if (settingsRef.current.dataset) {
      const track = stream.getAudioTracks()[0];
      const { olahan, settings } = cekOlahan(track);
      setDataset((s) => ({ ...s, olahan }));
      if (olahan) log('browser tetap mengolah suara → rekaman ditandai processed');
      try {
        perekam = await pasangPerekam(ctx, sumber, SPEECH_LEVEL);
        metaDataset = {
          sessionId: sessionRef.current, fase: phaseRef.current,
          pertanyaan: phaseRef.current === 'job' ? 'posisi' : questionRef.current?.final ? 'penutup' : questionRef.current?.index,
          posisi: posisiRef.current, processed: olahan, settings, sampleRateAsal: ctx.sampleRate,
          browser: namaBrowser(), mic: track.label, paddingDtk: 0.5,
        };
      } catch (err) {
        log(`perekam dataset gagal dipasang: ${err.message}`);
      }
    }

    const rec = new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);

    let heard = false;
    let loudSince = 0;
    let quietSince = performance.now();
    const t0 = performance.now();
    let finished = false;
    let n = 0;

    const reset = () => {
      setLevel(0);
      setGelombang(0);
    };

    const finish = (reason) => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      const tEnd = performance.now();
      const potongan = perekam?.selesai(); // ambil sebelum klip "Oke." diputar
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
        recRef.current = null;
        reset();
        if (!heard) {
          log('tidak ada suara → kirim kosong');
          send(new Blob([]), 'audio/wav', tEnd);
          return;
        }
        const blob = new Blob(chunks, { type: rec.mimeType });
        log(`selesai (${reason}), ${(blob.size / 1024).toFixed(0)} KB`);
        const jawaban = send(blob, rec.mimeType, tEnd);
        if (potongan && metaDataset) unggahDataset(keWav16k(potongan), metaDataset, jawaban);
      };
      if (heard) playFiller(); // langsung ada tanggapan, tanpa jeda hening
      rec.stop();
    };

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const x of data) sum += x * x;
      const rms = Math.sqrt(sum / data.length);
      setLevel(rms);
      // gelombang di layar: naik cepat saat bicara, turun pelan saat diam
      n += 1;
      setGelombang((g) => { const h = tinggi(rms); return h > g ? g + (h - g) * 0.6 : g * 0.86; });
      const now = performance.now();
      setDetik(Math.floor((now - t0) / 1000));
      if (rms > SPEECH_LEVEL) {
        loudSince ||= now;
        quietSince = 0;
        if (!heard && now - loudSince > 250) heard = true;
      } else {
        loudSince = 0;
        quietSince ||= now;
        if (heard && now - quietSince >= settingsRef.current.silenceMs) finish('diam');
      }
      if (!heard && now - t0 > NO_SPEECH_MS) finish('tidak bicara');
      if (now - t0 > MAX_ANSWER_MS) finish('maks 2 menit');
    }, 50);

    rec.start();
    recRef.current = {
      stop: () => finish('tombol'),
      // dipakai saat kirim poster: hentikan rekaman tanpa mengirim audio
      cancel: () => {
        finished = true;
        clearInterval(timer);
        perekam?.selesai();
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          ctx.close();
          recRef.current = null;
          reset();
        };
        rec.stop();
      },
    };
    setDetik(0);
    setStatus('mendengarkan…');
  }

  async function sendPoster(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    recRef.current?.cancel?.();
    const img = await createImageBitmap(f);
    const k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    send(blob, 'image/jpeg', performance.now());
  }

  const inSession = sessionId && phase !== 'done' && phase !== 'idle';
  const listening = status === 'mendengarkan…';
  const processing = status === 'memproses…';
  const keadaan = status === 'error' ? 'error'
    : listening ? 'dengar'
      : processing ? 'proses'
        : status === 'Wanca berbicara' ? 'bicara'
          : phase === 'done' ? 'selesai' : 'siap';
  const lv = tinggi(level);
  const tahapKe = TAHAP.findIndex(([p]) => p === phase);

  return (
    <div className="kk hm sm kk-result" data-k={keadaan}>
      <div className="kk-bg" aria-hidden="true" />
      <header className="kk-header hm-header frost" style={{ '--i': 0 }}>
        <Brand />
        <span className="sm-pil"><span className="sm-pil-titik" />Simulator cermin</span>
      </header>

      <main className="kk-cols sm-cols">
        {/* kiri: diam, tidak ikut di-scroll */}
        <section className="kk-left sm-kiri" aria-label="Layar cermin dan percakapan">
          <div className="hm-layar sm-kaca kc-tilt o1 frost" ref={kacaRef} style={{ '--i': 1 }} role="status" aria-live="polite">
            <span className="kc-warna" /><span className="kc-sorot" /><span className="kc-kilau sm-kilau" />
            <span className="kc-glow" /><span className="kc-butir" /><span className="kc-tepi" />
            <div className="kc-isi">
              <Layar keadaan={keadaan} say={say} question={question} gelombang={gelombang} detik={detik} result={result} lirik={vision.on && vision.eye < 60} />
            </div>
          </div>

          <div className="sm-obrolan o4 kk-card frost" style={{ '--i': 2 }}>
            <ol className="sm-tahap" aria-label="Tahap sesi">
              {TAHAP.map(([p, nama], i) => (
                <li key={p} data-aktif={i === tahapKe || undefined} data-lewat={(tahapKe > i) || undefined}><i />{nama}</li>
              ))}
            </ol>
            <div className="sm-pesan-isi">
              <div className="sm-pesan wanca">
                <span className="sm-avatar"><Wanca keadaan={keadaan === 'dengar' ? 'siap' : keadaan} /></span>
                <div>
                  <small>Wanca{question && phase !== 'done' ? ` · ${question.final ? 'pertanyaan penutup' : `pertanyaan ${question.index}`}` : ''}</small>
                  <Kalimat teks={say} />
                </div>
              </div>
              {(caption || listening) && (
                <div className="sm-pesan kamu">
                  <div>
                    <small>Kamu</small>
                    {caption ? <Kalimat teks={`“${caption}”`} /> : <p className="sm-kalimat sm-titik"><i /><i /><i /></p>}
                  </div>
                </div>
              )}
            </div>
            {result && (
              <div className="sm-hasil">
                <div><small>Skor akhir</small><Count to={result.score} className="sm-hasil-angka" /></div>
                <a href={result.url} target="_blank" rel="noreferrer" className="kk-btn primary" data-ripple>
                  Lihat hasil
                  <Ikon size={18}><path d="M7 17 17 7M8 7h9v9" /></Ikon>
                </a>
              </div>
            )}
          </div>
        </section>

        {/* kanan: kontrol, yang di-scroll hanya bagian ini */}
        <ScrollFade>
          <div className="sm-kartu o2 kk-card frost" style={{ '--i': 2 }}>
            <h2><svg viewBox="0 0 380 380" className="sm-bentuk a0" aria-hidden="true"><path className="m3" d={SH.cookie9} /></svg>Sesi</h2>
            <label className="sm-isian">
              <span>Kunci perangkat (DEVICE_KEY)</span>
              <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Kosongkan kalau belum diset" autoComplete="off" />
            </label>
            <button type="button" className="kk-btn primary sm-mulai" onClick={start} disabled={listening || processing} data-ripple>
              <Ikon><path d="M7 5v14l11-7Z" fill="currentColor" /></Ikon>
              {inSession ? 'Ulang dari awal' : 'Mulai sesi'}
            </button>
          </div>

          <div className="sm-kartu o3 kk-card frost" style={{ '--i': 3 }}>
            <h2><svg viewBox="0 0 380 380" className="sm-bentuk a1" aria-hidden="true"><path className="m3" d={SH.clover4} style={{ animationDelay: '-3s' }} /></svg>Menjawab</h2>
            <div className="sm-mic-baris">
              <button type="button" className="sm-mic" data-on={listening || undefined} style={{ '--lv': lv.toFixed(3) }}
                onClick={() => (listening ? recRef.current?.stop() : listen())} disabled={!listening && (!inSession || processing)}
                aria-label={listening ? 'Selesai menjawab sekarang' : 'Mulai bicara'}>
                <span className="sm-mic-halo" /><span className="sm-mic-halo dua" />
                {listening
                  ? <Ikon size={28}><rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" /></Ikon>
                  : <Ikon size={28}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Ikon>}
              </button>
              <div>
                <b>{listening ? 'Mendengarkan…' : processing ? 'Mengirim jawaban…' : status === 'Wanca berbicara' ? 'Wanca sedang bicara' : inSession ? 'Siap mendengar' : 'Mulai sesi dulu'}</b>
                <small>{listening ? 'Tekan untuk selesai sekarang' : auto ? 'Mic menyala sendiri setelah Wanca bertanya' : 'Tekan untuk mulai menjawab'}</small>
              </div>
            </div>
            <Saklar label="Otomatis" ket="Tanpa tombol, seperti di alat" checked={auto} onChange={setAuto} />
            <Geser label="Dianggap selesai setelah diam" nilai={`${(silenceMs / 1000).toFixed(1).replace('.', ',')} dtk`} min={800} max={3000} step={100} value={silenceMs} onChange={setSilenceMs} />
            <label className="kk-btn sm-poster" data-off={phase !== 'job' || undefined}>
              <Ikon><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></Ikon>
              Kirim foto poster lowongan
              <input type="file" accept="image/*" hidden disabled={phase !== 'job'} onChange={sendPoster} />
            </label>
          </div>

          <div className="sm-kartu o5 kk-card frost" style={{ '--i': 4 }}>
            <h2><svg viewBox="0 0 380 380" className="sm-bentuk a0" aria-hidden="true"><path className="m3" d={SH.clover8} style={{ animationDelay: '-4s' }} /></svg>Dataset suara
              {dataset.on && listening && <span className="sm-rek"><i />Merekam</span>}</h2>
            <Saklar label="Simpan suara untuk dataset" ket="Tiap jawaban direkam mentah dan dikirim ke server" checked={dataset.on}
              onChange={(on) => { setDataset((s) => ({ ...s, on })); try { localStorage.setItem('datasetOn', on ? '1' : '0'); } catch {} }} />
            {dataset.on && (
              <>
                <p className="sm-ket">Beri tahu dulu orang yang memakai simulator bahwa suaranya disimpan untuk melatih model kata pengisi.</p>
                {dataset.browserLain && <p className="sm-peringatan">Pakai Chrome atau Edge. Browser ini sering tetap mengolah suara, jadi rekamannya paling tinggi grade B.</p>}
                {dataset.olahan && <p className="sm-peringatan">Browser tetap mengolah suara (echo/noise/gain). Rekaman tetap disimpan, ditandai processed, paling tinggi grade B.</p>}
                <div className="sm-ds-ringkas">
                  {['A', 'B'].map((g) => <span key={g} className={`sm-grade g${g}`}>{g} <b>{dataset.hasil.filter((h) => h.diterima && h.grade === g).length}</b></span>)}
                  <span className="sm-grade gC">Ditolak <b>{dataset.hasil.filter((h) => h.diterima === false).length}</b></span>
                </div>
                {dataset.hasil.length > 0 && (
                  <ul className="sm-ds-list">
                    {dataset.hasil.slice(0, 6).map((h) => (
                      <li key={h.id}>
                        <span className={`sm-grade g${h.gagal ? 'C' : h.grade}`}>{h.gagal ? '!' : h.grade}</span>
                        <span>
                          <b>{h.pertanyaan === 'posisi' ? 'Sebut posisi' : h.pertanyaan === 'penutup' ? 'Pertanyaan penutup' : h.pertanyaan ? `Pertanyaan ${h.pertanyaan}` : 'Jawaban'}
                            {h.metrik?.durasiDtk ? ` · ${String(h.metrik.durasiDtk).replace('.', ',')} dtk` : ''}</b>
                          <small>{h.gagal ? `Gagal dikirim: ${h.gagal}`
                            : h.diterima ? `Bicara ${String(h.metrik.levelDbfs).replace('.', ',')} dBFS · noise ${String(h.metrik.noiseDbfs).replace('.', ',')} dBFS · SNR ${String(h.metrik.snrDb).replace('.', ',')} dB`
                              : h.alasan?.[0]}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <details className="sm-ds-cek">
                  <summary>Sebelum merekam (laptop Windows)</summary>
                  <ul>
                    <li>Settings › System › Sound › mic › Audio enhancements: Off. Matikan juga Voice Clarity / Windows Studio Effects.</li>
                    <li>Volume mic ±70–80% dan jangan diubah antar rekaman. Microphone Boost: off.</li>
                    <li>Mic bawaan atau earphone kabel, jangan Bluetooth.</li>
                    <li>Laptop di meja, jarak mulut ±30–50 cm.</li>
                  </ul>
                </details>
              </>
            )}
          </div>

          <div className="sm-kartu o6 kk-card frost" style={{ '--i': 5 }}>
            <h2><svg viewBox="0 0 380 380" className="sm-bentuk a2" aria-hidden="true"><path className="m3" d={SH.gem} style={{ animationDelay: '-6s' }} /></svg>Kamera palsu</h2>
            <p className="sm-ket">Data seolah dari ESP32-CAM, dikirim bersama tiap jawaban. Kontak mata di bawah 60% memunculkan pesan “Coba lihat ke kamera” di layar.</p>
            <Saklar label="Kirim data kamera" checked={vision.on} onChange={(on) => setVision({ ...vision, on })} />
            <Geser label="Kontak mata" nilai={`${vision.eye}%`} min={0} max={100} value={vision.eye} disabled={!vision.on} onChange={(eye) => setVision({ ...vision, eye })} />
            <Geser label="Ketenangan" nilai={vision.composure} min={0} max={100} value={vision.composure} disabled={!vision.on} onChange={(composure) => setVision({ ...vision, composure })} />
          </div>

          <details className="sm-kartu sm-log o7 kk-card frost" style={{ '--i': 6 }} open>
            <summary><h2><svg viewBox="0 0 380 380" className="sm-bentuk a3" aria-hidden="true"><path className="m3" d={SH.pentagon} style={{ animationDelay: '-9s' }} /></svg>Log<span className="sm-jumlah">{logs.length}</span></h2>
              <Ikon size={18}><path d="m6 9 6 6 6-6" /></Ikon></summary>
            <ul>
              {logs.length ? logs.map((l) => <li key={l.id}><time>{l.t}</time><span>{l.s}</span></li>) : <li className="sm-kosong">Belum ada kejadian.</li>}
            </ul>
          </details>
          <p className="sm-ket sm-catatan o8">Pakai headset supaya suara Wanca tidak ikut terekam. Log menampilkan jeda dari kamu selesai bicara sampai pertanyaan berikutnya terdengar.</p>
          <footer className="kk-footer o9">© alba membantai</footer>
        </ScrollFade>
      </main>
      <Motion />
    </div>
  );
}
