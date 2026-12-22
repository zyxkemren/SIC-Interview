"""Metrik model yang tampil di tab "Model ML". Sumber: dokumen model tim (ml-cam-readme, model-filler).
Ganti "[ISI]" dengan angka dari Edge Impulse kalau sudah ada; jangan dikarang."""

MODEL = {
    'gaze': {
        'judul': 'Arah pandang',
        'sub': 'Kamera ESP32-CAM, 4 kelas + status ragu.',
        'angka': [('Akurasi', '78,34%'), ('Precision', '0,82'), ('Recall', '0,82'), ('F1', '0,82')],
        'kolom': ['Melirik', 'Natap', 'Menunduk', 'Tidak ada', 'Ragu'],
        'cm': [
            ('Melirik', [78.7, 10.7, 5.3, 0, 5.3]),
            ('Natap', [2.6, 73.7, 15.8, 0, 7.9]),
            ('Menunduk', [7.7, 20.0, 63.1, 0, 9.2]),
            ('Tidak ada', [0, 0, 0, 100, 0]),
        ],
        'cmKet': 'Baris = kelas asli, kolom = tebakan model. 277 foto dari 2 orang yang tidak ikut dilatih.',
        'info': [('Model', 'MobileNetV2 96×96 α0,35, int8'), ('Di perangkat', '±1,15 dtk per frame · RAM ±160 KB · flash ±536 KB'), ('Dataset', '1.257 foto dari 8 orang, CSV berlabel')],
    },
    'filler': {
        'judul': 'Kata pengisi',
        'sub': 'Mikrofon INMP441 di ESP32-S3, 3 kelas.',
        'angka': [('Akurasi tes', '73,9%'), ('Validasi', '94,5%'), ('Precision', '[ISI]'), ('F1', '[ISI]')],
        'kelas': [('Bicara', 90.3, 'Hampir selalu benar.'), ('Filler', 75.3, '17% tertebak sebagai bicara.'), ('Noise', 43.2, '32% tertebak sebagai filler: titik paling lemah.')],
        'info': [('Model', 'MFCC + 1D CNN, jendela 1 dtk'), ('Di perangkat', '±5 ms per jendela · RAM 11,6 KB · flash 46,6 KB'), ('Dataset', '453 jendela suara, tes 1 orang')],
    },
    'alur': [
        ('Sensor', 'Kamera OV2640 dan mikrofon INMP441'),
        ('Model di alat', 'Arah pandang di ESP32-CAM, kata pengisi di ESP32-S3'),
        ('Aktuator', 'LED kuning atau merah, plus pesan di layar'),
        ('Telemetri', 'HTTPS tiap ±5 dtk ke server, disimpan di Redis'),
        ('Dashboard', 'Streamlit membaca Redis, atau mode simulasi'),
    ],
}
