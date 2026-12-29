/* Finding your way around
   ------------------------------------------------------------
   Twelve tabs in a row asked him to remember where everything was. Now
   there are six places, each named after what he is trying to do, and
   the panels that belong together sit side by side inside them. A
   sidebar on a computer, a bar under the thumb on a phone, and one
   search that jumps to anything.

   It only ever shows and hides. Every panel keeps its markup, its ids
   and its own script, so nothing here can break what draws inside them.
   ------------------------------------------------------------ */

/* Every sheet: what the page calls itself, one line on what it is for,
   and the one thing he most often comes to do there. */
const SHEETS = [
  { id: "today", name: "Today", title: "Today", sub: "" },
  { id: "clients", name: "Clients", title: "Clients", sub: "Everybody you work for. Edit fills their page, Portal is what they see.",
    parts: ["clients-add", "clients"], act: { label: "Add a client", run: () => openFold("add-client-toggle", "new-name") } },
  { id: "notes", name: "Feedback", title: "Feedback", sub: "What clients want changed, and at which second. Tick it when it is done." },
  { id: "files", name: "Send files", title: "Send files", sub: "Make a link, drop files in it, send it to anyone.",
    act: { label: "New link", run: () => document.getElementById("transfer-new").click() } },
  { id: "boxes", name: "Idea boxes", title: "Idea boxes", sub: "A page where anyone can send you an idea, no account needed." },
  { id: "sales", name: "Pipeline", title: "Sales", sub: "Everybody you want to work with, and whose turn it is.",
    act: { label: "Add someone", run: () => window.Sales && Sales.add() } },
  { id: "proposals", name: "Proposals & ideas", title: "Proposals & ideas", sub: "The pages you send to win a job." },
  { id: "people", name: "Contacts", title: "Contacts", sub: "Everybody who booked a call, left a number or signed in to an event." },
  { id: "partners", name: "Partners", title: "Partners", sub: "People who bring you clients, and what they have earned." },
  { id: "calendar", name: "Month", title: "Calendar", sub: "Shoots, calls and posts, month by month." },
  { id: "agenda", name: "Calls", title: "Calls", sub: "Who you speak to, and the times people can pick.",
    act: { label: "Copy booking link", run: (btn) => copyBookingLink(btn) } },
  { id: "day", name: "Shoot day", title: "Shoot day", sub: "Everything for one shoot on one screen: where, when, who, the shots." },
  { id: "paper", name: "Paperwork", title: "Paperwork", sub: "Permission to film a place or a person, and NDAs. Signed on a phone.",
    act: { label: "New form", run: () => Papers.add() } },
  { id: "gear", name: "Gear", title: "Gear", sub: "Tick it off before you leave." },
  { id: "money", name: "Money", title: "Money", sub: "What came in and what is still open." },
  { id: "links", name: "All links", title: "All links", sub: "Every address you have, ready to copy." },
  { id: "key", name: "Key & usage", title: "Key & usage", sub: "The key that opens this page, and how full the free plan is." }
];

/* The six places. The first sheet of each is where it opens. */
const PLACES = [
  { id: "today", name: "Today", sheets: ["today"] },
  { id: "clients", name: "Clients", sheets: ["clients", "notes", "files", "boxes"] },
  { id: "sales", name: "Sales", sheets: ["sales", "proposals", "people", "partners"] },
  { id: "calendar", name: "Calendar", sheets: ["calendar", "agenda", "day", "paper", "gear"] },
  { id: "money", name: "Money", sheets: ["money"] },
  { id: "settings", name: "Settings", sheets: ["links", "key"] }
];
// on a phone four of them fit under the thumb; the rest is behind More
const THUMB = ["today", "clients", "sales", "calendar"];

const partsOf = (sheet) => sheet.parts || [sheet.id];
const sheetById = (id) => SHEETS.find((s) => s.id === id);
const placeOf = (id) => PLACES.find((p) => p.sheets.includes(id)) || PLACES[0];
let sheetNow = "";

