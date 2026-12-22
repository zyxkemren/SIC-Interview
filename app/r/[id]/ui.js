'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SH } from '@/lib/ui/shapes';
import { LOGO } from '@/lib/ui/logo';
import { progressPath, trackPath } from '@/lib/ui/result';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const S = ({ size = 20, w = 2, className, children }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

/* ---------- angka yang menghitung naik (murni CSS, lihat .kk-num) ---------- */

export function Count({ to, className = '' }) {
  if (typeof to !== 'number') return <span className={className}>–</span>;
  return <span className={`kk-num ${className}`} style={{ '--to': to }}><span className="kk-sr">{to}</span></span>;
}

/* ---------- ring skor: menggambar diri lalu gelombangnya terus mengalir ---------- */

const BURST = [
  ['clover4', -46, -30, 0], ['gem', 44, -36, 1], ['pentagon', 52, 10, 2], ['cookie9', -52, 16, 3],
  ['cookie7', -18, -54, 1], ['clover8', 22, 52, 0], ['gem', -30, 48, 2], ['clover4', 20, -56, 3],
];

export function Ring({ score, label, celebrate }) {
  const path = useRef(null);
  const box = useRef(null);
  useEffect(() => {
    if (reduced() || !path.current) return;
    let raf = 0;
    let last = 0;
    let phase = 0;
    let visible = true;
    const start = performance.now() + 2600;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(tick);
    });
    function tick(t) {
      if (t - last > 32) {
        const dt = Math.min(50, t - last);
        last = t;
        if (t > start) {
          phase += (dt / 1400) * Math.min(1, (t - start) / 1500); // mengalir pelan dulu
          path.current?.setAttribute('d', progressPath(score, -phase));
        }
      }
      if (visible) raf = requestAnimationFrame(tick);
    }
    io.observe(box.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [score]);

  const track = trackPath(score);
  const d = progressPath(score);
  return (
    <div className="kk-ringbox">
      <div className="kk-ring" ref={box}>
        <svg className="spin" viewBox="30 30 320 320" aria-hidden="true"><path className="m3big kk-tint" d={SH.cookie9} /></svg>
        <svg viewBox="0 0 240 240" role="img" aria-label={`${label === 'SEMENTARA' ? 'Skor sementara' : 'Skor akhir'} ${score} dari 100`}>
          <defs>
            <linearGradient id="kkRing" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" className="kk-ring-a" /><stop offset=".55" className="kk-ring-b" /><stop offset="1" className="kk-ring-c" />
            </linearGradient>
          </defs>
          {track && <path d={track} fill="none" className="kk-track" strokeWidth="10" strokeLinecap="round" />}
          {d && <path ref={path} d={d} pathLength="100" fill="none" stroke="url(#kkRing)" className="kk-prog" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
        {celebrate && BURST.map(([sh, x, y, c], i) => (
          <svg key={i} className={`kk-pop a${c}`} viewBox="0 0 380 380" aria-hidden="true" style={{ '--x': x, '--y': y, '--i': i }}><path d={SH[sh] || SH.cookie9} /></svg>
        ))}
        <div className="kk-ring-num" aria-hidden="true">
          <span className="kk-ring-label">{label}</span>
          <Count to={score} className="kk-ring-score" />
          <span className="kk-ring-of">dari 100</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- kartu skor kaca: ikut miring halus dan kilaunya mengikuti kursor ---------- */

export function GlassHero({ children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e) => {
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width;
      const y = (e.clientY - b.top) / b.height;
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      el.style.setProperty('--ry', `${(x - 0.5) * 5}deg`);
      el.style.setProperty('--rx', `${(0.5 - y) * 5}deg`);
    };
    const leave = () => {
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--rx', '0deg');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, []);
  return (
    <section className="kk-hero frost" ref={ref}>
      <span className="kk-grain" aria-hidden="true" />
      <span className="kk-sheen" aria-hidden="true" />
      {children}
    </section>
  );
}

/* ---------- kolom kanan: bagian atas memudar jadi kaca buram bertekstur saat di-scroll ---------- */

const FADE_PX = 120; // fade terbentuk penuh setelah scroll sejauh ini

export function ScrollFade({ children }) {
  const col = useRef(null);
  const fade = useRef(null);
  const last = useRef(0);
  const onScroll = (e) => {
    if (e.target !== e.currentTarget) return;
    const x = Math.min(1, Math.max(0, e.currentTarget.scrollTop / FADE_PX));
    if (x === last.current) return; // sudah penuh: scroll berikutnya tidak menyentuh style sama sekali
    last.current = x;
    const k = 1 - (1 - x) * (1 - x); // langsung terbentuk di awal, lalu mendarat pelan
    col.current?.style.setProperty('--r', k.toFixed(3));
    fade.current?.style.setProperty('--k', k.toFixed(3));
    fade.current?.toggleAttribute('data-on', x > 0);
  };
  return (
    <div className="kk-rwrap">
      <div className="kk-right" ref={col} tabIndex={0} aria-label="Catatan Wanca dan detail per pertanyaan" onScroll={onScroll}>{children}</div>
      <div className="kk-fade" ref={fade} aria-hidden="true"><i /><i /><i /><i /><b /></div>
    </div>
  );
}

/* ---------- pengatur animasi halaman ---------- */

const nums = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

export function Motion() {
  useEffect(() => {
    const root = document.querySelector('.kk');
    if (!root || reduced()) return;
    const undo = [];

    // 1. elemen di bawah layar menunggu, animasinya baru mulai saat di-scroll ke situ
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('seen');
        e.target.classList.remove('pre');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -2% 0px' });
    const waiting = [...root.querySelectorAll('[data-reveal]')].filter((el) => el.getBoundingClientRect().top > window.innerHeight * 0.96);
    waiting.forEach((el) => { el.classList.add('pre'); io.observe(el); });
    const showAll = () => waiting.forEach((el) => el.classList.remove('pre'));
    window.addEventListener('beforeprint', showAll);
    undo.push(() => { io.disconnect(); showAll(); window.removeEventListener('beforeprint', showAll); });

    // 2. riak di tombol
    const ripple = (e) => {
      const btn = e.target.closest?.('[data-ripple]');
      if (!btn) return;
      const b = btn.getBoundingClientRect();
      const dot = document.createElement('span');
      dot.className = 'kk-ripple';
      const size = Math.max(b.width, b.height) * 2.2;
      dot.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - b.left - size / 2}px;top:${e.clientY - b.top - size / 2}px`;
      dot.addEventListener('animationend', () => dot.remove());
      btn.appendChild(dot);
    };
    root.addEventListener('pointerdown', ripple);
    undo.push(() => root.removeEventListener('pointerdown', ripple));

    // 3. morph bentuk untuk browser yang belum bisa menganimasikan `d` lewat CSS (Safari/iPhone)
    if (!window.CSS?.supports?.('d', 'path("M0 0")')) {
      const shapes = ['cookie9', 'clover4', 'gem', 'cookie7', 'pentagon', 'clover8'].map((k) => SH[k]).filter(Boolean).map(nums);
      const big = [SH.cookie9, SH.cookie7, SH.clover8].filter(Boolean).map(nums);
      const items = [...root.querySelectorAll('.m3, .m3big')].map((el, i) => ({ el, set: el.classList.contains('m3big') ? big : shapes, off: i * 0.7 }));
      const logo = [LOGO.bubble, LOGO.cookie, LOGO.bubble, LOGO.clover].map(nums);
      root.querySelectorAll('.m3logo').forEach((el) => items.push({ el, set: logo, off: 0 }));
      const same = (set) => set.every((s) => s.length === set[0].length);
      if (same(shapes) && same(big)) {
        let raf = 0;
        let last = 0;
        const tick = (t) => {
          raf = requestAnimationFrame(tick);
          if (t - last < 32) return;
          last = t;
          for (const { el, set, off } of items) {
            const p = (t / 2800 + off) % set.length;
            const i = Math.floor(p);
            const x = Math.max(0, (p - i - 0.45) / 0.55);
            const k = x * x * (3 - 2 * x);
            if (k === 0 && el.dataset.at === String(i)) continue;
            el.dataset.at = k === 0 ? String(i) : '';
            const A = set[i];
            const B = set[(i + 1) % set.length];
            let d = '';
            for (let j = 0; j < A.length; j += 2) d += `${j ? 'L' : 'M'}${(A[j] + (B[j] - A[j]) * k).toFixed(1)} ${(A[j + 1] + (B[j + 1] - A[j + 1]) * k).toFixed(1)}`;
            el.setAttribute('d', `${d}Z`);
          }
        };
        raf = requestAnimationFrame(tick);
        undo.push(() => cancelAnimationFrame(raf));
      }
    }
    return () => undo.forEach((f) => f());
  }, []);
  return null;
}

/* ---------- daftar pertanyaan: satu terbuka dalam satu waktu, saat dicetak semua terbuka ---------- */

export function Questions({ items }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="kk-qlist">
      {items.map((q, i) => {
        const isOpen = open === i;
        return (
          <div className="kk-q frost" data-reveal key={q.index} data-open={isOpen || undefined} style={{ '--i': Math.min(i, 3) }}>
            <button type="button" className="kk-qbtn" aria-expanded={isOpen} aria-controls={`q${q.index}`} onClick={() => setOpen(isOpen ? -1 : i)}>
              <span className="kk-qno">{q.index}</span>
              <span className="kk-qtext">
                <span className="kk-qq">{q.question}</span>
                {q.feedback && <span className="kk-qfb">{q.feedback}</span>}
              </span>
              <span className={`kk-score tone-${q.tone}`}>{q.score ?? '–'}</span>
              <S className="kk-chev"><path d="M6 9l6 6 6-6" /></S>
            </button>
            <div className="kk-qwrap" id={`q${q.index}`} inert={!isOpen}>
              <div className="kk-qclip">
                <div className="kk-qbody">
                  <div className="kk-answer">
                    <span className="kk-label">JAWABAN KAMU</span>
                    <p>{q.answer || <i>(tidak menjawab)</i>}</p>
                  </div>
                  {q.chips.length > 0 && (
                    <div className="kk-chips left">
                      {q.chips.map((c) => <span key={c.t} className={`kk-chip sm ${c.c}`}>{c.t}</span>)}
                    </div>
                  )}
                  {q.tip && (
                    <div className="kk-tip">
                      <S size={16}><path d="M9 18h6" /><path d="M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z" /></S>
                      <span><b>Tips dari Wanca:</b> {q.tip}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Simpan hasil (cetak / PDF) dan Bagikan (share sheet HP, atau salin link) ---------- */

export function Actions({ title, size = 'lg' }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title, url }).catch(() => {}); // dibatalkan
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Salin link ini:', url);
    }
  }
  return (
    <div className={`kk-actions ${size}`}>
      <button type="button" className="kk-btn primary save" data-ripple onClick={() => window.print()}>
        <S><g className="arrow"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /></g><path d="M5 21h14" /></S><span>Simpan hasil</span>
      </button>
      <button type="button" className="kk-btn share" data-ripple data-done={copied || undefined} onClick={share}>
        {copied
          ? <S key="ok" className="ok" w={2.4}><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></S>
          : <S key="share"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4" /><path d="m15.4 6.5-6.8 4" /></S>}
        <span>{copied ? 'Link disalin' : 'Bagikan'}</span>
      </button>
    </div>
  );
}

/* ---------- dokumentasi sesi + hapus foto ---------- */

export function PhotoCard({ id, caption }) {
  const [state, setState] = useState('shown'); // shown | busy | leaving | gone
  async function remove() {
    if (!window.confirm('Hapus foto sesi ini? Foto tidak bisa dikembalikan.')) return;
    setState('busy');
    const res = await fetch(`/api/session/${id}/photo`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      setState('shown');
      window.alert('Foto gagal dihapus, coba lagi.');
      return;
    }
    setState('leaving');
    setTimeout(() => setState('gone'), 420);
  }
  if (state === 'gone') return null;
  return (
    <div className="kk-collapse" data-leaving={state === 'leaving' || undefined}>
      <section className="kk-card kk-photo frost" data-reveal aria-label="Dokumentasi sesi">
        <span className="kk-frame"><img src={`/api/session/${id}/photo`} alt="Foto yang diambil kamera cermin saat sesi" width={144} height={108} /></span>
        <div className="kk-photo-text">
          <span className="kk-h3">Dokumentasi sesi</span>
          <span className="kk-muted sm">{caption}</span>
          <button type="button" className="kk-danger" data-ripple onClick={remove} disabled={state !== 'shown'}>
            <S size={16}><g className="lid"><path d="M4 7h16" /><path d="M9 7V4h6v3" /></g><path d="M10 11v6" /><path d="M14 11v6" /><path d="M6 7l1 13h10l1-13" /></S>
            <span>{state === 'shown' ? 'Hapus foto' : 'Menghapus…'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}

/* ---------- halaman "Menyiapkan hasilmu…" mengecek ulang tiap 3 detik ---------- */

export function AutoRefresh({ every = 3000 }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
