import { notFound } from 'next/navigation';
import { store, getRaw } from '@/lib/store';
import { SH, ASPECT_SHAPES } from '@/lib/ui/shapes';
import { formatDate, formatDuration, aspects, headline, endedText, scoreTone } from '@/lib/ui/result';
import { CONTOH, CONTOH_ID } from '@/lib/ui/contoh';
import { Questions, Actions, PhotoCard, AutoRefresh, Ring, GlassHero, Count, Motion, ScrollFade } from './ui';
import { Brand, Footer } from './parts';
import '../result.css';

export const dynamic = 'force-dynamic';

export const viewport = {
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#E8F3F8' },
    { media: '(prefers-color-scheme: dark)', color: '#1B1C1C' },
  ],
};

export async function generateMetadata({ params }) {
  const { id } = await params;
  const r = id === CONTOH_ID ? CONTOH : /^[\w-]+$/.test(id) ? await store.getResult(id).catch(() => null) : null;
  return { title: r ? `Hasil latihan · ${r.job?.title || 'interview'} · kata kaca` : 'kata kaca' };
}

const Info = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></svg>
);
const AspIcon = ({ i, size }) => (
  <svg viewBox="0 0 380 380" width={size} height={size} aria-hidden="true" className="kk-aicon"><path className="m3" d={SH[ASPECT_SHAPES[i]]} style={{ animationDelay: `${-(i + 1) * 2}s` }} /></svg>
);

function AspectCards({ list }) {
  return (
    <div className="kk-acards">
      {list.map((a, i) => (
        <div className={`kk-acard frost a${i}`} data-reveal key={a.key} style={{ '--i': i }}>
          <div className="kk-arow"><AspIcon i={i} size={28} /><Count to={a.val} className="kk-aval" /></div>
          <span className="kk-aname">{a.name}</span>
          <div className="kk-bar"><i style={{ width: `${a.val ?? 0}%` }} /></div>
          <span className="kk-anote">{a.note}</span>
          <span className="kk-tag"><Info />{a.src}</span>
        </div>
      ))}
    </div>
  );
}

function AspectSection({ list, className = '' }) {
  return (
    <section className={`kk-aspects-m ${className}`}>
      <h2>Rincian aspek</h2>
      <p className="kk-muted xs">Skor akhir = rata-rata aspek yang dinilai. Arahkan perhatian ke aspek dengan skor terendah.</p>
      <AspectCards list={list} />
    </section>
  );
}

function AspectList({ list }) {
  return (
    <section className="kk-card kk-alist frost" aria-label="Rincian aspek">
      <div className="kk-alist-head"><h2>Rincian aspek</h2><span className="kk-muted sm">Skor akhir = rata-rata aspek yang dinilai</span></div>
      {list.map((a, i) => (
        <div className={`kk-arow2 a${i}`} key={a.key} style={{ '--i': i }}>
          <AspIcon i={i} size={30} />
          <div className="kk-arow2-body">
            <div className="kk-between"><span className="kk-aname">{a.name}</span><Count to={a.val} className="kk-aval sm" /></div>
            <div className="kk-bar thin"><i style={{ width: `${a.val ?? 0}%` }} /></div>
            <div className="kk-between kk-ameta"><span className="kk-anote">{a.note}</span><span className="kk-tag"><Info />{a.src}</span></div>
          </div>
        </div>
      ))}
    </section>
  );
}

const Check = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
const Arrow = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>);

// ringkasan ditulis beberapa detik setelah sesi selesai; lewat 2 menit dianggap gagal
const waitingSummary = (r) => Boolean(r.summaryPending) && Date.now() - Date.parse(r.createdAt) < 120000;

function Wanca({ r }) {
  const has = r.strengths?.length || r.improvements?.length;
  return (
    <section className="kk-card kk-wanca frost" data-reveal>
      <div className="kk-wanca-head">
        <svg viewBox="0 0 380 380" width="44" height="44" aria-hidden="true">
          <defs><linearGradient id="kkWanca" x1="0" y1="0" x2="1" y2="1"><stop offset="0" className="kk-w-a" /><stop offset="1" className="kk-w-b" /></linearGradient></defs>
          <path className="m3" d={SH.cookie7} fill="url(#kkWanca)" />
        </svg>
        <div><span className="kk-h3">Catatan dari Wanca</span><span className="kk-muted sm">{r.summary || (waitingSummary(r) ? 'Wanca sedang menulis catatannya, tunggu beberapa detik…' : 'Ringkasan dari seluruh jawabanmu.')}</span></div>
      </div>
      {has ? (
        <div className="kk-wanca-grid">
          {r.strengths?.length > 0 && (
            <div className="kk-box good"><span className="kk-box-title"><Check />Kekuatan</span><ul>{r.strengths.map((x, i) => <li key={i} style={{ '--i': i }}>{x}</li>)}</ul></div>
          )}
          {r.improvements?.length > 0 && (
            <div className="kk-box blue"><span className="kk-box-title"><Arrow />Perlu dilatih</span><ul>{r.improvements.map((x, i) => <li key={i} style={{ '--i': i }}>{x}</li>)}</ul></div>
          )}
        </div>
      ) : null}
      {r.etiquetteFeedback && <p className="kk-muted sm kk-etq"><b>Adab menjawab:</b> {r.etiquetteFeedback}</p>}
    </section>
  );
}

function Banner({ text }) {
  return (
    <section className="kk-banner frost" role="status">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" /></svg>
      <div><b>Sesi berhenti lebih awal</b><span>{text}</span></div>
    </section>
  );
}