// line marks, drawn on a 24 grid with the same stroke everywhere
const MENU_ICONS = {
  clients: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.2.1 3.9 1.5 4.7 4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  agenda: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  files: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  money: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.6a4 4 0 1 0 0 6.8M7.5 11h6M7.5 13.2h6"/>',
  proposals: '<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M13.5 3.5V8H18M8.5 12.5h7M8.5 16h5"/>',
  people: '<path d="M6.5 3.5h3l1.5 4-2 1.3a10 10 0 0 0 5.2 5.2l1.3-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
  partners: '<circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.8 10.9l6.4-3.2M8.8 13.1l6.4 3.2"/>',
  boxes: '<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-.6c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z"/>',
  links: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  today: '<path d="M4 11.2L12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5v-6h5v6"/>',
  sales: '<path d="M4 5h16l-6 7.5V19l-4 1.8v-8.3z"/>',
  day: '<rect x="3.5" y="9.5" width="17" height="11" rx="2"/><path d="M3.8 9.3L19.5 5M7.5 8.3l2-3M12.3 7l2-3"/>',
  paper: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M9 9h5M9 12h6"/><path d="M8.8 17c1.2-2 2-2 2.2-.6.2 1 1 .8 1.6 0 .5-.6 1.300-.4 2.600.2"/>',
  notes: '<path d="M4 5.5h16v11h-9l-4 3.5v-3.5H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  gear: '<rect x="3.5" y="7.5" width="17" height="12.5" rx="2.5"/><path d="M8.5 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v2M3.5 13h17M12 11.5v3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  settings: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L19 4M16 7l2.5 2.5M14 9l2 2"/>'
};
const menuIcon = (id) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (MENU_ICONS[id] || MENU_ICONS.links) + "</svg>";

function hasKey() {
  try {
    // the same name dashboard.js saves it under
    return !!localStorage.getItem("clients-admin-token");
  } catch {
    return true; // cannot tell, so do not nag
  }
}

// "#sales" in the address opens that sheet, so back, reload and a saved link all work
function sheetInAddress() {
  const id = decodeURIComponent(location.hash.slice(1).split("/")[0] || "");
  return sheetById(id) ? id : "";
}

onReady(() => {
  if (!document.getElementById("sheet-tabs")) return;
  buildSide();
  buildThumbBar();
  buildDrawer();
  buildFinder();

  /* Nothing opens while the lock is up, because opening a sheet is what
     makes its panels fetch. Without a key most panels could only say
     they need one, so that lands on the key instead. */
  const open = () => showSheet(hasKey() ? sheetInAddress() || "today" : "key", { keep: true });
  if (typeof whenUnlocked === "function") whenUnlocked(open);
  else open();
  addEventListener("popstate", () => { const id = sheetInAddress() || (location.hash ? "" : "today"); if (id && id !== sheetNow) showSheet(id, { keep: true }); });
});

/* ============ THE SIDEBAR AND THE THUMB BAR ============ */
function placeButton(place, cls) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.dataset.place = place.id;
  b.innerHTML = menuIcon(place.id) + "<span>" + place.name + '</span><i class="place-count" hidden></i>';
  b.addEventListener("click", () => showSheet(place.sheets[0]));
  return b;
}

function buildSide() {
  const side = document.createElement("aside");
  side.className = "side";
  side.innerHTML = '<p class="side-mark">NOIR AU NOIR</p>';
  const find = document.createElement("button");
  find.type = "button";
  find.className = "side-find";
  find.innerHTML = menuIcon("search") + "<span>Search</span><kbd>/</kbd>";
  find.addEventListener("click", openFinder);
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Sections");
  for (const p of PLACES) nav.appendChild(placeButton(p, "side-link"));
  const clocks = document.createElement("div");
  clocks.className = "side-clocks";
  clocks.dataset.clocks = "";
  side.append(find, nav, clocks);
  document.body.appendChild(side);
}

