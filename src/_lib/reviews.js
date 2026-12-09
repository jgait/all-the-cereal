import ratingScales from "../_data/ratingScales.js";
import { getPlaces, placeOf, rankingList, REVIEWERS, scoresFromPlaces } from "./ranking-core.js";

const RANKINGS = rankingList(ratingScales);

// A hand-entered score (only Guest Moreability now) is 0–10 with at most one decimal place.
export function isScore(value) {
  return typeof value === "number" && value >= 0 && value <= 10 && Math.abs(value * 10 - Math.round(value * 10)) < 1e-9;
}

// Overall Moreability: the average of Jensen's and Colleen's Moreability,
// rounded to one decimal. Guest Moreability never counts.
// Returns null when either Reviewer's Moreability is missing.
export function overallMoreability(jensen, colleen) {
  if (typeof jensen !== "number" || typeof colleen !== "number") return null;
  return Math.round(((jensen + colleen) / 2) * 10) / 10;
}

// Every score for every Review in `reviews`, worked out from the Rankings
// among just those Reviews: Map<slug, { ratings, jensen, colleen, overall }>.
export function computeScores(reviews, rankings) {
  const included = new Set(reviews.map((r) => r.fileSlug));
  const byRanking = new Map(RANKINGS.map(({ id }) => [id, scoresFromPlaces(getPlaces(rankings, id), included)]));
  const scores = new Map();
  for (const slug of included) {
    const ratings = Object.fromEntries(ratingScales.map(({ key }) => [key, byRanking.get(`ratings.${key}`).get(slug) ?? null]));
    const [jensen, colleen] = REVIEWERS.map((who) => byRanking.get(`moreability.${who}`).get(slug) ?? null);
    scores.set(slug, { ratings, jensen, colleen, overall: overallMoreability(jensen, colleen) });
  }
  return scores;
}

// Throws if a Review is missing anything it needs to be published.
// Drafts may be incomplete, but anything they do fill in must be valid.
export function validateReview(data, slug, inputPath, rankings) {
  const problems = [];
  const required = !data.draft;

  for (const field of ["cereal", "brand"]) {
    if (required && !data[field]) problems.push(`missing "${field}"`);
  }
  if (required && !(data.tasted instanceof Date)) {
    problems.push(`"tasted" must be a date like 2026-11-10`);
  }
  if (data.guestMoreability != null && data.guestMoreability !== "" && !isScore(data.guestMoreability)) {
    problems.push(`"guestMoreability" must be 0–10 with at most one decimal, got ${JSON.stringify(data.guestMoreability)}`);
  }
  if (data.ratings || data.moreability) {
    problems.push(`scores now come from the Rankings: remove "ratings" and "moreability" and use \`pnpm rank\``);
  }
  if (required) {
    const missing = RANKINGS.filter(({ id }) => placeOf(getPlaces(rankings, id), slug) === -1).map((r) => r.name);
    if (missing.length) problems.push(`not ranked yet in: ${missing.join(", ")} (use \`pnpm rank\`)`);
  }

  if (problems.length) {
    throw new Error(`Review ${inputPath} is not ready to publish:\n  - ${problems.join("\n  - ")}\n(Add "draft: true" to keep working on it without publishing.)`);
  }
}

// Oldest first, by Tasting Date; reviews tasted the same day keep file order.
export function byTastingDate(a, b) {
  return (a.data.tasted ?? 0) - (b.data.tasted ?? 0) || a.inputPath.localeCompare(b.inputPath);
}
