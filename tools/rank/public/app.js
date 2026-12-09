// The Tasting Table: add and edit Reviews, place Cereals in the Rankings, publish.
// Vocabulary follows GLOSSARY.md (Ranking, Comparison, Re-rank, …).

import ratingScales from "/lib/ratingScales.js";
import {
  rankingList, getPlaces, setPlaces, placeOf, removeSlug, scoresFromPlaces,
  startSearch, nextProbe, answerSearch, insertAt, questionsLeft,
} from "/lib/ranking-core.js";

const RANKINGS = rankingList(ratingScales);
const app = document.getElementById("app");

let state = { reviews: [], rankings: { ratings: {}, moreability: {} }, status: { available: false, bySlug: {} }, previewUrl: "" };

// What each live status looks like on the home screen.
const STATUS_LABELS = {
  draft: ["draft", "Draft"],
  unpublishing: ["draft", "Draft · comes off the site on Publish"],
  unpublished: ["pending", "Not live yet"],
  changed: ["pending", "Changes not published"],
  live: ["live", "Live"],
};
let view = { name: "home" };
let session = null; // the Comparison session in progress, if any

// ---------- Helpers ----------

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const reviewBySlug = (slug) => state.reviews.find((r) => r.slug === slug);
const nameOf = (slug) => reviewBySlug(slug)?.cereal ?? slug;
const today = () => new Date().toLocaleDateString("en-CA");
const fmt = (score) => (typeof score === "number" ? String(score) : "–");

async function api(method, url, body) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { data, status: res.status });
  return data;
}

async function refresh() {
  state = await api("GET", "/api/state");
}

let toastTimer;
function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

function thumb(slug, cls = "thumb") {
  const review = reviewBySlug(slug);
  const inner = review?.hasPhoto
    ? `<img src="/photo/${esc(slug)}?v=${Date.now()}" alt="The front of the ${esc(review.cereal)} box">`
    : `<span class="none">[BOX PHOTO]</span>`;
  return `<div class="${cls}">${inner}</div>`;
}

function missingRankings(slug) {
  return RANKINGS.filter(({ id }) => placeOf(getPlaces(state.rankings, id), slug) === -1);
}

// Rankings the Rankings file mentions that no longer have a Review folder.
function orphans() {
  const known = new Set(state.reviews.map((r) => r.slug));
  const found = new Set();
  for (const { id } of RANKINGS) for (const place of getPlaces(state.rankings, id)) for (const s of place) if (!known.has(s)) found.add(s);
  return [...found];
}

// Scores across every Cereal, drafts included (the tool's view of the aisle).
function scoresFor(slug) {
  const all = new Set(state.reviews.map((r) => r.slug));
  const out = {};
  for (const { id } of RANKINGS) out[id] = scoresFromPlaces(getPlaces(state.rankings, id), all).get(slug) ?? null;
  const j = out["moreability.jensen"], c = out["moreability.colleen"];
  out.overall = typeof j === "number" && typeof c === "number" ? Math.round(((j + c) / 2) * 10) / 10 : null;
  return out;
}

function go(next) {
  view = next;
  render();
  window.scrollTo(0, 0);
}

// ---------- Home ----------

