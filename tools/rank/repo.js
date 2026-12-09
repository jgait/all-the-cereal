// Reading and writing the repo files the ranking tool manages:
// src/reviews/<slug>/index.md (+ box photo) and src/_data/rankings.json.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const REVIEWS_DIR = path.join(ROOT, "src/reviews");
export const RANKINGS_FILE = path.join(ROOT, "src/_data/rankings.json");
export const PHOTO_EXTS = [".jpg", ".jpeg", ".png", ".webp"];

// Front matter keys in the order they're written. Anything else found in a
// file is kept and written after these.
const FIELD_ORDER = ["cereal", "brand", "tasted", "draft", "optimalConsumptionHour", "flavorTags", "guestMoreability", "verdict"];

// "Frosted Flakes (25% Less Sugar)" → "frosted-flakes-25-less-sugar"
export function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function dateString(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value ? String(value) : "";
}

export function photoFile(slug) {
  const dir = path.join(REVIEWS_DIR, slug);
  for (const ext of PHOTO_EXTS) {
    const file = path.join(dir, `box${ext}`);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

export function readReview(slug) {
  const text = fs.readFileSync(path.join(REVIEWS_DIR, slug, "index.md"), "utf8");
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const data = match ? yaml.load(match[1]) ?? {} : {};
  const body = (match ? match[2] : text).replace(/^\n+/, "").replace(/\s+$/, "");
  return { slug, ...data, tasted: dateString(data.tasted), body, hasPhoto: Boolean(photoFile(slug)) };
}

export function listReviews() {
  if (!fs.existsSync(REVIEWS_DIR)) return [];
  return fs.readdirSync(REVIEWS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(REVIEWS_DIR, d.name, "index.md")))
    .map((d) => readReview(d.name))
    .sort((a, b) => a.tasted.localeCompare(b.tasted) || a.slug.localeCompare(b.slug));
}

// YAML for one front matter value. Strings are JSON-quoted (valid YAML) so
// nothing like "2:00AM" or "O's" is ever misread; dates stay bare so Eleventy
// reads them as dates.
function yamlValue(key, value) {
  if (key === "tasted" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (Array.isArray(value)) return `[${value.map((v) => JSON.stringify(String(v))).join(", ")}]`;
  if (typeof value === "string") return JSON.stringify(value);
  return JSON.stringify(value);
}

export function writeReview(slug, data, body = "") {
  const dir = path.join(REVIEWS_DIR, slug);
  fs.mkdirSync(dir, { recursive: true });
  const keys = [...FIELD_ORDER, ...Object.keys(data).filter((k) => !FIELD_ORDER.includes(k))];
  const lines = ["---"];
  for (const key of keys) {
    const value = data[key];
    if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) continue;
    if (key === "draft" && value !== true) continue;
    lines.push(`${key}: ${yamlValue(key, value)}`);
  }
  lines.push("---", "", body.trim(), "");
  fs.writeFileSync(path.join(dir, "index.md"), lines.join("\n"));
}

// Save a box photo sent as a data URL, replacing any earlier one.
export function writePhoto(slug, dataUrl) {
  const match = String(dataUrl).match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/);
  if (!match) throw new Error("The box photo must be a JPEG, PNG or WebP image.");
  const ext = match[1] === "jpeg" ? ".jpg" : `.${match[1]}`;
  const dir = path.join(REVIEWS_DIR, slug);
  for (const old of PHOTO_EXTS) fs.rmSync(path.join(dir, `box${old}`), { force: true });
  fs.writeFileSync(path.join(dir, `box${ext}`), Buffer.from(match[2], "base64"));
}

export function readRankings() {
  if (!fs.existsSync(RANKINGS_FILE)) return { ratings: {}, moreability: {} };
  return JSON.parse(fs.readFileSync(RANKINGS_FILE, "utf8"));
}

// One place per line keeps diffs readable when a Cereal moves.
export function writeRankings(rankings) {
  const groups = Object.entries(rankings).map(([group, lists]) => {
    const entries = Object.entries(lists).map(([key, places]) => {
      const rows = places.map((place) => `      ${JSON.stringify(place)}`).join(",\n");
      return `    ${JSON.stringify(key)}: [${places.length ? `\n${rows}\n    ` : ""}]`;
    });
    return `  ${JSON.stringify(group)}: {\n${entries.join(",\n")}\n  }`;
  });
  fs.writeFileSync(RANKINGS_FILE, `{\n${groups.join(",\n")}\n}\n`);
}
