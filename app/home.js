'use client';

import { useEffect, useRef, useState } from 'react';
import { SH } from '@/lib/ui/shapes';
import { QR_DOTS, WAVE } from '@/lib/ui/layar';
import { Count } from './r/[id]/ui';
import { useTiltKaca } from '@/lib/ui/tilt';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

/* ---------- satu pelacak kursor untuk seluruh halaman ---------- */

const kursor = { x: 0, y: 0, t: -1e9, ada: false };
let pemakai = 0;
let lepas = null;

function pakaiKursor() {
  pemakai += 1;
  if (pemakai === 1) {
    const gerak = (e) => {
      kursor.x = e.clientX;
      kursor.y = e.clientY;
      kursor.t = performance.now();
      kursor.ada = true;
    };
    const pergi = (e) => {
      if (e.type !== 'pointerout' || !e.relatedTarget) kursor.ada = false;
    };
    const angkat = (e) => {
      if (e.pointerType !== 'mouse') kursor.ada = false; // jari diangkat
    };
    window.addEventListener('pointermove', gerak, { passive: true });
    window.addEventListener('pointerdown', gerak, { passive: true });
    window.addEventListener('pointerout', pergi);
    window.addEventListener('pointerup', angkat);
    window.addEventListener('pointercancel', angkat);
    window.addEventListener('blur', pergi);
    lepas = () => {
      window.removeEventListener('pointermove', gerak);
      window.removeEventListener('pointerdown', gerak);
      window.removeEventListener('pointerout', pergi);
      window.removeEventListener('pointerup', angkat);
      window.removeEventListener('pointercancel', angkat);
      window.removeEventListener('blur', pergi);
    };
  }
  return () => {
    pemakai -= 1;
    if (pemakai === 0) lepas?.();
  };
}

/* menjalankan fn(t, dt) tiap frame, hanya selama elemennya kelihatan di layar */
function putarSaatTerlihat(el, fn) {
  let raf = 0;
  let last = 0;
  let on = false;
  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    fn(t, dt);
    if (on) raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting === on) return;
    on = e.isIntersecting;
    cancelAnimationFrame(raf);
    if (on) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }, { rootMargin: '80px' });
  io.observe(el);
  return () => {
    on = false;
    io.disconnect();
    cancelAnimationFrame(raf);
  };
}

/* ---------- cahaya putih yang mengikuti kursor di atas kaca ---------- */

function useSenter(area, lampu) {
  useEffect(() => {
    const a = area.current;
    const l = lampu.current;
    if (!a || !l) return;
    const halus = !reduced();
    let raf = 0;
    let x = 0;
    let y = 0;
    let tx = 0;
    let ty = 0;
    let nyala = false;
    const pasang = () => { l.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; };
    const jalan = () => {
      x = lerp(x, tx, 0.2);
      y = lerp(y, ty, 0.2);
      pasang();
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(jalan) : 0;
    };
    const gerak = (e) => {
      // offsetX/Y memakai koordinat lokal elemen, jadi tetap pas walaupun kacanya sedang berputar 3D
      tx = e.offsetX;
      ty = e.offsetY;
      if (!nyala || !halus) {
        nyala = true;
        x = tx;
        y = ty;
        pasang();
        l.dataset.on = '';
        return;
      }
      if (!raf) raf = requestAnimationFrame(jalan);
    };
    const padam = () => {
      nyala = false;
      delete l.dataset.on;
      delete l.dataset.tekan;
    };
    const tekan = (e) => {
      gerak(e);
      l.dataset.tekan = '';
    };
    const lepasTekan = (e) => {
      delete l.dataset.tekan;
      if (e.pointerType !== 'mouse') padam();
    };
    a.addEventListener('pointermove', gerak);
    a.addEventListener('pointerleave', padam);
    a.addEventListener('pointercancel', padam);
    a.addEventListener('pointerdown', tekan);
    a.addEventListener('pointerup', lepasTekan);
    return () => {
      cancelAnimationFrame(raf);
      a.removeEventListener('pointermove', gerak);
      a.removeEventListener('pointerleave', padam);
      a.removeEventListener('pointercancel', padam);
      a.removeEventListener('pointerdown', tekan);
      a.removeEventListener('pointerup', lepasTekan);
    };
  }, [area, lampu]);
}

