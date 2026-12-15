import type { Change } from "@/lib/top-agent/rank";

const COLOR: Record<Change["kind"], string> = { naik: "#087657", turun: "#a34d14", tetap: "#536781", baru: "#144ab7", kembali: "#144ab7", tanpa: "#536781" };

export function changeText(c: Change, long = false): string {
  if (c.kind === "naik" || c.kind === "turun") return `${c.kind === "naik" ? "Naik" : "Turun"} ${c.n}${long ? " posisi" : ""}`;
  return { tetap: "Tetap", baru: long ? "Baru masuk" : "Baru", kembali: "Masuk lagi", tanpa: "–" }[c.kind];
}

export const ChangeLabel = ({ change }: { change: Change }) => (
  <span style={{ color: COLOR[change.kind] }} title={change.kind === "tanpa" ? "Belum ada data bulan sebelumnya" : undefined}>{changeText(change)}</span>
);
