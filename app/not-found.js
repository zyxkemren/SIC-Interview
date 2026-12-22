import { Brand } from './r/[id]/parts';
import { Motion } from './r/[id]/ui';
import { Angka404 } from './home';
import './r/result.css';
import './home.css';
import './not-found.css';

export const metadata = { title: 'Halaman tidak ditemukan · kata kaca' };

// 404 untuk semua alamat yang tidak ada. Link hasil yang salah (/r/...) punya halamannya sendiri di r/[id]/not-found.js
export default function NotFound() {
  return (
    <div className="kk hm nf">
      <div className="kk-bg" aria-hidden="true" />
      <header className="kk-header hm-header"><Brand /></header>
      <main>
        <Angka404 />
        <div className="nf-teks">
          <h1><span className="kk-sr">404: </span>Halaman ini nggak ada pantulannya</h1>
          <p>Mungkin alamatnya salah ketik, atau halamannya sudah dipindah.</p>
          <div className="nf-tombol">
            <a href="/" className="kk-btn primary hm-btn" data-ripple>Ke halaman utama</a>
            <a href="/r/contoh" className="kk-btn hm-btn" data-ripple>Lihat contoh hasil</a>
          </div>
        </div>
      </main>
      <footer className="kk-footer">© alba membantai</footer>
      <Motion />
    </div>
  );
}