/* pembungkus kaca biasa (bukan layar) yang juga punya cahaya kursor */
export function Senter({ className = '', children }) {
  const area = useRef(null);
  const lampu = useRef(null);
  useSenter(area, lampu);
  return (
    <div className={`hm-bersenter ${className}`}>
      <span className="hm-senter" ref={lampu} aria-hidden="true" />
      {children}
      <span className="hm-sentuh" ref={area} aria-hidden="true" />
    </div>
  );
}

/* ---------- isi layar cermin ---------- */

const TANYA = 'Ceritakan saat kamu harus merapikan data yang berantakan. Apa langkah pertamamu?'.split(' ');

function Baris({ nama, nilai, isi }) {
  return (
    <div className="ly-baris"><span>{nama}<b>{nilai}</b></span><i><em style={{ '--w': isi }} /></i></div>
  );
}

function Layar({ step }) {
  return (
    <div className="ly" key={step}>
      {step === 0 && (
        <div className="ly-tanya">
          <div className="ly-atas"><i /><i /><b>2</b></div>
          <p>{TANYA.map((k, i) => <span key={i} style={{ '--i': i }}>{k} </span>)}</p>
        </div>
      )}
      {step === 1 && (
        <div className="ly-dengar">
          <b>0:42</b>
          <div className="ly-gelombang">{WAVE.map((h, i) => <i key={i} style={{ height: `${h}cqw`, animationDelay: `${-((i * 0.137) % 0.9).toFixed(2)}s` }} />)}</div>
          <span className="ly-pil">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
            Coba lihat ke kamera
          </span>
        </div>
      )}
      {step === 2 && (
        <div className="ly-skor">
          <div><span>Skor penyampaian</span><Count to={82} className="ly-angka" /></div>
          <div><Baris nama="Kontak mata" nilai="72%" isi={0.72} /><Baris nama="Cara bicara" nilai="Lancar" isi={0.85} /><Baris nama="Kata pengisi" nilai="6x" isi={0.6} /></div>
        </div>
      )}
      {step === 3 && (
        <div className="ly-qr">
          <svg viewBox="0 0 210 210">
            <path d={QR_DOTS} />
            {[[5, 5], [145, 5], [5, 145]].map(([x, y]) => (
              <g key={`${x}-${y}`}><rect x={x} y={y} width="60" height="60" rx="17" fill="none" stroke="currentColor" strokeWidth="10" /><rect x={x + 16} y={y + 16} width="28" height="28" rx="9" /></g>
            ))}
          </svg>
          <div><b>Sesi selesai</b><span>Scan untuk lihat hasilmu</span></div>
        </div>
      )}
    </div>
  );
}

/* kaca buram bertekstur: warna yang membaur, siluet, butiran, cahaya kursor, lalu isi layar */
function Kaca({ step, orang = false, kilau }) {
  const area = useRef(null);
  const lampu = useRef(null);
  useSenter(area, lampu);
  return (
    <>
      <span className="kc-warna" /><span className="kc-sorot" />
      {orang && (
        <svg className="kc-orang" viewBox="0 0 200 200"><ellipse cx="100" cy="86" rx="33" ry="40" /><path d="M10 204 C 14 150 54 132 100 132 C 146 132 186 150 190 204 Z" /></svg>
      )}
      <span className="kc-kilau" ref={kilau} />
      <span className="hm-senter" ref={lampu} />
      <span className="kc-butir" /><span className="kc-tepi" />
      <div className="kc-isi"><Layar step={step} /></div>
      <span className="hm-sentuh" ref={area} />
    </>
  );
}

