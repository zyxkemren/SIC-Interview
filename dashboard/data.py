"""Ambil data cermin dari Upstash Redis (yang sama dengan server Next.js), atau buat data simulasi.

Kunci Redis yang dibaca:
  tele:log        daftar telemetri dari alat (LPUSH, terbaru di depan), satu JSON per kiriman ±5 dtk
  results:index   daftar id hasil sesi online, terbaru di depan
  result:<id>     hasil satu sesi (ditulis lib/interview/engine.js)
  offline:log     ringkasan sesi offline yang di-upload alat
"""

import json
import math
import os
import random
import time
from datetime import datetime
from zoneinfo import ZoneInfo

import requests

WIB = ZoneInfo('Asia/Jakarta')
JENDELA_MS = 10 * 60 * 1000  # grafik langsung: 10 menit terakhir
ONLINE_MS = 25 * 1000  # alat dianggap online kalau kiriman terakhir < 25 dtk

KELAS = ['Natap kamera', 'Melirik', 'Menunduk', 'Tidak ada wajah', 'Ragu']
KELAS_KODE = {
    'natap': 0, 'lirik': 1, 'melirik': 1, 'nunduk': 2, 'menunduk': 2,
    'tidak_ada': 3, 'none': 3, 'kosong': 3, 'ragu': 4, 'cahaya_kurang': 4,
}
LED_NAMA = {'hijau': 'hijau', 'green': 'hijau', 'kuning': 'kuning', 'yellow': 'kuning', 'merah': 'merah', 'red': 'merah', 'mati': 'mati', 'off': 'mati'}
# layar alat → teks di kartu "Layar alat"
LAYAR = {
    'jam': 'Layar jam', 'clock': 'Layar jam', 'siap': 'Siap', 'ready': 'Siap', 'foto': 'Ambil foto',
    'posisi': 'Sebut posisi', 'job': 'Sebut posisi', 'tanya': 'Wanca bertanya', 'wanca': 'Wanca bertanya', 'bicara': 'Wanca bertanya',
    'jawab': 'Menjawab', 'answer': 'Menjawab', 'sesi': 'Sesi berjalan', 'proses': 'Memproses', 'hasil': 'Menampilkan skor', 'skor': 'Menampilkan skor',
    'qr': 'Menampilkan QR', 'offline': 'Mode offline',
}
LAYAR_DIAM = {'Layar jam', 'Siap', 'Menampilkan skor', 'Menampilkan QR'}


def konfigurasi(secrets=None):
    s = dict(secrets or {})
    ambil = lambda *ks: next((str(s.get(k) or os.environ.get(k) or '') for k in ks if s.get(k) or os.environ.get(k)), '')
    return {
        'url': ambil('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL').rstrip('/'),
        'token': ambil('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN', 'KV_REST_API_READ_ONLY_TOKEN'),
        'base': ambil('PUBLIC_BASE_URL').rstrip('/') or 'https://sic-hub.vercel.app',
    }


class Redis:
    def __init__(self, url, token):
        self.url, self.token = url, token

    @property
    def siap(self):
        return bool(self.url and self.token)

    def __call__(self, *args):
        r = requests.post(self.url, headers={'Authorization': f'Bearer {self.token}'}, json=[str(a) for a in args], timeout=8)
        j = r.json()
        if isinstance(j, dict) and j.get('error'):
            raise RuntimeError(f"Redis: {j['error']}")
        return j.get('result')


def _json(s):
    try:
        v = json.loads(s) if isinstance(s, str) else s
        return v if isinstance(v, dict) else None
    except (TypeError, ValueError):
        return None


def _angka(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def _ambil(d, *keys):
    for k in keys:
        if k in d and d[k] not in (None, ''):
            return d[k]
    return None


def jam(ms, detik=True):
    return datetime.fromtimestamp(ms / 1000, WIB).strftime('%H.%M.%S' if detik else '%H.%M')


def tanggal(ms):
    d = datetime.fromtimestamp(ms / 1000, WIB)
    bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][d.month - 1]
    return f'{d.day} {bulan}'


# ---------- telemetri ----------

