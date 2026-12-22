import { SH } from '@/lib/ui/shapes';
import { getConfig } from '@/lib/config';
import { Brand, Footer } from './parts';
import { Motion } from './ui';
import '../result.css';

export default function ResultNotFound() {
  const days = Math.round(getConfig().interview.resultTtlSec / 86400);
  return (
    <div className="kk kk-simple">
      <div className="kk-bg" aria-hidden="true" />
      <header className="kk-header"><Brand /></header>
      <main className="kk-center">
        <div className="kk-broken">
          <svg viewBox="25 25 330 330" aria-hidden="true"><path className="m3 kk-tint" d={SH.pentagon} /></svg>
          <svg className="kk-broken-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 14a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.6l-1.1 1.1" /><path d="M14 10a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.6l1.1-1.1" /><path d="M3 3l18 18" />
          </svg>
        </div>
        <div className="kk-stack">
          <h1>Hasil tidak ditemukan</h1>
          <p className="kk-muted">Link ini sudah kedaluwarsa atau tidak lengkap. Hasil latihan disimpan selama {days} hari setelah sesi.</p>
        </div>
        <div className="kk-card kk-tips">
          <span className="kk-h3">Yang bisa kamu coba</span>
          <ul>
            <li>Scan ulang QR yang muncul di cermin setelah sesi.</li>
            <li>Pastikan link tersalin utuh sampai akhir.</li>
            <li>Mulai sesi baru di cermin kata kaca.</li>
          </ul>
        </div>
        <a href="/" className="kk-btn primary wide" data-ripple>Tentang kata kaca</a>
      </main>
      <Footer />
      <Motion />
    </div>
  );
}