function LoadingView() {
  return (
    <div className="kk kk-simple">
      <div className="kk-bg" aria-hidden="true" />
      <header className="kk-header"><Brand /></header>
      <main className="kk-center">
        <div className="kk-loader">
          <svg className="spin" viewBox="25 25 330 330" aria-hidden="true"><path className="m3 kk-tint" d={SH.cookie9} /></svg>
          <svg className="kk-loader-in" viewBox="0 0 380 380" aria-hidden="true"><path className="m3 kk-accent-fill" d={SH.pentagon} style={{ animationDelay: '-3s' }} /></svg>
        </div>
        <div className="kk-stack">
          <h1>Menyiapkan hasilmu<span className="kk-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></h1>
          <p className="kk-muted">Wanca sedang menilai jawabanmu.<br />Biasanya cuma butuh 10–20 detik.</p>
        </div>
        <div className="kk-progress" role="progressbar" aria-label="Memuat hasil"><i /></div>
      </main>
      <p className="kk-muted sm kk-centertext">Jangan tutup halaman ini. Hasil akan muncul otomatis.</p>
      <Footer />
      <AutoRefresh />
      <Motion />
    </div>
  );
}

export default async function ResultPage({ params }) {
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) notFound();
  const r = id === CONTOH_ID ? CONTOH : await store.getResult(id);
  if (!r) {
    const s = await store.getSession(id).catch(() => null);
    if (s && s.phase !== 'done') return <LoadingView />;
    notFound();
  }

  const list = aspects(r);
  const when = formatDate(r.createdAt);
  const hasPhoto = id !== CONTOH_ID && Boolean(await getRaw(`photo:${id}`).catch(() => null));
  const total = r.turns?.length ?? 0;
  const score = r.scores?.overall ?? 0;
  const title = headline(r, list);
  const jobTitle = r.job?.title || 'Latihan interview';
  const sub = r.job?.company ? `Hasil latihan interview · ${r.job.company}` : 'Hasil latihan interview';
  const chips = r.endedEarly
    ? [{ t: 'Dihentikan', c: 'warn' }, { t: `${r.turns.filter((t) => t.answer).length} dari ${total} pertanyaan`, c: 'blue' }, { t: formatDuration(r.durationSec), c: 'blue' }]
    : [{ t: formatDuration(r.durationSec), c: 'blue' }, { t: `${total} pertanyaan`, c: 'teal' }, { t: 'Selesai normal', c: 'green' }];

  const questions = (r.turns || []).map((t) => {
    const qc = [];
    if (typeof t.eyeContactPct === 'number') qc.push({ t: `Kontak mata ${t.eyeContactPct}%`, c: 'blue' });
    if (typeof t.fillerCount === 'number') qc.push({ t: `Kata pengisi ${t.fillerCount}×`, c: 'teal' });
    if (t.metrics?.wpm) qc.push({ t: `${t.metrics.wpm} kata/menit`, c: 'blue' });
    return { index: t.index, question: t.question, feedback: t.feedback, score: t.score, tone: scoreTone(t.score), answer: t.answer, tip: t.tip, chips: qc };
  });

  return (
    <div className="kk kk-result">
      {waitingSummary(r) && <meta httpEquiv="refresh" content="5" />}
      <div className="kk-bg" aria-hidden="true" />
      <header className="kk-header">
        <Brand />
        <div className="kk-header-right">
          <span className="kk-pill">{when.both}</span>
          <span className="kk-pill desk">{id === CONTOH_ID ? 'Contoh hasil' : `Sesi #${id}`}</span>
          <div className="desk"><Actions title={`Hasil latihan interview · ${jobTitle}`} size="sm" /></div>
        </div>
      </header>

      <div className="kk-cols">
        <div className="kk-left">
          {r.endedEarly && <div className="mob"><Banner text={endedText(r)} /></div>}
          <GlassHero>
            <div className="kk-who"><span className="kk-muted sm">{sub}</span><span className="kk-job">{jobTitle}</span></div>
            <Ring score={score} label={r.endedEarly ? 'SEMENTARA' : 'SKOR AKHIR'} celebrate={!r.endedEarly && score >= 80} />
            <div className="kk-herotext">
              <h1 className="kk-title">{title.split(' ').map((w, i) => <span key={i} style={{ '--i': i }}>{w} </span>)}</h1>
              <div className="kk-chips">{chips.map((c, i) => <span key={c.t} className={`kk-chip pop ${c.c}`} style={{ '--i': i }}>{c.t}</span>)}</div>
            </div>
          </GlassHero>

          <AspectSection list={list} />
          <AspectList list={list} />
        </div>

        <ScrollFade>
          {r.endedEarly && <div className="desk"><Banner text={endedText(r)} /></div>}
          {/* layar pendek (laptop dengan scale 125-150%): rincian aspek pindah ke sini supaya sisi kiri tidak berdesakan */}
          <AspectSection list={list} className="in-right" />
          <Wanca r={r} />
          {questions.length > 0 && (
            <section className="kk-card kk-qcard frost" style={{ '--i': 1 }} aria-label="Detail per pertanyaan">
              <div className="kk-between kk-qhead"><h2>Per pertanyaan</h2><span className="kk-chip blue">{questions.length} pertanyaan</span></div>
              <Questions items={questions} />
            </section>
          )}
          {hasPhoto && <PhotoCard id={id} caption={`Diambil kamera cermin · ${when.date}, ${when.time}`} />}
          <div className="mob"><Actions title={`Hasil latihan interview · ${jobTitle}`} /></div>
          <Footer />
        </ScrollFade>
      </div>
      <Motion />
    </div>
  );
}
