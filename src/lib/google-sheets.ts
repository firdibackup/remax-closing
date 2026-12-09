// Kirim file .xlsx ke Google Drive pengguna sebagai Google Sheet (konversi otomatis oleh Drive). Murni, diuji.
// Scope drive.file: aplikasi hanya bisa melihat file yang dibuatnya sendiri, bukan isi Drive lain.
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const SHEET = "application/vnd.google-apps.spreadsheet";

// "Data 2026 - November.xlsx" → "Data 2026 - November"
export const sheetTitle = (file: string) => file.replace(/\.xlsx$/i, "").trim() || "Laporan";

// Body multipart/related Drive API v3: metadata (judul + minta konversi ke Google Sheet) lalu isi .xlsx.
export function driveUploadBody(file: string, xlsx: Blob, boundary = `rmx${Math.random().toString(36).slice(2)}`): { body: Blob; contentType: string } {
  const meta = JSON.stringify({ name: sheetTitle(file), mimeType: SHEET });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
    `--${boundary}\r\nContent-Type: ${XLSX}\r\n\r\n`,
    xlsx,
    `\r\n--${boundary}--`,
  ]);
  return { body, contentType: `multipart/related; boundary=${boundary}` };
}
