// The ranking tool: `pnpm rank`. A local-only web app for adding and editing
// Reviews and placing Cereals in the Rankings. It writes straight into the
// repo, runs an Eleventy preview alongside, and can publish (commit + push).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import {
  ROOT, REVIEWS_DIR, RANKINGS_FILE,
  listReviews, readReview, writeReview, writePhoto, photoFile, slugify, readRankings, writeRankings,
} from "./repo.js";

const PORT = Number(process.env.RANK_PORT) || 4321;
const PREVIEW_PORT = Number(process.env.PREVIEW_PORT) || 8090;
const PUBLIC_DIR = path.join(ROOT, "tools/rank/public");
const MANAGED_PATHS = ["src/reviews", "src/_data/rankings.json"];
const run = promisify(execFile);

// Files served to the browser besides tools/rank/public/.
const SHARED_FILES = {
  "/lib/ranking-core.js": "src/_lib/ranking-core.js",
  "/lib/ratingScales.js": "src/_data/ratingScales.js",
  "/site.css": "src/css/site.css",
};
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function sendFile(res, file) {
  if (!file || !fs.existsSync(file)) return sendJson(res, 404, { error: "Not found" });
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(file).pipe(res);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, "Request body isn't valid JSON."); }
}

function existingSlug(slug) {
  if (!/^[a-z0-9-]+$/.test(slug ?? "") || !fs.existsSync(path.join(REVIEWS_DIR, slug, "index.md"))) {
    throw new HttpError(404, `No review called "${slug}".`);
  }
  return slug;
}

// The editable (non-score) fields of a Review, checked and tidied.
function reviewFields(input, { creating }) {
  const cereal = String(input.cereal ?? "").trim();
  const brand = String(input.brand ?? "").trim();
  if (!cereal) throw new HttpError(400, "Every cereal needs a name.");
  if (!brand) throw new HttpError(400, "Every cereal needs a brand.");
  const tasted = String(input.tasted ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tasted)) throw new HttpError(400, "The Tasting Date should look like 2026-11-10.");
  let guestMoreability = input.guestMoreability;
  if (guestMoreability === "" || guestMoreability == null) guestMoreability = undefined;
  else {
    guestMoreability = Number(guestMoreability);
    if (!(guestMoreability >= 0 && guestMoreability <= 10) || Math.abs(guestMoreability * 10 - Math.round(guestMoreability * 10)) > 1e-9) {
      throw new HttpError(400, "Guest Moreability is 0–10 with at most one decimal.");
    }
  }
  const flavorTags = (Array.isArray(input.flavorTags) ? input.flavorTags : []).map((t) => String(t).trim()).filter(Boolean);
  return {
    cereal, brand, tasted,
    draft: creating ? true : Boolean(input.draft),
    optimalConsumptionHour: String(input.optimalConsumptionHour ?? "").trim(),
    flavorTags,
    guestMoreability,
    verdict: String(input.verdict ?? "").trim(),
  };
}

// ---------- Publishing ----------

async function git(...args) {
  const { stdout } = await run("git", args, { cwd: ROOT });
  return stdout;
}

