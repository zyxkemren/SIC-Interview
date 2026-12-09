"""Dashboard Interview Mirror, baca Upstash Redis."""
 
import json
import math
import random
import time
from datetime import datetime, timedelta, timezone
 
import pandas as pd
import requests
import streamlit as st
 
WIB = timezone(timedelta(hours=7))
ONLINE_SEC = 40
GAZE_ORDER = ["natap", "lirik", "nunduk", "tidak_ada", "ragu", "cahaya_kurang"]
LED_COLOR = {"green": "#22c55e", "yellow": "#eab308", "red": "#ef4444", "blue": "#3b82f6",
             "cyan": "#22d3ee", "white": "#f4f4f5", "orange": "#f97316", "off": "#3f3f46"}
LED_TEXT = {
    "green": "Hijau: user menjawab", "green-dim": "Hijau redup: user diam", "yellow": "Kuning: lirik/nunduk (model ML)",
    "red-flash": "Merah: filler terdeteksi (model ML)", "blue": "Biru: Ratih bicara", "blue-blink": "Biru kedip: menyalakan",
    "cyan": "Cyan: siap", "white-blink": "Putih kedip: foto", "orange-blink": "Oranye kedip: AI memproses",
    "orange": "Oranye: sesi berhenti", "red-blink": "Merah kedip: offline / kamera putus", "red-fast": "Merah cepat: mic gagal",
    "off": "Mati",
}
STATE_TEXT = {
    "boot": "Menyalakan", "jam": "Standby (jam)", "siap": "Siap mulai", "foto_intro": "Foto",
    "foto": "Foto", "tunggu_server": "Menghubungi server", "offline": "Mode offline", "tanya": "Ratih bertanya",
    "jawab": "User menjawab", "ulang": "Pertanyaan diulang", "proses": "AI memproses", "hasil": "Hasil sesi",
}
 
st.set_page_config(page_title="Interview Mirror", page_icon="🪞", layout="wide")
 
 
def redis(*cmd):
    url = st.secrets["UPSTASH_REDIS_REST_URL"]
    token = st.secrets["UPSTASH_REDIS_REST_TOKEN"]
    r = requests.post(url, headers={"Authorization": f"Bearer {token}"}, json=list(cmd), timeout=8)
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        raise RuntimeError(data["error"])
    return data["result"]
 
 
def parse(rows):
    out = []
    for r in rows or []:
        try:
            out.append(json.loads(r))
        except (TypeError, ValueError):
            pass
    return out
 
 
@st.cache_data(ttl=2, show_spinner=False)
def load_live(n=1500):
    last = redis("GET", "tele:last")
    return (json.loads(last) if last else None), parse(redis("LRANGE", "tele:log", "0", str(n - 1)))
 
 
@st.cache_data(ttl=20, show_spinner=False)
def load_history(n=50):
    ids = redis("LRANGE", "results:index", "0", str(n - 1)) or []
    results = parse(redis("MGET", *[f"result:{i}" for i in ids])) if ids else []
    offline = parse(redis("LRANGE", "offline:log", "0", str(n - 1)))
    return results, offline
 
 
