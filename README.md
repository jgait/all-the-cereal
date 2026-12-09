# All The Cereal

A review blog documenting a trip through every cereal in the cereal aisle.
Lives at **https://all-the-cereal.jgait.io**. Built with [Eleventy](https://www.11ty.dev/).

- `GLOSSARY.md`: what the words mean (Review, Moreability, Rating, …). Start here.
- `design_style/`: the design handoff (`DESIGN.md` plus the design files and reference screenshots).
- `docs/`: early notes, including the first tasting batch.

## Running it

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm start   # dev server at http://localhost:8080, drafts included
pnpm build   # production build into _site/, drafts left out
```

## Adding a review

Each review is a folder under `src/reviews/`, named after the cereal:

```
src/reviews/apple-jacks/index.md   → /reviews/apple-jacks/
src/reviews/apple-jacks/box.jpg    → the box photo (optional; .jpg, .jpeg, .png or .webp)
```

`index.md` looks like this:

```markdown
---
cereal: Apple Jacks
brand: Kellogg's
tasted: 2026-11-10            # the Tasting Date; reviews are ordered by it
ratings:                      # all 0–10, at most one decimal
  crunchCoefficient: 4        # Mush ↔ Super crunch
  sogginessCoefficient: 3     # Will never soggy ↔ Insta-sog
  milkFlavorance: 4           # Just milk ↔ Pure sugar
  mouthPokeyness: 2           # Spherical ↔ Jagged
  savorySweet: 6              # Savory ↔ Sweet
  crazyFactor: 2              # Most basic ↔ Absolutely bananas
optimalConsumptionHour: "10:45am (A Weekend Cereal)"   # free text, anything goes
flavorTags: [Apple, Styrofoam, Cinnamon]
moreability:
  jensen: 7
  colleen: 3
  guests: 8                   # optional: one score for all Guest Reviewers together
verdict: "a weekend classic." # optional: shown in bold as "The verdict: …"
---

The review text, in Markdown, as long as you like.
```

Overall Moreability is worked out for you: the average of Jensen's and Colleen's scores.
Guest Moreability is shown but doesn't count toward it.

The build fails, with a message saying what's missing, if a review is incomplete.
To work on a review before it's ready, add `draft: true`. Drafts show up in `pnpm start`
but are never published.

Box photos are resized automatically at build time. Shoot them portrait, roughly 3:4.
Until a photo exists, the page shows a dashed "[BOX PHOTO]" placeholder.

The fake reviews in `src/reviews/samples/` are drafts for trying out the layout.
Delete that folder whenever.

## Deploying

Cloudflare Pages builds and deploys every push to `main`. One-time setup in the Cloudflare dashboard:

1. **Workers & Pages → Create → Pages → Connect to Git**, and pick this GitHub repo.
2. Build settings:
   - Framework preset: **None**
   - Build command: `pnpm build`
   - Build output directory: `_site`
   - Production branch: `main`

   Cloudflare reads the Node version from `.node-version` and the pnpm version from
   `packageManager` in `package.json`.
3. After the first deploy: **Custom domains → Set up a custom domain → `all-the-cereal.jgait.io`**.
   If `jgait.io` is on Cloudflare DNS, the record is added for you. Otherwise, add a
   `CNAME` for `all-the-cereal` pointing at the `*.pages.dev` address Cloudflare shows.

The "BOWLS SERVED" counter is a fixed joke value (`src/_data/site.js`). A real counter
could come later as a Pages Function backed by a D1 database.
