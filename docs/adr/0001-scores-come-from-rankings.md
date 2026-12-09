# Scores come only from Rankings

Rating scores and Jensen's and Colleen's Moreability are never typed in. They're worked out from each Cereal's place in a Ranking (lowest place 0, highest 10, evenly spaced), and the Rankings file is the only place they're stored. We chose this over hand-entered 0–10 scores because hand scores drift: a 7 on the first night means something different by the fortieth box. Placing every Cereal relative to the others keeps the scale honest. Guest Moreability stays hand-entered because the guests change from Review to Review.

## Consequences

- Published scores change whenever a Cereal is added or re-ranked, without anyone editing the older Reviews. Review pages say so in a footnote.
- The live site scores only published Cereals, so a Draft never moves the public numbers.
- Rankings are edited only through the ranking tool (`pnpm rank`), never by hand.