def sim_rows(n=240):
    now = time.time() * 1000
    rng = random.Random(int(now // 60000))
    rows, natap, total, fill = [], 0, 0, 0
    for i in range(n):
        t = now - (n - i) * 5000
        g = rng.choices(["natap", "lirik", "nunduk", "tidak_ada"], [70, 20, 7, 3])[0]
        total += g != "tidak_ada"
        natap += g == "natap"
        away = g in ("lirik", "nunduk") and rng.random() < 0.6
        fill += rng.random() < 0.05
        rows.append({
            "ts": t, "sessionId": "SIMULASI", "state": "jawab" if i % 12 else "tanya", "gaze": g,
            "conf": rng.randint(62, 99), "eyeContactPct": round(natap * 100 / max(total, 1)),
            "led": "yellow" if away else "green", "elapsedMs": i * 5000, "question": 1 + i // 12, "cam": True,
            "filler": fill, "fillerProb": rng.randint(0, 40),
        })
    rows.reverse()
    return rows[0], rows
 
 
def sim_history():
    rng = random.Random(7)
    base = datetime.now(WIB)
    res = []
    for i in range(8):
        eye = rng.randint(45, 90)
        content = rng.randint(50, 88)
        adab = rng.randint(60, 95)
        fs = rng.randint(50, 100)
        res.append({
            "id": f"SIM{i}", "createdAt": (base - timedelta(hours=6 * i)).isoformat(), "durationSec": rng.randint(200, 330),
            "job": {"title": rng.choice(["Barista", "Admin Gudang", "Staf IT", "Kasir"])},
            "scores": {"overall": round((content + eye + adab + fs) / 4), "content": content, "etiquette": adab, "eyeContact": eye, "filler": fs},
            "turns": [0] * rng.randint(3, 6), "ml": {"gaze": {"natap": eye, "lirik": 100 - eye - 5, "nunduk": 5, "none": 0}},
        })
    return res, []
 
 
def to_wib(ms):
    return datetime.fromtimestamp(ms / 1000, WIB)
 
 
with st.sidebar:
    st.header("Pengaturan")
    sim = st.toggle("Mode simulasi", help="Pakai data buatan kalau alat lagi mati. Ditandai SIMULASI.")
    refresh = st.select_slider("Refresh tiap (detik)", [2, 3, 5, 10], value=3)
    window_min = st.select_slider("Rentang grafik (menit)", [5, 10, 30, 60, 180], value=10)
    st.caption("Sumber: ESP32-S3 → server Vercel → Upstash Redis → dashboard ini.")
 
st.title("Interview Mirror · Monitoring")
if sim:
    st.warning("MODE SIMULASI: semua angka di bawah adalah data buatan, bukan dari sensor.", icon="⚠️")
 
 
@st.fragment(run_every=refresh)
def live():
    try:
        last, rows = sim_rows() if sim else load_live()
    except Exception as e:  # noqa: BLE001
        st.error(f"Gagal baca Redis: {e}")
        return
    if not last:
        st.info("Belum ada data dari alat. Nyalakan cermin (butuh WiFi) atau aktifkan mode simulasi.")
        return
 
    age = time.time() - last["ts"] / 1000
    online = age < ONLINE_SEC
    gaze = last.get("gaze") or "-"
    led = last.get("led", "off")
 
    st.subheader("Status alat")
    c = st.columns(5)
    c[0].metric("Koneksi", "Online" if online else "Offline", f"data {int(age)} dtk lalu", delta_color="off")
    c[1].metric("Layar", STATE_TEXT.get(last.get("state"), last.get("state", "-")))
    c[2].metric("Kamera", "Terhubung" if last.get("cam", True) else "Terputus")
    c[3].metric("Pertanyaan ke", last.get("question") or "-")
    sec = int((last.get("elapsedMs") or 0) / 1000)
    c[4].metric("Durasi sesi", f"{sec // 60}:{sec % 60:02d}" if last.get("sessionId") else "-")
 
    st.subheader("Prediksi model & aktuator")
    c = st.columns([1, 1, 1, 1, 1])
    c[0].metric("Arah pandang (model ML)", gaze)
    conf = int(last.get("conf") or 0)
    c[1].metric("Confidence", f"{conf}%")
    c[1].progress(min(max(conf, 0), 100) / 100)
    c[2].markdown(
        f"<div style='font-size:.875rem;opacity:.7'>LED WS2812 (aktuator)</div>"
        f"<div style='display:flex;align-items:center;gap:10px;margin-top:6px'>"
        f"<span style='width:28px;height:28px;border-radius:50%;background:{LED_COLOR.get(str(led).split('-')[0], '#3f3f46')};"
        f"display:inline-block'></span><b>{LED_TEXT.get(led, led)}</b></div>",
        unsafe_allow_html=True,
    )
    eye = last.get("eyeContactPct")
    c[3].metric("Kontak mata sesi ini", f"{eye}%" if isinstance(eye, (int, float)) else "-")
    c[4].metric("Filler sesi ini (model ML)", f"{last.get('filler', 0)}x" if last.get("sessionId") else "-")
 
    df = pd.DataFrame(rows)
    if df.empty:
        return
    for col, val in {"sessionId": "", "state": "", "gaze": "-", "conf": 0, "led": "off",
                     "eyeContactPct": None, "question": 0}.items():
        if col not in df:
            df[col] = val
    df["sessionId"] = df["sessionId"].fillna("").astype(str)
    df["gaze"] = df["gaze"].fillna("-")
    df["eyeContactPct"] = pd.to_numeric(df["eyeContactPct"], errors="coerce")
    df["waktu"] = pd.to_datetime(df["ts"], unit="ms", utc=True).dt.tz_convert("Asia/Jakarta")
    df = df[df["waktu"] >= df["waktu"].max() - pd.Timedelta(minutes=window_min)].sort_values("waktu")
 
    st.subheader(f"Grafik {window_min} menit terakhir")
    g1, g2 = st.columns(2)
    with g1:
        st.caption("Kontak mata (%) selama sesi")
        eye_df = df[df["sessionId"] != ""].dropna(subset=["eyeContactPct"])
        if eye_df.empty:
            st.caption("Belum ada sesi di rentang ini.")
        else:
            st.line_chart(eye_df.set_index("waktu")["eyeContactPct"], height=240, y_label="%")
    with g2:
        st.caption("Sebaran kelas arah pandang")
        counts = df["gaze"].value_counts()
        counts = counts.reindex([g for g in GAZE_ORDER if g in counts.index] + [g for g in counts.index if g not in GAZE_ORDER])
        st.bar_chart(counts, height=240, y_label="jumlah data")
 
    st.subheader("Mic & deteksi suara")
    vad = last.get("vad") or {}
    rec = last.get("rec") or {}
    c = st.columns(5)
    c[0].metric("Level suara", f"{vad.get('lvl', 0):.4f}")
    c[1].metric("Ambang mulai", f"{vad.get('thr', 0):.4f}")
    c[2].metric("Ambang selesai", f"{vad.get('end', 0):.4f}")
    c[3].metric("Volume user", f"{vad.get('ref', 0):.4f}")
    c[4].metric("Noise ruangan", f"{vad.get('floor', 0):.4f}")
    why = {"diam": "diam setelah bicara", "maks": "batas 2 menit", "kosong": "gak ada suara"}.get(rec.get("why"), "-")
    st.caption(f"Jawaban terakhir: selesai karena {why} · total {rec.get('total', 0)} dtk · "
               f"bicara {rec.get('speech', 0)} dtk · {rec.get('seg', 0)} potong · puncak {rec.get('peak', 0):.4f}")
    st.caption(f"Kedengeran server: \"{last.get('heard') or '-'}\"")
    if "vad" in df:
        v = pd.DataFrame([r if isinstance(r, dict) else {} for r in df["vad"]], index=df["waktu"])
        v = v.rename(columns={"lvl": "level", "thr": "ambang mulai", "end": "ambang selesai", "floor": "noise"})
        cols = [k for k in ["level", "ambang mulai", "ambang selesai", "noise"] if k in v]
        if cols:
            st.line_chart(v[cols], height=220)
 
    with st.expander("Data mentah telemetri"):
        show = df.sort_values("waktu", ascending=False).head(200)
        st.dataframe(show[["waktu", "state", "gaze", "conf", "led", "eyeContactPct", "question", "sessionId"]],
                     hide_index=True, use_container_width=True)
 
 
live()
 
st.divider()
st.subheader("Riwayat sesi")
try:
    results, offline = sim_history() if sim else load_history()
except Exception as e:  # noqa: BLE001
    st.error(f"Gagal baca riwayat: {e}")
    results, offline = [], []
 
if results:
    hist = pd.DataFrame([{
        "waktu": pd.to_datetime(r.get("createdAt"), utc=True).tz_convert("Asia/Jakarta"),
        "posisi": (r.get("job") or {}).get("title", "-"),
        "durasi (mnt)": round((r.get("durationSec") or 0) / 60, 1),
        "pertanyaan": len(r.get("turns") or []),
        "skor total": (r.get("scores") or {}).get("overall"),
        "isi jawaban": (r.get("scores") or {}).get("content"),
        "adab": (r.get("scores") or {}).get("etiquette"),
        "kontak mata": (r.get("scores") or {}).get("eyeContact"),
        "kata pengisi": (r.get("scores") or {}).get("filler"),
        "jumlah filler": (r.get("ml") or {}).get("fillerCount"),
        "hasil": r.get("url") or "",
    } for r in results]).sort_values("waktu")
 
    h1, h2 = st.columns(2)
    with h1:
        st.caption("Skor per sesi")
        st.line_chart(hist.set_index("waktu")[["skor total", "isi jawaban", "adab", "kontak mata", "kata pengisi"]], height=260)
    with h2:
        st.caption("Total arah pandang semua sesi (model ML)")
        tot = {"natap": 0, "lirik": 0, "nunduk": 0, "tidak ada": 0}
        for r in results:
            g = (r.get("ml") or {}).get("gaze") or {}
            for k, key in [("natap", "natap"), ("lirik", "lirik"), ("nunduk", "nunduk"), ("tidak ada", "none")]:
                tot[k] += g.get(key, 0) or 0
        st.bar_chart(pd.Series(tot), height=260, y_label="frame")
 
    st.dataframe(hist.sort_values("waktu", ascending=False), hide_index=True, use_container_width=True,
                 column_config={"hasil": st.column_config.LinkColumn("hasil", display_text="buka")})
else:
    st.caption("Belum ada sesi online yang selesai.")
 
if offline:
    st.caption("Sesi offline (di-upload setelah alat online lagi)")
    st.dataframe(pd.DataFrame([{
        "mulai": to_wib(o["startedAt"] * 1000) if o.get("startedAt", 0) > 1_700_000_000 else "-",
        "durasi (mnt)": round((o.get("durationMs") or 0) / 60000, 1),
        "pertanyaan": o.get("questions"),
        "dijawab": o.get("answered"),
        "kontak mata": o.get("eyeContactPct"),
        "filler": o.get("fillerCount"),
    } for o in offline]), hide_index=True, use_container_width=True)
 