/* ---------- cermin 3D: menghadap ke kursor, hanya berputar kiri-kanan ---------- */

const MAKS = 36; // batas putaran, derajat
const DIAM = -27; // arah saat tidak ada kursor: serong ke kiri, ke arah judul

export function Cermin() {
  const akar = useRef(null);
  const putar = useRef(null);
  const kilau = useRef(null);
  const muka = useRef(null);
  const kiri = useRef(null);
  const kanan = useRef(null);
  const cip1 = useRef(null);
  const cip2 = useRef(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduced()) return;
    const t = setInterval(() => { if (!document.hidden) setStep((s) => (s + 1) % 4); }, 4600);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const el = akar.current;
    const gambar = (yaw) => {
      const n = yaw / MAKS;
      putar.current.style.transform = `rotateY(${yaw.toFixed(2)}deg)`;
      // pencahayaan: cahaya datang dari kiri-depan, jadi terang tiap sisi berubah sesuai arahnya
      kanan.current.style.opacity = clamp(0.5 - n * 0.35, 0, 1).toFixed(3);
      kiri.current.style.opacity = clamp(0.12 + n * 0.2, 0, 1).toFixed(3);
      muka.current.style.opacity = clamp(0.5 - n * 0.5, 0, 1).toFixed(3);
      kilau.current.style.transform = `translate3d(${(n * 34).toFixed(2)}%, 0, 0)`;
      cip1.current.style.transform = `translate3d(${(n * 14).toFixed(1)}px, 0, 0)`;
      cip2.current.style.transform = `translate3d(${(n * -18).toFixed(1)}px, 0, 0)`;
    };
    if (reduced()) { gambar(DIAM); return; }

    const berhenti = pakaiKursor();
    let yaw = -78; // masuk sambil berputar
    let v = 0;
    let siap = 0;
    const stop = putarSaatTerlihat(el, (t, dt) => {
      if (!siap) siap = t;
      let tuju;
      if (kursor.ada && t - siap > 700) {
        const b = el.getBoundingClientRect();
        const jarak = (kursor.x - (b.left + b.width / 2)) / Math.max(260, window.innerWidth * 0.36);
        tuju = MAKS * Math.tanh(jarak * 1.25); // makin jauh makin pelan, tidak pernah lewat batas
      } else {
        tuju = DIAM + Math.sin((t - siap) / 2400) * 7; // tanpa kursor (HP): bergoyang pelan
      }
      // pegas: ada sedikit bobot, tidak kaku
      v += ((tuju - yaw) * 46 - v * 11.5) * dt;
      yaw += v * dt;
      if (t - siap > 1600) yaw = clamp(yaw, -MAKS - 2, MAKS + 2);
      gambar(yaw);
    });
    return () => { stop(); berhenti(); };
  }, []);

  return (
    <div className="hm-alat" ref={akar}>
      <div className="d3" role="img" aria-label="Cermin kata kaca dalam bentuk 3D: bingkai hitam doff, kaca buram bertekstur dengan bayangan orang samar di dalamnya, dan layar yang menampilkan pertanyaan, gelombang suara, skor, lalu QR hasil">
        <div className="d3-putar" ref={putar}>
          <span className="d3-bayang" />
          <div className="d3-badan">
            <span className="d3-belakang" />
            <span className="d3-kaki" />
            <span className="d3-sisi kiri"><i ref={kiri} /></span>
            <span className="d3-sisi kanan"><i ref={kanan} /></span>
            <span className="d3-atas" />
            <div className="d3-kaca"><Kaca step={step} orang kilau={kilau} /></div>
            <span className="d3-dalam l" /><span className="d3-dalam r" /><span className="d3-dalam t" /><span className="d3-dalam b" />
            <span className="d3-bingkai"><i ref={muka} /></span>
            <span className="d3-kamera" />
          </div>
        </div>
      </div>
      <div className="hm-cip satu" ref={cip1}><div><svg viewBox="0 0 380 380" className="a2" aria-hidden="true"><path className="m3" d={SH.gem} /></svg><span>Kontak mata<b>72%</b></span></div></div>
      <div className="hm-cip dua" ref={cip2}><div><svg viewBox="0 0 380 380" className="a3" aria-hidden="true"><path className="m3" d={SH.clover8} style={{ animationDelay: '-6s' }} /></svg><span>Kata pengisi<b>2× per menit</b></span></div></div>
    </div>
  );
}