async function publishPlan() {
  const branch = (await git("rev-parse", "--abbrev-ref", "HEAD")).trim();
  const status = await git("status", "--porcelain=v1", "-uall", "--", ...MANAGED_PATHS);
  const files = status.split("\n").filter(Boolean).map((line) => ({ status: line.slice(0, 2).trim(), path: line.slice(3) }));

  // Describe the change by Cereal: new, updated or removed reviews, plus Rankings.
  const bySlug = new Map();
  let rankingsChanged = false;
  for (const { status: st, path: p } of files) {
    if (p === "src/_data/rankings.json") { rankingsChanged = true; continue; }
    const segments = p.split("/");
    if (segments.length < 4) continue; // a file directly in src/reviews, not a Cereal
    const slug = segments[2];
    const kind = p.endsWith("/index.md") && (st === "??" || st === "A") ? "add" : p.endsWith("/index.md") && st === "D" ? "remove" : "update";
    const prev = bySlug.get(slug);
    if (!prev || kind !== "update") bySlug.set(slug, kind);
  }
  const nameOf = (slug) => { try { return readReview(slug).cereal || slug; } catch { return slug; } };
  const parts = [];
  for (const [kind, verb] of [["add", "Add"], ["update", "Update"], ["remove", "Remove"]]) {
    const names = [...bySlug].filter(([, k]) => k === kind).map(([slug]) => nameOf(slug));
    if (names.length) parts.push(`${verb} ${names.join(", ")}`);
  }
  if (rankingsChanged) parts.push(parts.length ? "update rankings" : "Update rankings");
  return { branch, files, message: parts.join("; ") };
}

async function publish() {
  const plan = await publishPlan();
  if (plan.branch !== "main") throw new HttpError(409, `Publishing pushes main, but the repo is on "${plan.branch}". Switch to main first.`);
  if (!plan.files.length) throw new HttpError(409, "Nothing to publish.");
  await git("add", "-A", "--", ...MANAGED_PATHS);
  await git("commit", "-m", plan.message, "--", ...MANAGED_PATHS);
  const pushed = await run("git", ["push", "origin", "main"], { cwd: ROOT }).catch((err) => {
    throw new HttpError(502, `Committed locally, but the push failed:\n${err.stderr || err.message}`);
  });
  return { message: plan.message, output: (pushed.stdout + pushed.stderr).trim() };
}

// ---------- Live status ----------
// Compared against origin/main as of the last fetch or push: that's what
// Cloudflare deploys. Each Cereal is "draft", "unpublished" (ready but not
// live yet), "changed" (live, with edits or a draft switch not pushed yet)
// or "live". Rankings changes move everyone's scores, so they're reported
// once rather than per Cereal.

async function liveStatus(reviews) {
  const LIVE = "origin/main";
  try {
    await git("rev-parse", "--verify", "--quiet", LIVE);
  } catch {
    return { available: false, bySlug: {}, rankingsChanged: false };
  }
  const liveFiles = new Set((await git("ls-tree", "-r", "--name-only", LIVE, "--", "src/reviews")).split("\n").filter(Boolean));
  const changed = new Set([
    ...(await git("diff", "--name-only", LIVE, "--", ...MANAGED_PATHS)).split("\n"),
    ...(await git("ls-files", "--others", "--exclude-standard", "--", ...MANAGED_PATHS)).split("\n"),
  ].filter(Boolean));

  const bySlug = {};
  for (const review of reviews) {
    const index = `src/reviews/${review.slug}/index.md`;
    let liveDraft = true;
    if (liveFiles.has(index)) {
      const text = await git("show", `${LIVE}:${index}`);
      liveDraft = /^draft:\s*true\s*$/m.test(text.split(/^---\s*$/m)[1] ?? "");
    }
    const edited = [...changed].some((p) => p.startsWith(`src/reviews/${review.slug}/`));
    if (review.draft) bySlug[review.slug] = liveDraft ? "draft" : "unpublishing";
    else if (liveDraft) bySlug[review.slug] = "unpublished";
    else bySlug[review.slug] = edited ? "changed" : "live";
  }
  return { available: true, bySlug, rankingsChanged: changed.has("src/_data/rankings.json") };
}

// ---------- Routes ----------

