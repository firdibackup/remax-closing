"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Spinner } from "@/components/spinner";
import { fileName, useReportPending } from "@/components/pending";
import { DRIVE_SCOPE, DRIVE_UPLOAD_URL, driveUploadBody } from "@/lib/google-sheets";

// Tombol "Buka di Google Sheets": ambil file .xlsx yang sama dengan tombol Unduh, unggah ke Google Drive
// akun Google yang dipilih pengguna (dikonversi jadi Google Sheet), lalu buka di tab baru.
// Login Google lewat popup Google Identity Services; token hanya disimpan di memori tab ini.

type TokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void };
type Gis = { accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient } } };

const GIS_SRC = "https://accounts.google.com/gsi/client";
let gisLoad: Promise<Gis> | null = null;
const loadGis = () =>
  (gisLoad ??= new Promise<Gis>((resolve, reject) => {
    const w = window as unknown as { google?: Gis };
    if (w.google?.accounts?.oauth2) return resolve(w.google);
    const s = document.createElement("script");
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => (w.google ? resolve(w.google) : reject(new Error("Google tidak termuat.")));
    s.onerror = () => { gisLoad = null; reject(new Error("Gagal memuat login Google. Cek koneksi internet.")); };
    document.head.append(s);
  }));

let token: { value: string; until: number } | null = null;

export function GoogleSheetButton({ href, clientId, children = "Buka di Google Sheets", className }: { href: string; clientId: string; children?: ReactNode; className?: string }) {
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const client = useRef<TokenClient | null>(null);
  useReportPending(pending);

  const upload = async (access: string) => {
    try {
      const res = await fetch(href, { credentials: "same-origin" });
      if (!res.ok) throw new Error((await res.text()) || `Gagal menyiapkan file (${res.status}).`);
      const name = fileName(res.headers.get("Content-Disposition"), "Laporan.xlsx");
      const { body, contentType } = driveUploadBody(name, await res.blob());
      const up = await fetch(DRIVE_UPLOAD_URL, { method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": contentType }, body });
      if (up.status === 401) { token = null; throw new Error("Sesi Google habis. Klik sekali lagi."); }
      if (!up.ok) throw new Error(`Google Drive menolak file (${up.status}).`);
      const { id, webViewLink } = (await up.json()) as { id: string; webViewLink?: string };
      const url = webViewLink ?? `https://docs.google.com/spreadsheets/d/${id}/edit`;
      setLink(url);
      window.open(url, "_blank", "noopener");
    } catch (x) {
      setErr(x instanceof Error ? x.message.slice(0, 200) : "Gagal mengirim ke Google Sheets.");
    } finally {
      setPending(false);
    }
  };

  // Callback token memanggil versi upload terbaru (href ikut filter yang sedang tampil).
  const uploadRef = useRef(upload);
  useEffect(() => { uploadRef.current = upload; });

  // Muat skrip Google lebih dulu, supaya popup login dibuka langsung dari klik (tidak diblokir browser).
  useEffect(() => {
    let live = true;
    loadGis().then((g) => {
      if (!live) return;
      client.current = g.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        callback: (r) => {
          if (r.error || !r.access_token) { setErr(r.error_description || "Akses Google tidak diberikan."); setPending(false); return; }
          token = { value: r.access_token, until: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 };
          void uploadRef.current(r.access_token);
        },
        error_callback: (e) => { setErr(e.type === "popup_closed" ? "Login Google dibatalkan." : "Popup login Google diblokir browser. Izinkan popup lalu coba lagi."); setPending(false); },
      });
    }).catch((x: Error) => live && setErr(x.message));
    return () => { live = false; };
  }, [clientId]);

  const onClick = () => {
    if (pending) return;
    setErr(null);
    setLink(null);
    if (token && token.until > Date.now()) { setPending(true); void upload(token.value); return; }
    if (!client.current) { setErr("Login Google belum siap. Tunggu sebentar lalu klik lagi."); return; }
    setPending(true);
    client.current.requestAccessToken({ prompt: "" });
  };

  return (
    <span className="relative inline-flex">
      <button type="button" onClick={onClick} aria-busy={pending || undefined} disabled={pending}
        className={`inline-flex items-center gap-2 ${pending ? "cursor-wait opacity-70" : ""} ${className ?? ""}`}>
        {pending ? <Spinner /> : null}
        {pending ? "Mengirim ke Google…" : children}
      </button>
      {err ? <span role="alert" className="absolute right-0 top-full z-10 mt-1 w-max max-w-[280px] rounded-lg bg-[var(--red-50)] px-2.5 py-1.5 text-[12px] text-[var(--red)] shadow">{err}</span> : null}
      {link && !err ? (
        <span role="status" className="absolute right-0 top-full z-10 mt-1 w-max rounded-lg bg-[var(--blue-50)] px-2.5 py-1.5 text-[12px] text-[var(--blue-ink)] shadow">
          Sudah jadi Google Sheet. <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Buka ↗</a>
        </span>
      ) : null}
    </span>
  );
}
