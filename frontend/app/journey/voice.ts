type Rec = { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error?: string }) => void) | null; onend: (() => void) | null; start(): void; stop(): void };
type Win = Window & { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };

export const canListen = () => typeof window !== "undefined" && Boolean((window as Win).SpeechRecognition ?? (window as Win).webkitSpeechRecognition);

/** Browser speech recognition. Audio goes to the browser maker, which is why consent is asked first. */
export function listen(lang: "hi" | "en", on: { text(t: string): void; fail(reason: string): void; end(): void }) {
  const Ctor = (window as Win).SpeechRecognition ?? (window as Win).webkitSpeechRecognition;
  if (!Ctor) { on.fail("unsupported"); on.end(); return { stop() {} }; }
  const r = new Ctor();
  r.lang = lang === "en" ? "en-IN" : "hi-IN"; r.interimResults = false; r.continuous = false;
  r.onresult = (e) => on.text(e.results[0][0].transcript);
  r.onerror = (e) => on.fail(e.error ?? "unknown");
  r.onend = on.end;
  r.start();
  return { stop: () => r.stop() };
}

/** Offline: keep the voice on the phone until it can be turned into text. */
export async function recordNote(save: (b: Blob) => Promise<void>, end: () => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream, MediaRecorder.isTypeSupported("audio/webm") ? { mimeType: "audio/webm", audioBitsPerSecond: 16000 } : undefined);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  rec.onstop = async () => { stream.getTracks().forEach((t) => t.stop()); if (parts.length) await save(new Blob(parts, { type: rec.mimeType.split(";")[0] })); end(); };
  rec.start();
  const limit = setTimeout(() => rec.state === "recording" && rec.stop(), 60_000);
  return { stop: () => { clearTimeout(limit); if (rec.state === "recording") rec.stop(); } };
}

export function speak(text: string, lang: "hi" | "en") {
  if (!("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "en" ? "en-IN" : "hi-IN"; u.rate = 0.9;
  const v = window.speechSynthesis.getVoices().find((x) => x.lang.replace("_", "-").startsWith(u.lang.slice(0, 2)));
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
  return true;
}
