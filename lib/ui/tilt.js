'use client';

import { useEffect } from 'react';

const MAKS = 6; // derajat kemiringan paling jauh

/**
 * Kaca yang sedang di-hover terdorong sedikit ke belakang di titik kursor (tilt 3D),
 * dan menyala di sekitar kursornya. Mengisi CSS var di elemen:
 * --rx/--ry (kemiringan), --gx/--gy (posisi kursor), --dx/--dy (-1..1, arah sinar keluar).
 */
export function useTiltKaca(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const diam = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let kotak = null;
    let raf = 0;
    let tx = 0.5, ty = 0.5, x = 0.5, y = 0.5;
    // kotak diukur saat kursor masuk (kaca belum miring), jadi posisi tidak goyang ikut kemiringannya
    const ukur = () => { kotak = el.getBoundingClientRect(); };
    const pasang = () => {
      el.style.setProperty('--gx', `${(x * 100).toFixed(2)}%`);
      el.style.setProperty('--gy', `${(y * 100).toFixed(2)}%`);
      el.style.setProperty('--dx', ((x - 0.5) * 2).toFixed(3));
      el.style.setProperty('--dy', ((y - 0.5) * 2).toFixed(3));
      if (!diam) {
        // titik yang ditunjuk kursor yang terdorong ke belakang
        el.style.setProperty('--rx', `${((0.5 - y) * 2 * MAKS).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((x - 0.5) * 2 * MAKS).toFixed(2)}deg`);
      }
    };
    const jalan = () => {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      pasang();
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(jalan) : 0;
    };
    const masuk = (e) => {
      if (e.pointerType === 'touch') return;
      ukur();
      tx = x = (e.clientX - kotak.left) / kotak.width;
      ty = y = (e.clientY - kotak.top) / kotak.height;
      pasang();
      el.dataset.hover = '';
    };
    const gerak = (e) => {
      if (e.pointerType === 'touch') return;
      if (!kotak) masuk(e);
      tx = Math.min(1, Math.max(0, (e.clientX - kotak.left) / kotak.width));
      ty = Math.min(1, Math.max(0, (e.clientY - kotak.top) / kotak.height));
      if (!raf) raf = requestAnimationFrame(jalan);
    };
    const keluar = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      kotak = null;
      delete el.dataset.hover;
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    el.addEventListener('pointerenter', masuk);
    el.addEventListener('pointermove', gerak);
    el.addEventListener('pointerleave', keluar);
    window.addEventListener('scroll', keluar, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerenter', masuk);
      el.removeEventListener('pointermove', gerak);
      el.removeEventListener('pointerleave', keluar);
      window.removeEventListener('scroll', keluar);
    };
  }, [ref]);
}
