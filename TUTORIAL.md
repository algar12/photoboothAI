# 📷 AI Photobooth — Tutorial Lengkap Step by Step

> **Bahasa**: Indonesia  
> **Tingkat**: Pemula hingga Menengah  
> **Estimasi waktu setup**: 30–60 menit  
> **OS target**: Ubuntu 22.04 / 24.04 LTS

---

## 📋 Daftar Isi

1. [Gambaran Sistem](#1-gambaran-sistem)
2. [Yang Dibutuhkan](#2-yang-dibutuhkan)
3. [Install Dependensi](#3-install-dependensi)
4. [Setup Google Drive API](#4-setup-google-drive-api)
5. [Setup Google Gemini AI](#5-setup-google-gemini-ai)
6. [Setup Telegram Bot (Opsional)](#6-setup-telegram-bot-opsional)
7. [Konfigurasi Proyek](#7-konfigurasi-proyek)
8. [Menjalankan Sistem](#8-menjalankan-sistem)
9. [Import Workflow n8n](#9-import-workflow-n8n)
10. [Testing Pipeline](#10-testing-pipeline)
11. [Menggunakan Dashboard](#11-menggunakan-dashboard)
12. [Operasi Sehari-hari](#12-operasi-sehari-hari)
13. [Pemecahan Masalah](#13-pemecahan-masalah)
14. [FAQ](#14-faq)

---

## 1. Gambaran Sistem

Sistem ini adalah **pipeline otomatis** yang memproses foto dari kamera menggunakan AI, lalu menampilkan hasilnya secara real-time.

### Alur Kerja

```
📷 Kamera / DSLR
      │
      │  (simpan foto ke folder)
      ▼
📁 Folder /captures/   ← Camera Agent memantau folder ini
      │
      │  (resize + optimize + upload)
      ▼
☁️  Google Drive (INPUT)
      │
      │  (webhook HMAC-signed)
      ▼
⚙️  n8n Workflow Engine
      │
      │  (panggil Gemini API)
      ▼
🤖  Google Gemini (Nano Banana)   ← high-speed AI enhancement
      │
      │  (upload hasil)
      ▼
☁️  Google Drive (PROCESSED)
      │
      │  (notif ke dashboard)
      ▼
📊  Web Dashboard   ← tampil real-time di browser
```

### Komponen Sistem

| Komponen | Teknologi | Fungsi |
|---|---|---|
| Camera Agent | Node.js | Pantau folder, resize, upload ke Drive |
| n8n | Workflow Engine | Orkestrasi pipeline + panggil AI API |
| Google Gemini | Nano Banana (Flash) | AI enhancement & kreativitas tinggi |
| Web Dashboard | Express + SQLite | Tampilan galeri foto real-time |
| Redis | In-memory store | Queue backend + rate limiting |
| Nginx | Reverse Proxy | Gateway, HTTPS, rate limit |

---

## 2. Yang Dibutuhkan

### Hardware Minimum
- **CPU**: 2 core
- **RAM**: 4 GB
- **Disk**: 20 GB SSD
- **OS**: Ubuntu 22.04 atau 24.04 LTS

### Akun yang Diperlukan

| Akun | Gratis? | Link |
|---|---|---|
| Google Cloud (Drive API) | ✅ Gratis | https://console.cloud.google.com |
| Google AI Studio (Gemini) | ✅ Free tier (Free) | https://aistudio.google.com |
| Telegram (opsional) | ✅ Gratis | https://t.me/BotFather |

### Software yang Harus Sudah Terinstall
- Git
- curl
- openssl

---

## 3. Install Dependensi

### 3.1 Update Sistem

```bash
sudo apt update && sudo apt upgrade -y
```

### 3.2 Install Docker

```bash
# Hapus versi lama jika ada
sudo apt remove docker docker-engine docker.io containerd runc 2>/dev/null

# Install dependencies
sudo apt install -y ca-certificates curl gnupg lsb-release

# Tambah Docker GPG key
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg

# Tambah Docker repository
echo "deb [arch=$(dpkg --print-architecture) \
  signed-by=/etc/apt/keyrings/docker.gpg] \
  https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker Engine + Compose
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Jalankan Docker tanpa sudo
sudo usermod -aG docker $USER
newgrp docker

# Verifikasi
docker --version
docker compose version
```

**Output yang diharapkan:**
```
Docker version 24.x.x, build ...
Docker Compose version v2.x.x
```

### 3.3 Install Git, curl, openssl

```bash
sudo apt install -y git curl openssl
```

### 3.4 Clone / Salin Proyek

```bash
# Jika menggunakan git:
git clone <url-repo> ~/photobooth
cd ~/photobooth

# Atau jika sudah ada foldernya:
cd /home/dev/Desktop/photobooth
```

---

## 4. Setup Google Drive API

> ⏱️ Estimasi waktu: 10–15 menit

### 4.1 Buat Google Cloud Project

1. Buka https://console.cloud.google.com
2. Klik **"Select a project"** → **"New Project"**
3. Nama project: `ai-photobooth` → klik **Create**
4. Tunggu hingga project dibuat, lalu pastikan project tersebut yang aktif

### 4.2 Aktifkan Google Drive API

1. Di menu kiri, klik **"APIs & Services"** → **"Library"**
2. Search: `Google Drive API`
3. Klik hasilnya → klik **"Enable"**
4. Tunggu hingga status berubah menjadi "Enabled"

### 4.3 Buat Service Account

1. Di menu kiri, klik **"IAM & Admin"** → **"Service Accounts"**
2. Klik **"+ Create Service Account"**
3. Isi:
   - **Name**: `photobooth-agent`
   - **ID**: otomatis terisi
   - **Description**: `Service account untuk AI Photobooth`
4. Klik **"Create and Continue"**
5. Di bagian **"Grant this service account access"**:
   - Role: pilih **"Editor"**
6. Klik **"Continue"** → **"Done"**

### 4.4 Download JSON Key

1. Klik nama service account yang baru dibuat
2. Pilih tab **"Keys"**
3. Klik **"Add Key"** → **"Create new key"**
4. Pilih format **JSON** → klik **"Create"**
5. File JSON otomatis terdownload

> ⚠️ **PENTING**: Simpan file ini dengan aman! Jangan di-upload ke GitHub!

### 4.5 Buat Folder di Google Drive

1. Buka https://drive.google.com
2. Buat dua folder baru:
   - 📁 `photobooth-INPUT`
   - 📁 `photobooth-PROCESSED`

### 4.6 Share Folder ke Service Account

Untuk **setiap** folder yang dibuat:

1. Klik kanan folder → **"Share"**
2. Di kolom "Add people and groups", paste email service account
   - Formatnya: `photobooth-agent@ai-photobooth.iam.gserviceaccount.com`
   - (bisa dilihat di halaman service account Google Cloud)
3. Set role ke **"Editor"**
4. Klik **"Send"**

### 4.7 Ambil Folder ID

1. Buka folder `photobooth-INPUT` di Drive
2. Lihat URL di browser:
   ```
   https://drive.google.com/drive/folders/1aBcDeFgHiJkLmNoPqRsTuVwXyZ
                                           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                                           INI adalah FOLDER ID
   ```
3. Catat kedua Folder ID (INPUT dan PROCESSED)

### 4.8 Ambil Data dari File JSON Key

Buka file JSON yang didownload, cari dua nilai ini:

```json
{
  "client_email": "photobooth-agent@ai-photobooth.iam.gserviceaccount.com",
  "private_key": "-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n"
}
```

Catat `client_email` dan `private_key`.

---

## 5. Setup Google Gemini (Nano Banana)

> ⏱️ Estimasi waktu: 5 menit

### 5.1 Dapatkan API Key Gemini

1. Buka [Google AI Studio](https://aistudio.google.com)
2. Klik **"Get API key"** di sidebar kiri
3. Klik **"Create API key in new project"**
4. Salin API Key yang muncul (biasanya berawalan `AIza...`)

### 5.2 Keunggulan Nano Banana

Sistem menggunakan model **Gemini 3 Flash** (dengan kapabilitas **Nano Banana**) untuk:
- ✨ **High-speed enhancement**: Jauh lebih cepat dibanding Replicate.
- 🎨 **Creative Control**: Bisa diperintah melalui prompt (misal: "Make this photo look cinematic").
- 💰 **Cost Effective**: Memiliki tier gratis yang sangat murah hati.

---

## 6. Setup Telegram Bot (Opsional)

> Skip bagian ini jika tidak butuh notifikasi Telegram

### 6.1 Buat Bot Telegram

1. Buka Telegram → cari `@BotFather`
2. Kirim pesan: `/newbot`
3. Ikuti instruksi:
   - Nama bot: `AI Photobooth Notifier`
   - Username: `photobooth_yourname_bot`
4. Simpan **token** yang diberikan BotFather
   - Format: `123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

### 6.2 Dapatkan Chat ID

1. Buka bot Anda → kirim pesan apapun ke bot
2. Buka URL ini di browser (ganti `<TOKEN>` dengan token bot):
   ```
   https://api.telegram.org/bot<TOKEN>/getUpdates
   ```
3. Cari nilai `"chat"` → `"id"` dalam response JSON
4. Catat angka tersebut (contoh: `123456789` atau `-1001234567890` untuk grup)

---

## 7. Konfigurasi Proyek

### 7.1 Jalankan Setup Script

```bash
cd /home/dev/Desktop/photobooth

# Jalankan setup interaktif
make setup
```

Script ini akan:
- ✅ Cek semua dependency (Docker, openssl, curl)
- ✅ Buat file `.env` dari template
- ✅ Generate semua secret key secara otomatis
- ✅ Buat folder `captures/`, `logs/`, `backups/`
- ✅ Tanya apakah ingin membuka editor untuk isi config

### 7.2 Isi File `.env`

> Script `make setup` akan membuka editor otomatis. Jika tidak, buka manual:

```bash
nano .env
```

Isi nilai-nilai berikut:

```bash
# ── Google Drive ──────────────────────────────────────────────────
GOOGLE_CLIENT_EMAIL=photobooth-agent@ai-photobooth.iam.gserviceaccount.com
# Copy private key dari file JSON — pastikan ada tanda kutip dan \n tetap ada:
GOOGLE_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\nMIIE...rest of key...\n-----END RSA PRIVATE KEY-----\n"

GOOGLE_DRIVE_INPUT_FOLDER_ID=1aBcDeFgHiJkLmNoPqRsTuVwXyZ
GOOGLE_DRIVE_PROCESSED_FOLDER_ID=2BcDeFgHiJkLmNoPqRsTuVwXY

# ── Google Gemini ─────────────────────────────────────────────────
GEMINI_API_KEY=AIza...

# ── Telegram (opsional — kosongkan jika tidak dipakai) ────────────
TELEGRAM_BOT_TOKEN=123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TELEGRAM_CHAT_ID=123456789

# ── Nilai lain otomatis sudah diisi oleh make setup ───────────────
```

Simpan file: `Ctrl+O` → `Enter` → `Ctrl+X`

### 7.3 Verifikasi Konfigurasi

```bash
# Cek semua variable wajib sudah terisi
make check-env
```

Output yang diharapkan:
```
[✓] GOOGLE_CLIENT_EMAIL ✓
[✓] GOOGLE_PRIVATE_KEY ✓
[✓] GOOGLE_DRIVE_INPUT_FOLDER_ID ✓
[✓] GOOGLE_DRIVE_PROCESSED_FOLDER_ID ✓
[✓] GEMINI_API_KEY ✓
[✓] DASHBOARD_API_TOKEN ✓
[✓] .env check done
```

### 7.4 Tips: Cara Salin Private Key dengan Benar

Private key dari file JSON punya banyak baris. Cara yang aman:

```bash
# Jalankan perintah ini, lalu paste hasilnya ke .env
python3 -c "
import json
with open('/path/to/downloaded-key.json') as f:
    d = json.load(f)
print('GOOGLE_PRIVATE_KEY=\"' + d['private_key'].replace('\n', '\\\\n') + '\"')
"
```

---

## 8. Menjalankan Sistem

### 8.1 Build Docker Images (Pertama Kali)

```bash
make build
```

> ⏱️ Proses ini memerlukan 5–15 menit tergantung kecepatan internet.

Anda akan melihat output seperti:
```
Building Docker images...
[+] Building camera-agent ... done
[+] Building web-dashboard ... done
✓ Build complete
```

### 8.2 Jalankan Semua Service

```bash
make start
```

Output yang diharapkan:
```
Starting all services...
[+] Running 5/5
 ✔ Container photobooth-redis        Started
 ✔ Container photobooth-dashboard    Started
 ✔ Container photobooth-n8n          Started
 ✔ Container photobooth-camera-agent Started
 ✔ Container photobooth-nginx        Started
```

### 8.3 Cek Status Semua Service

```bash
make status
```

Semua service harus berstatus ✅ **healthy**:
```
── Docker Services ────────────────────
SERVICE           STATUS
redis             running (healthy)
web-dashboard     running (healthy)
n8n               running (healthy)
camera-agent      running (healthy)
nginx             running (healthy)

── Health Endpoints ───────────────────
  ● Web Dashboard (http://localhost:3000/health) — HTTP 200
  ● n8n           (http://localhost:5678/healthz) — HTTP 200
```

### 8.4 Akses Dashboard

Buka browser, masuk ke:

```
http://localhost:3000
```

atau jika dari jaringan lain:
```
http://IP_SERVER:3000
```

---

## 9. Import Workflow n8n

### 9.1 Login ke n8n

1. Buka http://localhost:5678
2. Login dengan:
   - **Username**: `admin`
   - **Password**: lihat di `.secrets.generated` atau `.env` (`N8N_PASSWORD`)
   
   ```bash
   # Lihat password n8n
   grep N8N_PASSWORD .env
   ```

### 8.5 Menjalankan Tanpa Docker & Redis (Mode Ringan)

Jika Anda ingin menjalankan sistem langsung di OS (misal di Laptop atau Raspberry Pi) tanpa Docker:

1. **Install Node.js**: Pastikan Node.js v18+ sudah terinstall.
2. **Setup Dependencies**:
   ```bash
   make local-setup
   ```
3. **Jalankan Dashboard**:
   Buka terminal baru:
   ```bash
   make local-start-dashboard
   ```
4. **Jalankan Camera Agent**:
   Buka terminal baru:
   ```bash
   make local-start-agent
   ```
5. **Jalankan n8n**:
   Sangat direkomendasikan tetap menggunakan n8n Desktop atau install via npm:
   ```bash
   npm install n8n -g
   n8n start
   ```

> **Catatan**: Dalam mode ini, antrian foto dan pembatasan kecepatan (*rate limiting*) akan disimpan di memori RAM (In-Memory), bukan di Redis. Ini lebih ringan dan cocok untuk penggunaan skala kecil.

---

> ⚠️ Segera ganti password setelah login pertama!
> Settings → Users → Edit → Change Password

### 9.2 Import Workflow

1. Di n8n, klik ikon **☰ Menu** (kiri atas)
2. Pilih **"Workflows"**
3. Klik tombol **"+"** → **"Import from file"**
4. Pilih file: `/home/dev/Desktop/photobooth/n8n-workflows/photobooth-gemini.json`
5. Workflow akan terbuka dengan 22 node

### 9.3 Setup Credentials Google Drive

> Credential ini diperlukan agar n8n bisa upload hasil ke Google Drive PROCESSED folder

1. Di workflow, klik node **"☁️ Upload ke Drive PROCESSED"**
2. Di bagian **"Credential"**, klik **"Create new"**
3. Pilih **"Google Drive OAuth2"**
4. Klik **"Connect with Google"**
5. Login dengan akun Google yang memiliki folder Drive tersebut
6. Authorize akses → klik **"Save"**

**Alternatif (Service Account):**
1. Pilih **"Google credentials"** → **"Service Account"**
2. Paste isi file JSON service account

### 9.4 Set Environment Variables n8n

1. Di n8n, klik **Settings** (gear icon) → **"Variables"**
2. Tambahkan variabel berikut:

   | Nama Variabel | Nilai | Cara Dapat |
|---|---|---|
| `GEMINI_API_KEY` | `AIza...` | Dari aistudio.google.com |
| `GEMINI_MODEL` | `gemini-3-flash` | Default |
| `GOOGLE_PROCESSED_FOLDER_ID` | `2BcD...` | Folder ID Drive PROCESSED |
   | `DASHBOARD_API_URL` | `http://web-dashboard:3000` | URL internal dashboard |
   | `DASHBOARD_API_TOKEN` | `xxx...` | Dari `.env` atau `.secrets.generated` |
   | `TELEGRAM_CHAT_ID` | `123456` | Opsional |

   ```bash
   # Cara lihat DASHBOARD_API_TOKEN:
   grep DASHBOARD_API_TOKEN .env
   # atau:
   cat .secrets.generated
   ```

### 9.5 Aktifkan Workflow

1. Di halaman workflow, klik tombol **"Inactive"** (kiri atas)
2. Toggle berubah menjadi **"Active"** → workflow sudah berjalan
3. **Webhook URL** sekarang aktif di:
   ```
   http://n8n:5678/webhook/photobooth-trigger
   ```

### 9.6 Verifikasi Webhook URL di Camera Agent

Pastikan Camera Agent sudah tahu URL webhook n8n. Cek file `camera-agent/.env`:

```bash
grep N8N_WEBHOOK_URL camera-agent/.env
```

Harus berisi:
```
N8N_WEBHOOK_URL=http://n8n:5678/webhook/photobooth-trigger
```

Jika berbeda, edit dan restart:
```bash
nano camera-agent/.env
make restart-agent
```

---

## 10. Testing Pipeline

### 10.1 Test Cepat dengan Script

```bash
make test-webhook
```

Ini mengirim payload palsu ke n8n. Lihat di n8n Executions apakah workflow berjalan.

### 10.2 Test dengan Foto Asli

```bash
# Letakkan foto ke folder captures/
cp /path/to/foto.jpg captures/

# Atau download foto sample dari internet
curl -s https://picsum.photos/800/600 -o captures/test_$(date +%s).jpg
```

Kemudian pantau log:
```bash
make logs-agent
```

Output yang diharapkan:
```
[10:30:00] info: 📸 New file detected: test_1234567890.jpg
[10:30:01] info: ✅ Image processed → photobooth_20260418_103001_abc123.jpg
[10:30:03] info: ☁️  Uploaded to Drive: 1xyzABC123 (https://drive.google.com/...)
[10:30:04] info: 📡 n8n webhook triggered for: photobooth_20260418_103001_abc123.jpg
```

### 10.3 Pantau di n8n

1. Buka http://localhost:5678
2. Klik **"Executions"** di sidebar
3. Lihat execution terbaru — harus berstatus **"Success"**
4. Klik execution untuk melihat detail tiap node

### 10.4 Lihat Hasil di Dashboard

1. Buka http://localhost:3000
2. Foto yang selesai diproses akan muncul otomatis (tanpa reload!)
3. Klik foto untuk melihat detail dan link Google Drive

---

## 11. Menggunakan Dashboard

### 11.1 Halaman Utama Dashboard

```
http://localhost:3000
```

**Bagian-bagian dashboard:**

```
┌────────────────────────────────────────────────────┐
│  📷 AI Photobooth              ● Live             │  ← Header + Status Koneksi
├────────────────────────────────────────────────────┤
│  📷 Total  │ ✅ Selesai │ ⚙️ Proses │ ❌ Gagal │ ⚡ Avg │ 🕐 Jam ini │
├─────────────────────────────────────────┬──────────┤
│  [Semua] [✅Selesai] [⚙️Proses] [❌Gagal]│🔍 cari  │  ← Filter + Search
├─────────────────────────────────────────┼──────────┤
│  [ 📷 Foto ]  [ 📷 Foto ]  [ 📷 Foto ] │ Log      │
│                                         │ Aktivitas│
│  [ 📷 Foto ]  [ 📷 Foto ]              │          │
│                    GALERI               │          │  ← Main Layout
└─────────────────────────────────────────┴──────────┘
```

### 11.2 Indicator Koneksi Real-time

Di kanan atas header:
- 🟢 **Live** (berkedip) = terhubung ke server, foto baru akan muncul otomatis
- 🔴 **Terputus** = koneksi WebSocket putus, otomatis reconnect
- 🟡 **Reconnecting** = sedang mencoba sambung ulang

### 11.3 Stats Cards

| Card | Arti |
|---|---|
| 📷 **Total Foto** | Semua foto yang pernah diproses |
| ✅ **Selesai** | Berhasil diproses + % sukses |
| ⚙️ **Diproses** | Sedang dalam pipeline, termasuk antrian |
| ❌ **Gagal** | Foto yang gagal diproses |
| ⚡ **Rata-rata** | Waktu rata-rata per foto (ms/s) |
| 🕐 **Jam Ini** | Jumlah foto selesai dalam 1 jam terakhir |

### 11.4 Filter Foto

Klik tombol filter untuk menyaring tampilan galeri:
- **Semua** — tampilkan semua foto
- **✅ Selesai** — hanya foto yang berhasil
- **⚙️ Proses** — sedang diproses
- **❌ Gagal** — yang mengalami error

### 11.5 Cari Foto

Ketik di kotak pencarian untuk filter berdasarkan:
- Nama file
- Nama event

### 11.6 Lihat Detail Foto (Lightbox)

1. Klik foto manapun di galeri
2. Lightbox akan terbuka dengan:
   - Gambar hasil AI (full size)
   - Detail: nama file, status, event, AI engine, waktu, processing ID
   - Link ke Google Drive

### 11.7 Log Aktivitas

Di sisi kanan — menampilkan semua kejadian secara real-time:
- ✅ Foto berhasil diproses
- ❌ Foto gagal
- ℹ️ Info sistem

Centang **"Auto-scroll"** agar log otomatis gulir ke bawah saat ada aktivitas baru.

---

## 12. Operasi Sehari-hari

### Perintah Makefile Penting

```bash
# Mulai / Hentikan sistem
make start          # Jalankan semua service
make stop           # Hentikan semua service
make restart        # Restart semua service

# Monitoring
make status         # Status health semua service
make logs           # Log semua service (live)
make logs-agent     # Log camera agent saja
make logs-n8n       # Log n8n saja
make logs-errors    # Filter hanya baris error

# Database
make db-stats       # Statistik database (per status)
make db-recent      # 10 foto terbaru
make db-backup      # Backup database ke folder backups/

# Utility
make shell-agent    # Masuk ke container camera agent
make shell-redis    # Redis CLI
make generate-secrets  # Generate secret keys baru
```

### Monitoring Foto Masuk

```bash
# Pantau folder captures secara real-time
watch -n 1 ls -la captures/

# Pantau log camera agent
make logs-agent

# Pantau antrian di Redis
make redis-stats
```

### Tambah Foto Batch (Banyak Sekaligus)

```bash
# Copy banyak foto ke folder captures
cp /media/kamera/*.jpg captures/

# Camera Agent otomatis mendeteksi dan memproses
# Urutan: file yang lebih kecil diproses duluan (priority queue)
```

### Backup Database

```bash
# Backup manual
make db-backup

# File backup tersimpan di:
ls backups/
# photobooth_20260418_123456.db
```

### Update Sistem

```bash
# Pull versi terbaru + rebuild + restart (zero downtime per service)
make update
```

---

## 13. Pemecahan Masalah

### ❌ Foto tidak terdeteksi oleh Camera Agent

**Gejala**: Foto diletakkan di `captures/` tapi tidak ada log

**Cek:**
```bash
# Pastikan container berjalan
docker compose ps camera-agent

# Lihat log
make logs-agent

# Cek folder yang dipantau
docker exec photobooth-camera-agent env | grep WATCH_DIR
```

**Solusi:**
- Pastikan ekstensi file terdaftar: `SUPPORTED_EXTENSIONS=jpg,jpeg,png`
- Pastikan folder `captures/` sudah di-mount di docker-compose.yml
- Restart camera agent: `make restart-agent`

---

### ❌ Upload ke Google Drive gagal (401 / 403)

**Gejala**: `Drive authentication failed` di log

**Cek:**
```bash
make logs-agent | grep -i "drive\|auth\|google"
```

**Solusi:**
1. Periksa `GOOGLE_CLIENT_EMAIL` — harus email service account yang benar
2. Periksa `GOOGLE_PRIVATE_KEY` — format harus dengan `\n` literal:
   ```
   "-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----\n"
   ```
3. Pastikan folder Drive sudah di-share ke service account dengan role **Editor**
4. Pastikan **Google Drive API** sudah di-enable di Google Cloud

---

### ❌ n8n tidak menerima webhook

**Gejala**: Log camera agent menunjukkan "webhook triggered" tapi n8n tidak ada execution

**Cek:**
```bash
# Test webhook manual
make test-webhook

# Cek URL webhook di camera agent
docker exec photobooth-camera-agent env | grep N8N_WEBHOOK
```

**Solusi:**
1. Pastikan workflow n8n sudah **diaktifkan** (toggle Active)
2. Pastikan `N8N_WEBHOOK_URL=http://n8n:5678/webhook/photobooth-trigger`
3. Cek n8n berjalan: `make status`
4. Restart n8n: `make restart-n8n`

---

### ❌ AI processing gagal / timeout

**Gejala**: Di n8n Executions, node "🤖 Mulai Prediksi AI" berstatus error

**Cek:**
```bash
# Lihat execution detail di n8n
# Buka http://localhost:5678 → Executions → klik execution yang gagal
```

**Solusi:**
1. Verify `GEMINI_API_KEY` valid — coba di https://aistudio.google.com
2. Cek kuota Gemini — pastikan project aktif dan tidak limit
3. Cek `directUrl` yang dikirim — URL Drive harus bisa diakses publik
   - Pastikan folder Drive sudah di-share dengan level "Anyone with the link can view"
4. Timeout: GFPGAN kadang memerlukan >45 detik di server ramai — workflow sudah handle dengan 2x polling

---

### ❌ Dashboard tidak update real-time

**Gejala**: Foto baru tidak muncul di dashboard tanpa refresh

**Cek:**
```bash
make logs-dashboard
```

**Solusi:**
1. Di browser, cek indikator koneksi di kanan atas
   - 🔴 Terputus → refresh halaman, koneksi harus otomatis reconnect
2. Jika koneksi tapi tidak update, cek apakah n8n mengirim notif ke dashboard:
   ```bash
   # Di n8n execution, cek node "📊 Notif Dashboard"
   # Pastikan DASHBOARD_API_URL dan DASHBOARD_API_TOKEN benar
   ```
3. Cek CORS di dashboard — `CORS_ORIGIN` di `.env` harus sesuai

---

### ❌ Nginx error / tidak bisa akses port 80

**Gejala**: `502 Bad Gateway` atau `Connection refused`

**Solusi:**
```bash
# Cek status nginx
docker compose ps nginx
make logs | grep nginx

# Test langsung tanpa nginx
curl http://localhost:3000/health  # Dashboard langsung
curl http://localhost:5678/healthz # n8n langsung

# Restart nginx
docker compose restart nginx
```

---

### ❌ Redis tidak bisa connect

**Gejala**: Camera agent log: `Redis connection refused`

**Solusi:**
```bash
# Cek Redis berjalan
docker compose ps redis
make shell-redis

# Test manual
docker exec photobooth-redis redis-cli -a "${REDIS_PASSWORD}" ping
# Harus balas: PONG

# Jika gagal, restart Redis
docker compose restart redis
```

---

## 14. FAQ

### Q: Apakah bisa dipakai tanpa internet?

**A**: Tidak sepenuhnya. Komponen yang butuh internet:
- Upload ke **Google Drive** → butuh internet
- **Google Gemini API** → butuh internet (AI processing di cloud)

Komponen yang bisa offline: Camera Agent (deteksi awal), Dashboard (tampilan lokal), Redis, n8n (tapi tidak bisa panggil API)

---

### Q: Berapa biaya Google Gemini per event photobooth?

**A**: Gemini 3 Flash (Nano Banana):
- **Free Tier**: Gratis (dengan rate limit tertentu).
- **Pay-as-you-go**: Sangat murah, jauh lebih hemat dibanding Replicate.

> Google AI Studio memberikan kuota gratis yang sangat besar untuk testing.

---

### Q: Bisa pakai kamera DSLR langsung?

**A**: Ya! Ada dua cara:

**Cara 1: Software capture (direkomendasikan)**
```bash
# Install gphoto2
sudo apt install gphoto2

# Capture otomatis setiap foto diambil
gphoto2 --capture-tethered --filename="captures/%Y%m%d_%H%M%S.jpg"
```

**Cara 2: SD Card auto-copy**
```bash
# Monitor SD card dan copy foto baru
inotifywait -m -e create /media/sdcard/DCIM/ |
while read dir event file; do
  cp "/media/sdcard/DCIM/$file" captures/
done
```

---

### Q: Bisa ganti perintah (prompt) AI?

**A**: Ya! Di n8n, Anda bisa mengubah prompt di node **"🤖 Gemini Nano Banana"**. Misalnya ganti menjadi:
- *"Make this photo look like a 1950s vintage film"*
- *"Convert this to a high-quality 3D Disney-style character"*
- *"Enhance the face and add a festive Christmas background"*

---

### Q: Bisa simpan foto di lokal saja (tanpa Google Drive)?

**A**: Bisa, tapi butuh modifikasi:
1. Camera Agent: upload ke folder lokal yang bisa diakses n8n
2. n8n: baca file dari volume shared, bukan Drive
3. Cara mudah: gunakan MinIO (S3-compatible) sebagai pengganti Drive

---

### Q: Bagaimana cara scale untuk event dengan 500+ foto?

**A**: Setup optimal untuk event besar:

```bash
# .env — naikkan concurrency
QUEUE_CONCURRENCY=4      # 4 upload paralel
AGENT_CPU_LIMIT=1.0      # Berikan lebih banyak CPU
N8N_MEM_LIMIT=2g         # n8n butuh RAM lebih

# Aktifkan n8n Queue Mode + Redis
# Di .env tambahkan:
EXECUTIONS_MODE=queue
```

Rekomendasi server untuk event besar:
- CPU: 4 core
- RAM: 8 GB
- Disk: SSD 50 GB
- Network: Upload minimal 10 Mbps

---

### Q: Cara reset semua data (mulai dari awal)?

```bash
# Reset database saja (container tetap jalan)
make db-reset

# Reset total (HATI-HATI: data hilang!)
make clean-all
make setup
make start
```

---

## 📞 Ringkasan Perintah Penting

```bash
# Setup awal (satu kali)
make setup && make start

# Operasi harian
make start           # Mulai sistem
make stop            # Hentikan sistem
make status          # Cek semua service
make logs            # Lihat log live

# Test
make test-webhook    # Test pipeline dengan payload palsu
make test-pipeline   # Test dengan foto sample

# Database
make db-stats        # Statistik foto
make db-backup       # Backup database

# Update
make update          # Pull + rebuild + restart
```

---

## 🔗 Link Penting

| Layanan | URL |
|---|---|
| Dashboard | http://localhost:3000 |
| n8n | http://localhost:5678 |
| Camera Agent Health | http://localhost:3001/health |
| Google Cloud Console | https://console.cloud.google.com |
| Google AI Studio | https://aistudio.google.com |
| n8n Docs | https://docs.n8n.io |

---

*Tutorial ini dibuat untuk AI Photobooth System v1.0. Diperbarui: April 2026.*
