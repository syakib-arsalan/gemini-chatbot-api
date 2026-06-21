# MedBuddy: AI Health Assistant
### Final Project Course Hacktiv8 - Program Maju Bareng AI

**MedBuddy** adalah asisten kesehatan virtual berbasis kecerdasan buatan (AI) yang dirancang untuk membantu memberikan edukasi kesehatan, informasi gejala penyakit awal, tips hidup sehat, serta info obat generik secara cepat dan empati.

Aplikasi ini menggunakan model **Gemini 2.5 Flash** melalui Google Gen AI SDK untuk menganalisis keluhan pasien baik berupa teks, gambar (luka/ruam), rekaman suara, maupun dokumen medis (hasil lab/resep PDF).

---

## ✨ Fitur Utama

1. **Multimodal Analisis (Gemini 2.5 Flash)**:
   - **Teks**: Konsultasi gejala awal penyakit secara tertulis.
   - **📸 Gambar**: Unggah dan analisis gambar luka, ruam, atau gejala fisik lainnya.
   - **📄 Dokumen**: Unggah berkas laporan laboratorium, resep obat, atau riwayat medis (format PDF atau Plain Text).
   - **🎙️ Rekaman Suara**: Rekam keluhan suara Anda secara langsung, yang akan langsung dikirimkan dan diproses secara instan (layaknya fitur *voice message* pada AI modern).

2. **Strict Healthcare Guardrails**:
   - Sistem dilengkapi filter instruksi medis ketat. MedBuddy hanya diperbolehkan menjawab pertanyaan dan menganalisis berkas yang berkaitan dengan kesehatan/medis. Pertanyaan di luar kesehatan (seperti coding, matematika, landscape, dll.) akan ditolak secara sopan.

3. **Antarmuka Premium (Premium UI/UX)**:
   - Desain modern bernuansa *Wellness* (teal/emerald) dengan efek *Glassmorphism*.
   - Menggunakan *Inline SVG* yang mandiri dan cepat, tanpa dependensi CDN eksternal yang lambat.
   - Responsif di perangkat mobile maupun desktop.
   - Dilengkapi *disclaimer* kesehatan penting (dismissible) dan kartu petunjuk sambutan di awal obrolan.

---

## 🛠️ Tech Stack

- **Backend**: Node.js, Express.js, CORS, Dotenv, `@google/genai` (SDK Gen AI Resmi Google).
- **Frontend**: HTML5, Vanilla CSS3 (Glassmorphism, Flexbox/Grid, Animations), Vanilla JavaScript.
- **AI Model**: `gemini-2.5-flash`

---

## 🚀 Cara Menjalankan Project Secara Lokal

### Prasyarat
- Pastikan Anda sudah menginstal [Node.js](https://nodejs.org/) (versi 18+ direkomendasikan).
- Akun Google AI Studio untuk mendapatkan [Gemini API Key](https://aistudio.google.com/).

### Langkah-langkah

1. **Clone atau Buka Project**:
   Pastikan Anda berada di direktori project `gemini-chatbot-api`.

2. **Install Dependensi**:
   Jalankan perintah berikut di terminal/command prompt:
   ```bash
   npm install
   ```

3. **Konfigurasi Environment**:
   Buat file `.env` di root directory project Anda (jika belum ada) dan masukkan API Key Gemini Anda:
   ```env
   GEMINI_API_KEY=masukkan_api_key_gemini_anda_di_sini
   ```

4. **Jalankan Server**:
   Anda bisa menjalankan server menggunakan script npm yang sudah ditambahkan:
   ```bash
   npm start
   ```
   atau menggunakan mode development:
   ```bash
   npm run dev
   ```

5. **Akses Aplikasi**:
   Buka browser Anda dan kunjungi:
   ```
   http://localhost:3000
   ```

---

## 📂 Struktur Project

```text
gemini-chatbot-api/
├── public/                 # Folder Asset Frontend
│   ├── avatar.png          # Avatar Premium MedBuddy
│   ├── index.html          # Struktur HTML (Modern & Inline SVGs)
│   ├── script.js           # Logika Web, MediaRecorder, Base64 & API Fetch
│   └── style.css           # Desain Glassmorphism & Animasi CSS
├── .env                    # Konfigurasi API Key (Diabaikan oleh Git)
├── .gitignore              # Konfigurasi File yang Diabaikan Git
├── index.js                # Express Server, Middleware & Integrasi Gemini SDK
├── package.json            # Daftar Dependensi & Script Start
└── README.md               # Dokumentasi Panduan Project
```

---

## ⚠️ Disclaimer Keselamatan

MedBuddy adalah asisten AI edukasi kesehatan, **bukan pengganti diagnosis, resep, atau saran dari dokter medis nyata**. Pengguna wajib berkonsultasi dengan dokter nyata untuk keputusan medis kritis. Jika terjadi kondisi gawat darurat, hubungi **119** atau segera ke Instalasi Gawat Darurat (IGD) rumah sakit terdekat.
