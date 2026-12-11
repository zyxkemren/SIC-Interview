import { notFound } from 'next/navigation';
import { store } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const r = await store.getResult(id).catch(() => null);
  return { title: r ? `Hasil interview · ${r.job?.title}` : 'Hasil tidak ditemukan' };
}

function Ring({ value }) {
  const r = 74;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring">
      <svg width="168" height="168" viewBox="0 0 168 168" aria-hidden="true">
        <circle cx="84" cy="84" r={r} fill="none" stroke="#1c1c20" strokeWidth="10" />
        <circle cx="84" cy="84" r={r} fill="none" stroke="#f2f2f4" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      </svg>
      <div className="num">{value}</div>
    </div>
  );
}

const END_TEXT = { no_answer: 'tidak ada jawaban', left: 'meninggalkan cermin', stopped: 'dihentikan' };

function Tile({ label, value }) {
  return (
    <div className="tile">
      <div className="v">{value ?? '–'}</div>
      <div className="l">{label}</div>
      <div className="bar"><i style={{ width: `${value ?? 0}%` }} /></div>
    </div>
  );
}

export default async function ResultPage({ params }) {
  const { id } = await params;
  if (!/^[\w-]+$/.test(id)) notFound();
  const r = await store.getResult(id);
  if (!r) notFound();
  const s = r.scores;

  return (
    <main className="wrap">
      <section className="hero">
        <div className="eyebrow">Hasil latihan interview</div>
        <h1>{r.job?.title}{r.job?.company ? ` · ${r.job.company}` : ''}</h1>
        <div className="muted">
          {new Date(r.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })}
          {' · '}{Math.max(1, Math.round(r.durationSec / 60))} menit
        </div>
        <Ring value={s.overall} />
        <div className="muted">Skor keseluruhan (rata-rata semua aspek)</div>
      </section>

      <div className="tiles">
        <Tile label="Isi jawaban" value={s.content} />
        <Tile label="Adab menjawab" value={s.etiquette} />
        <Tile label="Kontak mata" value={s.eyeContact} />
        <Tile label="Kata pengisi" value={s.filler ?? null} />
      </div>
      {r.endReason && r.endReason !== 'timeout' && (
        <p className="muted" style={{ textAlign: 'center' }}>Sesi berhenti lebih awal ({END_TEXT[r.endReason] || r.endReason}).</p>
      )}

      <div className="card"><h2>Ringkasan</h2><p style={{ margin: 0 }}>{r.summary}</p></div>
      {r.etiquetteFeedback && (
        <div className="card"><h2>Adab menjawab</h2><p style={{ margin: 0 }}>{r.etiquetteFeedback}</p></div>
      )}

      {r.strengths?.length > 0 && (
        <div className="card"><h2>Kekuatan</h2><ul>{r.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
      )}
      {r.improvements?.length > 0 && (
        <div className="card"><h2>Perlu ditingkatkan</h2><ul>{r.improvements.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
      )}

      {r.turns.map((t) => (
        <div className="card" key={t.index}>
          <div className="q">{t.index}. {t.question}</div>
          <div className="a">{t.answer || <i>(tidak menjawab)</i>}</div>
          <div className="chips">
            <span className="chip">Skor {t.score ?? '–'}</span>
            <span className="chip">{t.metrics.wpm} kata/menit</span>
            {typeof t.fillerCount === 'number' && <span className="chip">{t.fillerCount}x eee/emm</span>}
            <span className="chip">{t.metrics.durationSec} detik</span>
          </div>
          {t.feedback && <div className="fb">{t.feedback}</div>}
          {t.tip && <div className="tip">Tips: {t.tip}</div>}
        </div>
      ))}
    </main>
  );
}
