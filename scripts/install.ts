/**
 * One-time setup: build the app, register a launchd agent that serves it on login,
 * and create ~/Applications/mon-hoot.app (opens the app in Chrome, starting the server if needed).
 */
import { $ } from "bun";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { mkdtemp, rm, mkdir } from "node:fs/promises";

const ROOT = join(import.meta.dir, "..");
const HOME = homedir();
const LABEL = "com.monhoot.app";
const PORT = 5173;
const PLIST = join(HOME, "Library/LaunchAgents", `${LABEL}.plist`);
const APP = join(HOME, "Applications", "mon-hoot.app");
const LOG = join(HOME, "Library/Logs/mon-hoot.log");
const BUN = process.execPath;
const UID = (await $`id -u`.text()).trim();
const PATH = [join(HOME, ".local/bin"), join(HOME, ".bun/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"].join(":");

console.log("1/4 Building…");
await $`${BUN} install`.cwd(ROOT).quiet();
await $`${BUN} run build`.cwd(ROOT).quiet();

console.log("2/4 Registering background server (launchd)…");
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${BUN}</string><string>server/index.ts</string></array>
  <key>WorkingDirectory</key><string>${ROOT}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>${PATH}</string>
    <key>HOME</key><string>${HOME}</string>
    <key>PORT</key><string>${PORT}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${LOG}</string>
  <key>StandardErrorPath</key><string>${LOG}</string>
</dict>
</plist>
`;
await mkdir(join(HOME, "Library/LaunchAgents"), { recursive: true });
await Bun.write(PLIST, plist);
await $`launchctl bootout gui/${UID}/${LABEL}`.nothrow().quiet();
await $`launchctl bootstrap gui/${UID} ${PLIST}`;

console.log("3/4 Creating mon-hoot.app…");
const script = `
try
  do shell script "curl -s -m 1 http://127.0.0.1:${PORT}/api/health > /dev/null"
on error
  do shell script "launchctl kickstart -k gui/$(id -u)/${LABEL} || launchctl bootstrap gui/$(id -u) '${PLIST}'"
  repeat 20 times
    try
      do shell script "curl -s -m 1 http://127.0.0.1:${PORT}/api/health > /dev/null"
      exit repeat
    end try
    delay 0.5
  end repeat
end try
do shell script "open -a 'Google Chrome' 'http://localhost:${PORT}' || open 'http://localhost:${PORT}'"
`;
await mkdir(join(HOME, "Applications"), { recursive: true });
await rm(APP, { recursive: true, force: true });
const tmp = await mkdtemp(join(tmpdir(), "monhoot-"));
await Bun.write(join(tmp, "launch.applescript"), script);
await $`osacompile -o ${APP} ${join(tmp, "launch.applescript")}`.quiet();

// Best-effort custom icon from the owl favicon.
try {
  await $`qlmanage -t -s 1024 -o ${tmp} ${join(ROOT, "public/favicon.svg")}`.quiet();
  const png = join(tmp, "favicon.svg.png");
  const set = join(tmp, "owl.iconset");
  await mkdir(set);
  for (const s of [16, 32, 128, 256, 512]) {
    await $`sips -z ${s} ${s} ${png} --out ${join(set, `icon_${s}x${s}.png`)}`.quiet();
    await $`sips -z ${s * 2} ${s * 2} ${png} --out ${join(set, `icon_${s}x${s}@2x.png`)}`.quiet();
  }
  await $`iconutil -c icns ${set} -o ${join(APP, "Contents/Resources/applet.icns")}`.quiet();
  await $`touch ${APP}`.quiet();
} catch {
  console.log("   (kept the default app icon)");
}
await rm(tmp, { recursive: true, force: true });

console.log("4/4 Checking the server…");
for (let i = 0; i < 20; i++) {
  const ok = await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.ok).catch(() => false);
  if (ok) {
    console.log(`✓ mon-hoot is running at http://localhost:${PORT}`);
    console.log(`✓ App icon: ${APP} (drag it to your Dock)`);
    process.exit(0);
  }
  await Bun.sleep(500);
}
console.error(`✗ Server didn't start. See ${LOG}`);
process.exit(1);
