# All The Cereal — design handoff

A personal review blog documenting a trip through every cereal in the cereal aisle.
Domain: **all-the-cereal.jgait.io**. Built with **Eleventy**; every other technical
choice is yours.

This document describes the **design**: what each page shows, how it looks, and how it
behaves. It doesn't prescribe how to build it.

---

## 1. Design files

| File | Page |
|---|---|
| `design/Main.dc.html` | Home: a cereal box. Front = latest review; flips to the back = list of all reviews. |
| `design/Review.dc.html` | A single review: the same box, growing downward with the text. |
| `design/Aisle.dc.html` | The Aisle: a grocery shelving unit that fills with a box per review. |
| `design/reference/*.png` | Screenshots of each page at 1440 px and 430 px (phone) wide. `home-back-*` is the flipped side. |

The `.dc.html` files come from a design canvas. They're HTML with every style inline,
so they're the exact source for sizes, colours, fonts, borders and shadows. Some parts
belong to the canvas, not the design:

- `<x-dc>`, `<helmet>`, `support.js`: canvas wrappers.
- `{{name}}`: a value computed by the canvas script at the bottom of each file
  (derived colours, interaction state).
- `<sc-for>` / `<sc-if>`: repeated and conditional parts.
- The script block: canvas logic. Read it for behaviour (timings, rules), not as code to reuse.
- `[BRACKETED]` text: placeholders for real content (§3).

## 2. Look and feel

- **90s cereal box.** Chunky black outlines (2–4 px `#111111`), hard offset shadows
  (no blur), bold display type, a teal background with Memphis-style doodles
  (squiggles, triangles, dots, circles).
- **Palette:** teal background `#2EC4B6`, box red `#D41E25`, navy `#1B2A8C`,
  yellow `#FFD23F`, pink `#FF5FA2`, orange `#FF8A1F`, purple `#8E5CF7`,
  green `#7BD84A`, doodle purple `#3B1F6E`, ink `#111111`.
- **Type:**
  - Luckiest Guy: logos, headlines, scores.
  - Lilita One: buttons and labels.
  - Rubik 400–900: body and small caps.
  - Permanent Marker: handwritten hints.
  - Helvetica/Arial: the nutrition-label panel only.
- **The 3D style is an oblique drawing, not real perspective.** Fronts face the viewer
  square. Tops and left sides show as slanted strips receding up and to the left, all
  at one shared angle.
  - Home/review box: top strip 84 px tall, side strip 48 px wide (skews 29.74° / 60.26°).
  - Aisle boxes: 14 px / 8 px, same angles.
  - Shelving unit: 52 px top, 30 px end cap, and shelf surfaces 52 px deep, so they
    reach the back wall.
  - The checkered floor is slanted at the same angle.
  - Side faces are darker and tops lighter than the face colour. For the main box:
    top = lighten 15%, side = darken 30%, outline = darken 60%.
- **Footer badges** on every page: "Best viewed with a spoon", a green-on-black
  "[HITS] BOWLS SERVED" counter, and "Under construction forever".

## 3. Content each page needs

> **Updated after the design handoff.** The rating list below replaces the design
> files' five example ratings. The canonical set comes from the owner's tasting notes
> (`docs/first_batch.md`). See `GLOSSARY.md` for definitions. Where this section and
> `Review.dc.html` disagree, this section wins.

Each review needs:

- cereal name (variants such as "Frosted Flakes (25% Less Sugar)" are separate cereals)
- brand
- Tasting Date (shown as "Tasted [DATE]")
- photo of the box front (portrait, about 3:4; the owner will shoot one per box)
- Moreability out of 10 from Jensen and from Colleen, plus an optional single
  Guest Moreability for all guests together
- Overall Moreability: the average of Jensen's and Colleen's, computed, never entered
- six ratings, all 0–10 with one decimal, shown in this order in the Ratings Facts panel.
  Since the ranking tool, these scores (and Jensen's and Colleen's Moreability) come from
  each cereal's place in a Ranking, not hand entry. See `docs/adr/0001-scores-come-from-rankings.md`.

  | Rating | Subtitle (0 ↔ 10) |
  |---|---|
  | Crunch Coefficient | Mush ↔ Super crunch |
  | Sogginess Coefficient | Will never soggy ↔ Insta-sog |
  | Milk Flavorance | Just milk ↔ Pure sugar |
  | Mouth Pokeyness | Spherical ↔ Jagged |
  | Savory ↔ Sweet | *(none; the name already says it)* |
  | Crazy Factor | Most basic ↔ Absolutely bananas |

- Optimal Consumption Hour: free text with no scale, shown right-aligned in its own
  panel row with no bar
- Flavor Tags: a list of words
- the review text, any length, plus an optional bold verdict line at the end

Additions to the review page beyond `Review.dc.html`:

- **Bars are tracks with a discrete marker** at the score, not a fill from the left,
  because several scales are two-ended (Savory ↔ Sweet), so more isn't better.
