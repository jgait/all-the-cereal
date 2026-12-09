import ratingScales from "../_data/ratingScales.js";

// Overall Moreability: the average of Jensen's and Colleen's Moreability,
// rounded to one decimal. Guest Moreability never counts.
// Returns null when either Reviewer hasn't scored yet.
export function overallMoreability(moreability = {}) {
  const { jensen, colleen } = moreability;
  if (!isScore(jensen) || !isScore(colleen)) return null;
  return Math.round(((jensen + colleen) / 2) * 10) / 10;
}

// A score is 0–10 with at most one decimal place.
export function isScore(value) {
  return typeof value === "number" && value >= 0 && value <= 10 && Math.abs(value * 10 - Math.round(value * 10)) < 1e-9;
}

// Throws if a Review is missing anything it needs to be published.
// Drafts may be incomplete, but anything they do fill in must be valid.
export function validateReview(data, inputPath) {
  const problems = [];
  const required = !data.draft;

  for (const field of ["cereal", "brand"]) {
    if (required && !data[field]) problems.push(`missing "${field}"`);
  }
  if (required && !(data.tasted instanceof Date)) {
    problems.push(`"tasted" must be a date like 2026-11-10`);
  }

  for (const { key } of ratingScales) {
    const value = data.ratings?.[key];
    if (value == null || value === "") {
      if (required) problems.push(`missing rating "${key}"`);
    } else if (!isScore(value)) {
      problems.push(`rating "${key}" must be 0–10 with at most one decimal, got ${JSON.stringify(value)}`);
    }
  }
  const known = new Set(ratingScales.map((r) => r.key));
  for (const key of Object.keys(data.ratings ?? {})) {
    if (!known.has(key)) problems.push(`unknown rating "${key}"`);
  }

  for (const who of ["jensen", "colleen", "guests"]) {
    const value = data.moreability?.[who];
    if (value == null || value === "") {
      if (required && who !== "guests") problems.push(`missing moreability "${who}"`);
    } else if (!isScore(value)) {
      problems.push(`moreability "${who}" must be 0–10 with at most one decimal, got ${JSON.stringify(value)}`);
    }
  }

  if (problems.length) {
    throw new Error(`Review ${inputPath} is not ready to publish:\n  - ${problems.join("\n  - ")}\n(Add "draft: true" to keep working on it without publishing.)`);
  }
}

// Oldest first, by Tasting Date; reviews tasted the same day keep file order.
export function byTastingDate(a, b) {
  return (a.data.tasted ?? 0) - (b.data.tasted ?? 0) || a.inputPath.localeCompare(b.inputPath);
}
