# Dashboard Streamlit

Baca data alat dari Upstash Redis (yang sama dengan server Vercel). Gak butuh server tambahan.

## Jalan lokal
```
cd dashboard
pip install -r requirements.txt
copy .streamlit\secrets.toml.example .streamlit\secrets.toml   # isi URL & token Upstash
streamlit run app.py
```

## Deploy (Streamlit Community Cloud, gratis)
1. Push repo ini ke GitHub (folder `dashboard/` ikut).
2. share.streamlit.io → Create app → pilih repo, branch, **Main file path: `dashboard/app.py`**.
3. Advanced settings → Secrets: paste isi `secrets.toml.example` dengan nilai asli.
   Nilainya ada di Vercel → Project → Settings → Environment Variables
   (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, atau `KV_REST_API_URL` / `KV_REST_API_TOKEN`).
4. Deploy.

Mode simulasi (sidebar) buat demo kalau alat mati. Datanya ditandai SIMULASI dan gak disimpan.
