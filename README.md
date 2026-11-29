# DompetKu — Aplikasi Pencatatan Keuangan

Aplikasi pencatatan keuangan pribadi dengan struktur folder terpisah (`database/`, `backend/`, `frontend/`) dan penyimpanan yang berada di sisi pengguna sehingga tidak menumpuk di memori/database pengembang.

## Struktur Folder

```text
dompetku-clean/
├── .gitignore
├── README.md
├── database/
│   └── schema.sql
├── backend/
│   ├── app.py
│   └── requirements.txt
└── frontend/
    ├── index.html
    ├── style.css
    └── app.js