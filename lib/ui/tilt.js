'use client';

import { useEffect } from 'react';

const MAKS = 2.5; // derajat, sama dengan kotak skor di halaman hasil

/**
 * Hover kaca seperti kotak skor di halaman hasil: titik yang ditunjuk kursor sedikit terdorong ke belakang,
 * dan ada kilau putih lembut di sekitar kursor. Mengisi --rx/--ry (kemiringan) dan --mx/--my (posisi kursor).
 */
export function useTiltKaca(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const diam = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const move = (e) => {
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width;
      const y = (e.clientY - b.top) / b.height;
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      if (diam) return;
      el.style.setProperty('--ry', `${(x - 0.5) * 2 * MAKS}deg`);
      el.style.setProperty('--rx', `${(0.5 - y) * 2 * MAKS}deg`);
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
  }, [ref]);
}
