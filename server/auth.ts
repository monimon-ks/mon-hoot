const CLAUDE_BIN = process.env.CLAUDE_BIN || "claude";

export interface AuthStatus {
  installed: boolean;
  loggedIn: boolean;
  method?: string;
  loginInProgress: boolean;
  loginUrl?: string;
}

let login: { proc: ReturnType<typeof Bun.spawn>; url?: string } | null = null;

export async function authStatus(): Promise<AuthStatus> {
  try {
    const proc = Bun.spawn([CLAUDE_BIN, "auth", "status", "--json"], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    const j = JSON.parse(out);
    if (j.loggedIn && login) {
      login.proc.kill();
      login = null;
    }
    return { installed: true, loggedIn: !!j.loggedIn, method: j.authMethod, loginInProgress: !!login, loginUrl: login?.url };
  } catch {
    return { installed: false, loggedIn: false, loginInProgress: false };
  }
}

/** Start `claude auth login` (subscription). It opens the browser sign-in page itself; we also capture the URL as a fallback. */
export async function startLogin(): Promise<AuthStatus> {
  if (!login) {
    const proc = Bun.spawn([CLAUDE_BIN, "auth", "login", "--claudeai"], { stdout: "pipe", stderr: "pipe", stdin: "pipe" });
    login = { proc };
    const current = login;
    const scan = async (stream: ReadableStream<Uint8Array>) => {
      const dec = new TextDecoder();
      for await (const chunk of stream) {
        const m = dec.decode(chunk).match(/https:\/\/\S+/);
        if (m && !current.url) current.url = m[0];
      }
    };
    scan(proc.stdout as ReadableStream<Uint8Array>);
    scan(proc.stderr as ReadableStream<Uint8Array>);
    proc.exited.then(() => {
      if (login === current) login = null;
    });
    // Give the CLI a moment to print / open the URL.
    for (let i = 0; i < 30 && !current.url; i++) await Bun.sleep(100);
  }
  const s = await authStatus();
  return { ...s, loginInProgress: !!login, loginUrl: login?.url };
}