function buildThumbBar() {
  const bar = document.createElement("nav");
  bar.className = "thumb";
  bar.setAttribute("aria-label", "Sections");
  for (const id of THUMB) bar.appendChild(placeButton(PLACES.find((p) => p.id === id), "thumb-link"));
  const more = document.createElement("button");
  more.type = "button";
  more.className = "thumb-link";
  more.id = "thumb-more";
  more.setAttribute("aria-expanded", "false");
  more.innerHTML = menuIcon("more") + "<span>More</span>";
  more.addEventListener("click", openDrawer);
  bar.appendChild(more);
  document.body.appendChild(bar);
}

/* A number next to a place that has something waiting. */
function placeCount(id, n) {
  for (const b of document.querySelectorAll('[data-place="' + id + '"] .place-count')) {
    b.textContent = n > 99 ? "99" : n || "";
    b.hidden = !n;
  }
}

/* ============ EVERYTHING, ON A PHONE ============ */
/* The glass panel that rises from the bottom, every sheet as a tile. */
function buildDrawer() {
  const veil = document.createElement("div");
  veil.className = "sheet-veil";
  veil.hidden = true;

  const drawer = document.createElement("nav");
  drawer.className = "sheet-drawer";
  drawer.id = "sheet-drawer";
  drawer.hidden = true;
  drawer.setAttribute("aria-label", "Everything");
  drawer.innerHTML = '<span class="sheet-grab" aria-hidden="true"></span>' +
    '<div class="sheet-drawer-top"><span class="sheet-drawer-mark">NOIR AU NOIR</span>' +
    '<button type="button" class="sheet-drawer-x" aria-label="Close">&times;</button></div>';
  drawer.querySelector(".sheet-drawer-x").addEventListener("click", closeDrawer);

  let n = 0;
  const group = (label, ids) => {
    drawer.insertAdjacentHTML("beforeend", '<p class="sheet-group">' + label + "</p>");
    const grid = document.createElement("div");
    grid.className = "sheet-tiles";
    for (const id of ids) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "sheet-tile";
      item.dataset.sheet = id;
      item.style.setProperty("--i", n++);
      item.innerHTML = menuIcon(id) + "<span>" + sheetById(id).name + "</span>";
      item.addEventListener("click", () => { closeDrawer(); showSheet(id); });
      grid.appendChild(item);
    }
    drawer.appendChild(grid);
  };
  for (const p of PLACES) {
    if (p.id === "today" || p.id === "money" || p.id === "settings") continue;
    group(p.name, p.sheets);
  }
  group("The rest", ["money", "links", "key"]);

  veil.addEventListener("click", closeDrawer);
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
  document.body.append(veil, drawer);
}

function openDrawer() {
  const drawer = document.getElementById("sheet-drawer");
  drawer.hidden = false;
  drawer.previousElementSibling.hidden = false;
  document.getElementById("thumb-more").setAttribute("aria-expanded", "true");
  (drawer.querySelector(".sheet-tile.on") || drawer.querySelector(".sheet-tile")).focus();
}

function closeDrawer() {
  const drawer = document.getElementById("sheet-drawer");
  if (!drawer || drawer.hidden) return;
  drawer.hidden = true;
  drawer.previousElementSibling.hidden = true;
  document.getElementById("thumb-more").setAttribute("aria-expanded", "false");
}