- **Moreability section** at the bottom of the Ratings Facts panel, styled like the
  "% Daily Value" block on a real label: rows for Jensen, Colleen, Guest Reviewers
  (only when present), then a bold Overall Moreability row.
- **INGREDIENTS line** in its own small label box under the panel, listing the Flavor
  Tags in caps: "INGREDIENTS: APPLE, STYROFOAM, CINNAMON."
- The review box is **always red**, whatever the cereal's colour in the aisle.
- Long single-word names shrink the title so it never runs into the box photo.
- A second footnote under the panel: "* Scores are relative to every cereal in the aisle
  and shift as it grows."

Placeholders and what fills them:

| Placeholder | Content |
|---|---|
| `[LATEST CEREAL]` and the front `[#]` | the newest review |
| `[N]` in "NET WT. [N] CEREALS REVIEWED" | number of reviews |
| Box-back list | every review, newest first, numbered |
| `[CEREAL NAME]` `[BRAND]` `[DATE]` `[#]` `[BOX PHOTO]` | that review's details |
| `[HITS]` | a fixed joke value, `000042`, for now (see §7). |

The rating values shown on the review page (6, 8, 0.42, 7, 3.5) are examples only.

## 4. Pages and navigation

The menu on every page: **HOME · REVIEWS · THE AISLE · RANKINGS**.

- **HOME:** box front.
- **REVIEWS:** box back. On the homepage it flips the box rather than reloading.
  It should also be linkable directly, e.g. `/#reviews`.
- **THE AISLE:** the aisle page.
- **RANKINGS:** not designed yet. Leave a placeholder page in the same style.
- The current page's button is marked with a red underline bar (see the Aisle file).
- Review rows on the box back, "Read the review" on the front, and every box on the
  aisle shelf all open that review.
- On a review page, "BACK TO THE AISLE" returns to the aisle.

## 5. Behaviour

All motion must respect reduced-motion settings: swap instantly, no bobbing or nudging.

### Homepage cartoon flip
- HOME shows the front; REVIEWS shows the back. Clicking the side already showing does nothing.
- The flip happens in three steps:
  1. The whole box squashes to a sliver, slightly taller (about 3% wide, 105% tall),
     over 190 ms with an accelerating ease.
  2. The face swaps.
  3. The box springs back over 460 ms with a visible overshoot.
- Direct links to the back open it with no animation.

### Growing box and "It's a long box (more this way)"
- The box on the back of the homepage and on review pages is at least 780 px tall and
  grows with its content. The page simply scrolls, and the slanted side strip stretches
  to match.
- While the bottom of the box is below the screen, a handwritten note appears in the
  teal gap to the right of the box:
  - "It's a long box" on one line, smaller "(more this way)" under it, and a wavy down arrow.
  - Purple, tilted slightly toward the box, gently bobbing.
  - It must never overlap the box at any screen width.
- Tapping the note scrolls down most of a screen. It disappears once the bottom of the
  box is visible.

### The Aisle
- Three shelves. Boxes fill **column by column**, oldest first: the first review goes
  on the top shelf, the second on the middle, the third on the bottom, the fourth back
  on top, and so on. The aisle grows sideways evenly.
- After the last review, three dashed "?" outlines tagged "NEXT UP".
- Each box shows the photo, the cereal name and a yellow price tag with the score.
  - Face colours cycle through red, navy, yellow, teal, orange, purple, pink and green,
    so neighbours never match.
  - Hover lifts and tilts a box slightly.
- The shelving scrolls sideways when it's wider than the screen. Open floor shows
  before and after the unit, like the cross aisles at each end.
  - The left end shows the outside of the end cap.
  - The right end shows the inside face of the end wall.
- While more shelf lies off to the right, a note reads "It's a long aisle (more this
  way)" with a right arrow, bottom-right. Tapping it scrolls right; it disappears at
  the end.

## 6. Responsive and accessibility requirements

- **Phones:** the box and the shelving unit shrink to fit (see the phone references)
  rather than reflowing. On phones the box is centered at its original scale, and the
  "more this way" note fits in the narrow teal gap beside it.
- **iOS Safari:** prevent automatic text inflation. Small labels must render at their
  designed size, or the layouts overlap; this happened during design review.
- **Menus** may wrap to two rows on narrow screens, as on the Aisle page.
- **Accessibility:** real links and buttons, visible focus outlines, alt text for box
  photos, and text contrast at least 4.5:1.

## 7. Open questions for the owner

- Rankings page design. For now it's a placeholder: "Rankings coming soon (still chewing)".
- ~~How to handle the hit counter~~ Decided: the joke `000042` for now. A real counter
  could later be a Cloudflare Pages Function plus a D1 database.
- ~~Hosting and deploy target~~ Decided: Cloudflare Pages via its Git integration, at
  all-the-cereal.jgait.io.
