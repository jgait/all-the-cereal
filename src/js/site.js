// All The Cereal: the homepage flip and the "more this way" notes.
// Everything here is an enhancement; the pages work as plain links without it.

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Homepage cartoon flip ----------
// HOME shows the front of the box, REVIEWS (/#reviews) the back.

function setupFlip(box) {
  const faces = {
    front: box.querySelector('[data-side="front"]'),
    back: box.querySelector('[data-side="back"]'),
  };
  const pills = {
    front: box.querySelector('[data-flip="front"]'),
    back: box.querySelector('[data-flip="back"]'),
  };
  let side = "front";
  let busy = false;

  function show(next) {
    side = next;
    faces.front.hidden = next !== "front";
    faces.back.hidden = next !== "back";
    for (const [name, pill] of Object.entries(pills)) {
      if (name === next) pill.setAttribute("aria-current", "page");
      else pill.removeAttribute("aria-current");
    }
    updateBoxHint();
  }

  function flipTo(next) {
    if (busy || next === side) return;
    if (reduceMotion()) return show(next);
    busy = true;
    box.classList.add("is-squash");
    setTimeout(() => {
      show(next);
      box.classList.remove("is-squash");
      box.classList.add("is-spring");
      setTimeout(() => {
        box.classList.remove("is-spring");
        busy = false;
      }, 460);
    }, 190);
  }

  const sideFromUrl = () => (location.hash === "#reviews" ? "back" : "front");

  for (const [name, pill] of Object.entries(pills)) {
    pill.addEventListener("click", (e) => {
      e.preventDefault();
      if (name === side) return;
      history.pushState(null, "", name === "back" ? "#reviews" : location.pathname);
      flipTo(name);
    });
  }
  window.addEventListener("popstate", () => flipTo(sideFromUrl()));
  window.addEventListener("hashchange", () => flipTo(sideFromUrl()));

  // Direct links to the back open it with no animation.
  show(sideFromUrl());
}

// ---------- "It's a long box (more this way)" ----------

let boxHint = null;
let hintBox = null;

function updateBoxHint() {
  if (!boxHint || !hintBox) return;
  boxHint.hidden = hintBox.getBoundingClientRect().bottom <= window.innerHeight + 24;
}

function setupBoxHint(box, hint) {
  boxHint = hint;
  hintBox = box;
  hint.addEventListener("click", () => {
    window.scrollBy({ top: Math.round(window.innerHeight * 0.8), behavior: reduceMotion() ? "auto" : "smooth" });
  });
  document.addEventListener("scroll", updateBoxHint, { passive: true });
  window.addEventListener("resize", updateBoxHint);
  window.addEventListener("load", updateBoxHint);
  if (document.fonts) document.fonts.ready.then(updateBoxHint);
  updateBoxHint();
}

// ---------- "It's a long aisle (more this way)" ----------

function setupAisleHint(scroller, hint) {
  const update = () => {
    hint.hidden = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 30;
  };
  hint.addEventListener("click", () => {
    scroller.scrollBy({ left: Math.round(scroller.clientWidth * 0.8), behavior: reduceMotion() ? "auto" : "smooth" });
  });
  scroller.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  window.addEventListener("load", update);
  if (document.fonts) document.fonts.ready.then(update);
  update();
}

// ---------- Flipping between pages ----------
// The CSS view transition flips the box on every navigation; keep it only when
// crossing between the front (home) and the back (everything else with a box).

function boxSide(url) {
  const { pathname, hash } = new URL(url, location.href);
  if (pathname.startsWith("/aisle")) return null; // no box on the aisle
  return pathname === "/" && hash !== "#reviews" ? "front" : "back";
}

window.addEventListener("pageswap", (e) => {
  if (!e.viewTransition) return;
  const to = e.activation?.entry?.url;
  const from = boxSide(location.href);
  if (!to || !from || !boxSide(to) || from === boxSide(to)) e.viewTransition.skipTransition();
});

const box = document.querySelector("[data-box]");
const flipBox = document.querySelector("[data-flipbox]");
const morehint = document.querySelector("[data-morehint]");
const aisle = document.querySelector("[data-aisle]");
const aislehint = document.querySelector("[data-aislehint]");

if (box && morehint) setupBoxHint(box, morehint);
if (flipBox) setupFlip(flipBox);
if (aisle && aislehint) setupAisleHint(aisle, aislehint);
