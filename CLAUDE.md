# Konteks Proyek: Interview Mirror (Samsung Innovation Campus Batch 8)

> Untuk Claude: baca file ini dulu sebelum mengerjakan apa pun. Jawab dalam **Bahasa Indonesia santai (lu/gua)**.
> User jago **Node.js & Next.js**, bisa sedikit **Python**, dan **baru pertama kali pegang ESP32/Arduino**,
> jadi jelaskan hal-hal firmware/hardware dengan lebih detail. Utamakan layanan **gratis tanpa kartu kredit**.

## 1. Apa yang dibuat

**Interview Mirror**: cermin pintar untuk latihan interview kerja sendirian. Tema lomba SIC Batch 8 adalah masalah sosial (lapangan kerja/ketimpangan di Indonesia). Tim sedang mengerjakan studi kasus SIC 8 Stage 3.

Alur pengguna:
1. Kandidat duduk di depan cermin dan memulai sesi (gestur ✋ / perintah suara).
2. Kandidat **menyebutkan posisi pekerjaan**, atau **menunjukkan poster lowongan** ke kamera (dibaca AI vision).
3. Interviewer AI bernama **Ratih** mengajukan **5 pertanyaan yang adaptif**. Pertanyaannya bukan template: bisa follow-up kalau jawaban dangkal, atau pindah ke skill lain dari lowongan.
4. Begitu kandidat selesai bicara, cermin **langsung** menanggapi ("Oke.") dan mengajukan pertanyaan berikutnya.
5. Selama menjawab, kamera memantau **kontak mata & bahasa tubuh**. Peringatan muncul di layar kalau perlu.
6. Akhir sesi: skor keseluruhan dan **QR code** ke website hasil (statistik, skor per jawaban, feedback).

## 2. Aturan lomba (penting, sudah dikonfirmasi user)

- **Laptop TIDAK boleh jadi sistem/server cermin** (tidak boleh ada kabel ke laptop). Cermin harus berdiri sendiri. Laptop hanya untuk ngoding dan melatih model.
- **AI API cloud boleh dipakai, tapi TIDAK menambah nilai** dari juri.
- Nilai tambah datang dari **model AI yang dilatih tim sendiri dan jalan di perangkat (ESP)**.
- LLM interviewer tidak mungkin jalan di ESP32 (8 MB PSRAM). Strateginya: **AI berat (bahasa) di cloud, AI buatan sendiri (bahasa tubuh, suara) di ESP.**

## 3. Hardware (status per 28 Nov 2026)

| Komponen | Status |
|---|---|
| **ESP32-S3-WROOM-1 N16R8** (16 MB flash, 8 MB PSRAM) | board utama: WiFi, audio, layar |
| **Mic INMP441** (I2S) | ke ESP32-S3, sedang dirakit di bench |
| **Amp MAX98357A** (I2S) + speaker | ke ESP32-S3, sedang dirakit di bench |
| **Layar TFT 4" SPI ST7796, 480×320** | **diduga rusak** (nyala putih, tidak pernah tampil warna, sempat jatuh). Perakitan lanjut tanpa layar dulu; dipasang lagi saat pengganti datang |
| **ESP32-CAM AI-Thinker + ESP32-CAM-MB** (OV2640) | papan kamera; rencananya terhubung ke S3 lewat UART |
| ~~Radar LD2410C~~ dan ~~push button~~ | **dibuang** dari desain |
| Kaca cermin 15×20 cm, frame kayu lebar 3 cm (dibuat tukang), backing triplek, stiker hitam | semua komponen di balik kaca; lubang kamera/mic di frame, kaca tidak dibor |

Batas anggaran komponen eksternal: di bawah Rp1 juta. Semua komponen sudah dibeli.

Desain UI layar 4" (dipasang landscape, tengah atas cermin): gaya Google/Material, sederhana, **latar hitam pekat**, elemen putih/terang. Layar-layarnya: jam Material full-screen (default), subtitle besar (~1/3 tinggi layar), tampilan input mic ala Gemini, QR akhir sesi (modul putih di atas hitam).

## 4. Arsitektur

```
ESP32-CAM  (model on-device buatan tim: kontak mata + gestur)        [BELUM DIBUAT]
    │ UART
ESP32-S3   (model on-device: perintah suara + deteksi selesai bicara) [BELUM DIBUAT]
    │ WiFi → HTTPS langsung ke internet (tanpa laptop)
    ▼
Vercel: project Next.js "sic-mirror-web"                              [SUDAH DIBUAT, belum dites dengan API asli]
    ├─ Groq: LLM openai/gpt-oss-120b (interviewer & penilai) + Whisper large-v3-turbo (STT)
    ├─ Gemini: LLM cadangan + baca foto poster (vision)
    ├─ Fish Audio S2.1 Pro, suara "Ratih" (TTS utama) → cadangan Edge TTS (id-ID-GadisNeural)
    ├─ Upstash Redis (via Vercel Marketplace): sesi & hasil
    └─ Website hasil /r/<id> (tujuan QR) + simulator /sim
```

