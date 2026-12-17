// Isi jawaban. stream:false sudah dikirim, tetapi 9router kadang tetap menjawab text/event-stream: potongan data: digabung.
export function completionText(contentType: string | null, body: string): string {
  if (/text\/event-stream/i.test(contentType ?? "") || /^\s*data:/.test(body)) {
    let text = "";
    for (const line of body.split(/\r?\n/)) {
      const data = /^data:\s*(.*)$/.exec(line)?.[1];
      if (!data || data === "[DONE]") continue;
      const c = JSON.parse(data)?.choices?.[0];
      text += c?.delta?.content ?? c?.message?.content ?? "";
    }
    if (text) return text;
    throw new Error("Respons AI kosong.");
  }
  const text = JSON.parse(body)?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text) throw new Error("Respons AI kosong.");
  return text;
}
