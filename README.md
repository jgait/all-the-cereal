# All The Cereal

A review blog documenting a trip through every cereal in the cereal aisle.
Lives at **https://all-the-cereal.jgait.io**. Built with [Eleventy](https://www.11ty.dev/).

- `GLOSSARY.md`: what the words mean (Review, Moreability, Rating, …). Start here.
- `design_style/`: the design handoff (`DESIGN.md` plus the design files and reference screenshots).
- `docs/`: early notes (including the first tasting batch) and decision records in `docs/adr/`.

## Running it

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm start   # dev server at http://localhost:8080, drafts included
pnpm build   # production build into _site/, drafts left out
```

## The Tasting Table: adding, ranking and publishing reviews

```sh
pnpm rank    # opens the tool at http://localhost:4321 (preview of the site at :8090)
```

This is where reviews are made. From its home screen:

- **+ New cereal**: name, brand, Tasting Date, Optimal Consumption Hour, Flavor Tags,
  Guest Moreability, box photo, review text and verdict. Saving creates
  `src/reviews/<cereal-slug>/` and goes straight into ranking. New cereals start as drafts.
- **Rank / Re-rank**: places a cereal in the 8 Rankings (the six Ratings, then Jensen's
  and Colleen's Moreability) with one Comparison at a time against the middle of the list.
  Keys: **↑** more, **↓** less, **Enter** same, **Backspace** undo, **Esc** back to the table.
  Each finished Ranking is saved immediately.
- **Edit**: change any of the non-score fields, and switch on **Ready to publish** once the
  write-up is done.
- **Publish**: shows what changed, then commits `src/reviews/` and the Rankings and pushes
  `main`, which deploys the site. It only works when the repo is on `main`.

### How scores work

Scores aren't typed in; they come from each cereal's place in a Ranking
(`src/_data/rankings.json`, edited only by the tool). The lowest place gets 0, the highest 10,
and the rest are evenly spaced; cereals judged the same share a place; a lone cereal gets 5.
Overall Moreability is the average of Jensen's and Colleen's. Guest Moreability is the one
hand-entered score and doesn't count toward it. The live site counts published cereals only,
so drafts never move the public numbers. See `docs/adr/0001-scores-come-from-rankings.md`.

### What's on disk

```
src/reviews/apple-jacks/index.md   → /reviews/apple-jacks/
src/reviews/apple-jacks/box.jpg    → the box photo (resized at build time)
```

```markdown
---
cereal: "Apple Jacks"
brand: "Kellogg's"
tasted: 2026-11-10
draft: true                       # until it's ready to publish
optimalConsumptionHour: "10:45am (A Weekend Cereal)"
flavorTags: ["Apple", "Styrofoam", "Cinnamon"]
guestMoreability: 8               # optional
verdict: "a weekend classic."     # optional
---

The review text, in Markdown.
```

The build fails, saying what's missing, if a published review is incomplete or isn't in
every Ranking. Drafts show up in `pnpm start` and the tool, but are never published.

Page-to-page flip animations don't play under `pnpm start` (its live-reload script stops
them). To see them, run `pnpm build && python3 -m http.server 8097 --directory _site`.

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
