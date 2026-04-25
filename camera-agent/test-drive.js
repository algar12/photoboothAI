const { google } = require('googleapis');
const fs = require('fs');
require('dotenv').config();

async function test() {
  try {
    const auth = new google.auth.JWT(
      process.env.GOOGLE_CLIENT_EMAIL,
      null,
      process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      ['https://www.googleapis.com/auth/drive']
    );

    const drive = google.drive({ version: 'v3', auth });
    
    console.log("🔍 Mengecek akses ke folder:", process.env.GOOGLE_DRIVE_FOLDER_ID);
    const res = await drive.files.get({
      fileId: process.env.GOOGLE_DRIVE_FOLDER_ID,
      fields: 'id, name, capabilities',
    });
    
    console.log("✅ Berhasil terhubung ke folder:", res.data.name);
    console.log("📝 Izin menulis (canAddChildren):", res.data.capabilities.canAddChildren);
    
    if (!res.data.capabilities.canAddChildren) {
      console.error("❌ ERROR: Service Account hanya punya akses LIHAT, bukan EDIT.");
    }

  } catch (err) {
    console.error("❌ ERROR GOOGLE DRIVE:", err.message);
    if (err.message.includes("403")) {
      console.log("💡 Diagnosa: API belum aktif atau Service Account tidak di-share sebagai EDITOR.");
    }
  }
}

test();