function renderHome() {
  const lost = orphans();
  const rows = [...state.reviews].reverse().map((r) => {
    const missing = missingRankings(r.slug);
    const status = missing.length
      ? `<div class="status todo">Needs ranking in: ${missing.map((m) => esc(m.name)).join(", ")}</div>`
      : `<div class="status done">Ranked everywhere ✓</div>`;
    const picking = view.rerank === r.slug;
    return `<li class="cereal-row">
      ${thumb(r.slug)}
      <div class="info">
        <div class="name">${esc(r.cereal)}${statusBadge(r)}</div>
        <div class="meta">${esc(r.brand)} · Tasted ${esc(r.tasted)}</div>
        ${status}
        ${picking ? renderRerankPicker(r.slug) : ""}
      </div>
      <div class="actions">
        ${missing.length ? `<button class="btn yellow small" data-action="rank" data-slug="${esc(r.slug)}">Rank</button>` : ""}
        <button class="btn small" data-action="pick-rerank" data-slug="${esc(r.slug)}" aria-expanded="${picking}">Re-rank</button>
        <button class="btn small" data-action="edit" data-slug="${esc(r.slug)}">Edit</button>
        <a class="btn small" href="${esc(state.previewUrl)}/reviews/${esc(r.slug)}/" target="_blank" rel="noopener">View</a>
      </div>
    </li>`;
  }).join("");

  app.innerHTML = `
    <div class="toolbar">
      <div class="left"><button class="btn yellow" data-action="new">+ New cereal</button></div>
      <div class="right">
        <a class="btn" href="${esc(state.previewUrl)}/" target="_blank" rel="noopener">Preview site</a>
        <button class="btn navy" data-action="publish">Publish</button>
      </div>
    </div>
    ${state.status.rankingsChanged ? `<div class="banner"><span>Ranking changes aren't published yet, so scores on the live site are behind.</span><button class="btn small" data-action="publish">Publish</button></div>` : ""}
    ${state.status.available ? "" : `<div class="banner"><span>Can't tell what's live: this repo has no origin/main to compare against.</span></div>`}
    ${lost.length ? `<div class="banner"><span>The Rankings still list ${lost.map(esc).join(", ")}, which no longer ${lost.length === 1 ? "has" : "have"} a review folder.</span><button class="btn small" data-action="cleanup">Clean up</button></div>` : ""}
    <section class="panel">
      <h2>The aisle so far</h2>
      ${rows ? `<ul class="cereals">${rows}</ul>` : `<p class="empty">No cereals yet. Add the first one!</p>`}
    </section>`;
}

function statusBadge(review) {
  const status = state.status.bySlug[review.slug];
  if (!status) return review.draft ? `<span class="badge draft">Draft</span>` : "";
  const [cls, label] = STATUS_LABELS[status];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function renderRerankPicker(slug) {
  const boxes = RANKINGS.map((r) => `<label><input type="checkbox" name="rerank" value="${esc(r.id)}" checked> ${esc(r.name)}</label>`).join("");
  return `<form class="rerank-pick" data-form="rerank" data-slug="${esc(slug)}">
    <fieldset><legend>Re-rank ${esc(nameOf(slug))} in:</legend>${boxes}</fieldset>
    <button class="btn yellow small" type="submit">Start re-ranking</button>
    <button class="btn small" type="button" data-action="cancel-rerank">Cancel</button>
  </form>`;
}

// ---------- New cereal / Edit ----------

function renderForm() {
  const editing = view.slug ? reviewBySlug(view.slug) : null;
  const r = view.draftValues ?? editing ?? { tasted: today(), flavorTags: [] };
  view.tags = view.tags ?? [...(r.flavorTags ?? [])];
  const photoSrc = view.photo ?? (editing?.hasPhoto ? `/photo/${esc(editing.slug)}?v=${Date.now()}` : "");

  app.innerHTML = `
    <form class="panel form" data-form="review" novalidate>
      <h2>${editing ? `Edit ${esc(editing.cereal)}` : "New cereal"}</h2>
      ${view.error ? `<div class="error">${esc(view.error)}</div>` : ""}
      <div class="row">
        <label class="field"><span>Cereal name</span><input class="input" name="cereal" required value="${esc(r.cereal)}" ${editing ? "" : "autofocus"} autocomplete="off"></label>
        <label class="field"><span>Brand</span><input class="input" name="brand" required value="${esc(r.brand)}" autocomplete="off"></label>
      </div>
      ${editing ? `<div class="field"><span>Web address <small>(fixed when the cereal was added)</small></span><input class="input" readonly value="/reviews/${esc(editing.slug)}/"></div>` : ""}
      <div class="row">
        <label class="field"><span>Tasting Date</span><input class="input" type="date" name="tasted" required value="${esc(r.tasted)}"></label>
        <label class="field"><span>Optimal Consumption Hour <small>anything goes</small></span><input class="input" name="optimalConsumptionHour" value="${esc(r.optimalConsumptionHour)}" autocomplete="off"></label>
      </div>
      <div class="field">
        <span>Flavor Tags <small>type one and press Enter</small></span>
        <div class="tags" data-tags>
          ${view.tags.map((t, i) => `<span class="tag">${esc(t)}<button type="button" data-action="remove-tag" data-index="${i}" aria-label="Remove ${esc(t)}">×</button></span>`).join("")}
          <input data-tag-input placeholder="${view.tags.length ? "" : "Apple, Styrofoam, …"}" aria-label="Add a Flavor Tag">
        </div>
      </div>
      <div class="row">
        <label class="field"><span>Guest Moreability <small>optional, 0–10, all guests together</small></span><input class="input" type="number" name="guestMoreability" min="0" max="10" step="0.1" value="${esc(r.guestMoreability)}"></label>
        <label class="field"><span>Verdict <small>optional, shown as "The verdict: …"</small></span><input class="input" name="verdict" value="${esc(r.verdict)}" autocomplete="off"></label>
      </div>
      <div class="field">
        <span>Box photo <small>portrait, roughly 3:4</small></span>
        <label class="dropzone" data-dropzone>
          <div class="thumb">${photoSrc ? `<img src="${photoSrc}" alt="">` : `<span class="none">[BOX PHOTO]</span>`}</div>
          <p>Drop a photo here, or click to choose one.</p>
          <input type="file" accept="image/jpeg,image/png,image/webp" data-photo-input hidden>
        </label>
      </div>
      <label class="field"><span>The review <small>Markdown; fine to leave for later</small></span><textarea class="textarea" name="body">${esc(r.body)}</textarea></label>
      ${editing ? `<label class="switch"><input type="checkbox" name="ready" ${editing.draft ? "" : "checked"}> Ready to publish</label>` : `<p class="field"><small>New cereals start as drafts. Switch on "Ready to publish" from Edit once the write-up is done.</small></p>`}
      <div class="form-actions">
        <button class="btn" type="button" data-action="home">Cancel</button>
        <button class="btn yellow" type="submit">${editing ? "Save" : "Save & start ranking"}</button>
      </div>
    </form>`;
}

function formValues(form) {
  const data = Object.fromEntries(new FormData(form));
  const pending = form.querySelector("[data-tag-input]").value.trim();
  const tags = pending ? [...view.tags, pending] : view.tags;
  return {
    cereal: data.cereal, brand: data.brand, tasted: data.tasted,
    optimalConsumptionHour: data.optimalConsumptionHour, guestMoreability: data.guestMoreability,
    verdict: data.verdict, body: data.body, flavorTags: tags, draft: !data.ready,
  };
}

async function saveReview(form) {
  const values = formValues(form);
  const editing = view.slug;
  const body = { ...values, ...(view.photo ? { photo: view.photo } : {}) };
  try {
    if (editing) {
      await api("PUT", `/api/reviews/${editing}`, body);
      await refresh();
      toast(`Saved ${values.cereal}.`);
      go({ name: "home" });
    } else {
      const { slug } = await api("POST", "/api/reviews", body);
      await refresh();
      startSession(slug, missingRankings(slug).map((r) => r.id), "rank");
    }
  } catch (err) {
    if (err.status === 409 && err.data?.slug) {
      if (confirm(`${err.message}\n\nOpen the existing ${nameOf(err.data.slug)} review instead?`)) go({ name: "form", slug: err.data.slug });
      return;
    }
    view.error = err.message;
    view.draftValues = values;
    view.tags = values.flavorTags;
    render();
  }
}

function readPhoto(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return toast("The box photo must be a JPEG, PNG or WebP.");
  const reader = new FileReader();
  reader.onload = () => {
    view.photo = reader.result;
    const img = app.querySelector("[data-dropzone] .thumb");
    if (img) img.innerHTML = `<img src="${view.photo}" alt="">`;
  };
  reader.readAsDataURL(file);
}

// ---------- Comparisons ----------
//
// A session places one Cereal in a queue of Rankings, one after another.
// Each finished Ranking is saved straight away. Undo can step back into a
// finished Ranking, which puts that Ranking back as it was before the session.

function startSession(slug, queue, mode) {
  if (!queue.length) { toast(`${nameOf(slug)} is already ranked everywhere.`); return go({ name: "home" }); }
  session = { slug, queue, mode, index: -1, history: [], originals: {}, saved: new Set() };
  for (const id of queue) session.originals[id] = getPlaces(state.rankings, id);
  beginRanking(0);
}

function beginRanking(index) {
  session.index = index;
  session.busy = false;
  if (index >= session.queue.length) { const slug = session.slug; session = null; return go({ name: "summary", slug }); }
  const id = session.queue[index];
  session.places = removeSlug(session.originals[id], session.slug);
  session.search = startSearch(session.places);
  // Nothing to compare against: the Cereal simply is the Ranking.
  if (nextProbe(session.search) === -1) return finishRanking(insertAt(session.places, 0, session.slug));
  go({ name: "compare" });
}

async function finishRanking(places) {
  const id = session.queue[session.index];
  session.busy = true; // ignore key presses until the next Ranking starts
  state.rankings = setPlaces(state.rankings, id, places);
  session.saved.add(id);
  try {
    await api("PUT", "/api/rankings", { id, places });
  } catch (err) {
    toast(`Couldn't save ${id}: ${err.message}`);
  }
  beginRanking(session.index + 1);
}

