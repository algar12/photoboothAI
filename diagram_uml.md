# AI Photobooth - UML & Architecture Diagrams

Dokumen ini berisi representasi visual dari arsitektur sistem, alur pemrosesan, dan infrastruktur deployment dari proyek AI Photobooth. Diagram-diagram di bawah ini digambar menggunakan sintaks *Mermaid*.

## 1. System Architecture / Flowchart (Diagram Komponen)
Diagram ini menunjukkan komponen utama dalam sistem dan bagaimana mereka saling berkomunikasi.

```mermaid
flowchart LR
    %% Entitas Eksternal
    Camera["📷 Kamera/DSLR\n(Menyimpan foto)"]
    UserBrowser["🌐 Browser Pengguna\n(Lihat Galeri)"]

    %% Subgraph layanan internet
    subgraph Cloud ["☁️ Cloud Services"]
        direction TB
        GDriveInput["📁 Google Drive\n(Folder INPUT)"]
        Replicate["🤖 Replicate AI API\n(GFPGAN Model)"]
        GDriveProcessed["📁 Google Drive\n(Folder PROCESSED)"]
    end

    %% Internal Sistem (Server)
    subgraph Local_Server ["📍 Local/VPS Server (Docker)"]
        direction TB
        DirCaptures["📁 /captures\n(Local Dir)"]
        Agent["📦 Camera Agent\n(Node.js)"]
        Redis["🗄️ Redis\n(Queue & Limit)"]
        N8n["⚙️ n8n Workflow\nEngine"]
        Nginx["🛡️ Nginx\n(Reverse Proxy)"]
        Dashboard["📊 Web Dashboard\n(Express + SQLite)"]
    end

    %% Relasi dan Alur Aliran Data
    Camera -->|1. Simpan .jpg| DirCaptures
    DirCaptures -->|Pemantauan| Agent
    Agent -->|Queue Tasks| Redis
    
    Agent -->|2. Upload Foto| GDriveInput
    Agent -->|3. Trigger Webhook| N8n
    
    N8n -->|4. Unduh Foto| GDriveInput
    N8n -->|5. API Request| Replicate
    Replicate -->|6. Foto Hasil| N8n
    N8n -->|7. Upload Foto| GDriveProcessed
    N8n -->|8. Push Status| Nginx
    
    Nginx -->|Data| Dashboard
    Nginx -->|Live Update| UserBrowser
    UserBrowser -->|Akses UI| Nginx
```

---

## 2. Sequence Diagram (Alur Pemrosesan Foto)
Diagram ini menjelaskan urutan langkah demi langkah secara kronologis (waktu) mulai dari foto masuk hingga tampil di dashboard pengguna.

```mermaid
sequenceDiagram
    autonumber
    actor Kam as Kamera
    participant Dir as Folder (/captures)
    participant Ag as Camera Agent
    participant GD as Google Drive
    participant n8n as n8n Engine
    participant Rep as Replicate AI
    participant DB as Web Dashboard

    Kam->>Dir: Simpan foto baru (raw.jpg)
    Dir-->>Ag: Event 'add' terdeteksi (chokidar)
    activate Ag
    Ag->>Ag: Resize & Optimasi gambar
    Ag->>GD: Upload foto ke Folder INPUT
    GD-->>Ag: Return File ID & Drive Link
    Ag->>DB: API: Simpan foto ke database (Status: Proses)
    Ag->>n8n: Trigger Webhook HTTP POST (Kirim Info File)
    deactivate Ag
    
    activate n8n
    n8n->>n8n: Filter payload & validasi file
    n8n->>Rep: Kirim API Request (GFPGAN enhancement)
    
    activate Rep
    Rep-->>n8n: Return Processed Image URL
    deactivate Rep
    
    n8n->>n8n: Download foto hasil AI
    n8n->>GD: Upload foto final ke Folder PROCESSED
    GD-->>n8n: Return Processed File ID
    n8n->>DB: HTTP Webhook: Update status ke 'Selesai' (Include Final Link)
    deactivate n8n
    
    activate DB
    DB->>DB: Update row SQLite (Proses -> Selesai)
    DB-->>DB: Broadcast WebSockets ke semua Client
    deactivate DB
```

---

## 3. Deployment / Container Diagram
Diagram ini memperlihatkan bagaimana infrastruktur di-hosting/di-deploy di atas Docker Compose, serta port mana saja yang terekspos.

```mermaid
graph LR
    User["🌍 Klien Eksternal"] 

    subgraph Host ["💻 Mesin Host Ubuntu"]
        subgraph Docker_Network ["Docker Network (photobooth-net)"]
            Nginx["🟢 Nginx (Proxy)\nPorts: 80, 443"]
            Dashboard["🟡 Web Dashboard\nPort: 3000"]
            Agent["🔵 Camera Agent"]
            n8n["🟣 n8n\nPort: 5678"]
            Redis["🔴 Redis"]
        end
        
        VolCaptures[("Volume:\n./captures")]
        VolDB[("Volume:\nSQLite Data")]
    end
    
    User -->|HTTP/WS| Nginx
    
    Nginx -->|Route / | Dashboard
    Nginx -->|Route /webhook| n8n
    
    Agent -->|Watch| VolCaptures
    Dashboard -->|Read/Write| VolDB
    
    Agent -->|Koneksi| Redis
    Agent -->|Koneksi| Dashboard
    n8n -->|Koneksi| Redis
```

---

## 4. Entity Relationship Diagram (ERD) - Database Dashboard
Sistem ini menggunakan SQLite pada *Web Dashboard* dengan schema struktur sederhana seperti berikut:

```mermaid
erDiagram
    PHOTOS {
        string id PK "UUID"
        string file_name "Nama file original"
        string status "pending, processing, completed, failed"
        string event_name "Nama Event"
        string drive_input_id "Google Drive ID Foto Asli"
        string drive_processed_id "Google Drive ID Foto Setelah AI"
        text replicate_id "ID response dari replicate API"
        int duration_ms "Lama proses eksekusi dalam millisecond"
        datetime created_at "Waktu entri masuk"
        datetime completed_at "Waktu selesai pemrosesan"
    }

```

---
*Catatan: Dokumen ini merangkum fungsionalitas dari arsitektur Docker Compose dan n8n di dalam platform AI Photobooth ini.*