### Layanan & limit gratis

| Layanan | Untuk | Catatan limit |
|---|---|---|
| Groq `openai/gpt-oss-120b` | bikin pertanyaan, nilai jawaban | 30 RPM, 1K RPD, 8K TPM, **200K token/hari** (≈13–16 sesi/hari) |
| Groq `whisper-large-v3-turbo` | suara → teks (bahasa `id`) | 20 RPM, 2K RPD |
| Gemini (`GEMINI_MODEL`) | cadangan LLM + vision poster | model Flash gratis cuma ~20 RPD; **Flash-Lite ~500 RPD** |
| Fish Audio `s2.1-pro-free` | suara Ratih | tanpa kartu kredit, tanpa batas karakter (fair use) |
| Edge TTS | cadangan suara | tidak resmi, bisa diblok sewaktu-waktu |
| Vercel Hobby | hosting | body request maks 4,5 MB, durasi fungsi maks 300 dtk, region `sin1` |

gpt-oss-120b adalah model open-weight buatan OpenAI (Apache 2.0) yang **dijalankan oleh Groq** (perusahaan chip LPU, bukan Grok milik xAI). Kita pakai API Groq, bukan API OpenAI.

## 5. Project `sic-mirror-web` (Next.js, JavaScript, App Router)

```
app/api/session/start/route.js       POST mulai sesi → intro + URL audio
app/api/session/[id]/turn/route.js   POST satu giliran (audio/foto) → pertanyaan berikutnya / hasil
app/api/tts/[id]/route.js            GET MP3 suara Ratih (streaming dari Fish, lalu di-cache di Redis)
app/api/fillers/route.js             GET daftar klip tanggapan ("Oke.", "Baik.", ...)
app/api/fillers/[id]/route.js        GET MP3 klip (dibuat sekali, disimpan permanen)
app/api/health/route.js              GET status konfigurasi (untuk "membangunkan" server)
app/r/[id]/page.js                   halaman hasil (tujuan QR), tema hitam ala Material
app/sim/page.js                      simulator cermin di browser (mic+speaker, mode otomatis, VAD, klip filler)
lib/interview/instructions.js        ← INSTRUKSI DEFAULT model: nama Ratih, kepribadian, gaya, cara menilai
lib/interview/prompts.js             prompt LLM, kalimat tetap (PHRASES), daftar FILLERS
lib/interview/engine.js              alur interview stateless (baca/tulis sesi di store tiap request)
lib/interview/metrics.js             metrik bicara (WPM, kata pengisi, jeda), ringkasan visi, rumus skor
lib/providers/llm.js                 Groq/Gemini (format OpenAI-compatible) + fallback otomatis
lib/providers/stt.js                 Groq Whisper (+ filter halusinasi "terima kasih telah menonton")
lib/providers/tts.js                 Fish Audio (streaming) → Edge TTS
lib/store.js                         Upstash Redis via REST tanpa SDK; fallback memori untuk dev
lib/deps.js, lib/http.js, lib/config.js, lib/wav.js
scripts/dry-run.mjs                  tes alur penuh dengan AI palsu (npm run dry) — 15 cek lolos
```