function answer(choice) {
  if (!session || session.busy || view.name !== "compare") return;
  session.history.push({ index: session.index, places: session.places, search: session.search });
  const result = answerSearch(session.places, session.search, choice, session.slug);
  if (result.search) {
    session.search = result.search;
    render();
  } else {
    finishRanking(result.places);
  }
}

async function undo() {
  if (!session || session.busy) return;
  const snap = session.history.pop();
  if (!snap) return toast("Nothing to undo yet.");
  // Put back any Ranking finished since that answer.
  for (const id of session.queue.slice(snap.index)) {
    if (!session.saved.has(id)) continue;
    session.saved.delete(id);
    state.rankings = setPlaces(state.rankings, id, session.originals[id]);
    await api("PUT", "/api/rankings", { id, places: session.originals[id] }).catch((err) => toast(err.message));
  }
  Object.assign(session, { index: snap.index, places: snap.places, search: snap.search });
  go({ name: "compare" });
}

function quitSession() {
  const done = session ? session.saved.size : 0;
  session = null;
  refresh().then(() => {
    if (done) toast(`Saved ${done} finished ${done === 1 ? "Ranking" : "Rankings"}.`);
    go({ name: "home" });
  });
}

function renderCompare() {
  const ranking = RANKINGS.find((r) => r.id === session.queue[session.index]);
  const mid = nextProbe(session.search);
  const place = session.places[mid];
  const against = place[0];
  const left = questionsLeft(session.search);
  const isRating = ranking.kind === "rating";
  const moreLabel = isRating ? ranking.scale.more : "Higher";
  const lessLabel = isRating ? ranking.scale.less : "Lower";
  const verb = session.mode === "rank" ? "Ranking" : "Re-ranking";

  app.innerHTML = `
    <div class="compare-head">
      <div class="progress">${verb} ${esc(nameOf(session.slug))} · ${session.index + 1} of ${session.queue.length} · about ${left} question${left === 1 ? "" : "s"} left</div>
      ${isRating
        ? `<h2>${esc(ranking.name)}</h2><div class="ends">${esc(ranking.scale.low)} ↔ ${esc(ranking.scale.high)}</div>`
        : `<div class="who">${esc(ranking.reviewer.toUpperCase())}</div><h2>Moreability</h2>`}
    </div>
    <p class="question">${isRating
      ? `Compared to <strong>${esc(nameOf(against))}</strong>, <strong>${esc(nameOf(session.slug))}</strong> is…`
      : `Higher or lower Moreability than <strong>${esc(nameOf(against))}</strong>?`}</p>
    <div class="compare">
      <div class="contender">
        <div class="tagline">PLACING</div>
        ${thumb(session.slug)}
        <div class="name">${esc(nameOf(session.slug))}</div>
      </div>
      <div class="answers">
        <button class="btn pink" data-answer="more"><span>${esc(moreLabel)}</span><span class="key">↑</span></button>
        <button class="btn" data-answer="same"><span>Same</span><span class="key">Enter</span></button>
        <button class="btn yellow" data-answer="less"><span>${esc(lessLabel)}</span><span class="key">↓</span></button>
      </div>
      <div class="contender">
        <div class="tagline">VS</div>
        ${thumb(against)}
        <div class="name">${esc(nameOf(against))}</div>
        ${place.length > 1 ? `<div class="also">(tied with ${place.slice(1).map((s) => esc(nameOf(s))).join(", ")})</div>` : ""}
      </div>
    </div>
    <div class="compare-foot">
      <button class="btn small" data-action="undo" ${session.history.length ? "" : "disabled"}>Undo <span class="key">⌫</span></button>
      <button class="btn small" data-action="quit">Back to the table <span class="key">Esc</span></button>
      <span class="hint">Finished Rankings save as you go.</span>
    </div>`;
}