def normalisasi(d):
    """Satu kiriman telemetri → bentuk baku. Nama field dibuat longgar supaya cocok dengan firmware."""
    ts = int(_angka(d.get('ts')) or 0)
    g = _ambil(d, 'gaze', 'gazeClass', 'kelas', 'cls', 'class', 'label')
    conf = _ambil(d, 'conf', 'gazeConf', 'confidence', 'gaze_conf')
    if isinstance(g, dict):
        conf = conf if conf is not None else _ambil(g, 'conf', 'confidence', 'p')
        g = _ambil(g, 'cls', 'label', 'kelas', 'class')
    kelas = KELAS_KODE.get(str(g).strip().lower()) if g is not None else None
    conf = _angka(conf)
    if conf is not None and conf > 1:
        conf /= 100
    fprob = _angka(_ambil(d, 'fillerProb', 'filler_prob', 'fillerPct'))
    if fprob is not None and fprob <= 1 and not float(fprob).is_integer():
        fprob *= 100
    led = _ambil(d, 'led', 'ledColor', 'aktuator')
    layar = _ambil(d, 'screen', 'layar', 'state', 'ui', 'phase')
    return {
        'ts': ts,
        'kelas': kelas,
        'conf': round(conf, 3) if conf is not None else None,
        'fprob': round(fprob, 1) if fprob is not None else None,
        'fcount': _angka(_ambil(d, 'filler', 'fillerCount', 'fillers')),
        'led': LED_NAMA.get(str(led).strip().lower()) if led is not None else None,
        'layar': LAYAR.get(str(layar).strip().lower(), str(layar)) if layar is not None else None,
        'q': _angka(_ambil(d, 'question', 'q', 'qIndex', 'turn')),
        'sesi': _ambil(d, 'session', 'sessionId', 'sid'),
        'rssi': _angka(_ambil(d, 'rssi', 'wifi', 'wifiRssi')),
        'heap': _angka(_ambil(d, 'heap', 'freeHeap', 'heapFree')),
        'fps': _angka(_ambil(d, 'camFps', 'fps')),
        'mode': _ambil(d, 'mode', 'net'),
    }


def turunkan(rows):
    """Tambahkan kejadian aktuator (filler → merah, melirik/menunduk ≥0,70 dua kiriman → kuning) dan status LED.
    Kalau alat mengirim field `led`, nilai itu yang dipakai untuk status LED."""
    kejadian = []
    lirik = 0
    for i, r in enumerate(rows):
        p = rows[i - 1] if i else None
        filler = False
        if r['fcount'] is not None and p and p['fcount'] is not None and r['fcount'] > p['fcount'] and r['sesi'] == p['sesi']:
            filler = True
        elif r['fcount'] is None and r['fprob'] is not None and r['fprob'] >= 60 and (not p or (p['fprob'] or 0) < 36):
            filler = True
        r['filler'] = filler
        cond = r['kelas'] in (1, 2) and (r['conf'] or 0) >= 0.7
        lirik = lirik + 1 if cond and p and p['kelas'] == r['kelas'] else (1 if cond else 0)
        r['kuning'] = lirik >= 2
        if filler:
            ket = f"Filler terdeteksi, probabilitas {round(r['fprob'])}%" if r['fprob'] is not None else 'Filler terdeteksi'
            kejadian.append({'id': f"m{r['ts']}", 'k': 'merah', 'judul': 'LED merah 0,5 dtk', 'ket': ket, 'ts': r['ts'], 'jam': jam(r['ts'])})
        if lirik == 2:
            kejadian.append({'id': f"k{r['ts']}", 'k': 'kuning', 'judul': 'LED kuning + pesan di layar', 'ket': f"{KELAS[r['kelas']]}, keyakinan {str(r['conf']).replace('.', ',')}", 'ts': r['ts'], 'jam': jam(r['ts'])})
    return kejadian


