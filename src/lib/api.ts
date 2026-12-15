export interface AuthStatus {
  installed: boolean;
  loggedIn: boolean;
  method?: string;
  loginInProgress: boolean;
  loginUrl?: string;
}

export interface GenQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  type: "quiz" | "tf";
  difficulty: number;
  topic: string;
  timerSec: number;
  explanation?: string;
  sid?: string;
  file?: string;
}

export interface GenOptions {
  count: number;
  language: "en" | "pt";
  difficulty: "mixed" | "easy" | "hard";
  tricky: boolean;
  perImage: boolean;
  allOfAbove: boolean;
}

export const api = {
  async authStatus(): Promise<AuthStatus> {
    const r = await fetch("/api/auth/status");
    return r.json();
  },
  async login(): Promise<AuthStatus> {
    const r = await fetch("/api/auth/login", { method: "POST" });
    return r.json();
  },
  /** iPhone HEIC -> JPEG (browsers can't display HEIC; Claude can't read it). */
  async convertHeic(file: File): Promise<File> {
    const form = new FormData();
    form.set("file", file, file.name);
    const r = await fetch("/api/convert", { method: "POST", body: form });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Couldn't convert this photo.");
    return new File([await r.blob()], file.name.replace(/\.(heic|heif)$/i, ".jpg"), { type: "image/jpeg" });
  },
  async regenerate(setId: string, avoid: string[], options: GenOptions): Promise<GenQuestion> {
    const r = await fetch("/api/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ setId, avoid, options }),
    });
    const j = await r.json();
    if (!r.ok || !j.question) throw new Error(j.error || "Couldn't regenerate this question.");
    return j.question;
  },
  /** POST images and consume the SSE progress stream. */
  async generate(
    setId: string,
    files: { blob: Blob; name: string }[],
    options: GenOptions,
    onEvent: (event: string, data: any) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const form = new FormData();
    form.set("setId", setId);
    form.set("options", JSON.stringify(options));
    for (const f of files) form.append("files", f.blob, f.name);
    const r = await fetch("/api/generate", { method: "POST", body: form, signal });
    if (!r.ok || !r.body) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.error || `The local server answered ${r.status}.`);
    }
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let idx;
      while ((idx = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const ev = chunk.match(/^event: (.*)$/m)?.[1] ?? "message";
        const data = chunk.match(/^data: (.*)$/m)?.[1];
        if (data) onEvent(ev, JSON.parse(data));
      }
    }
  },
};