// ---------- Summary ----------

function renderSummary() {
  const slug = view.slug;
  const scores = scoresFor(slug);
  const rows = RANKINGS.map((r) => {
    const places = getPlaces(state.rankings, r.id);
    const at = placeOf(places, slug);
    const where = at === -1 ? "not ranked" : `place ${at + 1} of ${places.length}${places[at].length > 1 ? ` (tied with ${places[at].filter((s) => s !== slug).map(nameOf).map(esc).join(", ")})` : ""}`;
    return `<tr><td>${esc(r.name)}</td><td>${where}</td><td class="num">${fmt(scores[r.id])}</td></tr>`;
  }).join("");
  app.innerHTML = `
    <section class="panel">
      <h2>${esc(nameOf(slug))} is on the shelf</h2>
      <p>Scores across every cereal at the table, drafts included. The live site counts published cereals only.</p>
      <table class="results">
        <thead><tr><th>Ranking</th><th>Where it landed</th><th>Score</th></tr></thead>
        <tbody>${rows}<tr class="total"><td>Overall Moreability</td><td></td><td class="num">${fmt(scores.overall)}</td></tr></tbody>
      </table>
      <div class="form-actions" style="margin-top: 18px">
        <a class="btn" href="${esc(state.previewUrl)}/reviews/${esc(slug)}/" target="_blank" rel="noopener">View the review</a>
        <button class="btn yellow" data-action="home" autofocus>Back to the table</button>
      </div>
    </section>`;
}

