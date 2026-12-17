// Production start with memory-friendly Node flags. `npm start` runs this.
//   PORT=3100 npm start                 → listens on 3100          (BIND_HOST=127.0.0.1 to change the bind address)
//   MAX_OLD_SPACE_MB=768 npm start      → V8 old-space cap in MB   (default 768, never more than ~70% of the machine / container)
//   SEMI_SPACE_MB=16                    → young-generation size    (smaller = lower memory, slightly more GC work)
// Why: Node's default heap cap is ~2-4 GB, so each copy happily grows until the host runs out of RAM. A cap makes V8 collect
// garbage earlier, which keeps one app copy near 350 MB under load instead of 750+ MB (docs/perf/MEMORY.md). Tight on RAM? MAX_OLD_SPACE_MB=512
// SEMI_SPACE_MB=8 goes lower still (~310 MB) for about 10% more CPU.
// This script owns the two heap flags: any --max-old-space-size / --max-semi-space-size left in NODE_OPTIONS (for example from a build
// shell) is replaced by the values above. Other NODE_OPTIONS are kept.
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

function cgroupLimitBytes() {
  for (const f of ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"]) {
    try {
      const n = Number(readFileSync(f, "utf8").trim());
      if (Number.isFinite(n) && n > 0 && n < 2 ** 50) return n;
    } catch { /* not in a container */ }
  }
  return Infinity;
}

const machineMb = Math.floor(Math.min(os.totalmem(), cgroupLimitBytes()) / 1048576);
const asked = Number(process.env.MAX_OLD_SPACE_MB);
const oldSpace = Math.max(192, Math.min(Number.isFinite(asked) && asked > 0 ? asked : 768, Math.floor(machineMb * 0.7)));
const semi = Number(process.env.SEMI_SPACE_MB) > 0 ? Number(process.env.SEMI_SPACE_MB) : 16;

const nodeOptions = (process.env.NODE_OPTIONS || "").replace(/--max-(old|semi)-space-size[= ]\S+/g, "").replace(/\s+/g, " ").trim();
const flags = [`--max-old-space-size=${oldSpace}`, `--max-semi-space-size=${semi}`];

// AUTO_MIGRATE=1 → apply pending db/migrations + db/seeds before the server starts (same as `npm run db:migrate`; safe to repeat,
// and safe when two copies start together: db-migrate takes a DB lock). If it fails the site still starts on the old schema and the
// error is printed in the log. Set it in the host's environment variables; leave it unset to run migrations by hand.
if (process.env.AUTO_MIGRATE === "1") {
  console.log("[start] AUTO_MIGRATE=1: applying pending database migrations…");
  const r = spawnSync(process.execPath, ["--env-file-if-exists=.env.local", new URL("./db-migrate.mjs", import.meta.url).pathname], { stdio: "inherit", env: process.env });
  console.log(r.status === 0 ? "[start] migrations done" : `[start] WARNING: migrations exited with code ${r.status} — starting anyway; check the log above`);
}

const port = String(process.env.PORT || 3000);
const args = [...flags, nextBin, "start", "-p", port];
// Bind address: BIND_HOST, or HOSTNAME when it is an IP address (shells export HOSTNAME=<machine name>, which we must not bind to).
const bind = process.env.BIND_HOST || (/^(\d{1,3}\.){3}\d{1,3}$/.test(process.env.HOSTNAME || "") ? process.env.HOSTNAME : "");
if (bind) args.push("-H", bind);

const env = { ...process.env, NODE_ENV: process.env.NODE_ENV || "production", NODE_OPTIONS: nodeOptions };
if (!env.NODE_OPTIONS) delete env.NODE_OPTIONS;
if (!env.MALLOC_ARENA_MAX) env.MALLOC_ARENA_MAX = "2"; // glibc: fewer per-thread arenas = less fragmentation (ignored on Alpine/musl)

console.log(`[start] port ${port} · old-space ${oldSpace} MB · semi-space ${semi} MB · machine ${machineMb} MB`);

// Best case: replace this launcher with the server (same PID, no extra ~40 MB process, signals go straight to Next).
if (typeof process.execve === "function" && process.platform !== "win32" && process.env.START_NO_EXEC !== "1") {
  try {
    process.removeAllListeners("warning"); // execve is flagged experimental on some Node 22 builds; keep the log clean
    process.execve(process.execPath, [process.execPath, ...args], env);
  } catch { /* fall through to a normal child process */ }
}
const child = spawn(process.execPath, args, { stdio: "inherit", env });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
