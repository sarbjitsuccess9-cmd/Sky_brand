// Production build that also works on small hosts (Hostinger etc.).
// Uses webpack (Turbopack spawns extra worker processes that small hosts kill) and a 3 GB heap.
// Override: NEXT_BUILD_BUNDLER=turbopack npm run build   ·   NODE_OPTIONS already set → we keep yours.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const args = ["build"];
if ((process.env.NEXT_BUILD_BUNDLER || "webpack") === "webpack") args.push("--webpack");
const env = { ...process.env };
if (!/max-old-space-size/.test(env.NODE_OPTIONS || "")) env.NODE_OPTIONS = `${env.NODE_OPTIONS || ""} --max-old-space-size=3072`.trim();

// Static generation runs in many worker processes (one per CPU the host reports, 63 on Hostinger) and each opens its own DB pool.
// Shared hosts cap connections per user (max_user_connections), so during the build use few workers with tiny pools.
// Override with NEXT_BUILD_CPUS / DB_POOL if your host allows more.
env.NEXT_BUILD_CPUS = env.NEXT_BUILD_CPUS || "4";
env.DB_POOL = env.DB_POOL || "2";

const child = spawn(process.execPath, [nextBin, ...args], { stdio: "inherit", env });
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