// ---------- Publish ----------

async function openPublish() {
  go({ name: "publish", loading: true });
  try {
    view = { name: "publish", plan: await api("GET", "/api/publish") };
  } catch (err) {
    view = { name: "publish", error: err.message };
  }
  render();
}

function renderPublish() {
  const { plan, error, result, loading, busy } = view;
  let body;
  if (loading) body = `<p>Checking what's changed…</p>`;
  else if (result) body = `<p><strong>Published:</strong> <span class="commit-msg">${esc(result.message)}</span></p><pre class="output">${esc(result.output || "Pushed to main.")}</pre><p>Cloudflare Pages will deploy it in a minute or two.</p>`;
  else if (!plan) body = "";
  else if (!plan.files.length) body = `<p>Nothing to publish. Every review and Ranking is already committed.</p>`;
  else body = `
    ${plan.branch !== "main" ? `<div class="error">The repo is on "${esc(plan.branch)}". Publishing pushes main, so switch to main first.</div>` : ""}
    <p>This commits these files and pushes them to <strong>main</strong>, which deploys the live site:</p>
    <ul class="filelist">${plan.files.map((f) => `<li>${esc(f.status.padEnd(2, " "))} ${esc(f.path)}</li>`).join("")}</ul>
    <p>Commit message: <span class="commit-msg">${esc(plan.message)}</span></p>
    <div class="form-actions"><button class="btn navy" data-action="do-publish" ${plan.branch !== "main" || busy ? "disabled" : ""}>${busy ? "Publishing…" : "Commit & push"}</button></div>`;
  app.innerHTML = `
    <section class="panel">
      <h2>Publish</h2>
      ${error ? `<div class="error">${esc(error)}</div>` : ""}
      ${body}
      <div class="form-actions" style="margin-top: 14px"><button class="btn" data-action="home">Back to the table</button></div>
    </section>`;
}

async function doPublish() {
  view.busy = true;
  render();
  try {
    view = { name: "publish", result: await api("POST", "/api/publish") };
  } catch (err) {
    view = { name: "publish", plan: view.plan, error: err.message };
  }
  render();
}

// ---------- Wiring ----------

