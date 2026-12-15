import { join, extname, normalize } from "node:path";
import { mkdir, readdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { ClaudeError, generateBatch, type GenOptions } from "./claude";
import { reviewDuplicates, type Tagged } from "./review";
import { authStatus, startLogin } from "./auth";
import { sseStream } from "./events";

const ROOT = join(import.meta.dir, "..");
const UPLOADS = join(ROOT, ".uploads");
const DIST = join(ROOT, "dist");
const PORT = Number(process.env.PORT || 5173);
const BATCH_SIZE = 4;
const CONCURRENCY = 3;
const ALLOWED = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf"]);
const HEIC = new Set([".heic", ".heif"]);
const MAX_PX = 2000; // iPhone photos are 4032px; this keeps them sharp but cheaper to read

/** Convert HEIC/HEIF (iPhone) to JPEG with macOS's built-in sips, resizing to MAX_PX. */
async function sips(args: string[]): Promise<string> {
  const p = Bun.spawn(["sips", ...args], { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code !== 0) throw new Error(`Couldn't convert this photo (${err.trim().slice(0, 120) || "sips failed"}).`);
  return out;
}

async function toJpeg(input: string, output: string): Promise<void> {
  await sips(["-s", "format", "jpeg", "-s", "formatOptions", "85", input, "--out", output]);
  const dims = await sips(["-g", "pixelWidth", "-g", "pixelHeight", output]);
  const longest = Math.max(...[...dims.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1])));
  if (longest > MAX_PX) await sips(["-Z", String(MAX_PX), output]); // shrink only, never upscale
}

async function handleConvert(req: Request): Promise<Response> {
  const form = await req.formData();
  const f = form.get("file");
  if (!(f instanceof File)) return json({ error: "No file" }, 400);
  const dir = join(UPLOADS, "_convert");
  await mkdir(dir, { recursive: true });
  const id = crypto.randomUUID();
  const src = join(dir, `${id}${extname(f.name).toLowerCase() || ".heic"}`);
  const out = join(dir, `${id}.jpg`);
  await Bun.write(src, f);
  try {
    await toJpeg(src, out);
    const bytes = await Bun.file(out).arrayBuffer();
    return new Response(bytes, { headers: { "Content-Type": "image/jpeg" } });
  } catch (e) {
    return json({ error: (e as Error).message }, 422);
  } finally {
    await rm(src, { force: true });
    await rm(out, { force: true });
  }
}

const json = (data: unknown, status = 200) => Response.json(data, { status });
const safeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || crypto.randomUUID();

function parseOptions(raw: unknown): GenOptions {
  const o = (typeof raw === "string" ? JSON.parse(raw || "{}") : raw ?? {}) as Partial<GenOptions>;
  return {
    count: Math.min(Math.max(Number(o.count) || 15, 1), 60),
    language: o.language === "pt" ? "pt" : "en",
    difficulty: o.difficulty === "easy" || o.difficulty === "hard" ? o.difficulty : "mixed",
    tricky: o.tricky !== false,
    perImage: o.perImage !== false,
    allOfAbove: o.allOfAbove !== false,
  };
}

/** Split `total` questions across batches proportionally to image count. */
function splitCounts(batches: string[][], total: number): number[] {
  const imgs = batches.reduce((s, b) => s + b.length, 0);
  const counts = batches.map((b) => Math.max(1, Math.floor((total * b.length) / imgs)));
  let diff = total - counts.reduce((s, c) => s + c, 0);
  for (let i = 0; diff > 0; i = (i + 1) % counts.length, diff--) counts[i]++;
  return counts;
}