/* ============ SHOWING ONE ============ */
function showSheet(id, how) {
  const sheet = sheetById(id) || SHEETS[0];
  const place = placeOf(sheet.id);
  sheetNow = sheet.id;

  for (const s of SHEETS) {
    for (const part of partsOf(s)) {
      const block = document.getElementById("sheet-" + part);
      if (block) block.hidden = s.id !== sheet.id;
    }
  }

  for (const b of document.querySelectorAll("[data-place]")) {
    const on = b.dataset.place === place.id;
    b.classList.toggle("on", on);
    b.setAttribute("aria-current", on ? "page" : "false");
  }
  const more = document.getElementById("thumb-more");
  if (more) more.classList.toggle("on", !THUMB.includes(place.id));
  for (const t of document.querySelectorAll(".sheet-tile")) t.classList.toggle("on", t.dataset.sheet === sheet.id);

  drawHead(sheet, place);

  /* The panels on this sheet load the first time it is opened, rather
     than all of them at once when the page opens. */
  if (typeof sheetOpened === "function") sheetOpened(sheet.id);
  document.dispatchEvent(new CustomEvent("sheet", { detail: sheet.id }));

  if (!(how && how.keep) && sheetInAddress() !== sheet.id) history.pushState(null, "", "#" + sheet.id);

  // a tall sheet followed by a short one otherwise leaves you halfway
  // down a page that is no longer there
  window.scrollTo({ top: 0, behavior: "instant" });
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function drawHead(sheet, place) {
  document.getElementById("sheet-title").textContent = sheet.id === "today" ? greeting() : sheet.title;
  const sub = document.getElementById("sheet-sub");
  sub.textContent = sheet.sub;
  sub.hidden = !sheet.sub;

  const act = document.getElementById("sheet-act");
  act.innerHTML = "";
  if (sheet.act) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-mini solid";
    b.textContent = sheet.act.label;
    b.addEventListener("click", () => sheet.act.run(b));
    act.appendChild(b);
  }
  const find = document.createElement("button");
  find.type = "button";
  find.className = "head-find";
  find.setAttribute("aria-label", "Search");
  find.innerHTML = menuIcon("search");
  find.addEventListener("click", openFinder);
  act.appendChild(find);

  const bar = document.getElementById("sheet-tabs");
  bar.innerHTML = "";
  bar.hidden = place.sheets.length < 2;
  for (const id of place.sheets) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "sheet-tab" + (id === sheet.id ? " on" : "");
    tab.textContent = sheetById(id).name;
    tab.dataset.sheet = id;
    tab.setAttribute("aria-current", id === sheet.id ? "page" : "false");
    tab.addEventListener("click", () => showSheet(id));
    bar.appendChild(tab);
  }
  const on = bar.querySelector(".on");
  if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - 24;
}

/* Opens something that is folded shut and puts the cursor in it. */
function openFold(toggleId, fieldId) {
  const toggle = document.getElementById(toggleId);
  if (!toggle) return;
  if (toggle.tagName === "DETAILS") toggle.open = true;
  else if (toggle.getAttribute("aria-expanded") !== "true") toggle.click();
  toggle.scrollIntoView({ block: "start" });
  const field = fieldId && document.getElementById(fieldId);
  if (field) field.focus({ preventScroll: true });
}

async function copyBookingLink(btn) {
  const url = location.origin + "/call/";
  const was = btn.textContent;
  const done = await copyText(url);
  btn.textContent = done ? "Copied" : "noiraunoir.com/call/";
  setTimeout(() => { btn.textContent = was; }, 1800);
}

/* ============ SEARCH ============ */
/* One box for "where was that again": a client, a person, something to
   do, or a page. Opens with the slash key or Ctrl K. */
let finderPick = 0;
let finderNames = null;

const FINDER_DO = [
  { t: "Add a client", go: () => { showSheet("clients"); openFold("add-client-toggle", "new-name"); } },
  { t: "Add someone to sales", also: "lead prospect pipeline", go: () => { showSheet("sales"); if (window.Sales) Sales.add(); } },
  { t: "Make a proposal", also: "offerte price", go: () => { showSheet("proposals"); openFold("prop-new", "prop-client"); } },
  { t: "Make an idea page", also: "deck pitch moodboard", go: () => { showSheet("proposals"); openFold("idea-new", "idea-client"); } },
  { t: "Send files", also: "transfer upload wetransfer link", go: () => showSheet("files") },
  { t: "Change my call hours", also: "time zone uren availability", go: () => { showSheet("agenda"); openFold("fold-hours"); } },
  { t: "Make an offer code", also: "discount free reels korting", go: () => { showSheet("agenda"); openFold("fold-codes", "code-own"); } },
  { t: "Add a payment", also: "invoice paid factuur", go: () => { showSheet("money"); document.getElementById("pay-client").focus(); } },
  { t: "Lock this browser", also: "log out key", go: () => lockAgain() }
];

