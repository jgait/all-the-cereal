// Rankings: the one source of Rating scores and of Jensen's and Colleen's
// Moreability (docs/adr/0001-scores-come-from-rankings.md).
//
// A Ranking is a list of places from lowest to highest. Each place holds one
// or more Cereal slugs; Cereals judged the same share a place.
//
// This module has no imports so the ranking tool can load it in the browser.

export const REVIEWERS = ["jensen", "colleen"];

// Every Ranking, in Ratings Facts panel order: the six Ratings, then each
// Reviewer's Moreability. `id` is "ratings.<key>" or "moreability.<reviewer>".
export function rankingList(ratingScales) {
  return [
    ...ratingScales.map((r) => ({ id: `ratings.${r.key}`, kind: "rating", key: r.key, name: r.name, scale: r })),
    ...REVIEWERS.map((who) => ({ id: `moreability.${who}`, kind: "moreability", key: who, name: `${who[0].toUpperCase()}${who.slice(1)}'s Moreability`, reviewer: who })),
  ];
}

export function getPlaces(rankings, id) {
  const [group, key] = id.split(".");
  return rankings?.[group]?.[key] ?? [];
}

export function setPlaces(rankings, id, places) {
  const [group, key] = id.split(".");
  return { ...rankings, [group]: { ...rankings[group], [key]: places } };
}

export function placeOf(places, slug) {
  return places.findIndex((place) => place.includes(slug));
}

export function removeSlug(places, slug) {
  return places.map((place) => place.filter((s) => s !== slug)).filter((place) => place.length);
}

// Scores for one Ranking, counting only the slugs in `included`: the lowest
// place gets 0, the highest 10, the rest evenly spaced; a lone place gets 5.
export function scoresFromPlaces(places, included) {
  const kept = places.map((place) => place.filter((s) => included.has(s))).filter((place) => place.length);
  const scores = new Map();
  kept.forEach((place, i) => {
    const score = kept.length === 1 ? 5 : Math.round((i / (kept.length - 1)) * 100) / 10;
    for (const slug of place) scores.set(slug, score);
  });
  return scores;
}

// Placing a Cereal is a binary search over the places. The search holds the
// range of insertion points still possible: inserting at i means "between
// place i-1 and place i".
export function startSearch(places) {
  return { lo: 0, hi: places.length };
}

// The place to compare against next, or -1 once the search has narrowed to
// a single insertion point.
export function nextProbe(search) {
  return search.lo < search.hi ? Math.floor((search.lo + search.hi) / 2) : -1;
}

// Apply one Comparison answer ("more", "same" or "less" than the probed place).
// Returns { search } to keep asking, or { places } once the Cereal is placed.
export function answerSearch(places, search, answer, slug) {
  const mid = nextProbe(search);
  if (answer === "same") {
    return { places: places.map((place, i) => (i === mid ? [...place, slug] : place)) };
  }
  const next = answer === "more" ? { lo: mid + 1, hi: search.hi } : { lo: search.lo, hi: mid };
  if (next.lo < next.hi) return { search: next };
  return { places: insertAt(places, next.lo, slug) };
}

// Insert a Cereal as its own place at insertion point `index`.
export function insertAt(places, index, slug) {
  return [...places.slice(0, index), [slug], ...places.slice(index)];
}

// How many more Comparisons, at most, before a search finishes.
export function questionsLeft(search) {
  const options = search.hi - search.lo + 1;
  return options <= 1 ? 0 : Math.ceil(Math.log2(options));
}
