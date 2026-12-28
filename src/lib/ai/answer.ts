// Jawaban AI → blok sederhana (judul, paragraf, daftar) supaya tampil rapi tanpa merender HTML dari AI.
// Yang dikenali: "## judul", "- poin" / "* poin", "1. poin". Tebal (**…**) dan sitasi [n] diurai di komponen.
export type Block = { kind: "h"; text: string } | { kind: "p"; text: string } | { kind: "ul" | "ol"; items: string[] };

export function parseAnswer(text: string): Block[] {
  const out: Block[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line || /^(```|---+|\*\*\*+)$/.test(line)) continue;
    const h = /^#{1,6}\s+(.+)$/.exec(line) ?? /^\*\*([^*]{1,60})\*\*:?$/.exec(line);
    const ul = /^[-*•]\s+(.+)$/.exec(line);
    const ol = /^\d+[.)]\s+(.+)$/.exec(line);
    const last = out.at(-1);
    if (h) out.push({ kind: "h", text: h[1].replace(/\*\*/g, "").replace(/:$/, "") });
    else if (ul || ol) {
      const kind = ul ? "ul" : "ol", item = (ul ?? ol)![1];
      if (last?.kind === kind) last.items.push(item);
      else out.push({ kind, items: [item] });
    } else out.push({ kind: "p", text: line });
  }
  return out;
}
