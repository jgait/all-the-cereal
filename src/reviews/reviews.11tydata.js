// Every folder in here is one Review: reviews/<cereal-slug>/index.md,
// with its box photo (box.jpg) beside it. Create and edit them with `pnpm rank`.
// Scores aren't stored here; they come from src/_data/rankings.json.
export default {
  tags: "review",
  layout: "layouts/review.njk",
  permalink: "/reviews/{{ page.fileSlug }}/",
  eleventyComputed: {
    title: (data) => data.cereal,
  },
};
