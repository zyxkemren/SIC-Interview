"""Dashboard pantauan cermin kata kaca (Streamlit).

Jalankan dari akar repo Next.js:  streamlit run dashboard/app.py
Data diambil dari Upstash Redis yang sama dengan server web. Tanpa kredensial Redis, dashboard otomatis
memakai mode simulasi (ditandai jelas di layar).
"""

import json
import time
from pathlib import Path

import requests
import streamlit as st

import data as D
from model_info import MODEL
from ui import pilih_sumber, tampil

# path aset dihitung dari folder file ini, karena streamlit dijalankan dari akar repo
ASET = Path(__file__).resolve().parent / 'assets'
IKON = str(ASET / 'icon.png')
WANCA = str(ASET / 'wanca.png')

st.set_page_config(page_title='Pantauan cermin · kata kaca', page_icon=IKON, layout='wide', initial_sidebar_state='auto')

st.html('''<style>
  .block-container { padding-top: 4.2rem; padding-bottom: 4rem; max-width: 1480px; }
  [data-testid="stSidebarUserContent"] { padding-top: .5rem; }
  [data-testid="stSidebar"] .stCaption, .kk-kaki { font-size: 12.5px; }
  .stTabs [data-baseweb="tab-list"] { gap: 6px; margin: 4px 0 18px; border-bottom: 1px solid rgba(128,128,128,.18); }
  .stTabs [data-baseweb="tab"] { height: 44px; padding: 0 18px; border-radius: 999px 999px 0 0; font-weight: 600; transition: background-color .3s; }
  .stTabs [data-baseweb="tab"]:hover { background: rgba(128,128,128,.08); }
  .stTabs [data-baseweb="tab-highlight"] { height: 3px; border-radius: 3px 3px 0 0; transition: left .45s cubic-bezier(.2,0,0,1), width .45s cubic-bezier(.2,0,0,1); }
  .stTabs [data-baseweb="tab-panel"] { animation: kkTab .55s cubic-bezier(.2,0,0,1) both; }
  @keyframes kkTab { from { opacity: 0; transform: translateY(8px); filter: blur(6px); } }
  [data-testid="stChatMessage"] { animation: kkChat .5s cubic-bezier(.2,0,0,1) both; border-radius: 20px; }
  @keyframes kkChat { from { opacity: 0; transform: translateY(8px); } }
  .stButton > button, .stDownloadButton > button { transition: border-radius .4s cubic-bezier(.3,1.35,.5,1), background-color .25s; }
  .stButton > button:hover, .stDownloadButton > button:hover { border-radius: 12px; }
  .kk-kaki { opacity: .75; line-height: 1.55; }
  @media (prefers-reduced-motion: reduce) { .stTabs [data-baseweb="tab-panel"], [data-testid="stChatMessage"] { animation: none; } }
</style>''')

st.logo(str(ASET / 'logo-teks.svg'), icon_image=IKON, size='large')

def _secrets():
    try:
        return {k: st.secrets[k] for k in st.secrets}
    except Exception:  # tidak ada secrets.toml
        return {}


CFG = D.konfigurasi(_secrets())
REDIS = D.Redis(CFG['url'], CFG['token'])
GROQ = (_secrets().get('GROQ_API_KEY') or __import__('os').environ.get('GROQ_API_KEY') or '').strip()
GROQ_MODEL = _secrets().get('GROQ_LLM_MODEL') or 'openai/gpt-oss-120b'
GROQ_URL = (_secrets().get('GROQ_BASE_URL') or __import__('os').environ.get('GROQ_BASE_URL') or 'https://api.groq.com/openai/v1').rstrip('/')


@st.cache_data(ttl=2, show_spinner=False)
def _telemetri():
    return D.ambil_telemetri(REDIS)


@st.cache_data(ttl=20, show_spinner=False)
def _riwayat():
    return D.ambil_riwayat(REDIS, CFG['base'])


def muat_langsung(sim):
    now = int(time.time() * 1000)
    if sim:
        return D.ringkas_langsung(D.telemetri_simulasi(now), now, True), None
    try:
        return D.ringkas_langsung(_telemetri(), now, False), None
    except Exception as e:  # jaringan / Redis bermasalah: tampilkan kosong + pesan, jangan crash
        return D.ringkas_langsung([], now, False), f'Gagal membaca telemetri: {e}'


