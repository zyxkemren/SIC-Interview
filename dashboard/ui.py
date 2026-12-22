"""Komponen tampilan dashboard (st.components.v2).

Satu komponen, lima tampilan: status (sidebar), kepala, langsung, riwayat, model.
Komponen dipasang dengan `key` tetap, jadi saat data baru datang tampilannya diperbarui di tempat
(tidak dibuat ulang): grafik bisa terus berjalan, warna LED bertransisi, dan angka menghitung naik.
"""

import json
from pathlib import Path

import streamlit as st

A = json.loads(Path(__file__).with_name('assets').joinpath('ui.json').read_text())

CSS = r'''
:host { display: block; }
.kk {
  --ink: #17232A; --mut: #4A5A63; --card: #FFFFFF; --card2: #EEF4F7; --line: rgba(23,35,42,.10);
  --acc: #2F6F8F; --onacc: #FFFFFF; --accc: #D6E9F2; --onaccc: #173F55; --track: #E7EDF0; --grid: #E3EAEE;
  --c0: #2F7192; --c1: #8F93DA; --c2: #E1A95F; --c3: #C3CCD2; --c4: #E3E8EB;
  --a0: #7FB0D4; --a1: #6DBFB8; --a2: #9A9ED9; --a3: #86C49A; --a2ink: #363B7A;
  --mata: #FFFFFF; --filler: #D9534F; --fillarea: rgba(217,83,79,.12); --warn: #FFF1D6; --onwarn: #5C3B00;
  --l-hijau: #3FA463; --l-kuning: #E8B83A; --l-merah: #D9534F; --l-mati: #9AA5AB;
  --glass: linear-gradient(160deg, rgba(255,255,255,.7), rgba(255,255,255,.32)), radial-gradient(120% 90% at 0% 0%, #C9E2F0 0%, transparent 70%), radial-gradient(110% 90% at 100% 100%, #DCDEF6 0%, transparent 72%);
  --gline: rgba(255,255,255,.85); --gsh: 0 18px 30px -22px rgba(31,77,110,.45); --gr: .06; --grm: multiply;
  --heat: 47,113,146; --heatmax: .45;
  --hijau-bg: #DDF1E3; --hijau-ink: #123D22; --hijau-mut: #2E5A3C; --hijau-line: rgba(63,164,99,.35);
  --kuning-bg: #FBEEC8; --kuning-ink: #4A3600; --kuning-mut: #6B5212; --kuning-line: rgba(214,165,40,.5);
  --merah-bg: #FADCDA; --merah-ink: #5E1513; --merah-mut: #7E3431; --merah-line: rgba(217,83,79,.42);
  --mati-bg: #FFFFFF; --mati-ink: #17232A; --mati-mut: #4A5A63; --mati-line: rgba(23,35,42,.10);
  --ease: cubic-bezier(.2,0,0,1); --pegas: cubic-bezier(.3,1.35,.5,1);
  container-type: inline-size; color: var(--ink); font-family: inherit; -webkit-font-smoothing: antialiased;
}
.kk[data-dark='1'] {
  --ink: #E4E2E3; --mut: #C2C6C9; --card: #1F2020; --card2: #292A2B; --line: rgba(255,255,255,.09);
  --acc: #A9CDE3; --onacc: #0F2A38; --accc: #2A3B45; --onaccc: #D4E7F2; --track: #343637; --grid: #2C2E30;
  --c0: #7FB9DA; --c1: #A9ACEB; --c2: #E7B878; --c3: #5B6266; --c4: #3A3D40;
  --a0: #9BCCF1; --a1: #83D5CD; --a2: #BEC2FF; --a3: #96D5A9; --a2ink: #BEC2FF;
  --mata: #1F2020; --filler: #EE7471; --fillarea: rgba(238,116,113,.14); --warn: #3D3220; --onwarn: #F6DDB0;
  --l-hijau: #5CC07E; --l-kuning: #F0C450; --l-merah: #EE7471; --l-mati: #7C858A;
  --glass: linear-gradient(160deg, rgba(74,83,91,.58), rgba(40,44,48,.46)), radial-gradient(120% 90% at 0% 0%, #22323D 0%, transparent 70%), radial-gradient(110% 90% at 100% 100%, #25273A 0%, transparent 72%);
  --gline: rgba(255,255,255,.16); --gsh: 0 18px 30px -22px rgba(0,0,0,.8); --gr: .07; --grm: screen;
  --heat: 127,185,218; --heatmax: .33;
  --hijau-bg: #1C3325; --hijau-ink: #CDEFD7; --hijau-mut: #A6CFB2; --hijau-line: rgba(92,192,126,.35);
  --kuning-bg: #3A3117; --kuning-ink: #F7E4AE; --kuning-mut: #D9C483; --kuning-line: rgba(240,196,80,.4);
  --merah-bg: #42201F; --merah-ink: #FFD9D6; --merah-mut: #E7AFAB; --merah-line: rgba(238,116,113,.42);
  --mati-bg: #1F2020; --mati-ink: #E4E2E3; --mati-mut: #C2C6C9; --mati-line: rgba(255,255,255,.09);
}
.kk *, .kk *::before, .kk *::after { box-sizing: border-box; }
.kk h1, .kk h2, .kk h3, .kk p { margin: 0; }
.kk a { color: var(--acc); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.tumpuk { display: flex; flex-direction: column; gap: 16px; }
.g4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.g21 { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); gap: 16px; }
.g11 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.g4in { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.alur { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px; list-style: none; margin: 16px 0 0; padding: 0; }
@container (max-width: 860px) { .g21, .g11 { grid-template-columns: minmax(0, 1fr); } .alur { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 760px) { .g4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 520px) { .g4 { grid-template-columns: minmax(0, 1fr); } .g4in { grid-template-columns: repeat(2, minmax(0, 1fr)); } .alur { grid-template-columns: minmax(0, 1fr); } .kartu { padding: 18px 18px; } }

.kartu { position: relative; min-width: 0; padding: 22px 24px; border-radius: 24px; background: var(--card); border: 1px solid var(--line); transition: background-color .5s, border-color .5s, border-radius .6s var(--pegas); }
.kartu.kecil { padding: 18px 20px; }
.h2 { font-size: 18px; line-height: 24px; font-weight: 700; letter-spacing: -0.01em; }
.ket { margin-top: 2px; font-size: 14px; line-height: 20px; color: var(--mut); }
.kepala-kartu { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 10px 16px; }
.kep { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 42px; }
.lab { font-size: 13.5px; line-height: 18px; font-weight: 600; color: var(--mut); }
.nilai { margin-top: 10px; font-size: 26px; line-height: 32px; font-weight: 750; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.sub { margin-top: 4px; font-size: 13.5px; line-height: 19px; color: var(--mut); }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; background: var(--card2); color: var(--mut); font-size: 12.5px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.legenda { display: flex; flex-wrap: wrap; gap: 6px 16px; }
.legenda span { display: inline-flex; align-items: center; gap: 7px; font-size: 12.5px; line-height: 16px; color: var(--mut); }
.legenda i { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
.sumbu { display: flex; justify-content: space-between; margin-top: 6px; font-size: 11.5px; line-height: 14px; color: var(--mut); font-variant-numeric: tabular-nums; }
.bentuk { flex-shrink: 0; overflow: visible; }
.bentuk path { transition: transform .7s var(--pegas); transform-origin: 50% 50%; transform-box: fill-box; }
.kartu:hover .bentuk path { transform: rotate(90deg) scale(1.15); }
.m3 { animation: m3 16s var(--ease) infinite; } .m3big { animation: m3big 24s var(--ease) infinite; } .m3logo { animation: kklogo 12s var(--ease) infinite; }

/* maskot */
.maskot g { transition: transform .7s var(--pegas), opacity .4s; }
.maskot .mata-geser { transition: transform .6s var(--pegas); }
.maskot .mata-skala { transform-box: fill-box; transform-origin: center; transition: transform .35s ease-out; }
.kedip { transform-box: fill-box; transform-origin: center; animation: kedip 4.6s ease-in-out infinite; }
.kedip.lambat { animation-duration: 6.2s; animation-delay: -2s; }
@keyframes kedip { 0%, 90%, 100% { transform: scaleY(1); } 94% { transform: scaleY(.08); } }
.mulut { fill: none; stroke: var(--mata); stroke-width: 11; stroke-linecap: round; transition: opacity .3s; }

/* grafik */
.grafik { display: block; width: 100%; overflow: hidden; -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 7%); mask-image: linear-gradient(90deg, transparent 0, #000 7%); }
.grafik line, .grafik path { vector-effect: non-scaling-stroke; }
.y-lab { position: absolute; left: 0; top: 0; height: 150px; display: flex; flex-direction: column; justify-content: space-between; font-size: 11px; line-height: 12px; color: var(--mut); pointer-events: none; z-index: 1; }
.titik-baru { animation: titik .6s var(--pegas) both; transform-box: fill-box; transform-origin: center; }
@keyframes titik { from { opacity: 0; } }
.denyut-ujung { animation: ujung 1.6s ease-in-out infinite; }
@keyframes ujung { 50% { opacity: .35; } }

/* bar */
.bar { height: 8px; border-radius: 999px; background: var(--track); overflow: hidden; }
.bar > i { display: block; height: 100%; border-radius: 999px; width: 0; transition: width .9s var(--ease); }
.barisbar { display: flex; flex-direction: column; gap: 6px; }
.barisbar .atas { display: flex; justify-content: space-between; font-size: 13.5px; line-height: 18px; }
.barisbar .atas b { font-variant-numeric: tabular-nums; }

/* kartu LED: seluruh kotak mengikuti warna lampu */
.led { position: relative; isolation: isolate; overflow: hidden; background: var(--bg); border-color: var(--garis); color: var(--tinta);
  transition: background-color .7s var(--ease), border-color .7s, color .7s; }
.led .lab, .led .sub { color: var(--redup); transition: color .7s; }
.led .bloom { position: absolute; z-index: -1; right: -70px; top: -80px; width: 230px; height: 230px; border-radius: 50%; background: radial-gradient(closest-side, var(--lampu), transparent); opacity: .42; pointer-events: none; transition: background .5s; }
.led .lampu { width: 24px; height: 24px; margin-right: 9px; border-radius: 50%; flex-shrink: 0; background: radial-gradient(circle at 34% 30%, rgba(255,255,255,.95) 0 14%, var(--lampu) 46%); box-shadow: 0 0 0 1px rgba(255,255,255,.5), 0 0 18px 4px var(--lampu); transition: background .5s, box-shadow .5s; }
.led-hijau { --bg: var(--hijau-bg); --tinta: var(--hijau-ink); --redup: var(--hijau-mut); --garis: var(--hijau-line); --lampu: var(--l-hijau); }
.led-kuning { --bg: var(--kuning-bg); --tinta: var(--kuning-ink); --redup: var(--kuning-mut); --garis: var(--kuning-line); --lampu: var(--l-kuning); }
.led-merah { --bg: var(--merah-bg); --tinta: var(--merah-ink); --redup: var(--merah-mut); --garis: var(--merah-line); --lampu: var(--l-merah); }
.led-mati { --bg: var(--mati-bg); --tinta: var(--mati-ink); --redup: var(--mati-mut); --garis: var(--mati-line); --lampu: var(--l-mati); }
.led-mati .bloom { opacity: .12; } .led-mati .lampu { box-shadow: 0 0 0 1px rgba(255,255,255,.4); }
.gerak .led-hijau .bloom { animation: napasled 4.5s ease-in-out infinite; }
.gerak .led-kuning .bloom { animation: denyutled 1.5s ease-in-out infinite; } .gerak .led-kuning .lampu { animation: denyutlampu 1.5s ease-in-out infinite; }
.gerak .led.kilat { animation: kilatkartu .9s var(--ease); } .gerak .led.kilat .bloom { animation: kilatled .9s var(--ease) both; } .gerak .led.kilat .lampu { animation: kilatlampu .5s ease-out; }
@keyframes napasled { 0%, 100% { opacity: .32; transform: scale(.92); } 50% { opacity: .5; transform: scale(1.04); } }
@keyframes denyutled { 0%, 100% { opacity: .38; transform: scale(.9); } 50% { opacity: .75; transform: scale(1.12); } }
@keyframes denyutlampu { 50% { transform: scale(1.12); } }
@keyframes kilatled { 0% { opacity: .95; transform: scale(1.35); } 22% { opacity: .9; transform: scale(1.25); } 100% { opacity: .45; transform: scale(1); } }
@keyframes kilatkartu { 0% { box-shadow: 0 0 0 0 transparent; } 18% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--lampu) 32%, transparent), 0 14px 34px -10px color-mix(in srgb, var(--lampu) 55%, transparent); } 100% { box-shadow: 0 0 0 0 transparent; } }
@keyframes kilatlampu { 0%, 100% { transform: scale(1); } 20% { transform: scale(1.22); } }

/* log kejadian */
.log { list-style: none; margin: 14px 0 0; padding: 0; }
.log li { display: flex; gap: 12px; align-items: flex-start; padding: 11px 0; border-top: 1px solid var(--line); }
.log li > i { width: 12px; height: 12px; margin-top: 3px; border-radius: 50%; flex-shrink: 0; }
.log .isi { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .log b { font-size: 14px; line-height: 19px; font-weight: 650; } .log small { font-size: 12.5px; line-height: 17px; color: var(--mut); }
.log .jam { margin-left: auto; font-size: 12.5px; line-height: 19px; color: var(--mut); font-variant-numeric: tabular-nums; white-space: nowrap; }
.gerak .log li.baru { animation: lognew .7s var(--pegas) both; }
@keyframes lognew { from { opacity: 0; transform: translateY(-10px); filter: blur(6px); } }
.kosong { padding: 18px 0 4px; font-size: 14px; line-height: 20px; color: var(--mut); }

/* kepala halaman */
.judul { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px 20px; }
.judul h1 { font-size: clamp(28px, 4.2cqw, 40px); line-height: 1.12; font-weight: 750; letter-spacing: -0.03em; }
.judul p { margin-top: 6px; font-size: 15px; line-height: 22px; color: var(--mut); }
.kanan { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pil { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 14px; border-radius: 999px; font-size: 13.5px; font-weight: 700; transition: background-color .5s, color .5s; }
.pil.langsung { background: var(--accc); color: var(--onaccc); } .pil.simulasi { background: var(--warn); color: var(--onwarn); } .pil.diam { background: var(--card2); color: var(--mut); }
.nadi { width: 8px; height: 8px; border-radius: 50%; background: currentColor; flex-shrink: 0; }
.gerak .nadi { animation: nadi 1.6s ease-in-out infinite; } .pil.diam .nadi { animation: none; opacity: .6; }
@keyframes nadi { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
.jamnow { font-size: 13.5px; color: var(--mut); font-variant-numeric: tabular-nums; }
.banner { display: flex; gap: 12px; align-items: center; margin-top: 16px; padding: 14px 18px; border-radius: 18px; background: var(--warn); color: var(--onwarn); font-size: 14px; line-height: 20px; }
.banner[hidden] { display: none; }

/* status di sidebar: kaca bertekstur */
.kaca { position: relative; isolation: isolate; overflow: hidden; padding: 18px; border-radius: 26px; background: var(--glass); border: 1px solid var(--gline); box-shadow: var(--gsh); -webkit-backdrop-filter: blur(18px) saturate(140%); backdrop-filter: blur(18px) saturate(140%); display: flex; flex-direction: column; gap: 10px; }
.kaca::before { content: ''; position: absolute; inset: 0; z-index: -1; background-image: url(data:image/png;base64,__BUTIR__); background-size: 160px; mix-blend-mode: var(--grm); opacity: var(--gr); pointer-events: none; }
.kaca .atas { display: flex; align-items: center; gap: 14px; margin-bottom: 4px; }
.kaca .st { display: flex; align-items: center; gap: 8px; font-size: 15.5px; line-height: 20px; font-weight: 700; }
.kaca .st i { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; transition: background .5s; }
.kaca .umur { font-size: 13px; line-height: 18px; color: var(--mut); font-variant-numeric: tabular-nums; }
.kaca hr { height: 1px; margin: 0; border: 0; background: var(--gline); }
.baris { display: flex; justify-content: space-between; gap: 10px; font-size: 13.5px; line-height: 19px; } .baris span:first-child { color: var(--mut); } .baris b { font-weight: 650; text-align: right; font-variant-numeric: tabular-nums; }
.gerak .ngambang { animation: ngambang 4s ease-in-out infinite; } @keyframes ngambang { 50% { transform: translateY(-4px); } }

/* riwayat */
.tabelbox { margin: 14px -24px -22px; overflow-x: auto; }
table.sesi { width: 100%; min-width: 760px; border-collapse: collapse; font-size: 14px; line-height: 19px; }
table.sesi th { padding: 10px 14px; text-align: left; font-size: 12.5px; font-weight: 650; color: var(--mut); white-space: nowrap; }
table.sesi td { padding: 12px 14px; border-top: 1px solid var(--line); white-space: nowrap; font-variant-numeric: tabular-nums; }
table.sesi .r { text-align: right; }
.buka { display: inline-flex; align-items: center; min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); font-size: 13px; font-weight: 650; text-decoration: none; transition: background .3s, border-radius .4s var(--pegas); }
.buka:hover { background: var(--card2); border-radius: 12px; }
.gerak .muncul table.sesi tbody tr { animation: barisnaik .6s var(--ease) both; animation-delay: calc(var(--i) * 40ms + .3s); }
@keyframes barisnaik { from { opacity: 0; transform: translateY(6px); } }
.garis-skor { stroke-dasharray: 1; stroke-dashoffset: 0; }
.gerak .muncul .garis-skor { animation: gambar 1.6s var(--ease) .2s both; }
@keyframes gambar { from { stroke-dashoffset: 1; } }
.titik-skor { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--card); border: 2.5px solid var(--acc); }
.gerak .muncul .titik-skor { animation: pop .5s var(--pegas) both; animation-delay: calc(var(--i) * 80ms + .5s); }
@keyframes pop { from { transform: scale(0); } }
.tiang { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 6px; align-items: center; }
.tiang .isi { width: 100%; max-width: 30px; height: 150px; display: flex; flex-direction: column-reverse; border-radius: 8px; overflow: hidden; background: var(--track); }
.tiang .isi i { display: block; transform-origin: 50% 100%; }
.gerak .muncul .tiang .isi { animation: tumbuh .9s var(--pegas) both; animation-delay: calc(var(--i) * 60ms + .3s); transform-origin: 50% 100%; }
@keyframes tumbuh { from { transform: scaleY(0); } }
.tiang span { font-size: 11px; line-height: 14px; color: var(--mut); }

/* model */
.angka { padding: 14px 16px; border-radius: 18px; background: var(--card2); }
.angka div:first-child { font-size: 12.5px; line-height: 16px; font-weight: 600; color: var(--mut); }
.angka div:last-child { margin-top: 6px; font-size: 22px; line-height: 28px; font-weight: 750; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
table.cm { width: 100%; min-width: 360px; border-collapse: collapse; }
table.cm th { padding: 8px 6px; font-size: 12px; font-weight: 650; color: var(--mut); text-align: center; }
table.cm th[scope='row'] { padding: 8px 10px 8px 0; font-size: 12.5px; color: var(--ink); text-align: left; white-space: nowrap; }
table.cm td { padding: 2px; }
table.cm td div { height: 40px; display: grid; place-items: center; border-radius: 10px; font-size: 13px; font-variant-numeric: tabular-nums; background: rgba(var(--heat), calc(.05 + var(--v) * var(--heatmax))); }
table.cm td.diag div { border: 2px solid var(--acc); font-weight: 750; }
.gerak .muncul table.cm td div { animation: sel .6s var(--ease) both; animation-delay: calc(var(--i) * 35ms + .2s); }
@keyframes sel { from { opacity: 0; transform: scale(.8); } }
dl.info { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0; font-size: 14px; line-height: 20px; } dl.info dt { color: var(--mut); } dl.info dd { margin: 0; font-weight: 600; }
.alur li { display: flex; gap: 12px; align-items: flex-start; min-width: 0; }
.alur li > span:first-child { width: 30px; height: 30px; border-radius: 50%; background: var(--accc); color: var(--onaccc); display: grid; place-items: center; font-size: 13px; font-weight: 750; flex-shrink: 0; }
.alur b { display: block; font-size: 14.5px; line-height: 20px; } .alur small { display: block; margin-top: 2px; font-size: 13px; line-height: 18px; color: var(--mut); }
.gerak .muncul .alur li { animation: barisnaik .6s var(--ease) both; animation-delay: calc(var(--i) * 90ms + .3s); }

/* pembuka: kartu muncul dari kaca buram */
.gerak .frost { animation: frost 1.1s var(--ease) both; animation-delay: calc(var(--i, 0) * 70ms); }
@keyframes frost { 0% { opacity: 0; filter: blur(14px); transform: translateY(10px) scale(.985); } 55% { opacity: .85; filter: blur(3px); } 100% { opacity: 1; filter: blur(0); transform: none; } }
.kk:not(.muncul) .frost { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .kk *, .kk *::before, .kk *::after { animation: none !important; transition: none !important; } }

/* tombol sumber data: sama dengan desain canvas */
.lbl { margin-bottom: 8px; font-size: 12.5px; line-height: 16px; font-weight: 700; letter-spacing: .02em; color: var(--mut); }
.seg { display: flex; padding: 4px; border-radius: 999px; background: var(--card2); border: 1px solid var(--line); }
.seg button { flex: 1; min-height: 40px; border: 0; border-radius: 999px; background: transparent; color: var(--mut); font: inherit; font-size: 13.5px; font-weight: 650; cursor: pointer; transition: background-color .35s var(--ease), color .35s var(--ease); }
.seg button[aria-checked='true'] { background: var(--card); color: var(--ink); }
.seg button:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
''' + A['keyframes']