function render() {
  if (view.name === "home") renderHome();
  else if (view.name === "form") renderForm();
  else if (view.name === "compare" && session) renderCompare();
  else if (view.name === "summary") renderSummary();
  else if (view.name === "publish") renderPublish();
  else renderHome();
  app.querySelector("[autofocus]")?.focus();
}

app.addEventListener("click", async (e) => {
  const answerBtn = e.target.closest("[data-answer]");
  if (answerBtn) return answer(answerBtn.dataset.answer);
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const { action, slug } = el.dataset;
  if (action === "home") { session = null; await refresh(); go({ name: "home" }); }
  else if (action === "new") go({ name: "form" });
  else if (action === "edit") go({ name: "form", slug });
  else if (action === "rank") startSession(slug, missingRankings(slug).map((r) => r.id), "rank");
  else if (action === "pick-rerank") go({ name: "home", rerank: view.rerank === slug ? null : slug });
  else if (action === "cancel-rerank") go({ name: "home" });
  else if (action === "undo") undo();
  else if (action === "quit") quitSession();
  else if (action === "publish") openPublish();
  else if (action === "do-publish") doPublish();
  else if (action === "cleanup") { await api("POST", "/api/rankings/cleanup"); await refresh(); toast("Rankings tidied."); render(); }
  else if (action === "remove-tag") { view.tags.splice(Number(el.dataset.index), 1); keepFormAndRender(); }
});

// Re-render the form without losing what's been typed.
function keepFormAndRender() {
  const form = app.querySelector("[data-form=review]");
  if (form) { view.draftValues = { ...(view.slug ? reviewBySlug(view.slug) : {}), ...formValues(form), flavorTags: view.tags }; }
  render();
  app.querySelector("[data-tag-input]")?.focus();
}

app.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.dataset.form === "review") saveReview(form);
  if (form.dataset.form === "rerank") {
    const queue = [...form.querySelectorAll("input[name=rerank]:checked")].map((i) => i.value);
    if (!queue.length) return toast("Tick at least one Ranking.");
    startSession(form.dataset.slug, queue, "rerank");
  }
});

app.addEventListener("keydown", (e) => {
  const input = e.target.closest("[data-tag-input]");
  if (!input) return;
  if (e.key === "Enter" || e.key === ",") {
    e.preventDefault();
    const value = input.value.trim().replace(/,$/, "");
    if (value && !view.tags.includes(value)) view.tags.push(value);
    input.value = "";
    keepFormAndRender();
  } else if (e.key === "Backspace" && !input.value && view.tags.length) {
    view.tags.pop();
    keepFormAndRender();
  }
});

app.addEventListener("change", (e) => {
  if (e.target.matches("[data-photo-input]")) readPhoto(e.target.files[0]);
});
app.addEventListener("dragover", (e) => {
  const zone = e.target.closest("[data-dropzone]");
  if (zone) { e.preventDefault(); zone.classList.add("over"); }
});
app.addEventListener("dragleave", (e) => e.target.closest("[data-dropzone]")?.classList.remove("over"));
app.addEventListener("drop", (e) => {
  const zone = e.target.closest("[data-dropzone]");
  if (!zone) return;
  e.preventDefault();
  zone.classList.remove("over");
  readPhoto(e.dataTransfer.files[0]);
});

// The keyboard drives Comparisons: ↑ more, ↓ less, Enter same, Backspace undo, Esc quit.
document.addEventListener("keydown", (e) => {
  if (view.name !== "compare" || !session || e.metaKey || e.ctrlKey || e.altKey) return;
  const keys = { ArrowUp: "more", ArrowDown: "less", Enter: "same" };
  if (keys[e.key]) {
    e.preventDefault();
    if (e.repeat) return;
    const btn = app.querySelector(`[data-answer=${keys[e.key]}]`);
    btn?.classList.add("pressed");
    setTimeout(() => answer(keys[e.key]), 90);
  } else if (e.key === "Backspace") {
    e.preventDefault();
    undo();
  } else if (e.key === "Escape") {
    e.preventDefault();
    quitSession();
  }
});

refresh().then(render).catch((err) => {
  app.innerHTML = `<div class="panel"><div class="error">Couldn't load the table: ${esc(err.message)}</div></div>`;
});
