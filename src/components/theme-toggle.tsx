"use client";

import { useState } from "react";

// Mode terang/gelap. Pilihan disimpan di cookie "theme" (dibaca layout di server, jadi halaman tidak berkedip saat dimuat).
const THEME_COOKIE = "theme"; // sama dengan app/layout.tsx
export type Theme = "light" | "dark";
const YEAR_S = 365 * 24 * 3600;

export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const dark = theme === "dark";
  const flip = () => {
    const next: Theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${YEAR_S}; samesite=lax`;
    setTheme(next);
  };
  return (
    <button type="button" onClick={flip} role="switch" aria-checked={dark} title={dark ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
      className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left font-medium text-[var(--ink-2)] hover:bg-[var(--bg)]">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] flex-none opacity-80" aria-hidden>
        {dark ? <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z" />
          : <path d="M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />}
      </svg>
      <span className="min-w-0 flex-1">Mode {dark ? "gelap" : "terang"}</span>
      <span aria-hidden className={`relative h-[18px] w-8 flex-none rounded-full transition-colors ${dark ? "bg-[var(--blue)]" : "bg-[var(--line)]"}`}>
        <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all ${dark ? "left-[16px]" : "left-[2px]"}`} />
      </span>
    </button>
  );
}