def status_led(r):
    if not r:
        return 'mati', 'Belum ada data'
    if r.get('led'):
        k = r['led']
        sebab = {'merah': 'Filler baru saja terdeteksi', 'kuning': 'Pandangan lari ≥ 3 detik', 'hijau': 'Normal, menatap kamera', 'mati': 'Di luar sesi menjawab'}[k]
        return k, sebab
    if r['layar'] in LAYAR_DIAM:
        return 'mati', 'Di luar sesi menjawab'
    if r.get('filler'):
        return 'merah', 'Filler baru saja terdeteksi'
    if r.get('kuning'):
        return 'kuning', f"{KELAS[r['kelas']]} ≥ 3 detik"
    if r['kelas'] in (None, 3):
        return 'mati', 'Wajah tidak terlihat'
    return 'hijau', 'Normal, menatap kamera' if r['kelas'] == 0 else 'Belum melewati batas'


def ringkas_langsung(rows, now_ms, sim):
    """Data untuk komponen 'langsung' dan kotak status."""
    rows = [r for r in rows if r['ts'] and now_ms - r['ts'] <= JENDELA_MS + 15000]
    rows.sort(key=lambda r: r['ts'])
    kejadian = turunkan(rows)
    last = rows[-1] if rows else None
    umur = (now_ms - last['ts']) if last else None
    online = bool(last) and umur < ONLINE_MS
    led, sebab = status_led(last if online else None)
    if last and not online:
        sebab = 'Alat tidak mengirim data'
    hitung = [0] * 5
    for r in rows:
        if r['kelas'] is not None:
            hitung[r['kelas']] += 1
    n = sum(hitung) or 1
    nfill = sum(1 for r in rows if r['filler'])
    menit_aktif = max(1, len([r for r in rows if r['kelas'] in (0, 1, 2, 4)]) * 5 / 60)
    layar = (last or {}).get('layar') or ('Data masuk' if online else 'Tidak ada data')
    if last and last.get('q'):
        sub_layar = f"Pertanyaan {int(last['q'])} · {jam(last['ts'])}"
    else:
        sub_layar = f"kiriman terakhir {jam(last['ts'])}" if last else 'menunggu kiriman pertama'
    kelas = last['kelas'] if online and last['kelas'] is not None else None
    return {
        'now': now_ms,
        'jendela': JENDELA_MS,
        'sim': sim,
        'online': online,
        'umur': None if umur is None else round(umur / 1000),
        'rows': [[r['ts'], r['kelas'], r['conf'], r['fprob'], 1 if r['filler'] else 0] for r in rows],
        'kartu': {
            'layar': layar if online else 'Alat diam',
            'subLayar': sub_layar,
            'kelas': KELAS[kelas] if kelas is not None else '–',
            'kelasKode': kelas if kelas is not None else 3,
            'conf': f"keyakinan {str(last['conf']).replace('.', ',')}" if online and last['conf'] is not None else 'belum ada prediksi',
            'nfill': nfill,
            'perMenit': f"{nfill / menit_aktif:.1f}".replace('.', ',') + ' per menit (10 mnt terakhir)',
            'led': led,
            'ledSebab': sebab,
        },
        'sebaran': [{'nama': KELAS[k], 'pct': round(hitung[k] * 100 / n) if sum(hitung) else 0, 'k': k} for k in range(5)],
        'log': [{k: e[k] for k in ('id', 'k', 'judul', 'ket', 'jam')} for e in reversed(kejadian)][:5],
        'status': {
            'wifi': f"{int(last['rssi'])} dBm" if last and last['rssi'] is not None else '–',
            'kamera': f"{last['fps']:.2f} fps".replace('.', ',') if last and last['fps'] is not None else '–',
            'memori': f"{round(last['heap'] / 1024)} KB" if last and last['heap'] is not None else '–',
            'mode': 'Simulasi' if sim else (str(last['mode']).capitalize() if last and last['mode'] else ('Online' if online else 'Offline')),
        },
    }


# ---------- riwayat sesi ----------