/* ---------- satu sesi: klik langkahnya, layar ikut berganti ---------- */

const LANGKAH = [
  ['cookie9', 'Duduk dan sebut posisi incaranmu', 'Wanca langsung bertanya, menyesuaikan pekerjaannya.'],
  ['clover4', 'Jawab seperti biasa', 'Cermin mendengar, dan mengingatkan kalau pandanganmu lari.'],
  ['gem', 'Lihat skormu', 'Muncul di cermin begitu sesi selesai.'],
  ['clover8', 'Scan, simpan di HP', 'Jawaban dan tips lengkapnya ada di halaman hasil.'],
];

export function Sesi() {
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(false);
  const box = useRef(null);
  const dipilih = useRef(false);

  // jalan sendiri hanya saat kelihatan, dan berhenti begitu pengguna memilih langkah
  useEffect(() => {
    if (reduced()) return;
    const io = new IntersectionObserver(([e]) => setAuto(e.isIntersecting && !dipilih.current), { threshold: 0.35 });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => setStep((s) => (s + 1) % 4), 5000);
    return () => clearTimeout(t);
  }, [auto, step]);

  const layar = useRef(null);
  useTiltKaca(layar);
  const pilih = (i) => {
    dipilih.current = true;
    setAuto(false);
    setStep(i);
  };
  return (
    <div className="hm-sesi frost" data-reveal ref={box}>
      <div className="hm-langkah">
        {LANGKAH.map(([s, judul, teks], i) => (
          <button type="button" key={judul} className={`a${i}`} aria-pressed={step === i} data-auto={(auto && step === i) || undefined} onClick={() => pilih(i)}>
            <svg className="hm-bentuk" viewBox="0 0 380 380" width="32" height="32" aria-hidden="true"><path className="m3" d={SH[s]} style={{ animationDelay: `${-i * 2}s` }} /></svg>
            <span><b>{judul}</b><small>{teks}</small></span>
          </button>
        ))}
      </div>
      <div className="hm-layar kc-tilt" ref={layar} aria-hidden="true"><Kaca step={step} /></div>
    </div>
  );
}

/* ---------- tiga karakter kontak mata: masing-masing punya sifat sendiri ---------- */

const KARAKTER = [
  { sifat: 'natap', label: 'Menatap kamera', persen: 72 },
  { sifat: 'lirik', label: 'Melirik', persen: 18 },
  { sifat: 'nunduk', label: 'Menunduk', persen: 10 },
];
const POTONGAN = [[24, 0], [7, 1], [22, 0], [5, 2], [14, 0], [11, 1], [5, 2], [12, 0]];
const acak = (a, b) => a + Math.random() * (b - a);

