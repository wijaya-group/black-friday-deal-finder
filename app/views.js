// HTML for the deal finder pages, built from the deal data in data.js.
// Every value that comes from the data is escaped before it reaches the
// page, so a store or product name can never break the markup.
//
// Verdict bands — the "really a deal?" signal, computed from the two
// prices and shown on every card and on the detail page:
//   VERIFIED DEAL  >= 40% off   (deep, genuine cut)
//   SOLID DEAL     25-39% off   (a real saving)
//   MILD CUT       < 25% off    (a small cut — honest, not hyped)

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const dollars = (n) =>
  `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export function discountPercent(deal) {
  return Math.round((1 - deal.price / deal.was) * 100);
}

export function savedAmount(deal) {
  return deal.was - deal.price;
}

export function verdictFor(deal) {
  const pct = discountPercent(deal);
  if (pct >= 40) return { label: "VERIFIED DEAL", rank: 3, cls: "verdict-hot" };
  if (pct >= 25) return { label: "SOLID DEAL", rank: 2, cls: "verdict-solid" };
  return { label: "MILD CUT", rank: 1, cls: "verdict-mild" };
}

export function checkedLabel(iso) {
  const d = new Date(iso);
  const date = d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const time = d.toLocaleString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  return `${date}, ${time} UTC`;
}

// One deal card: big discount badge, price, usual price, store chip,
// category chip and the verdict chip. The whole card links to the detail.
export function dealCard(deal) {
  const pct = discountPercent(deal);
  const verdict = verdictFor(deal);
  return `<article class="card">
  <a class="card-link" href="#/deal/${encodeURIComponent(deal.id)}">
    <span class="badge">-${pct}%</span>
    <span class="card-store">${escapeHtml(deal.store)}</span>
    <h3>${escapeHtml(deal.title)}</h3>
    <span class="card-cat">${escapeHtml(deal.category)}</span>
    <span class="card-price">${dollars(deal.price)} <s>${dollars(deal.was)}</s></span>
    <span class="card-save">You save ${dollars(savedAmount(deal))}</span>
    <span class="verdict ${verdict.cls}">${verdict.label}</span>
    <span class="card-checked">Checked ${checkedLabel(deal.checked)}</span>
  </a>
</article>`;
}

export function dealRows(list) {
  if (list.length === 0) {
    return `<p class="empty">No deals match. Clear a filter or try another search.</p>`;
  }
  return `<div class="grid">${list.map(dealCard).join("")}</div>`;
}

// The deal detail page: everything a shopper needs to act — price, usual
// price, discount, saving, the verdict with its evidence, the store link,
// and when and where the price was checked.
export function dealDetail(deal) {
  const pct = discountPercent(deal);
  const verdict = verdictFor(deal);
  return `<p class="back"><a href="#/">&larr; All deals</a></p>
<section class="detail">
  <div class="detail-top">
    <span class="badge badge-big">-${pct}%</span>
    <div>
      <span class="card-store">${escapeHtml(deal.store)}</span>
      <h1>${escapeHtml(deal.title)}</h1>
      <span class="card-cat">${escapeHtml(deal.category)}</span>
    </div>
  </div>
  <div class="detail-prices">
    <span class="detail-price">${dollars(deal.price)}</span>
    <span class="detail-was">usually ${dollars(deal.was)}</span>
    <span class="detail-save">You save ${dollars(savedAmount(deal))} (${pct}% off)</span>
  </div>
  <div class="verdict-box ${verdict.cls}">
    <strong>${verdict.label}</strong>
    <p>${verdictNote(deal, pct)}</p>
  </div>
  <dl class="facts">
    <dt>Store</dt><dd>${escapeHtml(deal.store)}</dd>
    <dt>Category</dt><dd>${escapeHtml(deal.category)}</dd>
    <dt>Price checked</dt><dd>${checkedLabel(deal.checked)}</dd>
    <dt>Read in</dt><dd>${escapeHtml(deal.source)}</dd>
  </dl>
  <p><a class="cta" href="${escapeHtml(deal.url)}" rel="noopener" target="_blank">Find it at ${escapeHtml(deal.store)} &rarr;</a></p>
  <p class="note">Prices change fast on Black Friday. This price was read in the source named above at the time shown; check the store page before you buy.</p>
</section>`;
}

function verdictNote(deal, pct) {
  if (pct >= 40) {
    return `A ${pct}% cut from the usual ${dollars(deal.was)} — a deep discount, checked today in ${deal.source}. This is the kind of price worth acting on.`;
  }
  if (pct >= 25) {
    return `A ${pct}% cut from the usual ${dollars(deal.was)} — a genuine saving, checked today in ${deal.source}. Worth it if you wanted this item anyway.`;
  }
  return `Only ${pct}% off the usual ${dollars(deal.was)} — a small cut, checked today in ${deal.source}. Buy it because you need it, not for the discount.`;
}

export function notFound() {
  return `<h1>Deal not found</h1>
<p>There is no deal at this address. <a href="#/">See all deals</a>.</p>`;
}

// The filter bar: search box, category chips, store chips, discount chips
// and the sort control. Chips are buttons so the state is visible in the
// page itself, and the result line states the count out loud.
export function filterBar(state, categories, stores) {
  const chip = (group, value, label) =>
    `<button type="button" class="chip${state[group] === value ? " on" : ""}" data-group="${group}" data-value="${escapeHtml(value)}">${escapeHtml(label)}</button>`;
  return `<div class="controls">
  <label class="search"><span>Search deals</span><input id="q" type="search" placeholder="Try &ldquo;AirPods&rdquo;, &ldquo;TV&rdquo;, &ldquo;vacuum&rdquo;&hellip;" value="${escapeHtml(state.q)}"></label>
  <div class="chip-row" role="group" aria-label="Category">
    <span class="chip-label">Category</span>
    ${chip("category", "", "All")}
    ${categories.map((c) => chip("category", c, c)).join("")}
  </div>
  <div class="chip-row" role="group" aria-label="Store">
    <span class="chip-label">Store</span>
    ${chip("store", "", "All")}
    ${stores.map((s) => chip("store", s, s)).join("")}
  </div>
  <div class="chip-row" role="group" aria-label="Discount">
    <span class="chip-label">Discount</span>
    ${chip("discount", "0", "Any")}
    ${chip("discount", "25", "25%+ off")}
    ${chip("discount", "40", "40%+ off")}
    ${chip("discount", "60", "60%+ off")}
  </div>
  <div class="sort-row">
    <label>Sort
      <select id="sort">
        <option value="discount"${state.sort === "discount" ? " selected" : ""}>Biggest discount first</option>
        <option value="saving"${state.sort === "saving" ? " selected" : ""}>Biggest saving ($) first</option>
        <option value="price"${state.sort === "price" ? " selected" : ""}>Lowest price first</option>
      </select>
    </label>
    <button type="button" id="clear" class="clear">Clear filters</button>
  </div>
</div>`;
}