def _sesi_online(r, base):
    sc = r.get('scores') or {}
    ml = r.get('ml') or {}
    g = ml.get('gaze') or {}
    face = sum(_angka(g.get(k)) or 0 for k in ('natap', 'lirik', 'nunduk'))
    try:
        t = int(datetime.fromisoformat(str(r.get('createdAt')).replace('Z', '+00:00')).timestamp() * 1000)
    except ValueError:
        t = 0
    return {
        'id': r.get('id'),
        't': t,
        'posisi': ((r.get('job') or {}).get('title') or 'Posisi umum').strip(),
        'skor': sc.get('overall'),
        'isi': sc.get('content'),
        'adab': sc.get('etiquette'),
        'kontak': sc.get('eyeContact'),
        'pengisi': sc.get('filler'),
        'nfill': ml.get('fillerCount'),
        'gaze': [round((_angka(g.get(k)) or 0) * 100 / face) for k in ('natap', 'lirik', 'nunduk')] if face else None,
        'mode': 'online',
        'akhir': 'berhenti' if r.get('endedEarly') else 'normal',
        'url': f"{base}/r/{r.get('id')}",
    }


def _sesi_offline(d):
    t = int(_angka(_ambil(d, 'startedAt', 'ts', 'time', 'uploadedAt')) or 0)
    if t and t < 10 ** 12:
        t *= 1000
    return {
        'id': None,
        't': t,
        'posisi': str(_ambil(d, 'job', 'position', 'posisi') or 'Sesi offline'),
        'skor': _angka(_ambil(d, 'score', 'overall', 'skor')),
        'isi': None,
        'adab': None,
        'kontak': _angka(_ambil(d, 'eyeContact', 'eyeContactPct', 'kontak')),
        'pengisi': _angka(_ambil(d, 'fillerScore', 'pengisi')),
        'nfill': _angka(_ambil(d, 'fillerCount', 'filler')),
        'gaze': None,
        'mode': 'offline',
        'akhir': 'normal',
        'url': None,
    }


def ambil_riwayat(redis, base, n=100):
    ids = redis('LRANGE', 'results:index', 0, n - 1) or []
    ids = list(dict.fromkeys(i for i in ids if i))
    hasil = []
    for i in range(0, len(ids), 50):
        part = redis('MGET', *[f'result:{x}' for x in ids[i:i + 50]]) or []
        hasil += [_sesi_online(r, base) for r in map(_json, part) if r]
    off = [_sesi_offline(d) for d in map(_json, redis('LRANGE', 'offline:log', 0, n - 1) or []) if d]
    return sorted([s for s in hasil + off if s['t']], key=lambda s: s['t'])


def ambil_telemetri(redis, n=180):
    raw = redis('LRANGE', 'tele:log', 0, n - 1) or []
    return [normalisasi(d) for d in map(_json, raw) if d]


def ringkas_riwayat(sesi, rentang_hari):
    now = time.time() * 1000
    if rentang_hari:
        sesi = [s for s in sesi if now - s['t'] <= rentang_hari * 86400000]
    pakai = lambda k: [s[k] for s in sesi if isinstance(s[k], (int, float))]
    rata = lambda xs: round(sum(xs) / len(xs)) if xs else None
    skor = pakai('skor')
    on = sum(1 for s in sesi if s['mode'] == 'online')
    naik = (skor[-1] - skor[0]) if len(skor) >= 2 else None
    return {
        'sesi': [{**s, 'tanggal': tanggal(s['t']), 'jam': jam(s['t'], False)} for s in sesi],
        'ringkas': {
            'jumlah': len(sesi),
            'online': on,
            'offline': len(sesi) - on,
            'rataSkor': rata(skor),
            'naik': naik,
            'kontak': rata(pakai('kontak')),
            'pengisi': rata(pakai('pengisi')),
        },
    }


def csv_riwayat(sesi):
    import csv
    import io
    f = io.StringIO()
    w = csv.writer(f)
    w.writerow(['waktu', 'posisi', 'skor_akhir', 'isi', 'adab', 'kontak_mata_pct', 'kata_pengisi', 'jumlah_filler', 'mode', 'tautan'])
    for s in sesi:
        w.writerow([datetime.fromtimestamp(s['t'] / 1000, WIB).isoformat(timespec='minutes'), s['posisi'], s['skor'], s['isi'], s['adab'], s['kontak'], s['pengisi'], s['nfill'], s['mode'], s['url'] or ''])
    return f.getvalue().encode('utf-8')


