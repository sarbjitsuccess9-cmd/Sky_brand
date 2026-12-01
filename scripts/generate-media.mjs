#!/usr/bin/env node
// AI media generator for the slots in src/lib/media.ts (prompts in scripts/media-prompts.json).
//
//   npm run media:generate -- --dry-run              list what would be generated
//   npm run media:generate -- --only=hero-city       one slot (substring of the path)
//   npm run media:generate -- --force                replace files that already exist
//
// Images: Gemini (gemini-3-pro-image, then gemini-2.5-flash-image), falling back to OpenAI
// gpt-image-1 when OPENAI_API_KEY is set. Videos: Veo (veo-3.1-fast-generate-preview), then ffmpeg
// re-encodes to 1280x720 H.264 and grabs the poster frame. Existing files are skipped unless --force.
// Needs a billing-enabled Google AI Studio project: free-tier keys have 0 image quota and no Veo.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const IMAGE_MODELS = ["gemini-3-pro-image", "gemini-2.5-flash-image"];
const VIDEO_MODEL = "veo-3.1-fast-generate-preview";

const args = process.argv.slice(2);
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);

const { entries } = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/media-prompts.json"), "utf8"));
const todo = entries.filter((e) => !only || e.path.includes(only));
if (!todo.length) {
  console.error(`No slot matches --only=${only}`);
  process.exit(1);
}

const geminiKey = process.env.GEMINI_API_KEY;
const openaiKey = process.env.OPENAI_API_KEY;
const ai = geminiKey ? new GoogleGenAI({ apiKey: geminiKey }) : null;

function explain(err, model) {
  const status = err?.status ?? err?.code ?? "";
  const msg = String(err?.message ?? err);
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return `${model}: quota exhausted (429). Free-tier keys have no image/video quota — enable billing on the Google AI Studio project, then retry.`;
  }
  if (status === 404 || /NOT_FOUND|not found/i.test(msg)) {
    return `${model}: model not available to this key (404). Imagen/Veo and the newest image models need a paid project.`;
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(msg)) {
    return `${model}: permission denied (403). Check the key's project and API restrictions.`;
  }
  if (status === 400 || /INVALID_ARGUMENT/i.test(msg)) {
    return `${model}: request rejected (400): ${msg.slice(0, 200)}`;
  }
  return `${model}: ${msg.slice(0, 240)}`;
}

async function saveImage(buffer, entry) {
  const out = path.join(PUBLIC, entry.path);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const [w, h] = entry.size;
  await sharp(buffer).resize(w, h, { fit: "cover", position: sharp.strategy.attention })
    .jpeg({ quality: 80, mozjpeg: true, progressive: true }).toFile(out);
}

async function geminiImage(entry) {
  const errors = [];
  for (const model of IMAGE_MODELS) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: entry.prompt,
        config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: entry.aspect } },
      });
      const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (part) return { buffer: Buffer.from(part.inlineData.data, "base64"), model };
      errors.push(`${model}: no image in the response`);
    } catch (err) {
      errors.push(explain(err, model));
    }
  }
  throw new Error(errors.join("\n      "));
}

async function openaiImage(entry) {
  const size = entry.aspect === "1:1" ? "1024x1024" : ["4:5", "9:16", "3:4"].includes(entry.aspect) ? "1024x1536" : "1536x1024";
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-image-1", prompt: entry.prompt, size, n: 1 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`gpt-image-1: HTTP ${res.status} ${body?.error?.message ?? ""}`.trim());
  const b64 = body?.data?.[0]?.b64_json;
  if (!b64) throw new Error("gpt-image-1: no image in the response");
  return { buffer: Buffer.from(b64, "base64"), model: "gpt-image-1" };
}

async function generateImage(entry) {
  const errors = [];
  if (ai) {
    try {
      return await geminiImage(entry);
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (openaiKey) {
    try {
      return await openaiImage(entry);
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (!ai && !openaiKey) errors.push("Set GEMINI_API_KEY (or OPENAI_API_KEY) in .env.local");
  throw new Error(errors.join("\n      "));
}

function ffmpeg(argv) {
  const r = spawnSync("ffmpeg", ["-y", "-v", "error", ...argv], { stdio: "inherit" });
  return r.status === 0;
}

async function generateVideo(entry) {
  if (!ai) throw new Error("Veo needs GEMINI_API_KEY in .env.local");
  let op;
  try {
    op = await ai.models.generateVideos({
      model: VIDEO_MODEL,
      prompt: entry.prompt,
      config: { aspectRatio: entry.aspect, numberOfVideos: 1, durationSeconds: entry.durationSeconds },
    });
    const started = Date.now();
    while (!op.done) {
      if (Date.now() - started > 10 * 60 * 1000) throw new Error("timed out after 10 minutes");
      await new Promise((r) => setTimeout(r, 10000));
      op = await ai.operations.getVideosOperation({ operation: op });
    }
  } catch (err) {
    throw new Error(explain(err, VIDEO_MODEL));
  }
  const video = op.response?.generatedVideos?.[0]?.video;
  if (!video) throw new Error(`${VIDEO_MODEL}: finished without a video (it may have been filtered)`);
  const raw = path.join(os.tmpdir(), `sky-veo-${process.pid}-${path.basename(entry.path)}`);
  await ai.files.download({ file: video, downloadPath: raw });
  const out = path.join(PUBLIC, entry.path);
  const poster = path.join(PUBLIC, entry.poster);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const encoded = ffmpeg(["-i", raw, "-an", "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720",
    "-c:v", "libx264", "-crf", "28", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
  if (!encoded) fs.copyFileSync(raw, out);
  const frame = `${raw}.jpg`;
  if (ffmpeg(["-ss", "1", "-i", out, "-frames:v", "1", "-q:v", "2", frame])) {
    await sharp(frame).resize(1280, 720, { fit: "cover" }).jpeg({ quality: 80, mozjpeg: true }).toFile(poster);
  } else {
    console.warn("    ffmpeg not found: poster not updated");
  }
  fs.rmSync(raw, { force: true });
  fs.rmSync(frame, { force: true });
  return { model: VIDEO_MODEL };
}

const results = { made: 0, skipped: 0, failed: 0 };
console.log(`${todo.length} slot(s)${only ? ` matching "${only}"` : ""}${dryRun ? " — dry run" : ""}`);
for (const entry of todo) {
  const exists = fs.existsSync(path.join(PUBLIC, entry.path));
  if (exists && !force) {
    console.log(`  skip  ${entry.path} (exists; use --force to replace)`);
    results.skipped++;
    continue;
  }
  if (dryRun) {
    console.log(`  would generate ${entry.type} ${entry.path} [${entry.aspect} → ${entry.size.join("x")}]`);
    continue;
  }
  process.stdout.write(`  ${entry.type === "video" ? "video" : "image"} ${entry.path} … `);
  try {
    const r = entry.type === "video" ? await generateVideo(entry) : await generateImage(entry);
    if (entry.type === "image") await saveImage(r.buffer, entry);
    console.log(`done (${r.model})`);
    results.made++;
  } catch (err) {
    console.log(`failed\n      ${err.message}`);
    results.failed++;
  }
}
console.log(`\nGenerated ${results.made}, skipped ${results.skipped}, failed ${results.failed}.`);
if (results.made) console.log("Remember to update public/media/CREDITS.md for the replaced files.");
process.exit(results.failed ? 1 : 0);
