# Dashboard pantauan cermin kata kaca

Dashboard Streamlit untuk cermin latihan wawancara kata kaca: data sensor langsung, prediksi model,
kejadian aktuator (LED), riwayat sesi, metrik model, dan asisten **Tanya Wanca**.

Folder ini ada di dalam repo Next.js, sejajar dengan `app/`:

```
repo/
├── .streamlit/          config.toml (tema) + secrets.toml (lokal, jangan di-commit)
├── app/                 web Next.js
├── lib/
└── dashboard/           dashboard ini (app.py, data.py, ui.py, assets/, requirements.txt)
```

`.streamlit/` sengaja di akar repo: Streamlit Community Cloud menjalankan app dari akar repo, jadi config dan
secrets dibaca dari sana. Vercel mengabaikan folder `dashboard/` dan `.streamlit/`.

Data dibaca dari Upstash Redis yang sama dengan server web. Server web tidak perlu diubah.
Tanpa kredensial Redis, dashboard otomatis jalan di **mode simulasi** dan menandainya di layar.

## Jalankan lokal

Dari akar repo (bukan dari dalam `dashboard/`):

```bash
pip install -r dashboard/requirements.txt
cp .streamlit/secrets.toml.example .streamlit/secrets.toml   # isi kalau mau data asli
streamlit run dashboard/app.py
```

Butuh Streamlit 1.69 atau lebih baru (komponen v2: grafik berjalan tanpa berkedip).

## Deploy ke Streamlit Community Cloud

1. Push repo Next.js seperti biasa (folder `dashboard/` dan `.streamlit/` ikut).
2. share.streamlit.io → Create app → pilih repo yang sama, main file path `dashboard/app.py`.
   `dashboard/requirements.txt` otomatis dipakai.
3. Advanced settings → Secrets: tempel isi `secrets.toml.example` yang sudah diisi.
4. Pakai token Upstash **read-only** kalau ada; dashboard hanya membaca.

## Data yang dibaca

| Kunci Redis | Isi | Dipakai di |
|---|---|---|
| `tele:log` | telemetri alat, ±5 dtk sekali (POST `/api/telemetry`) | tab Langsung, kotak status |
| `results:index` + `result:<id>` | hasil sesi online | tab Riwayat sesi |
| `offline:log` | ringkasan sesi offline | tab Riwayat sesi |

### Nama field telemetri (cocokkan dengan firmware)

`data.py` → `normalisasi()` menerima beberapa nama untuk tiap field. Kalau firmware memakai nama lain,
tambahkan di situ.

| Arti | Nama yang diterima | Contoh nilai |
|---|---|---|
| Kelas arah pandang | `gaze`, `gazeClass`, `kelas`, `cls`, `class`, `label` (atau objek `gaze: {cls, conf}`) | `natap`, `lirik`, `nunduk`, `tidak_ada`, `ragu`, `cahaya_kurang` |
| Keyakinan | `conf`, `gazeConf`, `confidence` | `0.84` atau `84` |
| Probabilitas filler | `fillerProb` | `0–100` |
| Jumlah filler sesi | `filler`, `fillerCount` | `7` |
| Warna LED | `led`, `ledColor` | `hijau`/`kuning`/`merah`/`mati` (atau bahasa Inggris) |
| Layar alat | `screen`, `layar`, `state` | `jam`, `jawab`, `tanya`, `hasil`, `qr`, … |
| Nomor pertanyaan | `question`, `q`, `turn` | `3` |
| ID sesi | `session`, `sessionId` | |
| WiFi, memori, kamera | `rssi`, `heap`/`freeHeap`, `camFps`/`fps` | `-61`, `182000`, `0.75` |

Kalau firmware tidak mengirim `led`, dashboard menurunkannya sendiri: merah saat jumlah filler naik
(atau probabilitas ≥ 60% setelah < 36%), kuning saat melirik/menunduk dengan keyakinan ≥ 0,70 dua kiriman berturut-turut.

## Tanya Wanca

Memakai Groq (`GROQ_API_KEY`, model `openai/gpt-oss-120b`). Setiap pertanyaan dikirim bersama ringkasan
data dashboard saat itu, dan Wanca diminta hanya menjawab dari data itu. Tanpa kunci, tab ini nonaktif.

## Isi folder

- `app.py`: halaman, sidebar, tab, Tanya Wanca
- `data.py`: baca Redis, normalisasi telemetri, kejadian aktuator, simulasi
- `ui.py`: komponen tampilan + semua animasi (grafik berjalan, LED, maskot, angka menghitung)
- `model_info.py`: metrik model di tab Model ML (ganti `[ISI]` dengan angka dari Edge Impulse)
- `../.streamlit/config.toml` (akar repo): tema terang/gelap kata kaca

© alba membantai
