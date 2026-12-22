# Dataset suara filler

Rekaman dari halaman `/sim` (kartu "Dataset suara"). Tiap jawaban = 1 file WAV PCM 16-bit mono 16 kHz,
±0,5 dtk sebelum dan sesudah jawaban, tanpa normalisasi atau filter.

- Lokal (`npm run dev` tanpa `BLOB_READ_WRITE_TOKEN`): file langsung masuk `dataset/filler/A|B/`, metadata di `dataset/filler/metadata.jsonl`.
- Di Vercel: file disimpan privat di Vercel Blob. Unduh semuanya dengan
  `DEVICE_KEY=xxx node scripts/unduh-dataset.mjs https://alamat-web dataset-unduh/filler`
  (hasil: folder per grade + `metadata.csv` + `metadata.jsonl`; file yang sudah ada dilewati).

Server mengecek kualitas tiap file (`lib/dataset/kualitas.js`). Grade C atau gagal syarat wajib tidak disimpan,
hanya dicatat alasannya (lihat `GET /api/dataset` → `ditolak`).

Isi folder ini selain README dan .gitignore tidak ikut di-commit.
