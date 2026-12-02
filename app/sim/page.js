'use client';

// Simulator cermin: alur yang sama dengan ESP32, pakai mic & speaker browser.
// Mode otomatis: setelah Ratih selesai bertanya, mic langsung merekam; begitu kamu diam,
// jawaban langsung dikirim, klip "Oke." diputar, dan pertanyaan berikutnya menyusul.

import { useEffect, useRef, useState } from 'react';

const SPEECH_LEVEL = 0.02; // ambang RMS (0–1) dianggap bicara; naikkan kalau ruangan bising
const NO_SPEECH_MS = 12000; // tidak bicara sama sekali selama ini → kirim kosong
const MAX_ANSWER_MS = 120000;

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
  const [logText, setLogText] = useState('');

  const sessionRef = useRef(null);
  const phaseRef = useRef('idle');
  const recRef = useRef(null);
  const fillersRef = useRef([]);
  const settingsRef = useRef({});
  settingsRef.current = { auto, silenceMs, vision, key };

  const log = (s) => setLogText((t) => `${new Date().toLocaleTimeString()} ${s}\n${t}`.slice(0, 6000));

  useEffect(() => {
    try {
      setKey(localStorage.getItem('deviceKey') || '');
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
    phaseRef.current = d.phase;
    setPhase(d.phase);
    if (d.caption !== undefined) setCaption(d.caption);
    if (d.question) setQuestion(d.question);
    if (d.result) setResult(d.result);
    if (!d.say) return;
    setSay(d.say.text);
    setStatus('Ratih berbicara');
    const a = new Audio(d.say.url);
    a.onplaying = () => tEnd && log(`⏱ jeda dari selesai bicara → suara pertanyaan: ${((performance.now() - tEnd) / 1000).toFixed(1)} dtk`);
    a.onended = () => {
      if (phaseRef.current === 'done') return setStatus('selesai');
      if (settingsRef.current.auto) listen();
      else setStatus('tekan 🎙️ untuk menjawab');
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
    setCaption('');
    try {
      const d = await call('/api/session/start');
      sessionRef.current = d.sessionId;
      setSessionId(d.sessionId);
      handle(d);
    } catch (err) {
      setSay(`Error: ${err.message}`);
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
      handle(await call(`/api/session/${sessionRef.current}/turn`, { body, headers }), tEnd);
    } catch (err) {
      setSay(`Error: ${err.message}`);
      setStatus('error');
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
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Float32Array(analyser.fftSize);

    const rec = new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);

    let heard = false;
    let loudSince = 0;
    let quietSince = performance.now();
    const t0 = performance.now();
    let finished = false;

    const finish = (reason) => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      const tEnd = performance.now();
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
        recRef.current = null;
        setLevel(0);
        if (!heard) {
          log('tidak ada suara → kirim kosong');
          send(new Blob([]), 'audio/wav', tEnd);
          return;
        }
        const blob = new Blob(chunks, { type: rec.mimeType });
        log(`selesai (${reason}), ${(blob.size / 1024).toFixed(0)} KB`);
        send(blob, rec.mimeType, tEnd);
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
      const now = performance.now();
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
      stop: () => finish('👍'),
      // dipakai saat kirim poster: hentikan rekaman tanpa mengirim audio
      cancel: () => {
        finished = true;
        clearInterval(timer);
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          ctx.close();
          recRef.current = null;
          setLevel(0);
        };
        rec.stop();
      },
    };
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

  return (
    <main className="sim">
      <div>
        <div className="mirror">
          <div className="eyebrow">
            {status}
            {question ? ` · pertanyaan ${question.index}${question.final ? ' (penutup)' : ''}` : ''}
          </div>
          <div className="say">{say}</div>
          <div>
            <div className="bar" style={{ marginBottom: 10 }}>
              <i style={{ width: `${Math.min(100, level * 1000)}%`, background: listening ? '#8bd6a2' : '#555' }} />
            </div>
            {caption && <div className="muted">“{caption}”</div>}
            {result && (
              <div style={{ marginTop: 8 }}>
                <span style={{ fontSize: '2.4rem', fontWeight: 500 }}>{result.score}</span>{' '}
                <a href={result.url} target="_blank" rel="noreferrer">lihat hasil</a>
              </div>
            )}
          </div>
        </div>
        <p className="muted">
          Pakai headset supaya suara Ratih tidak ikut terekam. Log menampilkan jeda dari kamu selesai bicara sampai pertanyaan berikutnya terdengar.
        </p>
      </div>

      <aside className="panel">
        <fieldset>
          <legend>Kunci perangkat (DEVICE_KEY)</legend>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="kosongkan kalau belum diset" />
          <button onClick={start} disabled={listening}>▶ Mulai sesi</button>
        </fieldset>
        <fieldset>
          <legend>Menjawab</legend>
          <label><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> otomatis (tanpa tombol)</label>
          <label>
            dianggap selesai setelah diam {(silenceMs / 1000).toFixed(1)} dtk
            <input type="range" min="800" max="3000" step="100" value={silenceMs} onChange={(e) => setSilenceMs(+e.target.value)} />
          </label>
          {listening ? (
            <button className="rec" onClick={() => recRef.current?.stop()}>👍 Selesai menjawab sekarang</button>
          ) : (
            <button onClick={listen} disabled={!inSession || status === 'memproses…'}>🎙️ Mulai bicara</button>
          )}
          <label className="btn" style={{ opacity: phase === 'job' ? 1 : 0.4 }}>
            🖼️ Kirim foto poster
            <input type="file" accept="image/*" hidden disabled={phase !== 'job'} onChange={sendPoster} />
          </label>
        </fieldset>
        <fieldset>
          <legend>Data kamera palsu (seolah dari ESP32-CAM)</legend>
          <label><input type="checkbox" checked={vision.on} onChange={(e) => setVision({ ...vision, on: e.target.checked })} /> kirim data visi</label>
          <label>kontak mata {vision.eye}%<br />
            <input type="range" min="0" max="100" value={vision.eye} onChange={(e) => setVision({ ...vision, eye: +e.target.value })} /></label>
          <label>ketenangan {vision.composure}<br />
            <input type="range" min="0" max="100" value={vision.composure} onChange={(e) => setVision({ ...vision, composure: +e.target.value })} /></label>
        </fieldset>
        <pre className="log">{logText}</pre>
      </aside>
    </main>
  );
}
