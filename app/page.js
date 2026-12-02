export default function Home() {
  return (
    <main className="wrap">
      <div className="eyebrow">Interview Mirror · SIC Batch 8</div>
      <h1 style={{ fontWeight: 500 }}>Server & website hasil</h1>
      <p className="muted">
        Scan kode QR di cermin setelah sesi selesai untuk melihat hasil latihanmu di sini.
      </p>
      <div className="card">
        <h2>Untuk tim</h2>
        <ul>
          <li><a href="/sim">Simulator cermin</a> — tes alur interview pakai mic laptop/HP</li>
          <li><a href="/api/health">Status server</a></li>
        </ul>
      </div>
    </main>
  );
}