def muat_riwayat(sim):
    if sim:
        return D.riwayat_simulasi(CFG['base']), None
    try:
        return _riwayat(), None
    except Exception as e:
        return [], f'Gagal membaca riwayat sesi: {e}'


# ---------- sidebar ----------
with st.sidebar:
    sumber = pilih_sumber('Alat' if REDIS.siap else 'Simulasi')
    if sumber == 'Alat' and not REDIS.siap:
        st.caption('Kredensial Redis belum diisi, jadi data alat tidak bisa dibaca. Lihat README.')
    SIM = sumber == 'Simulasi' or not REDIS.siap
    status_slot = st.container()
    st.space('small')
    interval = st.slider('Perbarui tiap', 2, 30, 5, format='%d dtk', key='interval')
    rentang = st.selectbox('Rentang riwayat', ['7 hari terakhir', '30 hari terakhir', 'Semua'], key='rentang')
    st.space('medium')
    st.html(f'<div class="kk-kaki">Data dari {CFG["base"].replace("https://", "")}<br>© alba membantai</div>')

RENTANG = {'7 hari terakhir': 7, '30 hari terakhir': 30, 'Semua': 0}[rentang]


def pesan_banner(d, err):
    if err:
        return err
    if SIM:
        return '<b>Mode simulasi.</b> Data di bawah dibuat dashboard, bukan dari alat. Pilih <b>Alat</b> di samping untuk data asli.' if REDIS.siap else '<b>Mode simulasi.</b> Kredensial Redis belum diisi, jadi data di bawah contoh dari dashboard.'
    if not d['online']:
        return 'Alat tidak mengirim telemetri dalam 25 detik terakhir. Grafik menampilkan kiriman terakhir yang ada.'
    return ''


def data_langsung():
    # tiga fragment di bawah memakai data yang sama dalam satu putaran (cache 2 dtk / simulasi deterministik)
    return muat_langsung(SIM)


with st.sidebar:
    with status_slot:
        @st.fragment(run_every=interval)
        def bagian_status():
            d, _ = data_langsung()
            tampil('status', 'kk-status', **{k: d[k] for k in ('sim', 'online', 'umur', 'status')})
        bagian_status()


@st.fragment(run_every=interval)
def bagian_kepala():
    d, err = data_langsung()
    tampil('kepala', 'kk-kepala', now=d['now'], sim=SIM, online=d['online'], pesan=pesan_banner(d, err))


bagian_kepala()
tab_l, tab_r, tab_m, tab_w = st.tabs(['Langsung', 'Riwayat sesi', 'Model ML', 'Tanya Wanca'])

with tab_l:
    @st.fragment(run_every=interval)
    def bagian_langsung():
        d, _ = data_langsung()
        st.session_state['_langsung'] = d
        tampil('langsung', 'kk-langsung', **d)
    bagian_langsung()

with tab_r:
    sesi, err_r = muat_riwayat(SIM)
    ring = D.ringkas_riwayat(sesi, RENTANG)
    if err_r:
        st.warning(err_r)
    tampil('riwayat', 'kk-riwayat', **ring)
    if ring['sesi']:
        st.download_button('Unduh CSV', D.csv_riwayat(ring['sesi']), file_name='riwayat-sesi-kata-kaca.csv', mime='text/csv', icon=':material/download:')

with tab_m:
    tampil('model', 'kk-model', model=MODEL)


# ---------- Tanya Wanca ----------
SISTEM = '''Kamu Wanca, asisten di dashboard cermin latihan wawancara "kata kaca". Jawab dalam bahasa Indonesia santai tapi sopan, singkat (maks 5 kalimat), tanpa markdown tabel.
Aturan:
- Jawab HANYA dari DATA di bawah. Jangan mengarang angka. Kalau datanya tidak ada, bilang terus terang "datanya tidak ada di dashboard".
- Sebut angka persis seperti di data. Pakai koma untuk desimal.
- Kalau ditanya cara kerja alat: kamera ESP32-CAM menebak arah pandang (MobileNetV2), mikrofon ESP32-S3 mendeteksi "eee/emm" (MFCC + 1D CNN). LED kuning menyala kalau melirik/menunduk ≥ 3 dtk dengan keyakinan ≥ 0,7; LED merah 0,5 dtk tiap filler. Skor kata pengisi = 100 − 10 × filler per menit bicara.
- Kalau mode simulasi, ingatkan bahwa datanya contoh.'''