async function handleGenerate(req: Request): Promise<Response> {
  const form = await req.formData();
  const setId = safeId(String(form.get("setId") || ""));
  const opts = parseOptions(form.get("options"));
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) return json({ error: "Add at least one image first." }, 400);

  const dir = join(UPLOADS, setId);
  await mkdir(dir, { recursive: true });
  const saved: string[] = [];
  const skipped: string[] = [];
  for (const [i, f] of files.entries()) {
    const ext = extname(f.name).toLowerCase() || ".png";
    if (HEIC.has(ext)) {
      // Fallback: the app converts on upload, but accept raw HEIC too.
      const base = `${String(i + 1).padStart(2, "0")}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60, -ext.length) || "photo"}`;
      const src = join(dir, `${base}${ext}`);
      await Bun.write(src, f);
      try {
        await toJpeg(src, join(dir, `${base}.jpg`));
        saved.push(`${base}.jpg`);
      } catch {
        skipped.push(f.name);
      }
      await rm(src, { force: true });
      continue;
    }
    if (!ALLOWED.has(ext)) {
      skipped.push(f.name);
      continue;
    }
    const name = `${String(i + 1).padStart(2, "0")}-${f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60)}`;
    await Bun.write(join(dir, name), f);
    saved.push(name);
  }

  return sseStream(async (send, signal) => {
    if (skipped.length) send("warning", { message: `Skipped unsupported files (use PNG, JPG, HEIC, WEBP, GIF or PDF): ${skipped.join(", ")}` });
    if (!saved.length) throw new ClaudeError("None of the files were images Claude can read.", "failed");
    const batches: string[][] = [];
    for (let i = 0; i < saved.length; i += BATCH_SIZE) batches.push(saved.slice(i, i + BATCH_SIZE));
    const total0 = opts.perImage ? saved.length : opts.count;
    const counts = opts.perImage ? batches.map((b) => b.length) : splitCounts(batches, opts.count);
    send("start", { batches: batches.map((b, i) => ({ index: i, files: b, count: counts[i] })), total: total0 });
    const all: Tagged[] = [];

    let total = 0;
    let dropped = 0;
    let failures = 0;
    let next = 0;
    let fatal: unknown = null;
    const worker = async () => {
      while (next < batches.length && !signal.aborted && !fatal) {
        const i = next++;
        send("batch", { index: i, status: "reading" });
        try {
          const res = await generateBatch(batches[i], dir, counts[i], opts, [], signal);
          const items: Tagged[] = res.ok.map((q, k) => ({
            ...q,
            sid: `b${i}q${k}`,
            file: q.file && batches[i].includes(q.file) ? q.file : batches[i][Math.min(k, batches[i].length - 1)],
          }));
          all.push(...items);
          total += items.length;
          dropped += res.dropped;
          send("questions", { index: i, items, dropped: res.dropped });
          send("batch", { index: i, status: "done", found: res.ok.length });
        } catch (e) {
          failures++;
          if (e instanceof ClaudeError && (e.kind === "auth" || e.kind === "missing")) fatal = e;
          send("batch", { index: i, status: "failed", message: e instanceof Error ? e.message : String(e) });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, worker));
    if (fatal) throw fatal;
    let removed = 0;
    let replaced = 0;
    if (all.length > 1 && !signal.aborted) {
      send("review", { status: "checking", count: all.length });
      const r = await reviewDuplicates(all, dir, opts, signal);
      removed = r.removed.length;
      replaced = r.added.length;
      total += replaced - removed;
      send("review", { status: "done", ...r });
    }
    send("done", { total, dropped, failures, removed, replaced });
  });
}

async function handleRegenerate(req: Request): Promise<Response> {
  const body = (await req.json()) as { setId?: string; avoid?: string[]; options?: unknown; topic?: string };
  const setId = safeId(body.setId || "");
  const dir = join(UPLOADS, setId);
  if (!existsSync(dir)) return json({ error: "The images for this set are gone; upload them again to regenerate." }, 404);
  const files = (await readdir(dir)).filter((f) => ALLOWED.has(extname(f).toLowerCase()));
  const pickFiles = files.sort(() => Math.random() - 0.5).slice(0, BATCH_SIZE);
  try {
    const res = await generateBatch(pickFiles, dir, 1, parseOptions(body.options), (body.avoid || []).slice(0, 40));
    return json({ question: res.ok[0] });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e), kind: (e as ClaudeError).kind }, 500);
  }
}

async function serveStatic(pathname: string): Promise<Response> {
  if (!existsSync(DIST)) return new Response("mon-hoot isn't built yet. Run the installer once.", { status: 503 });
  const rel = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = Bun.file(join(DIST, rel === "/" ? "index.html" : rel));
  if (rel !== "/" && (await file.exists())) return new Response(file);
  return new Response(Bun.file(join(DIST, "index.html")), { headers: { "Content-Type": "text/html" } });
}

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  idleTimeout: 0, // generation streams can run for minutes
  maxRequestBodySize: 200 * 1024 * 1024,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    try {
      if (pathname === "/api/health") return json({ ok: true });
      if (pathname === "/api/auth/status") return json(await authStatus());
      if (pathname === "/api/auth/login" && req.method === "POST") return json(await startLogin());
      if (pathname === "/api/convert" && req.method === "POST") return await handleConvert(req);
      if (pathname === "/api/generate" && req.method === "POST") return await handleGenerate(req);
      if (pathname === "/api/regenerate" && req.method === "POST") return await handleRegenerate(req);
      if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
      return await serveStatic(pathname);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  },
});

console.log(`mon-hoot running at http://localhost:${server.port}`);