CSS = CSS.replace('__BUTIR__', A['butir'])

JS = r'''
const SH = __SHAPES__;
const LOGO = __LOGO__;
const KELAS = ['Natap kamera', 'Melirik', 'Menunduk', 'Tidak ada wajah', 'Ragu'];
const ST = new WeakMap();
const kurang = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const koma = (n, d = 0) => (n == null || Number.isNaN(n) ? '–' : Number(n).toFixed(d).replace('.', ','));
const q = (r, k) => r.querySelector(`[data-r="${k}"]`);
const bentuk = (s, c, n = 26, dl = 0) => `<svg class="bentuk" viewBox="0 0 380 380" width="${n}" height="${n}" aria-hidden="true"><path class="m3" d="${SH[s]}" fill="${c}" style="animation-delay:${dl}s"></path></svg>`;

function maskot(n, mulut = '', kedip = '') {
  return `<svg class="maskot" viewBox="0 0 380 380" width="${n}" height="${n}" aria-hidden="true" style="overflow:visible;flex-shrink:0">
    <g data-r="badan" style="transform-origin:190px 330px"><path class="m3big" d="${SH.cookie9}" fill="var(--a2)"></path>
      <g class="mata-geser" data-r="geser"><g class="mata-skala" data-r="skala"><g class="kedip ${kedip}"><ellipse cx="142" cy="180" rx="17" ry="26" fill="var(--mata)"></ellipse><ellipse cx="238" cy="180" rx="17" ry="26" fill="var(--mata)"></ellipse></g></g>${mulut}</g></g></svg>`;
}
// pose maskot per kelas arah pandang: [geser x, geser y, tinggi mata, miring, opacity]
const POSE = [[0, 0, 1, 0, 1], [48, -6, 0.95, 7, 1], [0, 62, 0.5, 0, 1], [0, 26, 0.1, 0, 0.5], [22, -22, 0.7, -9, 1]];
function setPose(svg, k, arah = 1) {
  const p = POSE[k] ?? POSE[3];
  q(svg, 'badan').style.transform = `rotate(${p[3] * (k === 1 ? arah : 1)}deg)`;
  q(svg, 'badan').style.opacity = p[4];
  q(svg, 'geser').style.transform = `translate(${p[0] * (k === 1 ? arah : 1)}px, ${p[1]}px)`;
  q(svg, 'skala').style.transform = `scale(1, ${p[2]})`;
  const m = svg.querySelector('.ragu'); if (m) m.style.opacity = k === 4 ? 1 : 0;
}

function gelap(host) {
  const s = getComputedStyle(host);
  const bg = s.getPropertyValue('--st-background-color').trim() || getComputedStyle(document.body).backgroundColor;
  const c = document.createElement('canvas').getContext('2d');
  c.fillStyle = bg || '#fff';
  const h = c.fillStyle;
  let r = 255, g = 255, b = 255;
  if (h.startsWith('#')) { r = parseInt(h.slice(1, 3), 16); g = parseInt(h.slice(3, 5), 16); b = parseInt(h.slice(5, 7), 16); }
  else { const m = h.match(/[\d.]+/g); if (m) [r, g, b] = m.map(Number); }
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
}

// angka yang menghitung naik/turun ke nilai baru
function hitung(node, ke, fmt = (v) => String(Math.round(v))) {
  if (ke == null || Number.isNaN(ke)) { node.textContent = '–'; node._v = null; return; }
  const dari = node._v ?? 0;
  node._v = ke;
  if (kurang() || dari === ke) { node.textContent = fmt(ke); return; }
  const t0 = performance.now(), dur = 900;
  cancelAnimationFrame(node._raf);
  const step = (t) => { const x = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - x, 3); node.textContent = fmt(dari + (ke - dari) * e); if (x < 1) node._raf = requestAnimationFrame(step); };
  node._raf = requestAnimationFrame(step);
}

function teks(node, v) { if (node && node.textContent !== String(v)) node.textContent = v; }

/* ================= status (sidebar) ================= */
function bangunStatus(akar) {
  akar.innerHTML = `<div class="kaca frost">
    <div class="atas"><span class="ngambang" data-r="mk">${maskot(52, '<path class="mulut" d="M166 230 Q190 252 214 230"></path>', 'lambat')}</span>
      <span style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="st"><i data-r="titik"></i><span data-r="teks"></span></span><span class="umur" data-r="umur"></span></span></div>
    <hr>
    <div class="baris"><span>WiFi</span><b data-r="wifi"></b></div>
    <div class="baris"><span>Kamera</span><b data-r="kamera"></b></div>
    <div class="baris"><span>Memori bebas</span><b data-r="memori"></b></div>
    <div class="baris"><span>Mode</span><b data-r="mode"></b></div>
  </div>`;
}
function isiStatus(akar, d, st) {
  const warna = d.sim ? 'var(--l-kuning)' : d.online ? 'var(--l-hijau)' : 'var(--l-mati)';
  q(akar, 'titik').style.background = warna;
  teks(q(akar, 'teks'), d.sim ? 'Simulasi' : d.online ? 'Alat online' : 'Alat offline');
  for (const k of ['wifi', 'kamera', 'memori', 'mode']) teks(q(akar, k), d.status[k]);
  st.umurDasar = d.umur; st.t0 = Date.now();
  const mk = q(akar, 'mk').querySelector('svg');
  q(mk, 'skala').style.transform = d.online || d.sim ? 'scale(1, 1)' : 'scale(1, 0.12)';
  q(mk, 'badan').style.opacity = d.online || d.sim ? 1 : 0.6;
  st.tik = () => { const u = st.umurDasar == null ? null : st.umurDasar + Math.round((Date.now() - st.t0) / 1000); teks(q(akar, 'umur'), u == null ? 'belum ada kiriman' : u < 120 ? `kiriman ${u} dtk lalu` : `kiriman ${Math.round(u / 60)} mnt lalu`); };
  st.tik();
}
function hidupStatus(akar, st) {
  const kartu = akar.querySelector('.kaca');
  const mk = q(akar, 'mk').querySelector('svg');
  // mata maskot mengikuti kursor di dalam kartu
  const gerak = (e) => {
    const b = mk.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, (e.clientX - (b.left + b.width / 2)) / 120));
    const dy = Math.max(-1, Math.min(1, (e.clientY - (b.top + b.height / 2)) / 120));
    q(mk, 'geser').style.transform = `translate(${dx * 44}px, ${dy * 38}px)`;
  };
  const pergi = () => { q(mk, 'geser').style.transform = ''; };
  if (!kurang()) { kartu.addEventListener('pointermove', gerak); kartu.addEventListener('pointerleave', pergi); }
  const iv = setInterval(() => st.tik && st.tik(), 1000);
  return () => { clearInterval(iv); kartu.removeEventListener('pointermove', gerak); kartu.removeEventListener('pointerleave', pergi); };
}

/* ================= kepala halaman ================= */
function bangunKepala(akar) {
  akar.innerHTML = `<div class="judul frost"><div><h1>Pantauan cermin</h1><p>Prediksi model, aktuator, dan riwayat sesi dari cermin kata kaca.</p></div>
    <div class="kanan"><span class="pil" data-r="pil"><span class="nadi"></span><span data-r="pilTeks"></span></span><span class="jamnow" data-r="jam"></span></div></div>
    <div class="banner" data-r="banner" role="status" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" style="flex-shrink:0"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.5v.5"></path></svg><span data-r="pesan"></span></div>`;
}
function isiKepala(akar, d, st) {
  const pil = q(akar, 'pil');
  pil.className = 'pil ' + (d.sim ? 'simulasi' : d.online ? 'langsung' : 'diam');
  teks(q(akar, 'pilTeks'), d.sim ? 'Simulasi' : d.online ? 'Langsung' : 'Alat offline');
  const b = q(akar, 'banner');
  b.hidden = !d.pesan;
  q(akar, 'pesan').innerHTML = d.pesan || '';
  st.selisih = d.now - Date.now();
  st.tik = () => {
    const t = new Date(Date.now() + st.selisih);
    teks(q(akar, 'jam'), new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' }).format(t) + ' · ' + new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(t).replace(/:/g, '.'));
  };
  st.tik();
}
function hidupKepala(akar, st) { const iv = setInterval(() => st.tik && st.tik(), 1000); return () => clearInterval(iv); }

/* ================= langsung ================= */
const LEG = (n) => `<div class="legenda">${KELAS.slice(0, n).map((k, i) => `<span><i style="background:var(--c${i})"></i>${k}</span>`).join('')}</div>`;
function bangunLangsung(akar) {
  akar.innerHTML = `<div class="tumpuk">
  <div class="g4">
    <section class="kartu kecil frost" style="--i:0"><div class="kep"><span class="lab">Layar alat</span>${bentuk('cookie9', 'var(--a0)')}</div><div class="nilai" data-r="layar"></div><div class="sub" data-r="subLayar"></div></section>
    <section class="kartu kecil frost" style="--i:1"><div class="kep"><span class="lab">Arah pandang</span><span data-r="mk" style="display:flex">${maskot(42, '<path class="mulut ragu" d="M168 238 q11 -11 22 0 t22 0" style="opacity:0"></path>')}</span></div><div class="nilai" data-r="kelas"></div><div class="sub" data-r="conf"></div></section>
    <section class="kartu kecil frost" style="--i:2"><div class="kep"><span class="lab">Kata pengisi</span>${bentuk('pentagon', 'var(--a3)', 26, -4)}</div><div class="nilai"><span data-r="nfill">0</span>×</div><div class="sub" data-r="perMenit"></div></section>
    <section class="kartu kecil led led-mati frost" style="--i:3" data-r="led" aria-live="polite"><span class="bloom" aria-hidden="true"></span><div class="kep"><span class="lab">LED aktuator</span><span class="lampu" aria-hidden="true"></span></div><div class="nilai" data-r="ledNama"></div><div class="sub" data-r="ledSebab"></div></section>
  </div>
  <div class="g21">
    <section class="kartu frost" style="--i:4">
      <div class="kepala-kartu"><div><h2 class="h2">Arah pandang, 10 menit terakhir</h2><p class="ket">Hasil model di ESP32-CAM. Satu titik = satu kiriman telemetri.</p></div>${LEG(5)}</div>
      <div style="position:relative;margin-top:18px;padding-left:26px">
        <div class="y-lab" aria-hidden="true"><span>1,0</span><span>0,5</span><span>0</span></div>
        <svg class="grafik" viewBox="0 0 720 196" preserveAspectRatio="none" role="img" aria-label="Grafik keyakinan dan kelas arah pandang selama 10 menit terakhir" style="height:196px">
          <g stroke="var(--grid)" stroke-width="1"><line x1="0" y1="6" x2="720" y2="6"></line><line x1="0" y1="78" x2="720" y2="78"></line><line x1="0" y1="150" x2="720" y2="150"></line></g>
          <line x1="0" y1="49.2" x2="720" y2="49.2" stroke="var(--l-kuning)" stroke-width="1.5" stroke-dasharray="6 5"></line>
          <line x1="0" y1="63.6" x2="720" y2="63.6" stroke="var(--mut)" stroke-width="1" stroke-dasharray="2 4" opacity=".7"></line>
          <g data-r="gG"><path data-r="gArea" fill="var(--accc)" opacity=".55"></path><path data-r="gLine" fill="none" stroke="var(--acc)" stroke-width="2.25" stroke-linejoin="round"></path><g data-r="gStrip"></g><line data-r="gUjung" class="denyut-ujung" stroke="var(--acc)" stroke-width="10" stroke-linecap="round"></line></g>
        </svg>
        <div class="sumbu"><span>−10 mnt</span><span>−7,5</span><span>−5</span><span>−2,5</span><span>sekarang</span></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><span class="chip"><i style="width:14px;border-top:2px dashed var(--l-kuning)"></i>0,70 batas LED kuning</span><span class="chip"><i style="width:14px;border-top:2px dotted var(--mut)"></i>0,60 di bawahnya dianggap ragu</span></div>
    </section>
    <section class="kartu frost" style="--i:5"><h2 class="h2">Sebaran 10 menit</h2><p class="ket">Berapa lama tiap arah pandang muncul.</p>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:18px">${KELAS.map((k, i) => `<div class="barisbar"><div class="atas"><span style="font-weight:600">${k}</span><b data-r="sp${i}">0%</b></div><div class="bar"><i data-r="sb${i}" style="background:var(--c${i})"></i></div></div>`).join('')}</div>
      <p style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line);font-size:13px;line-height:19px;color:var(--mut)">Model: MobileNetV2 int8 · ±1,15 dtk per frame · dihaluskan 3 frame</p></section>
  </div>
  <div class="g21">
    <section class="kartu frost" style="--i:6">
      <div class="kepala-kartu"><div><h2 class="h2">Kata pengisi, 10 menit terakhir</h2><p class="ket">Probabilitas “eee/emm” dari model suara di ESP32-S3.</p></div><div class="legenda"><span><i style="background:var(--filler)"></i>Probabilitas filler</span><span><i style="background:var(--filler);border-radius:50%"></i>Terdeteksi</span></div></div>
      <div style="position:relative;margin-top:18px">
        <svg class="grafik" viewBox="0 0 720 130" preserveAspectRatio="none" role="img" aria-label="Grafik probabilitas kata pengisi selama 10 menit terakhir" style="height:170px">
          <g stroke="var(--grid)" stroke-width="1"><line x1="0" y1="6" x2="720" y2="6"></line><line x1="0" y1="126" x2="720" y2="126"></line></g>
          <line x1="0" y1="54" x2="720" y2="54" stroke="var(--filler)" stroke-width="1.5" stroke-dasharray="6 5" opacity=".8"></line>
          <g data-r="fG"><path data-r="fArea" fill="var(--fillarea)"></path><path data-r="fLine" fill="none" stroke="var(--filler)" stroke-width="1.75" stroke-linejoin="round"></path><g data-r="fDots"></g></g>
        </svg>
        <div class="sumbu"><span>−10 mnt</span><span>−7,5</span><span>−5</span><span>−2,5</span><span>sekarang</span></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><span class="chip"><i style="width:14px;border-top:2px dashed var(--filler)"></i>60% batas terdeteksi</span><span class="chip">Satu “eee” panjang dihitung sekali</span></div>
    </section>
    <section class="kartu frost" style="--i:7"><h2 class="h2">Kejadian aktuator</h2><p class="ket">Yang dipicu hasil model, terbaru di atas.</p><ul class="log" data-r="log"></ul></section>
  </div></div>`;
}

const JEDA = 15000; // kiriman yang berjarak lebih dari ini dianggap terputus
function isiLangsung(akar, d, st) {
  const k = d.kartu;
  teks(q(akar, 'layar'), k.layar); teks(q(akar, 'subLayar'), k.subLayar);
  teks(q(akar, 'kelas'), k.kelas); teks(q(akar, 'conf'), k.conf);
  hitung(q(akar, 'nfill'), k.nfill); teks(q(akar, 'perMenit'), k.perMenit);
  st.arah = k.kelasKode === 1 && st.prevKelas !== 1 ? -(st.arah || 1) : st.arah || 1;
  st.prevKelas = k.kelasKode;
  setPose(q(akar, 'mk').querySelector('svg'), k.kelasKode, st.arah);

  // LED: seluruh kartu berganti warna; merah berkedip lagi tiap ada filler baru
  const led = q(akar, 'led');
  const nama = { hijau: 'Hijau', kuning: 'Kuning', merah: 'Merah', mati: 'Mati' }[k.led];
  led.classList.remove('led-hijau', 'led-kuning', 'led-merah', 'led-mati');
  led.classList.add('led-' + k.led);
  teks(q(akar, 'ledNama'), nama); teks(q(akar, 'ledSebab'), k.ledSebab);
  const merahBaru = d.log.find((e) => e.k === 'merah');
  if (k.led === 'merah' && merahBaru && merahBaru.id !== st.merahId) { led.classList.remove('kilat'); void led.offsetWidth; led.classList.add('kilat'); }
  st.merahId = merahBaru && merahBaru.id;

  d.sebaran.forEach((s) => { hitung(q(akar, 'sp' + s.k), s.pct, (v) => Math.round(v) + '%'); q(akar, 'sb' + s.k).style.width = s.pct + '%'; });

  // log: item baru masuk dari atas
  const ul = q(akar, 'log');
  const lama = new Set([...ul.children].map((li) => li.dataset.id));
  ul.innerHTML = d.log.length ? d.log.map((e) => `<li data-id="${esc(e.id)}" class="${st.pernah && !lama.has(e.id) ? 'baru' : ''}"><i style="background:var(--l-${e.k})"></i><span class="isi"><b>${esc(e.judul)}</b><small>${esc(e.ket)}</small></span><span class="jam">${esc(e.jam)}</span></li>`).join('') : '<li class="kosong" style="border:0">Belum ada LED kuning atau merah dalam 10 menit terakhir.</li>';
  st.pernah = true;

  // grafik: koordinat x memakai waktu asli; geseran grupnya dijalankan per frame supaya berjalan mulus
  st.J = d.jendela; st.selisih = d.now - Date.now();
  if (!st.basis) st.basis = d.now - d.jendela;
  const X = (ts) => ((ts - st.basis) / st.J) * 720;
  const segs = []; let cur = null, prevTs = null;
  for (const r of d.rows) {
    if (r[2] == null) { cur = null; prevTs = r[0]; continue; }
    if (!cur || r[0] - prevTs > JEDA) { cur = []; segs.push(cur); }
    cur.push([X(r[0]).toFixed(1), (150 - r[2] * 144).toFixed(1)]); prevTs = r[0];
  }
  q(akar, 'gLine').setAttribute('d', segs.map((s) => 'M' + s.map((p) => p.join(' ')).join(' L')).join(' '));
  q(akar, 'gArea').setAttribute('d', segs.map((s) => `M${s[0][0]} 150 L` + s.map((p) => p.join(' ')).join(' L') + ` L${s[s.length - 1][0]} 150 Z`).join(' '));
  const strip = []; let run = null;
  d.rows.forEach((r, i) => {
    if (r[1] == null) { run = null; return; }
    const nx = d.rows[i + 1]; const akhir = nx && nx[0] - r[0] <= 10000 ? nx[0] : r[0] + 5000;
    if (run && run.k === r[1] && r[0] - run.b <= 10000) run.b = akhir; else { run = { k: r[1], a: r[0], b: akhir }; strip.push(run); }
  });
  q(akar, 'gStrip').innerHTML = strip.map((s) => `<rect x="${X(s.a).toFixed(1)}" y="164" width="${Math.max(1, X(s.b) - X(s.a) - 1).toFixed(1)}" height="30" rx="3" fill="var(--c${s.k})"></rect>`).join('');
  const last = segs.length ? segs[segs.length - 1].slice(-1)[0] : null;
  const ujung = q(akar, 'gUjung');
  if (last) { ['x1', 'x2'].forEach((a) => ujung.setAttribute(a, last[0])); ['y1', 'y2'].forEach((a) => ujung.setAttribute(a, last[1])); ujung.style.display = ''; } else ujung.style.display = 'none';

  const fs = []; cur = null; prevTs = null;
  for (const r of d.rows) {
    if (r[3] == null) { cur = null; continue; }
    if (!cur || r[0] - prevTs > JEDA) { cur = []; fs.push(cur); }
    cur.push([X(r[0]).toFixed(1), (126 - Math.min(100, r[3]) * 1.2).toFixed(1)]); prevTs = r[0];
  }
  q(akar, 'fLine').setAttribute('d', fs.map((s) => 'M' + s.map((p) => p.join(' ')).join(' L')).join(' '));
  q(akar, 'fArea').setAttribute('d', fs.map((s) => `M${s[0][0]} 126 L` + s.map((p) => p.join(' ')).join(' L') + ` L${s[s.length - 1][0]} 126 Z`).join(' '));
  const dl = st.dotLama || new Set();
  q(akar, 'fDots').innerHTML = d.rows.filter((r) => r[4] && r[3] != null).map((r) => { const x = X(r[0]).toFixed(1), y = (126 - Math.min(100, r[3]) * 1.2).toFixed(1); return `<line class="${st.pernahF && !dl.has(r[0]) ? 'titik-baru' : ''}" x1="${x}" y1="${y}" x2="${x}" y2="${y}" stroke="var(--filler)" stroke-width="9" stroke-linecap="round"></line>`; }).join('');
  st.dotLama = new Set(d.rows.filter((r) => r[4]).map((r) => r[0])); st.pernahF = true;
  geser(akar, st);
}
function geser(akar, st) {
  const kini = Date.now() + st.selisih;
  const tx = (720 - ((kini - st.basis) / st.J) * 720).toFixed(2);
  q(akar, 'gG').setAttribute('transform', `translate(${tx} 0)`);
  q(akar, 'fG').setAttribute('transform', `translate(${tx} 0)`);
}
function hidupLangsung(akar, st) {
  if (kurang()) return () => {};
  let raf = 0, terlihat = true;
  const io = new IntersectionObserver(([e]) => { terlihat = e.isIntersecting; if (terlihat && !raf) raf = requestAnimationFrame(loop); });
  const loop = () => { raf = 0; if (!terlihat || document.hidden) return; geser(akar, st); raf = requestAnimationFrame(loop); };
  io.observe(akar);
  const vis = () => { if (!document.hidden && terlihat && !raf) raf = requestAnimationFrame(loop); };
  document.addEventListener('visibilitychange', vis);
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener('visibilitychange', vis); };
}

/* ================= riwayat ================= */
const kartuAngka = (lab, isi, sub, s, c, i) => `<section class="kartu kecil frost" style="--i:${i}"><div class="kep"><span class="lab">${lab}</span>${bentuk(s, c, 26, -i * 2)}</div><div class="nilai">${isi}</div><div class="sub">${sub}</div></section>`;
function bangunRiwayat(akar, d) {
  const r = d.ringkas, s = d.sesi;
  if (!s.length) { akar.innerHTML = `<section class="kartu frost" style="display:flex;gap:18px;align-items:center">${maskot(64)}<div><h2 class="h2">Belum ada sesi di rentang ini</h2><p class="ket">Sesi yang selesai di cermin akan muncul di sini, lengkap dengan skornya.</p></div></section>`; return; }
  const ak = s.slice(-12);
  const nilai = ak.flatMap((x) => [x.skor, x.kontak, x.pengisi]).filter((v) => typeof v === 'number');
  const lo = Math.min(40, Math.floor(Math.min(...nilai) / 10) * 10), hi = 100;
  const X = (i) => (ak.length === 1 ? 360 : 20 + i * (680 / (ak.length - 1)));
  const Y = (v) => 150 - ((v - lo) / (hi - lo)) * 140;
  const garis = (k) => { let d = '', mulai = true; ak.forEach((x, i) => { if (typeof x[k] !== 'number') { mulai = true; return; } d += (mulai ? 'M' : ' L') + X(i).toFixed(1) + ' ' + Y(x[k]).toFixed(1); mulai = false; }); return d; };
  const skorD = garis('skor');
  const pts = ak.map((x, i) => (typeof x.skor === 'number' ? [X(i), Y(x.skor)] : null)).filter(Boolean);
  const area = pts.length ? skorD + ` L${pts[pts.length - 1][0].toFixed(1)} 150 L${pts[0][0].toFixed(1)} 150 Z` : '';
  const grid = [lo, lo + (hi - lo) / 3, lo + (2 * (hi - lo)) / 3, hi].map(Math.round);
  const pilihSumbu = ak.length <= 5 ? ak.map((_, i) => i) : [0, Math.round((ak.length - 1) / 4), Math.round((ak.length - 1) / 2), Math.round((3 * (ak.length - 1)) / 4), ak.length - 1];
  const naik = r.naik == null ? 'perlu 2 sesi untuk melihat tren' : r.naik >= 0 ? `naik ${r.naik} poin dari sesi pertama` : `turun ${-r.naik} poin dari sesi pertama`;
  const v = (x) => (typeof x === 'number' ? Math.round(x) : '–');
  akar.innerHTML = `<div class="tumpuk">
  <div class="g4">${kartuAngka('Sesi', r.jumlah, `${r.online} online · ${r.offline} offline`, 'cookie9', 'var(--a0)', 0)}${kartuAngka('Rata-rata skor', v(r.rataSkor), naik, 'clover4', 'var(--a1)', 1)}${kartuAngka('Kontak mata', r.kontak == null ? '–' : r.kontak + '%', 'rata-rata natap kamera', 'gem', 'var(--a2)', 2)}${kartuAngka('Kata pengisi', v(r.pengisi), 'skor rata-rata (100 = tanpa “eee”)', 'pentagon', 'var(--a3)', 3)}</div>
  <div class="g21">
    <section class="kartu frost" style="--i:4"><div class="kepala-kartu"><div><h2 class="h2">Skor per sesi</h2><p class="ket">${ak.length} sesi terakhir.</p></div><div class="legenda"><span><i style="background:var(--acc)"></i>Skor akhir</span><span><i style="background:var(--a2)"></i>Kontak mata</span><span><i style="background:var(--a3)"></i>Kata pengisi</span></div></div>
      <div style="position:relative;margin-top:18px;height:180px;padding-left:28px">
        <div aria-hidden="true" style="position:absolute;left:0;top:0;bottom:0;width:22px;font-size:11px;line-height:12px;color:var(--mut)">${grid.map((g) => `<span style="position:absolute;right:0;top:calc(${((Y(g) / 160) * 100).toFixed(2)}% - 6px)">${g}</span>`).join('')}</div>
        <div style="position:relative;height:100%">
          <svg viewBox="0 0 720 160" preserveAspectRatio="none" role="img" aria-label="Grafik garis skor akhir, kontak mata, dan kata pengisi per sesi" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible">
            <g stroke="var(--grid)" stroke-width="1">${grid.map((g) => `<line x1="0" y1="${Y(g).toFixed(1)}" x2="720" y2="${Y(g).toFixed(1)}" vector-effect="non-scaling-stroke"></line>`).join('')}</g>
            <path d="${area}" fill="var(--accc)" opacity=".6"></path>
            <path class="garis-skor" pathLength="1" d="${garis('kontak')}" fill="none" stroke="var(--a2)" stroke-width="2" vector-effect="non-scaling-stroke"></path>
            <path class="garis-skor" pathLength="1" d="${garis('pengisi')}" fill="none" stroke="var(--a3)" stroke-width="2" vector-effect="non-scaling-stroke"></path>
            <path class="garis-skor" pathLength="1" d="${skorD}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"></path>
          </svg>
          ${ak.map((x, i) => (typeof x.skor === 'number' ? `<span class="titik-skor" title="${esc(x.tanggal + ' · ' + x.posisi + ': ' + x.skor)}" style="--i:${i};left:${((X(i) / 720) * 100).toFixed(2)}%;top:${((Y(x.skor) / 160) * 100).toFixed(2)}%"></span>` : '')).join('')}
        </div>
      </div>
      <div class="sumbu" style="padding-left:28px">${pilihSumbu.map((i) => `<span>${esc(ak[i].tanggal)}</span>`).join('')}</div></section>
    <section class="kartu frost" style="--i:5"><h2 class="h2">Arah pandang per sesi</h2><p class="ket">Porsi waktu saat menjawab.</p>
      <div aria-hidden="true" style="display:flex;gap:6px;margin-top:18px">${ak.slice(-10).map((x, i) => `<div class="tiang"><div class="isi" style="--i:${i}">${x.gaze ? x.gaze.map((g, k) => `<i style="height:${g}%;background:var(--c${k})"></i>`).join('') : ''}</div><span>${esc(x.tanggal.split(' ')[0])}</span></div>`).join('')}</div>
      <div style="margin-top:14px">${LEG(3)}</div>
      <p style="margin-top:10px;font-size:12.5px;line-height:17px;color:var(--mut)">Tiang kosong = sesi offline, porsinya tidak dikirim.</p></section>
  </div>
  <section class="kartu frost" style="--i:6"><div class="kepala-kartu"><div><h2 class="h2">Semua sesi</h2><p class="ket">Sesi offline belum punya nilai isi dan adab.</p></div></div>
    <div class="tabelbox"><table class="sesi"><thead><tr><th scope="col">Waktu</th><th scope="col">Posisi</th><th scope="col" class="r">Skor</th><th scope="col" class="r">Isi</th><th scope="col" class="r">Adab</th><th scope="col" class="r">Kontak mata</th><th scope="col" class="r">Kata pengisi</th><th scope="col">Mode</th><th scope="col"><span class="sr">Tautan</span></th></tr></thead>
    <tbody>${s.slice().reverse().slice(0, 60).map((x, i) => `<tr style="--i:${Math.min(i, 12)}"><td>${esc(x.tanggal)} · ${esc(x.jam)}</td><td style="font-weight:600">${esc(x.posisi)}</td><td class="r" style="font-weight:750">${v(x.skor)}</td><td class="r">${v(x.isi)}</td><td class="r">${v(x.adab)}</td><td class="r">${typeof x.kontak === 'number' ? Math.round(x.kontak) + '%' : '–'}</td><td class="r">${v(x.pengisi)}</td><td><span class="chip" style="${x.mode === 'online' ? 'background:var(--accc);color:var(--onaccc)' : 'background:var(--warn);color:var(--onwarn)'}">${x.mode === 'online' ? 'Online' : 'Offline'}</span>${x.akhir === 'berhenti' ? ' <span class="chip">Berhenti awal</span>' : ''}</td><td class="r">${x.url ? `<a class="buka" href="${esc(x.url)}" target="_blank" rel="noopener">Buka hasil</a>` : ''}</td></tr>`).join('')}</tbody></table></div></section>
  </div>`;
}

/* ================= model ================= */
function bangunModel(akar, d) {
  const m = d.model;
  const angka = (xs) => `<div class="g4in">${xs.map(([a, b]) => `<div class="angka"><div>${esc(a)}</div><div data-n="${esc(b)}">${esc(b)}</div></div>`).join('')}</div>`;
  const info = (xs) => `<dl class="info">${xs.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`;
  const kep = (s, c, t, sub) => `<div style="display:flex;align-items:flex-start;gap:14px">${bentuk(s, c, 40)}<div style="flex:1;min-width:0"><h2 class="h2">${t}</h2><p class="ket">${sub}</p></div><span class="chip">Edge Impulse</span></div>`;
  let n = 0;
  const g = m.gaze, f = m.filler;
  akar.innerHTML = `<div class="tumpuk"><div class="g11">
    <section class="kartu frost" style="--i:0">${kep('gem', 'var(--a2)', g.judul, g.sub)}<div style="margin-top:18px">${angka(g.angka)}</div>
      <h3 style="margin:22px 0 4px;font-size:15px;line-height:20px;font-weight:700">Confusion matrix</h3><p style="margin:0 0 10px;font-size:13px;line-height:18px;color:var(--mut)">${esc(g.cmKet)}</p>
      <div style="overflow-x:auto"><table class="cm"><thead><tr><th><span class="sr">Kelas asli</span></th>${g.kolom.map((k) => `<th scope="col">${esc(k)}</th>`).join('')}</tr></thead><tbody>${g.cm.map(([nm, vals], r) => `<tr><th scope="row">${esc(nm)}</th>${vals.map((v, c) => `<td class="${r === c ? 'diag' : ''}"><div style="--v:${v / 100};--i:${n++}">${koma(v, v % 1 ? 1 : 0)}%</div></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">${info(g.info)}</div></section>
    <section class="kartu frost" style="--i:1">${kep('pentagon', 'var(--a3)', f.judul, f.sub)}<div style="margin-top:18px">${angka(f.angka)}</div>
      <h3 style="margin:22px 0 12px;font-size:15px;line-height:20px;font-weight:700">Benar per kelas</h3>
      <div style="display:flex;flex-direction:column;gap:14px">${f.kelas.map(([a, v, k], i) => `<div class="barisbar"><div class="atas"><span style="font-weight:600">${esc(a)}</span><b>${koma(v, 1)}%</b></div><div class="bar" style="height:10px"><i data-w="${v}" style="background:${['var(--a0)', 'var(--filler)', 'var(--c3)'][i]}"></i></div><span style="font-size:12.5px;line-height:17px;color:var(--mut)">${esc(k)}</span></div>`).join('')}</div>
      <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">${info(f.info)}</div></section></div>
    <section class="kartu frost" style="--i:2"><h2 class="h2">Dari sensor sampai dashboard</h2><ol class="alur">${m.alur.map(([a, b], i) => `<li style="--i:${i}"><span>${i + 1}</span><span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`).join('')}</ol></section></div>`;
}
function munculModel(akar) {
  akar.querySelectorAll('[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; });
  akar.querySelectorAll('[data-n]').forEach((el) => {
    const m = el.dataset.n.match(/^([\d.,]+)(.*)$/); if (!m) return;
    const desimal = (m[1].split(',')[1] || '').length; const nilai = parseFloat(m[1].replace('.', '').replace(',', '.'));
    hitung(el, nilai, (v) => koma(v, desimal) + m[2]);
  });
}

/* ================= tombol sumber data ================= */
function bangunSumber(akar) {
  akar.innerHTML = `<div class="lbl" id="lbl-sumber">SUMBER DATA</div><div class="seg" role="radiogroup" aria-labelledby="lbl-sumber"><button type="button" role="radio" data-v="Alat">Alat</button><button type="button" role="radio" data-v="Simulasi">Simulasi</button></div>`;
}
function isiSumber(akar, d, st) {
  if (st.tunggu && st.tunggu !== d.pilih) return; // klik belum diproses server
  st.tunggu = null;
  for (const b of akar.querySelectorAll('.seg button')) b.setAttribute('aria-checked', String(b.dataset.v === d.pilih));
}
function hidupSumber(akar, st, setStateValue) {
  const seg = akar.querySelector('.seg');
  const pilih = (v) => {
    for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.v === v));
    st.tunggu = v;
    setStateValue('sumber', v);
  };
  const klik = (e) => { const b = e.target.closest('button'); if (b && b.getAttribute('aria-checked') !== 'true') pilih(b.dataset.v); };
  const kunci = (e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); const lain = [...seg.querySelectorAll('button')].find((b) => b.getAttribute('aria-checked') !== 'true'); lain.focus(); pilih(lain.dataset.v); } };
  seg.addEventListener('click', klik); seg.addEventListener('keydown', kunci);
  return () => { seg.removeEventListener('click', klik); seg.removeEventListener('keydown', kunci); };
}

/* ================= pemasangan ================= */
export default function (component) {
  const { data, parentElement, setStateValue } = component;
  const host = parentElement.host || parentElement;
  let akar = parentElement.querySelector('.kk');
  if (!akar) { akar = document.createElement('div'); akar.className = 'kk'; parentElement.appendChild(akar); }
  const view = data.view;
  let st = ST.get(akar);
  const sidik = view === 'riwayat' ? JSON.stringify([data.sesi, data.ringkas]) : view;
  if (!st || st.view !== view || (st.sidik !== sidik && view === 'riwayat')) {
    st = { view, sidik };
    ST.set(akar, st);
    akar.classList.remove('muncul');
    ({ sumber: bangunSumber, status: bangunStatus, kepala: bangunKepala, langsung: bangunLangsung, riwayat: bangunRiwayat, model: bangunModel }[view])(akar, data);
  }
  akar.dataset.dark = gelap(host) ? '1' : '0';
  akar.classList.toggle('gerak', !kurang());
  if (view === 'sumber') isiSumber(akar, data, st);
  if (view === 'status') isiStatus(akar, data, st);
  if (view === 'kepala') isiKepala(akar, data, st);
  if (view === 'langsung') isiLangsung(akar, data, st);

  // pembuka (kaca buram → jelas) dimulai saat tampilannya benar-benar terlihat, termasuk saat tab dibuka
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !akar.classList.contains('muncul')) { akar.classList.add('muncul'); if (view === 'model') munculModel(akar); }
  });
  io.observe(akar);
  const tema = setInterval(() => { akar.dataset.dark = gelap(host) ? '1' : '0'; }, 1500);
  const henti = view === 'sumber' ? hidupSumber(akar, st, setStateValue) : view === 'status' ? hidupStatus(akar, st) : view === 'kepala' ? hidupKepala(akar, st) : view === 'langsung' ? hidupLangsung(akar, st) : () => {};
  return () => { io.disconnect(); clearInterval(tema); henti(); };
}
'''

JS = JS.replace('__SHAPES__', json.dumps(A['shapes'])).replace('__LOGO__', json.dumps(A['logo']))

_komponen = st.components.v2.component('katakaca.ui', html='', css=CSS, js=JS)


def tampil(view, key, **data):
    return _komponen(key=key, data={'view': view, **data})


def pilih_sumber(default):
    """Tombol Alat/Simulasi seperti desain canvas. Mengembalikan pilihan saat ini."""
    nilai = st.session_state.get('_sumber', default)
    hasil = _komponen(key='kk-sumber', data={'view': 'sumber', 'pilih': nilai}, default={'sumber': nilai}, on_sumber_change=lambda: None)
    nilai = getattr(hasil, 'sumber', None) or nilai
    st.session_state['_sumber'] = nilai
    return nilai


def logo_svg():
    return Path(__file__).with_name('assets').joinpath('logo.svg').read_text()
