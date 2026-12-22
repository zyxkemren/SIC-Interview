import { SH } from '@/lib/ui/shapes';
import { Brand } from './r/[id]/parts';
import { Motion, Ring } from './r/[id]/ui';
import { Cermin, Sesi, KontakMata, Senter } from './home';
import './r/result.css';
import './home.css';

export const metadata = {
  title: 'kata kaca · latihan interview di depan cermin',
  description: 'Cermin pintar untuk latihan interview kerja: Wanca bertanya, kamu menjawab, lalu skor dan tipsnya bisa dibuka di HP.',
};

export const viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#DDEDF6' },
    { media: '(prefers-color-scheme: dark)', color: '#1A2228' },
  ],
};

const HASIL = '/r/contoh';

// Untuk memasang foto: taruh file di public/tim/, lalu isi `foto` dengan '/tim/nama.jpg'
const TIM = [
  { nama: 'Azzam Putra Rivana', peran: 'Team Leader', foto: null },
  { nama: 'Daffa Adli Putra Umardani', peran: 'Software Developer & Creative Director', foto: null },
  { nama: 'Alief Fathu Ramadhan', peran: 'Lead Writer Journal', foto: null },
  { nama: 'Muhammad Azka Sulistio', peran: 'Hardware Technician', foto: null },
];

const Bentuk = ({ s, size = 28, delay = 0 }) => (
  <svg className="hm-bentuk" viewBox="0 0 380 380" width={size} height={size} aria-hidden="true"><path className="m3" d={SH[s]} style={{ animationDelay: `${delay}s` }} /></svg>
);

const Judul = ({ children, sub }) => (
  <div className="hm-judul frost" data-reveal><h2>{children}</h2><p>{sub}</p></div>
);

function Aspek({ i, bentuk, lebar, judul, teks, sumber, children }) {
  return (
    <article className={`hm-aspek frost a${i} ${lebar}`} data-reveal style={{ '--i': i % 2 }}>
      <div className="hm-aspek-kepala"><div><h3>{judul}</h3><p>{teks}</p></div><Bentuk s={bentuk} size={38} delay={-i * 2.2} /></div>
      {children}
      <span className="hm-tag">{sumber}</span>
    </article>
  );
}

const Baris = ({ s, a, judul, teks }) => (
  <li className={a}><Bentuk s={s} size={26} delay={-s.length * 1.9} /><span><b>{judul}</b><small>{teks}</small></span></li>
);

const Mini = ({ i, nama, nilai }) => (
  <div className={`hm-mini a${i}`}><span>{nama}<b>{nilai}</b></span><div className="kk-bar thin"><i style={{ width: `${nilai}%` }} /></div></div>
);

const huruf = [...'kata kaca'];

