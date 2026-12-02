# SIC Mirror — Server & Website Hasil (Vercel)

Satu project Next.js berisi:
- **API untuk cermin.** ESP32 tersambung langsung lewat WiFi (tanpa laptop), satu request HTTP per giliran.
- **Website hasil** (`/r/<id>`) yang dibuka lewat QR.
- **Simulator** (`/sim`) untuk tes alur tanpa hardware.

```
ESP32-CAM (model on-device: kontak mata, gestur) ──UART──┐
ESP32-S3  (model on-device: perintah suara, akhir bicara)┴─WiFi/HTTPS─► Vercel (project ini)
                                                                         ├─ Groq: LLM gpt-oss-120b + Whisper
                                                                         ├─ Gemini: LLM cadangan + baca poster
                                                                         ├─ Fish Audio S2.1 Pro (Ratih), cadangan Edge TTS
                                                                         └─ Upstash Redis: sesi & hasil
```

## 1. Jalankan lokal

```bash
npm install
cp .env.example .env.local   # isi GROQ_API_KEY, GEMINI_API_KEY, FISH_API_KEY, FISH_VOICE_ID
npm run dev
```

Buka http://localhost:3000/sim. Tanpa Upstash, data disimpan di memori (hilang kalau server restart). Itu cukup untuk dev.

`npm run dry` menjalankan satu sesi penuh dengan AI palsu (tanpa internet), untuk mengecek logika.

## 2. Deploy ke Vercel

1. Push folder ini ke GitHub, lalu di Vercel klik **Add New → Project** dan import repo-nya.
2. **Storage → Marketplace → Upstash (Redis)** → Create → hubungkan ke project. Env Redis otomatis terisi.
3. **Settings → Environment Variables**: isi semua yang ada di `.env.example`. Wajib: `DEVICE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `FISH_API_KEY`, `FISH_VOICE_ID`.
4. Redeploy. Cek `https://<project>.vercel.app/api/health`: semua provider harus muncul dan `store` harus `upstash`.

Region fungsi diset ke Singapura (`vercel.json`) supaya cepat dari Indonesia.

## 3. Protokol untuk firmware ESP32-S3

Semua request ke `/api/session/*` wajib membawa header `x-device-key: <DEVICE_KEY>`.

**Saat menyala:**
1. `GET /api/health` (sekalian "membangunkan" server).
2. `GET /api/fillers` → unduh semua `url` di dalamnya ke LittleFS (klip "Oke.", "Baik.", dst. suara Ratih). Cukup sekali; simpan di flash.

**Mulai sesi** (setelah gestur ✋ / perintah "mulai"):
```
POST /api/session/start
→ { "sessionId": "abc123", "phase": "job", "say": { "text": "...", "url": "https://.../api/tts/xyz.mp3" } }
```

**Setiap giliran:**
1. Tampilkan `say.text` sebagai subtitle, lalu putar `say.url` (ESP32-audioI2S: `audio.connecttohost(url)`).
2. Begitu audio selesai, **langsung** rekam mic (tanpa menunggu tombol).
3. Begitu kandidat diam **±1,5 detik** (atau gestur 👍): hentikan rekaman, **putar satu klip filler acak dari LittleFS**, dan kirim rekamannya:
```
POST /api/session/<sessionId>/turn
Content-Type: audio/pcm            ← PCM 16-bit mono mentah (atau audio/wav)
x-sample-rate: 16000
x-vision: {"eyeContactPct":72,"composure":80,"faceVisiblePct":95}   ← opsional, dari ESP32-CAM, khusus jawaban
<body: data audio>
```
- Di fase `job`, body boleh berupa **foto poster** (`Content-Type: image/jpeg`).
- Kalau tidak ada suara sama sekali, kirim body kosong.

Respon:
```json
{
  "phase": "answer",                       // "answer" = lanjut, "done" = selesai
  "caption": "transkrip jawaban barusan",
  "question": { "index": 2, "final": false, "text": "..." },
  "time": { "elapsedSec": 95, "targetSec": 600, "timeLeftSec": 505 },
  "say": { "text": "...", "url": "https://.../api/tts/....mp3" },
  "result": { "url": "https://.../r/abc123", "score": 74 }   // hanya saat phase = "done"
}
```
4. Putar `say.url` begitu respon datang (audio dialirkan/streaming, jadi suara mulai sebelum file selesai dibuat), lalu kembali ke langkah 2.
5. Ulangi sampai `phase` = `"done"`, lalu tampilkan QR dari `result.url` (library `ricmoo/QRCode`) dan putar `say.url` terakhir.

