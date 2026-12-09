import { overallMoreability } from "../_lib/reviews.js";

// Every folder in here is one Review: reviews/<cereal-slug>/index.md,
// with its box photo (box.jpg) beside it.
export default {
  tags: "review",
  layout: "layouts/review.njk",
  permalink: "/reviews/{{ page.fileSlug }}/",
  eleventyComputed: {
    title: (data) => data.cereal,
    overall: (data) => overallMoreability(data.moreability),
  },
};