# ---------- simulasi (tanpa alat; ditandai jelas di dashboard) ----------

_RENCANA = [(0, 14), (1, 4), (0, 10), (4, 1), (0, 8), (2, 3), (0, 16), (1, 2), (0, 9), (2, 4), (0, 12), (3, 2), (0, 11), (1, 5), (0, 14), (4, 1), (0, 10), (2, 2), (0, 12), (1, 3), (0, 15)]
_POLA = [c for c, n in _RENCANA for _ in range(n)]
_NAMA_KELAS = ['natap', 'lirik', 'nunduk', 'tidak_ada', 'ragu']


def telemetri_simulasi(now_ms):
    """Kiriman tiap 5 dtk selama 10 menit terakhir. Deterministik per slot waktu, jadi grafiknya berjalan mulus."""
    akhir = now_ms // 5000
    rows, jumlah, prev = [], 0, None
    for k in range(akhir - 124, akhir + 1):
        rnd = random.Random(k * 7919)
        c = _POLA[k % len(_POLA)]
        base = {0: rnd.uniform(.74, .95), 1: rnd.uniform(.7, .86), 2: rnd.uniform(.64, .82), 3: rnd.uniform(.9, .99), 4: rnd.uniform(.45, .58)}[c]
        conf = base if prev is None or prev[0] != c else prev[1] * .55 + base * .45
        hit = rnd.random() < .075 and c != 3
        jumlah += 1 if hit else 0
        fprob = rnd.uniform(62, 93) if hit else max(2, rnd.gauss(13, 6))
        rows.append(normalisasi({
            'ts': k * 5000 + 1200, 'gaze': _NAMA_KELAS[c], 'conf': round(conf, 2), 'fillerProb': round(fprob), 'filler': jumlah,
            'screen': 'jawab', 'question': 3 + (k // 40) % 4, 'session': 'sim', 'rssi': -58 - (k % 7), 'heap': 182000 + (k % 5) * 900, 'camFps': 0.75, 'mode': 'online',
        }))
        prev = (c, conf)
    return rows


_SESI_CONTOH = [
    (6, 9.2, 'Admin gudang', 61, 64, 80, 48, 52, (48, 33, 19), 'online'),
    (6, 15.6, 'Kasir minimarket', 66, 70, 84, 55, 56, (55, 28, 17), 'online'),
    (5, 10.1, 'Barista', 64, None, None, 58, 70, None, 'offline'),
    (4, 13.3, 'Customer service', 70, 72, 88, 61, 60, (61, 25, 14), 'online'),
    (3, 8.8, 'Staf administrasi', 73, 76, 86, 64, 66, (64, 22, 14), 'online'),
    (3, 16.0, 'Junior web developer', 75, 80, 88, 66, 68, (66, 20, 14), 'online'),
    (2, 11.5, 'Teknisi jaringan', 71, None, None, 69, 72, None, 'offline'),
    (1, 9.9, 'Data entry', 78, 82, 90, 70, 72, (70, 18, 12), 'online'),
    (1, 14.3, 'Junior web developer', 82, 85, 90, 72, 80, (72, 17, 11), 'online'),
    (0, 15.1, 'Marketing digital', 80, 84, 92, 74, 72, (74, 15, 11), 'online'),
]


def riwayat_simulasi(base):
    hari_ini = datetime.now(WIB).replace(hour=0, minute=0, second=0, microsecond=0)
    out = []
    for i, (h, jm, pos, sk, isi, adab, kon, peng, gz, mode) in enumerate(_SESI_CONTOH):
        t = int((hari_ini.timestamp() - h * 86400 + jm * 3600) * 1000)
        out.append({'id': f'contoh{i}', 't': t, 'posisi': pos, 'skor': sk, 'isi': isi, 'adab': adab, 'kontak': kon, 'pengisi': peng, 'nfill': None,
                    'gaze': list(gz) if gz else None, 'mode': mode, 'akhir': 'normal', 'url': f'{base}/r/contoh' if mode == 'online' else None})
    return out