def konteks():
    d = st.session_state.get('_langsung') or muat_langsung(SIM)[0]
    sesi, _ = muat_riwayat(SIM)
    ring = D.ringkas_riwayat(sesi, RENTANG)
    ringkas_sesi = [{k: s[k] for k in ('tanggal', 'jam', 'posisi', 'skor', 'isi', 'adab', 'kontak', 'pengisi', 'mode')} for s in ring['sesi'][-15:]]
    return json.dumps({
        'mode': 'simulasi' if SIM else 'alat',
        'alat_online': d['online'],
        'kiriman_terakhir_detik_lalu': d['umur'],
        'sekarang': d['kartu'],
        'sebaran_arah_pandang_10_menit_pct': {s['nama']: s['pct'] for s in d['sebaran']},
        'kejadian_aktuator_terbaru': d['log'],
        'status_alat': d['status'],
        'riwayat_ringkas': ring['ringkas'],
        'sesi_terakhir': ringkas_sesi,
        'model': {'gaze': {a: b for a, b in MODEL['gaze']['angka']}, 'filler': {a: b for a, b in MODEL['filler']['angka']}, 'filler_per_kelas_pct': {a: v for a, v, _ in MODEL['filler']['kelas']}},
    }, ensure_ascii=False)


def tanya_groq(riwayat):
    r = requests.post(GROQ_URL + '/chat/completions', stream=True, timeout=60,
                      headers={'Authorization': f'Bearer {GROQ}'},
                      json={'model': GROQ_MODEL, 'stream': True, 'temperature': 0.3, 'max_completion_tokens': 500,
                            'messages': [{'role': 'system', 'content': SISTEM + '\n\nDATA:\n' + konteks()}] + riwayat[-8:]})
    if r.status_code != 200:
        yield f'Maaf, Wanca lagi tidak bisa menjawab (kode {r.status_code}).'
        return
    for baris in r.iter_lines(decode_unicode=True):
        if not baris or not baris.startswith('data: ') or baris == 'data: [DONE]':
            continue
        try:
            yield json.loads(baris[6:])['choices'][0]['delta'].get('content') or ''
        except (ValueError, KeyError, IndexError):
            continue


with tab_w:
    st.subheader('Tanya Wanca', anchor=False)
    st.caption('Tanya soal data di dashboard ini. Wanca hanya menjawab dari data yang ada; kalau datanya tidak ada, ia bilang.')
    if 'obrolan' not in st.session_state:
        st.session_state.obrolan = []
    kotak = st.container(height=400, border=True)
    with kotak:
        if not st.session_state.obrolan:
            with st.chat_message('assistant', avatar=WANCA):
                st.markdown('Halo, aku Wanca. Mau tahu apa dari cermin hari ini?')
        for m in st.session_state.obrolan:
            with st.chat_message(m['role'], avatar=WANCA if m['role'] == 'assistant' else ':material/person:'):
                st.markdown(m['content'])
    saran = ['Kenapa LED kuning tadi menyala?', 'Bagaimana tren skorku minggu ini?', 'Seberapa akurat model kata pengisi?']
    cols = st.columns(len(saran))
    tekan = [c.button(s, key='saran' + s, width='stretch', disabled=not GROQ) for c, s in zip(cols, saran)]
    klik = next((s for s, t in zip(saran, tekan) if t), None)
    tanya = st.chat_input('Tulis pertanyaan…' if GROQ else 'Isi GROQ_API_KEY di secrets untuk memakai Wanca', disabled=not GROQ) or klik
    if tanya:
        st.session_state.obrolan.append({'role': 'user', 'content': tanya})
        with kotak:
            with st.chat_message('user', avatar=':material/person:'):
                st.markdown(tanya)
            with st.chat_message('assistant', avatar=WANCA):
                try:
                    jawab = st.write_stream(tanya_groq(st.session_state.obrolan))
                except requests.RequestException:
                    jawab = 'Maaf, koneksi ke Wanca terputus. Coba lagi sebentar lagi.'
                    st.markdown(jawab)
        st.session_state.obrolan.append({'role': 'assistant', 'content': jawab if isinstance(jawab, str) else ''.join(jawab)})
    st.caption('Jawaban dibuat AI dari data dashboard dan bisa keliru. Cek angka di tab lain.')