/* menghidupkan semua .mk di dalam `akar`: melirik kursor, berkedip, dan bereaksi sesuai data-sifat */
function useKarakter(akar) {
  useEffect(() => {
    if (reduced()) return;
    const berhenti = pakaiKursor();
    const muka = [...akar.current.querySelectorAll('.mk')].map((svg, i) => ({
      svg,
      sifat: svg.dataset.sifat,
      badan: svg.querySelector('.mk-badan'),
      wajah: svg.querySelector('.mk-wajah'),
      mata: [...svg.querySelectorAll('.mk-mata')],
      x: 0, y: 0, miring: 0, geser: 0, buka: 1, besar: 1,
      kedipLagi: performance.now() + acak(700, 2600), kedip: 0, ganda: false,
      arah: i % 2 ? 1 : -1, gantiArah: 0, cx: 0, cy: 0, intip: 0, intipLagi: 0,
      kaget: 0, mood: '',
    }));
    // maskot 404 diam di posisinya selama halaman membuka, baru mulai celingukan sesudahnya
    const mulai = performance.now();
    const TENANG = 1800;
    for (const m of muka) if (m.sifat === 'cari') m.gantiArah = mulai + TENANG;

    const kaget = (e) => {
      const m = muka.find((k) => k.svg === e.currentTarget);
      if (!m) return;
      m.kaget = performance.now() + 900;
      m.svg.classList.remove('loncat');
      void m.svg.getBoundingClientRect(); // mulai ulang animasi lompat
      m.svg.classList.add('loncat');
    };
    muka.forEach((m) => m.svg.addEventListener('pointerdown', kaget));

    const stop = putarSaatTerlihat(akar.current, (t, dt) => {
      const aktif = kursor.ada && t - kursor.t < 6000;
      for (const m of muka) {
        const b = m.svg.getBoundingClientRect();
        const dx = kursor.x - (b.left + b.width / 2);
        const dy = kursor.y - (b.top + b.height / 2);
        const nx = clamp(dx / 240, -1, 1);
        const ny = clamp(dy / 220, -1, 1);
        const dekat = aktif && Math.hypot(dx, dy) < b.width * 0.62;
        let tx = 0;
        let ty = 0;
        let buka = 1;
        let besar = 1;
        let mood = '';
        let condong = aktif ? nx : 0;

        if (m.sifat === 'natap') {
          // percaya diri: selalu mengunci pandangan ke kursor, senang kalau didekati
          if (aktif) { tx = nx * 54; ty = ny * 46; } else { tx = Math.sin(t / 1700) * 10; ty = Math.sin(t / 2300) * 5; }
          if (dekat) mood = 'senang';
        } else if (m.sifat === 'lirik') {
          // pemalu: membuang muka dari kursor, tapi sesekali mengintip
          if (t > m.gantiArah) { m.arah *= -1; m.gantiArah = t + acak(1300, 3000); }
          if (aktif) {
            if (t > m.intipLagi) { m.intip = t + acak(380, 720); m.intipLagi = t + acak(1700, 3400); }
            const intip = t < m.intip;
            tx = intip ? nx * 46 : (nx >= 0 ? -52 : 52);
            ty = intip ? ny * 30 : -6;
            condong = -nx * 0.8;
            if (dekat) { mood = 'malu'; besar = 1.12; tx *= 0.72; condong = nx >= 0 ? -1.5 : 1.5; }
          } else {
            tx = m.arah * 56;
          }
        } else if (m.sifat === 'cari') {
          // tersesat (halaman 404): celingukan ke segala arah, lega begitu ada yang datang
          if (t - mulai < TENANG) { tx = 0; ty = 0; condong = 0; } else if (aktif) { tx = nx * 54; ty = ny * 46; } else {
            if (t > m.gantiArah) { m.gantiArah = t + acak(500, 1500); m.cx = acak(-56, 56); m.cy = acak(-40, 44); }
            tx = m.cx;
            ty = m.cy;
            condong = m.cx / 70;
          }
          if (dekat) mood = 'senang';
        } else {
          // kurang pede: melihat ke bawah, baru mengangkat muka kalau didekati
          tx = aktif ? nx * 20 : Math.sin(t / 2600) * 9;
          ty = 62;
          buka = 0.5;
          condong = aktif ? nx * 0.4 : 0;
          if (dekat) { tx = nx * 34; ty = -4 + ny * 26; buka = 1; mood = 'lega'; }
        }
        if (t < m.kaget) { mood = 'kaget'; besar = 1.4; buka = 1; tx *= 0.3; ty *= 0.2; }

        // berkedip acak, kadang dua kali
        if (t > m.kedipLagi) {
          m.kedip = t + 150;
          m.ganda = !m.ganda && Math.random() < 0.25;
          m.kedipLagi = m.ganda ? t + 260 : t + acak(1700, 5200);
        }
        const tutup = t < m.kedip && t >= m.kaget;

        const cepat = 1 - Math.exp(-dt * (m.sifat === 'cari' && !aktif ? 6 : 13));
        const pelan = 1 - Math.exp(-dt * 6);
        m.x = lerp(m.x, tx, cepat);
        m.y = lerp(m.y, ty, cepat);
        m.buka = lerp(m.buka, tutup ? 0.06 : buka, 1 - Math.exp(-dt * 34));
        m.besar = lerp(m.besar, besar, cepat);
        m.miring = lerp(m.miring, condong * 9, pelan);
        m.geser = lerp(m.geser, condong * 12, pelan);

        m.badan.setAttribute('transform', `translate(${m.geser.toFixed(1)} 0) rotate(${m.miring.toFixed(2)} 190 330)`);
        m.wajah.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`);
        for (const mata of m.mata) mata.setAttribute('transform', `scale(${m.besar.toFixed(3)} ${(m.besar * m.buka).toFixed(3)})`);
        if (mood !== m.mood) { m.mood = mood; m.svg.dataset.mood = mood; }
      }
    });
    return () => {
      stop();
      berhenti();
      muka.forEach((m) => m.svg.removeEventListener('pointerdown', kaget));
    };
  }, [akar]);
}

function Muka({ sifat, delay = 0 }) {
  return (
    <svg className={`mk ${sifat}`} data-sifat={sifat} viewBox="0 0 380 380" aria-hidden="true">
      <g className="mk-badan">
        <path className="m3big" d={SH.cookie9} style={{ animationDelay: `${delay}s` }} />
        <g className="mk-wajah">
          <ellipse className="mk-pipi" cx="108" cy="224" rx="19" ry="13" /><ellipse className="mk-pipi" cx="272" cy="224" rx="19" ry="13" />
          {[142, 238].map((x) => (
            <g key={x} transform={`translate(${x} 180)`}>
              <g className="mk-mata"><ellipse rx="17" ry="26" /></g>
              <path className="mk-senyum" d="M-22 9 Q0 -24 22 9" />
            </g>
          ))}
          <path className="mk-mulut senang" d="M160 226 Q190 258 220 226" />
          <path className="mk-mulut malu" d="M168 238 q11 -11 22 0 t22 0" />
          <path className="mk-mulut lega" d="M172 230 Q190 246 208 230" />
          <ellipse className="mk-mulut kaget" cx="190" cy="240" rx="14" ry="17" />
        </g>
      </g>
    </svg>
  );
}

/* angka 404: nolnya karakter yang tersesat, dan di pantulannya dia tidak kelihatan */
export function Angka404() {
  const akar = useRef(null);
  useKarakter(akar);
  return (
    <div className="nf-angka" ref={akar} aria-hidden="true">
      <div className="nf-baris"><span>4</span><i className="a2"><Muka sifat="cari" /></i><span>4</span></div>
      <div className="nf-pantul"><div className="nf-baris"><span>4</span><i /><span>4</span></div></div>
    </div>
  );
}

export function KontakMata() {
  const akar = useRef(null);
  const [fokus, setFokus] = useState(null);
  useKarakter(akar);

  return (
    <div className="mk-semua" ref={akar} data-fokus={fokus ?? undefined}>
      <div className="mk-baris">
        {KARAKTER.map((k, i) => (
          <div key={k.sifat} className={`mk-orang k${i}`} onPointerEnter={() => setFokus(i)} onPointerLeave={() => setFokus(null)}>
            <Muka sifat={k.sifat} delay={-i * 8} />
            <b>{k.persen}%</b><span>{k.label}</span>
          </div>
        ))}
      </div>
      <div className="mk-waktu" aria-hidden="true">{POTONGAN.map(([w, k], i) => <i key={i} className={`k${k}`} style={{ flexGrow: w, '--i': i }} />)}</div>
    </div>
  );
}
