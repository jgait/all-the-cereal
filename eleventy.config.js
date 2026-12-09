import fs from "node:fs";
import path from "node:path";
import Image from "@11ty/eleventy-img";
import { byTastingDate, computeScores, validateReview } from "./src/_lib/reviews.js";

const PHOTO_NAMES = ["box.jpg", "box.jpeg", "box.png", "box.webp"];

// Placeholder shown until a Review's box has been photographed.
const photoPlaceholder = (cls) => `<div class="photo-placeholder ${cls}" role="img" aria-label="No box photo yet">
<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>
<span>[BOX PHOTO]</span>
</div>`;

// Lighten (amt > 0) or darken (amt < 0) a hex colour, as the design's 3D faces do.
function shade(hex, amt) {
  const n = parseInt(hex.replace("#", ""), 16);
  return "#" + [16, 8, 0].map((s) => {
    const c = (n >> s) & 255;
    const v = Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    return v.toString(16).padStart(2, "0");
  }).join("");
}

export default function (eleventyConfig) {
  // Drafts show up in `pnpm start` but are never published.
  eleventyConfig.addPreprocessor("drafts", "*", (data) => {
    if (data.draft && process.env.ELEVENTY_RUN_MODE === "build") return false;
  });

  eleventyConfig.addCollection("reviews", (collectionApi) => {
    const reviews = collectionApi.getFilteredByTag("review").sort(byTastingDate);
    for (const review of reviews) validateReview(review.data, review.fileSlug, review.inputPath, review.data.rankings);
    return reviews;
  });

  // {{ (review.fileSlug | scores(collections.reviews, rankings)).overall }}
  // Scores come from the Rankings, counted among the Reviews being built, so
  // the live site (no drafts) spaces scores across published Cereals only.
  const scoreCache = new WeakMap();
  eleventyConfig.addFilter("scores", (slug, reviews, rankings) => {
    if (!scoreCache.has(reviews)) scoreCache.set(reviews, computeScores(reviews, rankings));
    return scoreCache.get(reviews).get(slug) ?? { ratings: {}, jensen: null, colleen: null, overall: null };
  });

  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy({ "src/favicon.svg": "favicon.svg" });

  eleventyConfig.addFilter("shade", shade);

  // 7 → "7", 7.25 → "7.3"; anything missing → "?"
  eleventyConfig.addFilter("score", (value) =>
    typeof value === "number" ? String(Math.round(value * 10) / 10) : "?");

  // The review title is 64px in a 300px column. Shrink it so the longest word
  // (Luckiest Guy caps run about 0.62em wide) never runs into the box photo.
  eleventyConfig.addFilter("titleSize", (name = "") => {
    const longest = Math.max(...String(name).split(/\s+/).map((w) => w.length));
    return Math.max(36, Math.min(64, Math.floor(300 / (longest * 0.62))));
  });

  eleventyConfig.addFilter("tastingDate", (date) =>
    date instanceof Date
      ? date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
      : "Date TBD");

  // The aisle fills column by column, oldest first, across three shelves,
  // then three "NEXT UP" gaps. Face colours step through the palette by three
  // so neighbouring boxes never match.
  eleventyConfig.addFilter("shelves", (reviews) => {
    const palette = ["#D41E25", "#1B2A8C", "#FFD23F", "#2EC4B6", "#FF8A1F", "#8E5CF7", "#FF5FA2", "#7BD84A"];
    const shelves = [[], [], []];
    for (let i = 0; i < reviews.length + 3; i++) {
      const color = palette[(i * 3) % palette.length];
      shelves[i % 3].push(i < reviews.length
        ? { review: reviews[i], color, side: shade(color, -0.35), top: shade(color, 0.25) }
        : { empty: true });
    }
    return shelves;
  });

  // {% boxPhoto page.inputPath, cereal, "hero" %}: the box photo that sits
  // next to a Review's index.md, resized for the given spot.
  eleventyConfig.addAsyncShortcode("boxPhoto", async (inputPath, cereal, size) => {
    const dir = path.dirname(inputPath);
    const file = PHOTO_NAMES.map((name) => path.join(dir, name)).find((p) => fs.existsSync(p));
    if (!file) return photoPlaceholder(size);

    const widths = size === "hero" ? [146, 292] : [100, 200];
    const metadata = await Image(file, {
      widths,
      formats: ["webp", "jpeg"],
      outputDir: "_site/img/",
      urlPath: "/img/",
    });
    return Image.generateHTML(metadata, {
      alt: `The front of the ${cereal} box`,
      sizes: `${widths[0]}px`,
      loading: size === "hero" ? "eager" : "lazy",
      decoding: "async",
      class: `photo ${size}`,
    });
  });

  return {
    dir: { input: "src", output: "_site" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