**Supaya terasa langsung nanya lagi**

| Tahap setelah kandidat diam | Perkiraan |
|---|---|
| Klip "Oke." diputar dari flash ESP | 0 dtk (instan) |
| Upload audio + Whisper | 0,5–1,5 dtk |
| gpt-oss-120b membuat pertanyaan | 1–2 dtk |
| Suara Ratih mulai terdengar (streaming) | 0,5–1 dtk |

Jadi kandidat langsung dapat tanggapan, dan pertanyaan berikutnya menyusul sekitar 2–4 detik kemudian. Jeda diam 1,5 detik bisa diatur. Terlalu pendek berarti kandidat yang sedang berpikir bakal terpotong. Nanti model "deteksi selesai bicara" buatan tim di ESP bisa membuat keputusan ini lebih pintar daripada sekadar menghitung diam.

Audio `say.url` dikirim dengan *chunked transfer* (tanpa `Content-Length`). Library ESP32-audioI2S mendukung ini, tapi tetap cek di firmware kalian.

**Batas penting**
- Body maksimal **4,5 MB** (batas Vercel). 2 menit PCM 16 kHz ≈ 3,8 MB → aman.
- Respon giliran terakhir bisa makan 10–20 detik karena ada penilaian. Set timeout HTTP di ESP minimal 60 detik.
- URL audio berlaku 1 jam.

## 4. Data dari ESP32-CAM (`x-vision`)

Dihitung oleh model on-device (dilatih tim) selama kandidat menjawab, lalu diteruskan ESP32-S3 bersama audio:

| Field | Arti |
|---|---|
| `eyeContactPct` | % frame dengan wajah menatap kamera |
| `composure` | 0–100, makin tinggi makin tenang/tidak kaku |
| `faceVisiblePct` | % frame wajah terlihat |

Peringatan di layar ("tatap kamera" dan sejenisnya) diputuskan langsung di perangkat, tidak lewat server.

## 5. Instruksi default interviewer

Kepribadian, gaya bicara, dan aturan untuk model ada di **`lib/interview/instructions.js`**:
- `INTERVIEWER_NAME`: nama interviewer (default **Ratih**, sesuai suaranya).
- `INTERVIEWER_INSTRUCTIONS`: dipasang di depan setiap permintaan pembuatan pertanyaan.
- `EVALUATOR_INSTRUCTIONS`: cara menilai jawaban di akhir sesi.

Ubah teksnya, lalu deploy ulang. Aturan teknis (format JSON, maksimal 40 kata, tidak membuka dengan "oke") ada di `lib/interview/prompts.js`. Daftar klip filler juga ada di sana (`FILLERS`).

## 6. Skor

| Komponen | Bobot | Sumber |
|---|---|---|
| Isi jawaban | 50% | LLM menilai transkrip |
| Cara bicara | 20% | tempo, kata pengisi, jeda (dari Whisper) |
| Kontak mata | 20% | `x-vision` |
| Ketenangan | 10% | `x-vision` |

Komponen yang datanya tidak ada (mis. belum ada `x-vision`) tidak ikut dihitung. Bobot diatur di `lib/interview/metrics.js`, prompt di `lib/interview/prompts.js`.

## Struktur

```
app/api/session/start/route.js       mulai sesi
app/api/session/[id]/turn/route.js   satu giliran (audio/foto → pertanyaan berikutnya / hasil)
app/api/tts/[id]/route.js            MP3 suara Ratih (streaming dari Fish Audio, lalu di-cache)
app/api/fillers/                     klip tanggapan singkat ("Oke.", "Baik.")
app/api/health/route.js              status konfigurasi
app/r/[id]/page.js                   halaman hasil (tujuan QR)
app/sim/page.js                      simulator cermin
lib/interview/engine.js              alur interview (tanpa state di memori)
lib/interview/instructions.js        instruksi default interviewer & penilai ← ubah di sini
lib/interview/prompts.js             prompt LLM, kalimat tetap, daftar filler
lib/interview/metrics.js             metrik & rumus skor
lib/providers/{llm,stt,tts}.js       Groq/Gemini, Whisper, Fish Audio/Edge
lib/store.js                         Upstash Redis (REST) / memori
```