**Env vars** (lihat `.env.example`): `DEVICE_KEY`, `GROQ_API_KEY`, `GROQ_LLM_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `LLM_ORDER`, `STT_MODEL`, `STT_LANGUAGE`, `FISH_API_KEY`, `FISH_VOICE_ID` (ID suara Ratih, 32 karakter dari URL fish.audio), `FISH_MODEL`, `EDGE_TTS_VOICE`, `TTS_ORDER`, `UPSTASH_REDIS_REST_URL/TOKEN` (atau `KV_REST_API_URL/TOKEN`), `INTERVIEW_MINUTES` (default 10), `CLOSING_BUFFER_SEC` (90), `HARD_MAX_QUESTIONS` (batas pengaman 30, bukan target; `MAX_QUESTIONS` lama diabaikan), `PUBLIC_BASE_URL`.

### Protokol ESP32-S3 ↔ server (HTTP per giliran)

- Semua `/api/session/*` wajib header `x-device-key`.
- Saat menyala: `GET /api/health`, lalu `GET /api/fillers` dan unduh semua klip ke LittleFS.
- `POST /api/session/start` → `{ sessionId, phase:"job", say:{text,url} }`
- Loop: tampilkan `say.text` dan putar `say.url` (ESP32-audioI2S `connecttohost`) → langsung rekam → kandidat diam ±1,5 dtk atau gestur 👍 → putar filler acak dari flash → `POST /api/session/<id>/turn`:
  - Body: `audio/pcm` (16-bit mono, header `x-sample-rate: 16000`) atau `audio/wav`; `image/jpeg` untuk poster (hanya fase `job`); kosong = tidak ada suara.
  - Header opsional `x-vision: {"eyeContactPct":72,"composure":80,"faceVisiblePct":95}` (dari ESP32-CAM).
  - Respon: `{ phase:"answer"|"done", caption, question:{index,final,text}, time:{elapsedSec,targetSec,timeLeftSec}, say:{text,url}, result?:{url,score}, retry?:true, endedEarly?:true, serverMs }`
  - Panjang wawancara berbasis WAKTU, bukan jumlah pertanyaan: jam mulai saat posisi terdeteksi; jumlah pertanyaan mengikuti alur. Saat sisa waktu ≤ `CLOSING_BUFFER_SEC` pertanyaan berikutnya dibuat sebagai penutup (`question.final:true`, LLM diberi konteks "pertanyaan terakhir"); setelah itu dijawab → sesi selesai.
  - Diam (audio kosong/`x-empty`): server mengulang pertanyaan yang SAMA (`retry:true`, nomor pertanyaan tidak maju). Diam berturut-turut sebanyak `MAX_NO_ANSWER` (default 3) → sesi dicukupkan (`phase:"done"`, `endedEarly:true`), evaluator LLM diberi konteks "sesi berhenti lebih awal". Jawaban yang masuk mereset hitungan diam.
- Selesai saat `phase:"done"` → tampilkan QR dari `result.url`.
- Batas: jawaban maksimal 2 menit (≈3,8 MB PCM), timeout HTTP ESP ≥60 dtk (penilaian akhir 10–20 dtk). URL audio berlaku 1 jam dan dikirim chunked (tanpa Content-Length).

### Skor

Isi jawaban 50% (LLM), cara bicara 20% (tempo 110–160 kata/menit, kata pengisi, jeda ≥2 dtk, panjang jawaban), kontak mata 20%, ketenangan 10%. Komponen tanpa data tidak dihitung. Peringatan "tatap kamera" diputuskan di perangkat, bukan di server.

## 6. Rencana AI on-device (belum dikerjakan, sumber nilai tambah)

Dilatih dengan **Edge Impulse** (gratis), data direkam tim sendiri:

| Model | Jalan di | Fungsi |
|---|---|---|
| Kontak mata (natap kamera / tidak) | ESP32-CAM | skor kontak mata + peringatan — **paling kuat untuk presentasi** |
| Gestur tangan (✋ mulai / 👍 selesai / ✊ batal / kosong) | ESP32-CAM | kontrol tanpa sentuh |
| Perintah suara ("mulai", "selesai", "ulangi") | ESP32-S3 | kontrol tanpa sentuh |
| Deteksi selesai bicara | ESP32-S3 | menentukan kapan jawaban dikirim (lebih pintar dari hitung diam) |

Risiko: ESP32-CAM itu chip ESP32 lama, 2 model gambar 96×96 kemungkinan hanya 1–3 fps (masih cukup). Cadangannya board kamera ESP32-S3 (mis. XIAO ESP32S3 Sense).

## 7. Status & langkah berikutnya

**Sudah:**
- Server Next.js lengkap: alur adaptif, instruksi default Ratih, filler, TTS streaming, skor, halaman hasil, simulator.
- Dry-run lolos semua. Halaman hasil sudah dicek render dengan React.

**Belum / perlu dicek:**
- `npm install` + `next build` dan tes dengan API key asli (belum pernah dijalankan dengan internet). Request ke Fish dikirim dengan body `{text, reference_id, format:"mp3", mp3_bitrate:64, normalize, latency:"balanced"}` dan header `model: s2.1-pro-free`. Cek field-nya kalau Fish menolak.
- Isi `FISH_VOICE_ID` dengan ID suara Ratih.
- Deploy ke Vercel + pasang Upstash.
- **Diusulkan, belum diterapkan:** ganti `GEMINI_MODEL` ke Flash-Lite (mis. `gemini-flash-lite-latest`, cek nama persisnya di AI Studio), dan tambah `openai/gpt-oss-20b` sebagai cadangan kedua di Groq (perlu ubah `lib/config.js` karena sekarang satu provider = satu model).
- Firmware ESP32-S3: WiFi, rekam I2S INMP441, VAD, upload HTTPS, putar MP3 lewat MAX98357A, filler di LittleFS, UI layar.
- Firmware ESP32-CAM + UART ke S3.
- Melatih 4 model on-device.

## 8. Riwayat keputusan (biar tidak diulang)

- Awalnya hub WebSocket Node.js di laptop (`sic-hub`). **Sudah tidak dipakai** karena aturan "tanpa laptop", diganti `sic-mirror-web` di Vercel.
- WebSocket di Vercel ditolak: masih beta dan putus sekitar 5 menit. Dipilih HTTP per giliran.
- Fine-tune / train LLM sendiri dan LLM di ESP dibahas: tidak realistis untuk interviewer. Diganti strategi AI on-device untuk bahasa tubuh dan suara.
- TTS: Fish Audio "Ratih" dipilih (tanpa kartu kredit, natural). Google Chirp 3 HD ditolak (butuh kartu), ElevenLabs kuota gratisnya terlalu kecil, Gemini TTS limit harian kecil.
- Hardware: dari mini PC i3 → 2× ESP32 (budget < Rp1 jt); layar ESP32 4,3" diganti TFT 4" SPI; radar dan tombol dibuang.