export default function Home() {
  return (
    <div className="kk hm">
      <div className="kk-bg" aria-hidden="true" />

      <header className="kk-header hm-header">
        <Brand />
        <nav aria-label="Navigasi utama">
          <a href="#cara-kerja">Cara kerja</a>
          <a href="#dinilai">Yang dinilai</a>
          <a href="#tim">Tim</a>
          <a href={HASIL} className="kk-btn hm-btn kecil" data-ripple>Contoh hasil</a>
        </nav>
      </header>

      <main>
        <section className="hm-hero">
          <div className="hm-hero-teks">
            <div className="hm-nama">
              <h1 aria-label="kata kaca">{huruf.map((h, i) => <span key={i} aria-hidden="true" style={{ '--i': i }}>{h}</span>)}</h1>
              <div className="hm-pantul" aria-hidden="true"><span>kata kaca</span></div>
            </div>
            <p>Latihan interview, cukup di depan cermin.</p>
            <a href="#cara-kerja" className="kk-btn primary hm-btn" data-ripple>Lihat cara kerjanya</a>
          </div>
          <Cermin />
        </section>

        <section id="cara-kerja" className="hm-bagian">
          <Judul sub="Tanpa aplikasi dan tanpa daftar akun.">Satu sesi, lima menit</Judul>
          <Sesi />
        </section>

        <section id="dinilai" className="hm-bagian">
          <Judul sub="Skor akhir adalah rata-rata dari empat hal ini.">Apa yang kamu katakan, dan caramu mengatakannya</Judul>
          <div className="hm-bento">
            <Aspek i={2} bentuk="gem" lebar="b7" judul="Kontak mata" teks="Seberapa lama kamu menatap kamera saat menjawab." sumber="Dihitung kamera cermin">
              <KontakMata />
            </Aspek>
            <Aspek i={3} bentuk="pentagon" lebar="b5" judul="Kata pengisi" teks="Seberapa sering “eee” dan “emm” muncul." sumber="Dihitung mikrofon cermin">
              <p className="hm-kutip besar">“Jadi <mark>eee</mark> waktu itu saya <mark>emm</mark> mulai dari merapikan datanya dulu.”</p>
            </Aspek>
            <Aspek i={0} bentuk="cookie9" lebar="b5" judul="Isi jawaban" teks="Nyambung dengan pertanyaan dan punya contoh nyata." sumber="Dinilai AI">
              <div><p className="hm-kutip">“Waktu magang saya membuat dashboard stok. Pengecekan <mark className="sapu">turun dari dua jam jadi dua puluh menit</mark>.”</p><p className="hm-kecil">Relevan, runtut, ada hasil yang terukur.</p></div>
            </Aspek>
            <Aspek i={1} bentuk="clover4" lebar="b7" judul="Adab menjawab" teks="Salam, sopan, dan tidak memotong pertanyaan." sumber="Dinilai AI">
              <div className="hm-obrolan"><span>Silakan perkenalkan dirimu.</span><span className="aku">Selamat siang, terima kasih atas kesempatannya.</span></div>
            </Aspek>
          </div>
        </section>

        <section className="hm-bagian">
          <Judul sub="Model arah pandang dan kata pengisi kami latih sendiri, dan tetap jalan tanpa internet.">Yang bekerja di balik kaca</Judul>
          <div className="hm-dua">
            <div className="hm-daftar-kartu tua frost" data-reveal><h3>Di dalam cermin</h3><ul><Baris s="gem" a="a2" judul="Kamera" teks="Membaca arah pandang" /><Baris s="clover8" a="a3" judul="Mikrofon" teks="Menangkap jawaban dan kata pengisi" /><Baris s="cookie9" a="a0" judul="ESP32-S3" teks="Menjalankan layar, suara, dan lampu" /></ul></div>
            <div className="hm-daftar-kartu frost" data-reveal style={{ '--i': 1 }}><h3>Di cloud</h3><ul><Baris s="clover4" a="a1" judul="Pertanyaan Wanca" teks="Lanjutannya mengikuti jawabanmu" /><Baris s="cookie7" a="a0" judul="Isi dan adab jawaban" teks="Dinilai dari transkripnya" /><Baris s="pentagon" a="a3" judul="Halaman hasil" teks="Dibuka lewat QR di cermin" /></ul></div>
          </div>
        </section>

        <section className="hm-hasil frost" data-reveal>
          <div className="hm-hasil-teks">
            <h2>Bawa pulang hasilnya</h2>
            <p>Skor, transkrip jawaban, dan satu tips dari Wanca untuk tiap pertanyaan.</p>
            <a href={HASIL} className="kk-btn primary hm-btn" data-ripple>Lihat contoh hasil</a>
          </div>
          <div className="hm-hp">
            <div className="hm-hp-layar">
              <div className="hm-hp-merek"><Brand plain /></div>
              <Senter className="hm-hp-skor"><Ring score={82} label="SKOR AKHIR" /><b>Bagus! Tinggal poles kontak mata.</b></Senter>
              <div className="hm-hp-aspek"><Mini i={0} nama="Isi jawaban" nilai={85} /><Mini i={1} nama="Adab menjawab" nilai={90} /><Mini i={2} nama="Kontak mata" nilai={72} /></div>
            </div>
          </div>
        </section>

        <section id="tim" className="hm-bagian">
          <Judul sub="Tim alba membantai, Samsung Innovation Campus Batch 8.">Orang di balik cermin</Judul>
          <ul className="hm-tim">
            {TIM.map((o, i) => (
              <li key={o.nama} className={`frost a${i}`} data-reveal style={{ '--i': i }}>
                <span className="hm-foto">
                  {o.foto
                    ? <img src={o.foto} alt={`Foto ${o.nama}`} width={76} height={76} loading="lazy" />
                    : <><svg viewBox="0 0 380 380" aria-hidden="true"><path className="m3big" d={SH.cookie9} style={{ animationDelay: `${-i * 5}s` }} /></svg><b aria-hidden="true">{o.nama[0]}</b></>}
                </span>
                <span><b>{o.nama}</b><small>{o.peran}</small></span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="hm-footer"><Brand plain /><span>© alba membantai</span></footer>
      <Motion />
    </div>
  );
}