function buildFinder() {
  const box = document.createElement("div");
  box.className = "finder";
  box.id = "finder";
  box.hidden = true;
  box.innerHTML = '<div class="finder-card" role="dialog" aria-modal="true" aria-label="Search">' +
    '<input id="finder-input" type="search" placeholder="A client, a person, or what you want to do" autocomplete="off" aria-controls="finder-list">' +
    '<div class="finder-list" id="finder-list"></div></div>';
  document.body.appendChild(box);
  const input = document.getElementById("finder-input");
  box.addEventListener("click", (e) => { if (e.target === box) closeFinder(); });
  input.addEventListener("input", () => { finderPick = 0; drawFinder(); });
  input.addEventListener("keydown", (e) => {
    const rows = [...document.querySelectorAll(".finder-row")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      finderPick = Math.max(0, Math.min(rows.length - 1, finderPick + (e.key === "ArrowDown" ? 1 : -1)));
      rows.forEach((r, i) => r.classList.toggle("on", i === finderPick));
      if (rows[finderPick]) rows[finderPick].scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter" && rows[finderPick]) rows[finderPick].click();
  });
  addEventListener("keydown", (e) => {
    if (document.documentElement.classList.contains("locked")) return;
    if (e.key === "Escape") closeFinder();
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
    if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); openFinder(); }
  });
}

async function openFinder() {
  document.getElementById("finder").hidden = false;
  const input = document.getElementById("finder-input");
  input.value = "";
  finderPick = 0;
  input.focus();
  drawFinder();
  if (!finderNames) {
    finderNames = [];
    try {
      const names = await listClientNames();
      finderNames = await Promise.all(names.map(async (slug) => {
        let name = slug;
        try { name = (await planOf(slug)).name || slug; } catch { /* the address will do */ }
        return { slug, name };
      }));
    } catch { finderNames = null; }
    drawFinder();
  }
}

function closeFinder() { document.getElementById("finder").hidden = true; }

function drawFinder() {
  const q = document.getElementById("finder-input").value.trim().toLowerCase();
  const rows = [];
  const hit = (...words) => q.split(/\s+/).every((w) => words.join(" ").toLowerCase().includes(w));
  for (const d of FINDER_DO) if (hit(d.t, d.also || "")) rows.push({ kind: "Do", t: d.t, go: d.go });
  for (const c of finderNames || []) {
    if (!hit(c.name, c.slug)) continue;
    rows.push({ kind: "Client", t: c.name, go: () => { location.href = "../" + c.slug + "/admin.html"; } });
  }
  if (q && window.Desk && Desk.data) {
    for (const l of Desk.data.leads) if (hit(l.name, l.contact || "", l.phone || "")) rows.push({ kind: "Sales", t: l.name, go: () => { showSheet("sales"); if (window.Sales) Sales.open(l.id); } });
  }
  for (const s of SHEETS) if (hit(s.name, s.title, placeOf(s.id).name)) rows.push({ kind: "Page", t: s.name === "Month" ? "Calendar" : s.name, go: () => showSheet(s.id) });
  // what he types first is most often a name
  if (q) rows.sort((a, b) => Number(b.t.toLowerCase().startsWith(q)) - Number(a.t.toLowerCase().startsWith(q)));

  const list = document.getElementById("finder-list");
  list.innerHTML = rows.length ? "" : '<p class="finder-none">Nothing found. Try another word.</p>';
  rows.slice(0, 30).forEach((r, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "finder-row" + (i === finderPick ? " on" : "");
    b.innerHTML = "<span>" + escHtml(r.t) + "</span><i>" + r.kind + "</i>";
    b.addEventListener("click", () => { closeFinder(); r.go(); });
    list.appendChild(b);
  });
}
