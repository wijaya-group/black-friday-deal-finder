// Black Friday Deal Finder: the whole finder runs in this file. The deals
// live in data.js, so the page needs no network to show them; each deal
// links out to its store. Routes are hash routes, so a screenshot script
// can open any view straight from the address bar:
//
//   #/                          the full board (34 deals)
//   #/?discount=40              the board filtered to 40%+ off
//   #/?category=Audio&store=Target
//   #/deal/<id>                 one deal, with its verdict and evidence
//
// window.__shotReady is false while a page renders and true once it is on
// screen, so a screenshot script knows when to capture.

import { CHECKED_AT, deals } from "./data.js";
import { dealDetail, dealRows, discountPercent, filterBar, notFound, savedAmount } from "./views.js";

const app = document.getElementById("app");
const countLine = document.getElementById("count-line");

const CATEGORIES = [...new Set(deals.map((d) => d.category))].sort();
const STORES = [...new Set(deals.map((d) => d.store))].sort();

const state = { q: "", category: "", store: "", discount: "0", sort: "discount" };

function applyFilters() {
  const q = state.q.trim().toLowerCase();
  let shown = deals.filter((d) => {
    if (q !== "" && `${d.title} ${d.store} ${d.category}`.toLowerCase().indexOf(q) === -1) return false;
    if (state.category !== "" && d.category !== state.category) return false;
    if (state.store !== "" && d.store !== state.store) return false;
    if (discountPercent(d) < Number(state.discount)) return false;
    return true;
  });
  if (state.sort === "discount") {
    shown = [...shown].sort((a, b) => discountPercent(b) - discountPercent(a) || a.price - b.price);
  } else if (state.sort === "saving") {
    shown = [...shown].sort((a, b) => savedAmount(b) - savedAmount(a));
  } else {
    shown = [...shown].sort((a, b) => a.price - b.price);
  }
  return shown;
}

function describeFilters() {
  const parts = [];
  if (state.category) parts.push(state.category);
  if (state.store) parts.push(state.store);
  if (state.discount !== "0") parts.push(`${state.discount}%+ off`);
  if (state.q.trim()) parts.push(`“${state.q.trim()}”`);
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}

function renderBoard() {
  const shown = applyFilters();
  const topSaving = shown.length ? Math.max(...shown.map(savedAmount)) : 0;
  countLine.textContent = `${shown.length} deal${shown.length === 1 ? "" : "s"}${describeFilters()} · biggest saving $${topSaving.toLocaleString("en-US")} · prices checked ${new Date(CHECKED_AT).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" })} UTC`;
  app.innerHTML = filterBar(state, CATEGORIES, STORES) + dealRows(shown);
  wireBoard();
}

function wireBoard() {
  const search = document.getElementById("q");
  search.addEventListener("input", () => {
    state.q = search.value;
    const shown = applyFilters();
    const grid = app.querySelector(".grid, .empty");
    const fresh = dealRows(shown);
    const holder = document.createElement("div");
    holder.innerHTML = fresh;
    grid.replaceWith(holder.firstElementChild);
    countLine.textContent = `${shown.length} deal${shown.length === 1 ? "" : "s"}${describeFilters()} · prices checked ${new Date(CHECKED_AT).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" })} UTC`;
  });
  app.querySelectorAll(".chip").forEach((button) => {
    button.addEventListener("click", () => {
      state[button.dataset.group] = button.dataset.value;
      renderBoard();
    });
  });
  document.getElementById("sort").addEventListener("change", (event) => {
    state.sort = event.target.value;
    renderBoard();
  });
  document.getElementById("clear").addEventListener("click", () => {
    state.q = "";
    state.category = "";
    state.store = "";
    state.discount = "0";
    state.sort = "discount";
    renderBoard();
  });
}

// Read an opening filter straight from the hash, so a link can open the
// board already filtered (used by the 40%+ screenshot). A bare "#/" resets
// the filters: same-document navigation keeps the page's state, so without
// this a filtered board would survive a trip to a detail page and back.
function readHashFilters() {
  const queryIndex = location.hash.indexOf("?");
  if (queryIndex === -1) {
    state.q = "";
    state.category = "";
    state.store = "";
    state.discount = "0";
    return;
  }
  const params = new URLSearchParams(location.hash.slice(queryIndex + 1));
  const category = params.get("category");
  const store = params.get("store");
  const discount = params.get("discount");
  const q = params.get("q");
  if (category && CATEGORIES.includes(category)) state.category = category;
  if (store && STORES.includes(store)) state.store = store;
  if (discount && ["0", "25", "40", "60"].includes(discount)) state.discount = discount;
  if (q) state.q = q;
}

function render() {
  window.__shotReady = false;
  const match = location.hash.match(/^#\/deal\/([^/?]+)/);
  if (match) {
    const found = deals.find((d) => d.id === decodeURIComponent(match[1]));
    document.title = `${found ? found.title : "Deal not found"} | Black Friday Deal Finder`;
    countLine.textContent = found ? `${found.store} · ${found.category} · checked today` : "";
    app.innerHTML = found ? dealDetail(found) : notFound();
  } else {
    document.title = "Black Friday Deal Finder — 34 checked deals";
    readHashFilters();
    renderBoard();
  }
  window.scrollTo(0, 0);
  window.__shotReady = true;
}

window.addEventListener("hashchange", render);
render();
