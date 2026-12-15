/** Minimal Server-Sent Events stream for a single POST response. */
export function sseStream(run: (send: (event: string, data: unknown) => void, signal: AbortSignal) => Promise<void>): Response {
  const ac = new AbortController();
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: string, data: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          open = false;
        }
      };
      const heartbeat = setInterval(() => send("ping", Date.now()), 5000);
      try {
        await run(send, ac.signal);
      } catch (e) {
        send("error", { message: e instanceof Error ? e.message : String(e), kind: (e as { kind?: string })?.kind ?? "failed" });
      } finally {
        clearInterval(heartbeat);
        open = false;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      ac.abort();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
  });
}