async function handleApi(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api", ...]
  const method = req.method;

  if (method === "GET" && parts[1] === "state") {
    const reviews = listReviews();
    return sendJson(res, 200, { reviews, rankings: readRankings(), status: await liveStatus(reviews), previewUrl: `http://localhost:${PREVIEW_PORT}` });
  }

  if (parts[1] === "reviews") {
    if (method === "POST" && parts.length === 2) {
      const body = await readBody(req);
      const fields = reviewFields(body, { creating: true });
      const slug = slugify(fields.cereal);
      if (!slug) throw new HttpError(400, "That name doesn't make a usable web address. Add some letters or numbers.");
      if (fs.existsSync(path.join(REVIEWS_DIR, slug))) {
        throw new HttpError(409, `There's already a review for that cereal. One cereal, one review.`, { slug });
      }
      writeReview(slug, fields, body.body ?? "");
      if (body.photo) writePhoto(slug, body.photo);
      return sendJson(res, 201, { slug });
    }
    if (method === "PUT" && parts.length === 3) {
      const slug = existingSlug(parts[2]);
      const body = await readBody(req);
      const { body: _oldBody, hasPhoto, slug: _s, ...existing } = readReview(slug);
      writeReview(slug, { ...existing, ...reviewFields(body, { creating: false }) }, body.body ?? "");
      if (body.photo) writePhoto(slug, body.photo);
      return sendJson(res, 200, { slug });
    }
  }

  if (parts[1] === "rankings") {
    if (method === "PUT" && parts.length === 2) {
      const { id, places } = await readBody(req);
      const [group, key] = String(id).split(".");
      if (!["ratings", "moreability"].includes(group) || !key) throw new HttpError(400, `Unknown ranking "${id}".`);
      if (!Array.isArray(places) || !places.every((p) => Array.isArray(p) && p.length && p.every((s) => typeof s === "string"))) {
        throw new HttpError(400, "A ranking is a list of places, each a non-empty list of cereals.");
      }
      const rankings = readRankings();
      rankings[group] = { ...rankings[group], [key]: places };
      writeRankings(rankings);
      return sendJson(res, 200, { ok: true });
    }
    if (method === "POST" && parts[2] === "cleanup") {
      const known = new Set(listReviews().map((r) => r.slug));
      const rankings = readRankings();
      for (const group of Object.keys(rankings)) {
        for (const key of Object.keys(rankings[group])) {
          rankings[group][key] = rankings[group][key].map((p) => p.filter((s) => known.has(s))).filter((p) => p.length);
        }
      }
      writeRankings(rankings);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (parts[1] === "publish") {
    if (method === "GET") return sendJson(res, 200, await publishPlan());
    if (method === "POST") return sendJson(res, 200, await publish());
  }

  throw new HttpError(404, "Not found");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    if (url.pathname.startsWith("/photo/")) return sendFile(res, photoFile(existingSlug(url.pathname.split("/")[2])));
    if (SHARED_FILES[url.pathname]) return sendFile(res, path.join(ROOT, SHARED_FILES[url.pathname]));
    const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const file = path.join(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new HttpError(404, "Not found");
    return sendFile(res, file);
  } catch (err) {
    if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message, ...err.extra });
    console.error(err);
    return sendJson(res, 500, { error: err.message });
  }
});


if (!fs.existsSync(RANKINGS_FILE)) writeRankings({ ratings: {}, moreability: {} });

server.on("error", (err) => {
  if (err.code !== "EADDRINUSE") throw err;
  console.error(`Port ${PORT} is already in use; the Tasting Table is probably already running at http://localhost:${PORT}.`);
  process.exit(1);
});

// Only ever reachable from this computer.
server.listen(PORT, "127.0.0.1", () => {
  // The Eleventy preview, drafts included, so "View" links show the real page.
  const preview = spawn(path.join(ROOT, "node_modules/.bin/eleventy"), ["--serve", "--port", String(PREVIEW_PORT), "--quiet"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
  const stop = () => { preview.kill(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const address = `http://localhost:${PORT}`;
  console.log(`Ranking tool: ${address}  (preview: http://localhost:${PREVIEW_PORT})  Ctrl+C to stop.`);
  if (!process.env.RANK_NO_OPEN) spawn(process.platform === "darwin" ? "open" : "xdg-open", [address], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
});
