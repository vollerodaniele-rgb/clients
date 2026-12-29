/* Client Portal (shared)
   ------------------------------------------------------------
   Everything on this page comes from the client's plan,
   data/<client>.json in this repo.
   ------------------------------------------------------------ */
/* Which client this page belongs to comes from the folder name in
   the URL, so every client folder holds byte identical files and a
   new client needs no code at all. */
function currentClient() {
  const parts = location.pathname.split('/').filter(Boolean);
  // the repo name leads the path on the project URL, so step past it
  if (parts[0] === 'clients') parts.shift();
  return (parts[0] || '').toLowerCase();
}
const CLIENT = currentClient();
const DATA_URL = '../data/' + CLIENT + '.json';

const CONFIG = {
  owner: 'vollerodaniele-rgb',
  repo: 'clients',
  submitUrl: 'https://kresha-idea-box.vollerodaniele.workers.dev',
  site: 'clients'
};

const $ = (id) => document.getElementById(id);

document.addEventListener("DOMContentLoaded", loadPlan);

/* Tells the studio this page was opened, so the morning brief can spot
   a client who has gone quiet. Only the date is kept, no ping. Not his
   own visits (the admin key in this browser), and only after three
   seconds on screen, so a link preview fetching the page does not count. */
function noteOpened() {
  try {
    if (localStorage.getItem("clients-admin-token")) return;
  } catch { /* storage blocked, carry on */ }
  setTimeout(() => {
    if (document.visibilityState !== "visible") return;
    fetch(CONFIG.submitUrl + "/seen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client: CLIENT, kind: "portal" })
    }).catch(() => { /* never let this bother the client */ });
  }, 3000);
}

async function loadPlan() {
  // before the data, so the other pages are tucked away at once rather
  // than showing for as long as the fetch takes
  setupTabs();

  let data;
  try {
    data = await (await fetch(DATA_URL, { cache: "no-store" })).json();
  } catch (err) {
    $("tagline").textContent = "Could not load the plan data.";
    console.error("plan load failed:", err);
    return;
  }

  if (!data.rolling) noteOpened();

  // the example only: everything below then draws a current month
  // without knowing that is what it is doing
  if (data.rolling) rollTheExample(data);

  const name = data.name || CLIENT.toUpperCase();
  $("client-name").textContent = name;
  document.title = name + " | Content Portal";

  $("tagline").textContent = data.tagline || "";
  $("deal-notes").textContent = data.dealNotes || "";

  // an optional line under the tagline, used by the example portal to
  // say it is an example. Built here rather than in the template so
  // every existing client picks it up without being touched.
  if (data.notice) {
    const note = document.createElement("p");
    note.className = "hero-notice";
    note.textContent = data.notice;
    $("tagline").after(note);
  }

  // an event: no tabs, no plan, a gallery the guests sign in to
  if (data.kind === "event") {
    setupEventOnly(data);
    renderFooter();
    return;
  }

  // one take reels: no tabs, no plan, just the reels to watch and take
  if (data.kind === "reels") {
    setupReelsOnly(data);
    renderFooter();
    return;
  }

  const isProject = data.kind === "project";

  renderDeal(data.deal || []);
  renderShoot(data.nextShoot);
  setupShootPick(data.shootPick, data.rolling);
  renderFilmPlan(data.filmPlan);
  renderIntro(data, isProject);
  renderProgress(data.months || []);
  renderResults(data.posts || []);
  renderDocs(data.documents || [], data.deliveries || []);
  renderInvoices(data.invoices || []);
  renderFooter();
  // last, so it can override headings the renders above just set
  if (isProject) setupProject(data);
  else setupPosts(data.posts || []);

  loadRequests();
  if (CONFIG.submitUrl) setupRequestForm();
}

/* ============ THE PAGES OF THE PORTAL ============ */
/* One address, five pages: the month, the posts, the files, the bills
   and the ideas. Which one is open lives in the hash, so a link can
   point straight at billing and a reload stays where it was.

   The pages are all visible in the markup and this is what hides them.
   So a cached copy of the old script, which knows nothing of tabs,
   shows one long page the way the portal used to look, instead of
   leaving four pages hidden. A page cached from before the tabs has
   none of this markup, and everything below finds nothing to do. */

const VIEWS = ["month", "posts", "files", "billing", "ideas"];

// set once the tabs are wired, so the data can move the page later
let showView = () => {};

function setupTabs() {
  const tabs = [...document.querySelectorAll(".pt-tab")];
  if (!tabs.length) return;

  // read each time: a one off hides its posts tab after the data arrives
  const usable = () => tabs.filter((t) => !t.hidden);

  const show = (view, focus) => {
    if (!usable().some((t) => t.dataset.view === view)) view = "month";
    for (const t of tabs) {
      const on = t.dataset.view === view;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      const panel = $("v-" + t.dataset.view);
      if (panel) panel.hidden = !on;
      if (on && focus) t.focus();
    }
    if (location.hash.slice(1) !== view) history.replaceState(null, "", "#" + view);
  };

  for (const t of tabs) {
    t.addEventListener("click", () => { show(t.dataset.view); window.scrollTo(0, 0); });
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const list = usable();
      const step = e.key === "ArrowRight" ? 1 : list.length - 1;
      show(list[(list.indexOf(t) + step) % list.length].dataset.view, true);
    });
  }

  document.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) { show(go.dataset.go); window.scrollTo(0, 0); }
  });

  // an address from before the tabs (#billing, #requests) still lands on
  // the page that now holds that section
  const hash = location.hash.slice(1);
  const target = hash && !VIEWS.includes(hash) && document.getElementById(hash);
  const holder = target && target.closest(".pt-view");
  show(holder ? holder.id.slice(2) : hash);
  window.addEventListener("hashchange", () => show(location.hash.slice(1)));
  showView = show;
}

const activeMonth = (months) => months.find((m) => m.status === "active") || null;

function shortDate(iso) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

const fmtNum = (n) => Number(n || 0).toLocaleString("en-GB");

/* The top of the month page: which month, and the state of it in two
   small pills. */
function renderIntro(data, isProject) {
  const title = $("month-title");
  if (!title) return;

  const now = activeMonth(data.months || []);
  const what = (data.project && data.project.what) || "";

  if (isProject) {
    $("month-kicker").textContent = "Your project";
    // the description is a sentence; only a short one reads as a title
    title.textContent = what && what.length <= 60 ? what : "Your film";
  } else {
    $("month-kicker").textContent = "Your month";
    title.textContent = (now && now.label) || (data.filmPlan && data.filmPlan.month) || "Your portal";
  }

  const pills = $("month-pills");
  if (!pills) return;
  const add = (text, cls, id) => {
    const pill = document.createElement("span");
    pill.className = "pt-pill" + (cls ? " " + cls : "");
    pill.textContent = text;
    if (id) pill.id = id;
    pills.appendChild(pill);
  };

  if (!isProject && now) add("Month in progress", "live");

  const shoot = data.nextShoot;
  const pick = data.shootPick;
  // the same test setupShootPick uses, so this pill is only made when
  // something is coming to replace its text
  const asking = pick && pick.asked && (pick.options || []).some((o) => o && o.date);
  if (asking) add("Checking your shoot day", "", "shoot-pill");
  else if (shoot && shoot.date) add("Shoot " + shortDate(shoot.date) + (shoot.time ? ", " + shoot.time : ""));
}

/* This month's reels and photos, as two bars. A one off replaces this
   with its stages, from setupProject. */
function renderProgress(months) {
  const body = $("progress-body");
  if (!body) return;

  const now = activeMonth(months) || months.find((m) => m.status !== "done");
  if (!now) {
    body.innerHTML = `<p class="muted">Progress shows here once the month is planned.</p>`;
    return;
  }

  if ($("progress-meta")) $("progress-meta").textContent = now.label || "";

  const rows = [["Reels", now.reels], ["Photos", now.photos]].filter(([, v]) => v && Number(v.total));
  body.innerHTML = rows.length
    ? `<div class="pt-meters">${rows.map(([label, v]) => meter(label, v)).join("")}</div>`
    : `<p class="muted">Nothing counted for ${esc(now.label || "this month")} yet.</p>`;
}

function meter(label, v) {
  const done = Number(v.done) || 0;
  const total = Number(v.total);
  const pct = Math.min(100, Math.round((done / total) * 100));
  return `
    <div class="pt-meter">
      <div class="pt-meter-top"><span class="pt-meta">${esc(label)}</span><b>${done}<span> / ${total}</span></b></div>
      <span class="bar"><i style="width:${pct}%"></i></span>
    </div>`;
}

/* The latest month that has numbers, as one headline. Hidden until
   there is something counted, so a first month shows no zeros. */
function renderResults(posts) {
  const box = $("results");
  if (!box) return;

  const counted = posts.filter((p) => p && p.date && postCount(p, "views"));
  if (!counted.length) return;

  const latest = counted.map((p) => p.date.slice(0, 7)).sort().pop();
  const inMonth = counted.filter((p) => p.date.startsWith(latest));
  const sum = (which) => inMonth.reduce((t, p) => t + postCount(p, which), 0);
  const best = inMonth.reduce((a, b) => (postCount(b, "views") > postCount(a, "views") ? b : a));
  const month = MONTH_NAMES[Number(latest.slice(5, 7)) - 1];
  const many = inMonth.length > 1;

  box.innerHTML = `
    ${best.thumb ? `
      <figure class="pt-result-frame">
        <img src="${esc(frameUrl(best))}" alt="">
        <span class="pt-badge">${many ? "Best post" : "Post"} &middot; ${esc(shortDate(best.date))}</span>
      </figure>` : ""}
    <div class="pt-result-body">
      <p class="pt-eyebrow">How ${esc(month)} went</p>
      <p class="pt-big">${fmtNum(sum("views"))}</p>
      <p class="pt-lede">views across ${inMonth.length} post${many ? "s" : ""}.${many
        ? ` The best one had ${fmtNum(postCount(best, "views"))} on its own.` : ""}</p>
      <div class="pt-result-stats">
        <div><b>${fmtNum(sum("likes"))}</b><span class="pt-meta">Likes</span></div>
        <div><b>${fmtNum(sum("shares"))}</b><span class="pt-meta">Shares</span></div>
        <button type="button" class="btn-month" data-go="posts">See each post</button>
      </div>
    </div>`;

  const img = box.querySelector("img");
  if (img) img.addEventListener("error", () => img.closest("figure").remove());
  box.classList.toggle("has-frame", Boolean(best.thumb));
  box.hidden = false;
}

/* ============ POSTS ============ */
/* The posting plan, which used to be its own page. What goes out on
   which day, a frame from each piece, the caption ready to copy, and
   once a month has passed, how each one did. */

const frameUrl = (post) =>
  `${CONFIG.submitUrl}/thumb?client=${encodeURIComponent(CLIENT)}&post=${encodeURIComponent(post.thumb)}`;

/* A post can carry one file or, for a carousel, several. Older plans
   hold a single `video`, newer ones a `videos` list; both are read. */
const filesOf = (p) => {
  if (!p) return [];
  const list = Array.isArray(p.videos) ? p.videos : (p.video ? [p.video] : []);
  return list.filter((f) => f && f.month && f.name);
};

const fileUrl = (f) =>
  `${CONFIG.submitUrl}/file?client=${encodeURIComponent(CLIENT)}` +
  `&month=${encodeURIComponent(f.month)}&name=${encodeURIComponent(f.name)}`;

const hasFilm = (p) => filesOf(p).length > 0;

// a carousel of stills should not offer to download "the film"
const isPicture = (name) => /\.(jpe?g|png|webp|heic|heif|tiff?|gif)$/i.test(name);
const fileWord = (files) =>
  files.every((f) => isPicture(f.name)) ? "photo" : files.some((f) => isPicture(f.name)) ? "file" : "film";

function downloads(p) {
  const files = filesOf(p);
  if (!files.length) return "";

  if (files.length === 1) {
    const f = files[0];
    return `<a class="post-film" href="${esc(fileUrl(f))}" download="${esc(f.name)}">` +
      `Download the ${fileWord(files)}<span>${esc(f.name)}</span></a>`;
  }

  // one pill per piece, numbered in the order they go out
  const word = fileWord(files);
  return `<div class="post-films">` + files.map((f, i) =>
    `<a class="post-film" href="${esc(fileUrl(f))}" download="${esc(f.name)}">` +
    `${word === "file" ? "Piece" : word[0].toUpperCase() + word.slice(1)} ${i + 1} of ${files.length}` +
    `<span>${esc(f.name)}</span></a>`
  ).join("") + `</div>`;
}

const postCount = (p, which) => Number(p.how && p.how[which]) || 0;
const postHasNumbers = (p) => postCount(p, "views") || postCount(p, "likes") || postCount(p, "shares");

// 12400 reads worse than 12.4k on a card this size
function shortNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "m";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return String(n);
}

const isoDay = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
  "-" + String(d.getDate()).padStart(2, "0");

let postList = [];
let postView = new Date();

function setupPosts(posts) {
  if (!$("cal") || !$("post-list")) return;

  postList = posts.filter((p) => p && p.date).sort((a, b) => a.date.localeCompare(b.date));

  // open on the first month that still has something planned
  const next = postList.find((p) => p.status !== "posted") || postList[postList.length - 1];
  if (next) postView = new Date(next.date + "T00:00:00");

  $("prev-month").addEventListener("click", () => shiftPostMonth(-1));
  $("next-month").addEventListener("click", () => shiftPostMonth(1));
  $("today-month").addEventListener("click", () => { postView = new Date(); drawPostMonth(); });

  drawPostMonth();
}

function shiftPostMonth(by) {
  postView = new Date(postView.getFullYear(), postView.getMonth() + by, 1);
  drawPostMonth();
}

function drawPostMonth() {
  const year = postView.getFullYear();
  const month = postView.getMonth();
  const prefix = year + "-" + String(month + 1).padStart(2, "0");
  const monthPosts = postList.filter((p) => p.date.startsWith(prefix));

  $("cal-title").textContent = MONTH_NAMES[month] + " " + year;
  drawPostCalendar(year, month);
  drawPostTotals(monthPosts);
  drawPostCards(monthPosts, MONTH_NAMES[month]);
}

function drawPostCalendar(year, month) {
  const cal = $("cal");
  cal.innerHTML = "";

  for (const d of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) {
    cal.appendChild(Object.assign(document.createElement("div"), { className: "cal-head", textContent: d }));
  }

  // weeks start on Monday
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) {
    cal.appendChild(Object.assign(document.createElement("div"), { className: "cal-cell empty" }));
  }

  const today = isoDay(new Date());
  const days = new Date(year, month + 1, 0).getDate();

  for (let day = 1; day <= days; day++) {
    const iso = isoDay(new Date(year, month, day));
    const onDay = postList.filter((p) => p.date === iso);

    const cell = document.createElement(onDay.length ? "button" : "div");
    cell.className = "cal-cell" + (onDay.length ? " has-posts" : "") + (iso === today ? " today" : "");
    cell.innerHTML = `<span class="cal-num">${day}</span>`;

    /* Not lazy: absolutely positioned inside a grid cell, a lazy frame
       sat at 0x0 and never loaded. A month is a dozen small images. */
    const withFrame = onDay.find((p) => p.thumb);
    if (withFrame) {
      const frame = document.createElement("img");
      frame.className = "cal-frame";
      frame.src = frameUrl(withFrame);
      frame.alt = "";
      frame.addEventListener("error", () => frame.remove());
      cell.appendChild(frame);
      cell.classList.add("has-frame");
    }

    if (onDay.length) {
      cell.type = "button";
      const views = onDay.reduce((t, p) => t + postCount(p, "views"), 0);
      if (views) cell.insertAdjacentHTML("beforeend", `<span class="cal-views">${shortNum(views)}</span>`);
      if (onDay.some(hasFilm)) {
        cell.classList.add("has-film");
        cell.insertAdjacentHTML("beforeend", '<span class="cal-film" aria-hidden="true">↓</span>');
      }

      const dots = document.createElement("span");
      dots.className = "cal-dots";
      for (const p of onDay.slice(0, 4)) {
        dots.appendChild(Object.assign(document.createElement("span"), {
          className: "dot " + (p.status === "posted" ? "posted" : "planned")
        }));
      }
      cell.appendChild(dots);
      cell.setAttribute("aria-label", day + " " + MONTH_NAMES[month] + ": " +
        onDay.map((p) => p.title || "a post").join(", ") +
        (onDay.some(hasFilm)
          ? ", " + onDay.reduce((n, p) => n + filesOf(p).length, 0) + " to download"
          : ""));
      cell.addEventListener("click", () => {
        const card = document.querySelector(`.post-card[data-date="${iso}"]`);
        if (!card) return;
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.remove("flash");
        void card.offsetWidth;
        card.classList.add("flash");
      });
    }

    cal.appendChild(cell);
  }
}

/* What the month did, added up. Only once there is something to add up,
   so a month still being filmed does not show three zeros. */
function drawPostTotals(monthPosts) {
  const wrap = $("month-totals");
  const counted = monthPosts.filter(postHasNumbers);
  wrap.hidden = !counted.length;
  if (!counted.length) return;

  const sum = (which) => counted.reduce((t, p) => t + postCount(p, which), 0);
  wrap.innerHTML = ["views", "likes", "shares"].map((k) => `
    <div><b>${fmtNum(sum(k))}</b><span class="pt-meta">${k}</span></div>`).join("");
}

function drawPostCards(monthPosts, monthName) {
  const wrap = $("post-list");
  wrap.innerHTML = "";

  if (!monthPosts.length) {
    wrap.innerHTML = `<p class="muted pt-empty">Nothing planned for ${esc(monthName)} yet.</p>`;
    $("posts-lede").textContent = "Tap a day to jump to its post. Tap a caption to copy it.";
    return;
  }

  const done = monthPosts.filter((p) => p.status === "posted").length;
  $("posts-lede").textContent =
    `${monthPosts.length} post${monthPosts.length === 1 ? "" : "s"} in ${monthName}, ${done} already out. ` +
    "Tap a caption to copy it.";

  for (const p of monthPosts) {
    const d = new Date(p.date + "T00:00:00");
    const card = document.createElement("article");
    card.className = "post-card" + (p.status === "posted" ? " posted" : "");
    card.dataset.date = p.date;

    card.innerHTML = `
      ${p.thumb ? `<img class="post-frame" src="${esc(frameUrl(p))}" alt="">` : ""}
      <div class="post-when">
        <span class="post-day">${d.getDate()}</span>
        <span class="post-dow">${d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
        ${p.time ? `<span class="post-time">${esc(p.time)}</span>` : ""}
      </div>
      <div class="post-body">
        <div class="post-top">
          ${p.platform ? `<span class="post-platform">${esc(p.platform)}</span>` : ""}
          <span class="badge ${p.status === "posted" ? "done" : ""}">${p.status === "posted" ? "Posted" : "Planned"}</span>
        </div>
        ${p.title ? `<h3 class="post-title">${esc(p.title)}</h3>` : ""}
        ${postHasNumbers(p) ? `
          <div class="post-numbers">
            <span><b>${shortNum(postCount(p, "views"))}</b> views</span>
            <span><b>${shortNum(postCount(p, "likes"))}</b> likes</span>
            <span><b>${shortNum(postCount(p, "shares"))}</b> shares</span>
          </div>` : ""}
        ${p.caption ? `<div class="caption" role="button" tabindex="0" title="Tap to copy">${esc(p.caption)}<span class="copy-hint">copy</span></div>` : ""}
        ${downloads(p)}
      </div>
    `;

    const frame = card.querySelector(".post-frame");
    if (frame) frame.addEventListener("error", () => frame.remove());

    const cap = card.querySelector(".caption");
    if (cap) wireCopy(cap, p.caption);

    wrap.appendChild(card);
  }
}

function wireCopy(cap, text) {
  const hint = cap.querySelector(".copy-hint");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      cap.classList.add("copied");
      hint.textContent = "copied";
      setTimeout(() => { cap.classList.remove("copied"); hint.textContent = "copy"; }, 1600);
    } catch {
      // clipboard blocked: select the text so it can be copied by hand
      const range = document.createRange();
      range.selectNodeContents(cap);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      hint.textContent = "selected, press copy";
    }
  };
  cap.addEventListener("click", copy);
  cap.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copy(); }
  });
}

/* ============ IDEAS & REQUESTS ============ */

async function loadRequests() {
  const grid = $("request-grid");
  const status = $("request-status");
  try {
    // read through the relay: it is authenticated, so visitors never
    // run into GitHub's limit for anonymous requests
    const res = await fetch(
      `${CONFIG.submitUrl}/ideas?site=${encodeURIComponent(CONFIG.site)}&client=${encodeURIComponent(CLIENT)}`, {
      cache: "no-store"
    });
    if (!res.ok) throw new Error("relay " + res.status);
    const { ideas } = await res.json();

    if (!ideas.length) {
      status.textContent = "No requests yet. The floor is yours.";
      return;
    }
    grid.innerHTML = "";
    for (const r of ideas) {
      grid.appendChild(requestCard(r.text, r.author));
    }
  } catch (err) {
    status.textContent = "Could not load requests right now.";
    console.error("requests load failed:", err);
  }
}

function requestCard(text, author) {
  const card = document.createElement("article");
  card.className = "request-card";
  card.innerHTML = `
    <p class="request-body">${esc(text.slice(0, 300))}</p>
    <p class="request-meta">from ${esc(author)}</p>
  `;
  return card;
}

function setupRequestForm() {
  const form = $("request-form");
  form.hidden = false;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("request-msg");
    const btn = $("request-submit");
    const idea = $("request-text").value.trim();
    const name = $("request-name").value.trim();

    if (idea.length < 10) {
      msg.textContent = "Give it a few more words (at least 10 characters).";
      return;
    }

    btn.disabled = true;
    msg.textContent = "Sending...";

    try {
      const res = await fetch(CONFIG.submitUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          site: CONFIG.site, client: CLIENT, idea, name,
          website: $("request-website").value
        })
      });
      if (!res.ok) throw new Error("relay " + res.status);

      msg.textContent = "Received! It is in our planning now.";
      form.reset();

      const grid = $("request-grid");
      const status = $("request-status");
      if (status) status.remove();
      grid.prepend(requestCard(idea, name || "anonymous"));
    } catch (err) {
      console.error("request submit failed:", err);
      msg.textContent = "Could not send right now. Try again in a minute.";
    } finally {
      btn.disabled = false;
    }
  });
}

function renderDeal(tiles) {
  const wrap = $("deal-tiles");
  wrap.innerHTML = "";
  for (const t of tiles) {
    const el = document.createElement("div");
    el.className = "tile";
    el.innerHTML = `<div class="num">${esc(t.num)}</div><div class="lbl">${esc(t.label)}</div>`;
    wrap.appendChild(el);
  }
}

function renderShoot(shoot) {
  const card = $("shoot-card");
  if (!shoot || !shoot.date) {
    card.innerHTML = `<p class="muted">Next shoot date to be planned. Watch this space.</p>`;
    return;
  }

  const d = new Date(shoot.date + "T00:00:00");
  const dateStr = longDate(shoot.date);
  const days = Math.ceil((d - new Date()) / 86400000);
  const countdown =
    days > 1 ? `<div class="num">${days}</div><div class="lbl">days to go</div>` :
    days === 1 ? `<div class="num">1</div><div class="lbl">day to go</div>` :
    days === 0 ? `<div class="num">🎬</div><div class="lbl">today</div>` :
    `<div class="num">✓</div><div class="lbl">wrapped</div>`;

  card.innerHTML = `
    <div>
      <div class="shoot-date">${esc(dateStr)}${shoot.time ? " · " + esc(shoot.time) : ""}</div>
      <div class="shoot-meta">${esc(shoot.location || "")}</div>
      ${shoot.focus ? `<div class="shoot-meta">${esc(shoot.focus)}</div>` : ""}
    </div>
    <div class="shoot-count">${countdown}</div>
    ${(shoot.checklist && shoot.checklist.length)
      ? `<div class="shoot-checklist">${shoot.checklist.map((c) => `<span>${esc(c)}</span>`).join("")}</div>`
      : ""}
  `;
}

/* ============ ONE OFF PROJECTS ============ */
/* A retainer is organised around time: months repeating, a posting
   plan, progress bars per month. A one off is organised around
   progress: there is one job, and the only thing the client wants to
   know is where it is and when they get it. Same portal, same files,
   one field in the data decides which sections apply. Anything without
   a kind is a retainer, so every client that predates this is
   untouched. */

const DEFAULT_STAGES = ["Booked", "Filmed", "Editing", "Delivered"];

function setupProject(data) {
  const project = data.project || {};

  // one job has no posting plan, and its first page is not a month
  const postsTab = document.querySelector('.pt-tab[data-view="posts"]');
  if (postsTab) {
    postsTab.hidden = true;
    $("v-posts").hidden = true;
    if (location.hash === "#posts") showView("month");
  }
  const firstTab = document.querySelector('.pt-tab[data-view="month"]');
  if (firstTab) firstTab.firstChild.textContent = "Project";

  const dealHead = document.querySelector("#deal .section-head h2");
  if (dealHead) dealHead.textContent = "What you get";
  const filmTitle = $("filmplan-title");
  if (filmTitle) filmTitle.textContent = "What we film";

  renderStages(project);
}

/* The strip that answers "where is my film" without an email. */
function renderStages(project) {
  const stages = (project.stages || []).filter(Boolean);
  const list = stages.length ? stages : DEFAULT_STAGES;
  const at = Math.max(0, Math.min(list.length - 1, Number(project.stage) || 0));
  const done = at === list.length - 1;

  const body = $("progress-body");
  // on the tabbed page a short description is already the page title
  const title = $("month-title");
  const said = body && title && title.textContent === project.what;

  const strip = `
    ${project.what && !said ? `<p class="section-lede">${esc(project.what)}</p>` : ""}
    <div class="stage-row">
      ${list.map((name, i) => `
        <div class="stage ${i < at ? "done" : i === at ? "now" : ""}">
          <span class="stage-name">${esc(name)}</span>
        </div>
      `).join("")}
    </div>
    ${deliveryLine(project, done)}
  `;

  // the tabbed page has a pane waiting for this; an older cached page
  // does not, and gets its own section as before
  if (body) {
    body.innerHTML = strip;
    const meta = $("progress-meta");
    if (meta) meta.textContent = list[at];
    return;
  }

  const section = document.createElement("section");
  section.id = "progress";
  section.className = "section";
  section.innerHTML = `<div class="section-head"><h2>Where We Are</h2></div>${strip}`;

  const deal = $("deal");
  if (deal) deal.before(section);
}

function deliveryLine(project, done) {
  if (done) {
    return `<p class="stage-note">${project.deliverBy
      ? "Delivered on " + esc(longDate(project.deliverBy)) + "."
      : "Delivered."}</p>`;
  }
  if (!project.deliverBy) return "";
  return `<p class="stage-note">Delivered by ${esc(longDate(project.deliverBy))}.</p>`;
}

/* ============ PICK A SHOOT DATE ============ */
/* Rather than a mail thread, the portal can offer a few dates and let
   the client tap one. The tap rides the same relay as a request but is
   labelled "shoot" instead of "idea", so it pings Telegram straight
   away and never shows up on the requests wall. Nothing is written to
   the site from here: the pick is an issue until it is confirmed in
   the admin, so this page needs no key of any kind. */

const PICK_SITE = "shoot";
// the first line of a pick is written to be read by both a person and
// this regex, so the admin can lift the date straight back out
const PICK_RE = /Picked (\d{4}-\d{2}-\d{2})(?: at (\d{1,2}:\d{2}))?/;

// the option the client has tapped, held until they press Send
let picked = null;

/* ============ AN EXAMPLE THAT NEVER GOES STALE ============ */
/* The demo is the only thing a prospect can look at before buying, and
   it was written around one month. Left alone it becomes a portal
   showing last spring, which says the opposite of what it is there to
   say.

   So everything dated in it is moved on at render time, by however
   many whole months it takes to make the month marked active the month
   it actually is. Whole months, so the shape stays intact: two months
   delivered, this one running, the invoices matching.

   Nothing is written anywhere. The file keeps the dates he typed, and
   only the example carries the flag that turns this on. */

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
                     "July", "August", "September", "October", "November", "December"];

function readMonthLabel(label) {
  const m = String(label || "").match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (!m) return null;
  const at = MONTH_NAMES.indexOf(m[1]);
  return at < 0 ? null : { y: Number(m[2]), m: at };
}

const writeMonthLabel = (y, m) => MONTH_NAMES[m] + " " + y;

/* Adding months to a date has one trap: the 31st of a month followed
   by a 30 day one. Clamped to the last day rather than rolling into
   the next month, which would put an invoice in the wrong period. */
function addMonths(iso, by) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;

  const y = Number(m[1]), mo = Number(m[2]) - 1, day = Number(m[3]);
  const target = new Date(Date.UTC(y, mo + by, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));

  const pad = (n) => String(n).padStart(2, "0");
  return target.getUTCFullYear() + "-" + pad(target.getUTCMonth() + 1) + "-" + pad(target.getUTCDate());
}

/* How far the whole file has to move: from the month it calls active
   to the month it is. */
function monthsToNow(data) {
  const active = (data.months || []).find((m) => m.status === "active")
    || (data.months || [])[(data.months || []).length - 1];
  const from = readMonthLabel(active && active.label) || readMonthLabel(data.filmPlan && data.filmPlan.month);
  if (!from) return 0;

  const now = new Date();
  return (now.getFullYear() - from.y) * 12 + (now.getMonth() - from.m);
}

function rollTheExample(data) {
  const by = monthsToNow(data);
  if (!by) return data;

  for (const m of data.months || []) {
    const at = readMonthLabel(m.label);
    if (at) m.label = writeMonthLabel(...(() => {
      const d = new Date(Date.UTC(at.y, at.m + by, 1));
      return [d.getUTCFullYear(), d.getUTCMonth()];
    })());
  }

  if (data.filmPlan) {
    const at = readMonthLabel(data.filmPlan.month);
    if (at) {
      const d = new Date(Date.UTC(at.y, at.m + by, 1));
      data.filmPlan.month = writeMonthLabel(d.getUTCFullYear(), d.getUTCMonth());
    }
  }

  for (const post of data.posts || []) post.date = addMonths(post.date, by);

  for (const inv of data.invoices || []) {
    inv.issued = addMonths(inv.issued, by);
    const at = readMonthLabel(inv.period);
    if (at) {
      const d = new Date(Date.UTC(at.y, at.m + by, 1));
      inv.period = writeMonthLabel(d.getUTCFullYear(), d.getUTCMonth());
    }
  }

  if (data.nextShoot && data.nextShoot.date) {
    data.nextShoot.date = addMonths(data.nextShoot.date, by);
  }

  if (data.shootPick && Array.isArray(data.shootPick.options)) {
    data.shootPick.options = data.shootPick.options.map((o) => ({ ...o, date: addMonths(o.date, by) }));
  }

  return data;
}

/* An example portal has to keep working without anybody tending it.

   Its offered dates were fixed, so they quietly went into the past and
   a prospect opening it was asked to pick a day that had already been.
   With `rolling` set, a date that has gone is walked forward a week at
   a time until it is ahead again, which keeps its weekday: a Tuesday
   stays a Tuesday.

   Only the example sets that flag. A real client's dates must be
   exactly the ones he offered, and shifting those would have somebody
   booking a shoot he never proposed. */
function rollForward(options) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days = options.map((o) => new Date(o.date + "T00:00:00"));
  if (days.some((d) => isNaN(d.getTime()))) return options;

  /* The whole set moves by the same number of weeks, decided by the
     earliest one. Rolling each date on its own closed the gaps between
     them: a tenth, a fifteenth and a twenty second became two offers
     on the same day. Whole weeks, so every date keeps its weekday. */
  const earliest = new Date(Math.min(...days));
  let weeks = 0;
  while (new Date(earliest).setDate(earliest.getDate() + weeks * 7) <= +today) weeks++;
  if (!weeks) return options;

  const pad = (n) => String(n).padStart(2, "0");
  return options.map((o, i) => {
    const d = days[i];
    d.setDate(d.getDate() + weeks * 7);
    return { ...o, date: d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) };
  });
}

async function setupShootPick(pick, rolling) {
  let options = ((pick && pick.options) || []).filter((o) => o && o.date);
  if (!pick || !pick.asked || !options.length) return;

  /* The month shift has already moved these. Anything still behind is
     a day early in the month that has been and gone, so it is walked
     on by whole weeks as well.

     Either flag will do. A page and its script are cached separately,
     so for ten minutes after a change one version of this file can
     meet the other version of the data, and reading only one of them
     is how the example quietly stopped rolling at all. */
  if (rolling || (pick && pick.rolling)) options = rollForward(options);

  // while we are asking, the picker stands in for the shoot card
  const card = $("shoot-card");
  card.hidden = true;

  const wrap = document.createElement("div");
  wrap.id = "pick-wrap";
  card.after(wrap);

  const already = await loadExistingPick();
  if (already) {
    drawPicked(wrap, already);
    setShootHeading("Next shoot", "Your pick is in", false, already);
    return;
  }
  drawOptions(wrap, options, pick.note);
  // the one thing on the page that is waiting on the client
  setShootHeading("Needs you", "Pick your shoot day", true);
}

function setShootHeading(kicker, title, waiting, chosen) {
  if ($("shoot-kicker")) $("shoot-kicker").textContent = kicker;
  if ($("shoot-title")) $("shoot-title").textContent = title;
  if ($("needs-dot")) $("needs-dot").hidden = !waiting;
  const pill = $("shoot-pill");
  if (pill) pill.textContent = waiting ? "Shoot day not set yet"
    : "Shoot " + shortDate(chosen.date) + (chosen.time ? ", " + chosen.time : "");
}

/* A pick that was already made shows as picked, so reloading the page
   or opening it on another phone cannot book the shoot twice. */
async function loadExistingPick() {
  try {
    const res = await fetch(
      `${CONFIG.submitUrl}/ideas?site=${PICK_SITE}&client=${encodeURIComponent(CLIENT)}`,
      { cache: "no-store" }
    );
    if (!res.ok) throw new Error("relay " + res.status);
    const { ideas } = await res.json();
    for (const item of ideas || []) {
      const m = String(item.text || "").match(PICK_RE);
      if (m) return { date: m[1], time: m[2] || "" };
    }
  } catch (err) {
    console.error("pick load failed:", err);
  }
  return null;
}

function drawOptions(wrap, options, note) {
  wrap.innerHTML = `
    <p class="pick-lede">${esc(note || "Pick whichever date suits you and we lock it in.")}</p>
    <div class="pick-grid"></div>
    <div class="pick-confirm" hidden>
      <p class="pick-chosen"></p>
      <button type="button" class="btn-send pick-send">Send</button>
    </div>
    <p class="form-msg" id="pick-msg" role="status"></p>
  `;

  picked = null;
  const grid = wrap.querySelector(".pick-grid");
  for (const opt of options) grid.appendChild(pickCard(wrap, opt));

  wrap.querySelector(".pick-send").addEventListener("click", () => {
    if (picked) sendPick(wrap, picked);
  });
}

function pickCard(wrap, opt) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "pick-card";
  btn.setAttribute("aria-pressed", "false");
  btn.innerHTML = `
    <span class="pick-day">${esc(longDate(opt.date))}</span>
    ${opt.time ? `<span class="pick-meta">${esc(opt.time)}</span>` : ""}
    ${opt.location ? `<span class="pick-meta">${esc(opt.location)}</span>` : ""}
    ${opt.focus ? `<span class="pick-meta">${esc(opt.focus)}</span>` : ""}
    <span class="pick-cta">Pick this one</span>
  `;

  // tapping only chooses, it never sends. Sending is the button below,
  // so a mis-tap costs nothing and the choice is plain to see.
  btn.addEventListener("click", () => selectPick(wrap, btn, opt));

  return btn;
}

function selectPick(wrap, btn, opt) {
  picked = opt;

  for (const card of wrap.querySelectorAll(".pick-card")) {
    const on = card === btn;
    card.classList.toggle("chosen", on);
    card.setAttribute("aria-pressed", on ? "true" : "false");
    const cta = card.querySelector(".pick-cta");
    if (cta) cta.textContent = on ? "Chosen" : "Pick this one";
  }

  wrap.querySelector(".pick-chosen").textContent =
    longDate(opt.date) + (opt.time ? " at " + opt.time : "") + ". Send it and we lock it in.";
  wrap.querySelector(".pick-confirm").hidden = false;
  wrap.querySelector("#pick-msg").textContent = "";
}

async function sendPick(wrap, opt) {
  const msg = wrap.querySelector("#pick-msg");
  const buttons = wrap.querySelectorAll(".pick-card");
  const send = wrap.querySelector(".pick-send");
  buttons.forEach((b) => { b.disabled = true; });
  if (send) send.disabled = true;
  msg.textContent = "Sending...";

  const idea =
    `Picked ${opt.date}${opt.time ? " at " + opt.time : ""} (${longDate(opt.date)})` +
    (opt.location ? `\nWhere: ${opt.location}` : "") +
    (opt.focus ? `\nFocus: ${opt.focus}` : "");

  try {
    const res = await fetch(CONFIG.submitUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site: PICK_SITE, client: CLIENT, idea, name: "" })
    });
    if (!res.ok) throw new Error("relay " + res.status);
    drawPicked(wrap, { date: opt.date, time: opt.time || "" });
    setShootHeading("Next shoot", "Your pick is in", false, opt);
  } catch (err) {
    console.error("pick submit failed:", err);
    msg.textContent = "Could not send that right now. Try again in a minute.";
    buttons.forEach((b) => { b.disabled = false; });
    if (send) send.disabled = false;
  }
}

function drawPicked(wrap, chosen) {
  wrap.innerHTML = `
    <div class="pick-done">
      <p class="pick-kicker">Your pick is in</p>
      <div class="shoot-date">${esc(longDate(chosen.date))}${chosen.time ? " · " + esc(chosen.time) : ""}</div>
      <p class="pick-meta">Thanks. We confirm it shortly and this page fills in with the full details.</p>
    </div>
  `;
}

function longDate(iso) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });
}

function renderFilmPlan(plan) {
  const list = $("plan-list");
  list.innerHTML = "";
  if (!plan || !plan.items || !plan.items.length) {
    list.innerHTML = `<li><span class="plan-what muted">Shot list for the next shoot lands here soon.</span></li>`;
    return;
  }
  if (plan.month) {
    $("filmplan-title").textContent = "What we film in " + plan.month;
  }
  plan.items.forEach((item, i) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="plan-num">${String(i + 1).padStart(2, "0")}</span>
      <span>
        <span class="plan-what">${esc(item.what)}</span>
        ${item.note ? `<div class="plan-note">${esc(item.note)}</div>` : ""}
      </span>
    `;
    list.appendChild(li);
  });
}

function bar(label, v) {
  if (!v || !v.total) return "";
  // a total typed before a done would otherwise divide by nothing
  const done = Number(v.done) || 0;
  const pct = Math.min(100, Math.round((done / v.total) * 100));
  return `
    <div class="progress-row">
      <span class="plabel">${esc(label)}</span>
      <span class="bar"><i style="width:${pct}%"></i></span>
      <span class="pcount">${done} / ${v.total}</span>
    </div>
  `;
}

/* The finished work, month by month. Files are listed from storage
   rather than from the data file, so a month is right the moment
   something is added to it and there is nothing to keep in step.

   Each month opens on a tap and fetches only then, so a client with a
   year of deliveries does not pay for twelve lists to see one. */
function renderDeliveries(deliveries) {
  const wrap = $("doc-grid");
  if (!deliveries.length) return;

  const box = document.createElement("div");
  box.className = "delivery-list";

  for (const d of deliveries.filter((x) => x && x.month)) {
    const item = document.createElement("div");
    item.className = "delivery";

    const head = document.createElement("button");
    head.type = "button";
    head.className = "delivery-head";
    head.innerHTML = `
      <span class="delivery-month">${esc(d.label || d.month)}</span>
      <span class="delivery-count"></span>
      <svg class="delivery-arrow" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.6"
              stroke-linecap="round" stroke-linejoin="round"></path>
      </svg>
    `;

    const body = document.createElement("div");
    body.className = "delivery-body";
    body.hidden = true;

    if (d.note) {
      const note = document.createElement("p");
      note.className = "delivery-note";
      note.textContent = d.note;
      body.appendChild(note);
    }

    const files = document.createElement("div");
    files.className = "delivery-files";
    files.innerHTML = `<p class="muted">Loading...</p>`;
    body.appendChild(files);

    let loaded = false;
    head.addEventListener("click", async () => {
      const open = head.getAttribute("aria-expanded") !== "true";
      head.setAttribute("aria-expanded", open ? "true" : "false");
      head.classList.toggle("open", open);
      body.hidden = !open;
      if (open && !loaded) {
        loaded = true;
        await fillDelivery(d.month, files, head.querySelector(".delivery-count"));
      }
    });

    item.append(head, body);
    box.appendChild(item);
  }

  wrap.appendChild(box);
}

async function fillDelivery(month, files, counter) {
  try {
    const res = await fetch(
      `${CONFIG.submitUrl}/delivery?client=${encodeURIComponent(CLIENT)}&month=${encodeURIComponent(month)}`,
      { cache: "no-store" }
    );
    if (!res.ok) throw new Error(String(res.status));
    const list = (await res.json()).files || [];

    if (!list.length) {
      files.innerHTML = `<p class="muted">Nothing here yet.</p>`;
      return;
    }

    counter.textContent = list.length + (list.length === 1 ? " file" : " files");
    files.innerHTML = "";

    const href = (name) => `${CONFIG.submitUrl}/file?client=${encodeURIComponent(CLIENT)}` +
      `&month=${encodeURIComponent(month)}&name=${encodeURIComponent(name)}`;

    for (const f of list) {
      const a = document.createElement("a");
      a.className = "delivery-file";
      a.href = href(f.name);
      a.innerHTML = `
        <span class="delivery-name">${esc(f.name)}</span>
        <span class="delivery-size">${esc(readableSize(f.size))}</span>
      `;
      if (!REEL_VIDEO.test(f.name)) { files.appendChild(a); continue; }

      // a film can be watched here, and written on where something should change
      const row = document.createElement("div");
      row.className = "delivery-row";
      const watch = document.createElement("button");
      watch.type = "button";
      watch.className = "delivery-watch";
      watch.textContent = "Watch and comment";
      watch.addEventListener("click", () => openFilm({ month, name: f.name, url: href(f.name) }));
      row.append(a, watch);
      files.appendChild(row);
    }

    // always, including for a single file: a row that happens to be a
    // link does not read as something you can take away
    files.appendChild(downloadAll(list, href));
  } catch (err) {
    console.error("delivery load failed:", err);
    files.innerHTML = `<p class="muted">Could not load these right now.</p>`;
  }
}

/* Starts every file, one after another, rather than handing over a zip.
   A zip would have to be built somewhere, and building one out of
   gigabytes of video is exactly the kind of work that does not belong
   in front of a waiting client. Browsers ask once whether to allow
   several downloads, then get on with it. */
function downloadAll(list, href) {
  const wrap = document.createElement("div");
  wrap.className = "delivery-all";

  const many = list.length > 1;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-send";
  btn.textContent = many ? "Download all " + list.length : "Download";

  const note = document.createElement("span");
  note.className = "delivery-size";

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    for (let i = 0; i < list.length; i++) {
      if (many) note.textContent = "Starting " + (i + 1) + " of " + list.length;
      const a = document.createElement("a");
      a.href = href(list[i].name);
      a.download = list[i].name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // spaced out, or the browser treats the burst as a popup
      if (many) await new Promise((r) => setTimeout(r, 700));
    }
    note.textContent = many
      ? "All " + list.length + " started. Check your downloads."
      : "Started. Check your downloads.";
    btn.disabled = false;
  });

  wrap.append(btn, note);
  return wrap;
}

function readableSize(bytes) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? mb.toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
}

function renderDocs(docs, deliveries) {
  const wrap = $("doc-grid");
  wrap.innerHTML = "";

  renderDeliveries(deliveries || []);

  if (!docs.length) {
    if (!(deliveries || []).length) {
      wrap.innerHTML = `<p class="muted">Contracts and finished work appear here as they are ready.</p>`;
    }
    return;
  }

  for (const doc of docs) {
    const a = document.createElement("a");
    a.className = "doc-card" + (doc.url ? "" : " pending");
    if (doc.url) {
      a.href = doc.url;
      a.target = "_blank";
      a.rel = "noopener";
    }
    a.innerHTML = `
      <div class="doc-type">${esc(doc.type || "File")}</div>
      <div class="doc-title">${esc(doc.title)}</div>
      <div class="doc-note">${esc(doc.note || "")}${doc.url ? "" : " · link coming soon"}</div>
    `;
    wrap.appendChild(a);
  }
}

function renderInvoices(invoices) {
  const tbody = $("invoice-rows");
  tbody.innerHTML = "";
  if (!invoices.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="muted">No invoices yet.</td></tr>`;
    return;
  }
  for (const inv of invoices) {
    const cls = ["paid", "open", "upcoming"].includes(inv.status) ? inv.status : "upcoming";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${esc(inv.number)}</td>
      <td>${esc(inv.period)}</td>
      <td>${esc(inv.issued || "")}</td>
      <td><span class="pill ${cls}">${esc(inv.status)}</span></td>
      <td>${inv.url ? `<a href="${esc(inv.url)}" target="_blank" rel="noopener">View</a>` : ""}</td>
    `;
    tbody.appendChild(tr);
  }
}

/* The foot of every portal is the studio's name alone. It used to read
   "CLIENT x NOIR AU NOIR", but the client's name is already in the bar at
   the top, and saying it twice added nothing. */
function renderFooter() {
  $("contact-line").textContent = "NOIR AU NOIR";

  /* The line under it, asking whether they had questions and giving an
     address, is gone too. Removed rather than left alone, because a page
     cached from before that change still carries it in its markup. */
  const line = document.querySelector(".footer .muted");
  if (line) line.remove();
}

function esc(s) {
  const div = document.createElement("div");
  div.textContent = s == null ? "" : String(s);
  return div.innerHTML;
}


/* ============ ONE TAKE REELS ============ */
/* The whole page, for a client who bought a batch of one take reels.
   No posting plan, no months, no tabs: their reels, month by month,
   in a row you swipe through, each with a download under it.

   The films are read straight from the delivery store, so a reel is
   here the moment it is uploaded, with nothing to publish. */

const REEL_VIDEO = /\.(mp4|mov|m4v|webm)$/i;
const REEL_PICTURE = /\.(jpe?g|png|webp|heic|heif)$/i;

function reelMonthName(month) {
  const [y, m] = String(month).split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  return isNaN(d.getTime()) ? month : d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/* One take reels, delivered the way an event gallery is: every reel in
   a grid that keeps its own shape, opened large in the same glass box,
   downloaded one by one or all at once, and the next shoot one tap
   away at the end. No sign-in: the client is the only one who has this
   address. The reels come from the deliveries, month by month, newest
   first, so the editor's uploads need nothing new. */
async function setupReelsOnly(data) {
  document.body.classList.add("reels-only", "event-only");

  const shell = document.querySelector(".pt-shell");
  if (!shell) return;
  // the tabbed pages are not for this client at all
  for (const view of shell.querySelectorAll(".pt-view")) view.hidden = true;

  const page = document.createElement("div");
  page.className = "ev";
  page.innerHTML = `
    <div class="pt-intro">
      <div>
        <p class="pt-eyebrow" id="ev-eyebrow">Your reels</p>
        <p class="pt-lede" id="ev-lede">Loading your reels...</p>
      </div>
    </div>
    <div id="ev-body"></div>`;
  shell.appendChild(page);

  const months = [...new Set((data.deliveries || []).map((d) => d.month).filter(Boolean))]
    .sort().reverse();

  const found = await Promise.all(months.map(async (month) => {
    try {
      const res = await fetch(
        `${CONFIG.submitUrl}/delivery?client=${encodeURIComponent(CLIENT)}&month=${encodeURIComponent(month)}`,
        { cache: "no-store" });
      if (!res.ok) return { month, files: [] };
      const files = ((await res.json()).files || [])
        .filter((f) => REEL_VIDEO.test(f.name) || REEL_PICTURE.test(f.name));
      return { month, files };
    } catch (err) {
      console.error("reels for " + month + " failed:", err);
      return { month, files: [] };
    }
  }));

  const filled = found.filter((m) => m.files.length);
  const body = $("ev-body");

  if (!filled.length) {
    const next = data.nextShoot && data.nextShoot.date
      ? " We film on " + new Date(data.nextShoot.date + "T00:00:00").toLocaleDateString("en-GB",
          { weekday: "long", day: "numeric", month: "long" }) + "."
      : "";
    $("ev-lede").textContent = "Your reels land here as soon as they are edited." + next;
    return;
  }

  // one list for the glass box, so its arrows run through every reel
  evPhotos = [];
  const groups = filled.map((m) => {
    const entry = (data.deliveries || []).find((d) => d.month === m.month) || {};
    const items = m.files.map((f) => {
      const film = REEL_VIDEO.test(f.name);
      // upright until the film says otherwise, which nearly every reel is
      const p = { name: f.name, month: m.month, url: fileUrl({ month: m.month, name: f.name }),
        kind: film ? "film" : "picture", w: film ? 1080 : 1080, h: film ? 1920 : 1350 };
      evPhotos.push(p);
      return p;
    });
    return { label: entry.label || reelMonthName(m.month), items };
  });

  const films = evPhotos.filter(evIsFilm).length;
  const count = films
    ? films + (films === 1 ? " reel" : " reels")
    : evPhotos.length + (evPhotos.length === 1 ? " file" : " files");
  $("ev-lede").textContent = count + ". Tap one to watch it large and download it.";
  // one delivery names its month at the top; several each get their own
  if (groups.length === 1) $("ev-eyebrow").textContent = groups[0].label;

  for (const g of groups) {
    if (groups.length > 1) {
      const head = document.createElement("p");
      head.className = "pt-eyebrow ev-month";
      head.textContent = g.label;
      body.appendChild(head);
    }
    const grid = document.createElement("div");
    grid.className = "ev-grid";
    g.items.forEach((p) => grid.appendChild(reelTile(p, grid, g.items)));
    grid._items = g.items;
    body.appendChild(grid);
  }

  const end = document.createElement("div");
  end.className = "ev-end";
  const all = document.createElement("button");
  all.type = "button";
  all.className = "ev-go";
  all.textContent = "Download all";
  all.addEventListener("click", () => downloadAllReels(all));
  const niche = /^(restaurant|tattoo|interview)$/.test(data.reelsNiche || "") ? data.reelsNiche : "";
  const book = document.createElement("a");
  book.className = "ev-ghost";
  book.href = "../reels/" + (niche ? niche + "/" : "") + "#lock";
  book.textContent = "Book next shoot";
  end.append(all, book);
  body.appendChild(end);
  // a client who is also a partner can pass the work on, with their link
  if (/^[a-z0-9][a-z0-9-]{1,39}$/.test(data.partner || "")) body.appendChild(reelsInvite(data.partner, niche));
  body.insertAdjacentHTML("beforeend", '<p class="ev-by">Filmed by Noir au Noir.</p>');

  layReels();
  let soon = 0;
  addEventListener("resize", () => { clearTimeout(soon); soon = setTimeout(layReels, 120); });
  buildEventBox();
}

/* "Know someone who wants this?" opens their own link to the reels page
   for their trade, and the deal in one sentence. On a phone it hands
   the link straight to the share sheet, so it lands in a chat. */
function reelsInvite(partner, niche) {
  const url = location.origin + "/reels/" + (niche ? niche + "/" : "") + "#" + partner;
  const wrap = document.createElement("div");
  wrap.className = "ev-invite";

  const open = document.createElement("button");
  open.type = "button";
  open.className = "ev-invite-open";
  open.textContent = niche === "tattoo" ? "Know an artist who wants this?" : "Know someone who wants this?";

  const box = document.createElement("div");
  box.className = "ev-invite-box";
  box.hidden = true;
  const line = document.createElement("p");
  line.textContent = "Send them your link. When they book, you get 20% of what they pay us for their first 12 months.";
  const code = document.createElement("code");
  code.textContent = url.replace(/^https?:\/\//, "");
  const send = document.createElement("button");
  send.type = "button";
  send.className = "ev-go";
  send.textContent = navigator.share ? "Send your link" : "Copy your link";
  send.addEventListener("click", async () => {
    if (navigator.share) {
      try { await navigator.share({ title: "Noir au Noir", text: "The reels I get filmed:", url }); } catch { /* closed */ }
      return;
    }
    let done = false;
    try { await navigator.clipboard.writeText(url); done = true; } catch { /* shown below */ }
    send.textContent = done ? "Copied" : "Hold the link to copy it";
    setTimeout(() => { send.textContent = "Copy your link"; }, 1800);
  });
  box.append(line, code, send);

  open.addEventListener("click", () => {
    box.hidden = !box.hidden;
    open.setAttribute("aria-expanded", String(!box.hidden));
  });
  open.setAttribute("aria-expanded", "false");
  wrap.append(open, box);
  return wrap;
}

function layReels() {
  for (const grid of document.querySelectorAll(".ev-grid")) {
    if (grid._items) layGrid(grid, grid._items);
  }
}

function reelTile(p, grid, items) {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "ev-tile";
  const at = evPhotos.indexOf(p);
  tile.setAttribute("aria-label", (evIsFilm(p) ? "Reel " : "File ") + (at + 1) + " of " + evPhotos.length);

  if (evIsFilm(p)) {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.loop = true; v.preload = "metadata";
    // only as it scrolls near: a month of reels all asking at once is slow
    reelSoon(tile, () => { v.src = p.url + "#t=0.1"; });
    // the real shape, once the film has said it, and the grid follows
    v.addEventListener("loadedmetadata", () => {
      if (!v.videoWidth || !v.videoHeight) return;
      if (v.videoWidth === p.w && v.videoHeight === p.h) return;
      p.w = v.videoWidth; p.h = v.videoHeight;
      clearTimeout(layReels.soon);
      layReels.soon = setTimeout(layReels, 80);
    });
    /* A phone plays only so many films on one page and leaves the rest
       black. So there each tile keeps a still of its first frame and lets
       its film go; the glass box plays the real one. */
    if (!matchMedia("(hover: hover)").matches) {
      v.addEventListener("loadeddata", () => {
        try {
          const still = document.createElement("canvas");
          still.width = v.videoWidth; still.height = v.videoHeight;
          still.getContext("2d").drawImage(v, 0, 0);
          v.replaceWith(still);
          v.removeAttribute("src");
          v.load();
        } catch { /* the film stays, which is only slower */ }
      }, { once: true });
    }
    // a quiet preview under the pointer on a computer; a phone just taps
    if (matchMedia("(hover: hover)").matches) {
      tile.addEventListener("mouseenter", () => v.play().catch(() => {}));
      tile.addEventListener("mouseleave", () => { v.pause(); try { v.currentTime = 0.1; } catch { /* not loaded yet */ } });
    }
    tile.appendChild(v);
    tile.insertAdjacentHTML("beforeend", '<span class="ev-play" aria-hidden="true">&#9654;</span>');
  } else {
    const img = document.createElement("img");
    img.src = p.url;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("load", () => {
      if (!img.naturalWidth || (img.naturalWidth === p.w && img.naturalHeight === p.h)) return;
      p.w = img.naturalWidth; p.h = img.naturalHeight;
      clearTimeout(layReels.soon);
      layReels.soon = setTimeout(layReels, 80);
    });
    img.addEventListener("error", () => img.remove());
    tile.appendChild(img);
  }
  tile.addEventListener("click", () => showEventPhoto(evPhotos.indexOf(p)));
  return tile;
}

/* Runs `start` once the tile is within a screen of being seen. */
let reelWatch = null;
function reelSoon(tile, start) {
  if (!("IntersectionObserver" in window)) { start(); return; }
  if (!reelWatch) {
    reelWatch = new IntersectionObserver((seen) => {
      for (const s of seen) {
        if (!s.isIntersecting) continue;
        reelWatch.unobserve(s.target);
        s.target._start();
      }
    }, { rootMargin: "100% 0px" });
  }
  tile._start = start;
  reelWatch.observe(tile);
}

/* Every reel at once. A computer takes them as ordinary downloads, one
   after another (the browser may ask once whether that is all right).
   A phone cannot be handed several films in one go without holding all
   of them in memory, so there it is one reel per tap, each straight to
   the share sheet where Save Video puts it in Photos. */
let reelsAllAt = 0;
let reelsAllHeld = null;

async function downloadAllReels(btn) {
  if (btn.dataset.busy) return;
  const items = evPhotos;
  const phone = matchMedia("(pointer: coarse)").matches;

  if (!phone) {
    btn.dataset.busy = "1";
    btn.disabled = true;
    for (let k = 0; k < items.length; k++) {
      btn.textContent = "Downloading " + (k + 1) + " / " + items.length;
      const frame = document.createElement("iframe");
      frame.hidden = true;
      frame.src = evSrc(items[k]);
      document.body.appendChild(frame);
      // left in place for a while: taking it away early can stop the file
      setTimeout(() => frame.remove(), 300000);
      await new Promise((r) => setTimeout(r, 1500));
    }
    delete btn.dataset.busy;
    btn.disabled = false;
    btn.textContent = "All " + items.length + " downloading";
    setTimeout(() => { btn.textContent = "Download all"; }, 4000);
    return;
  }

  if (reelsAllAt >= items.length) reelsAllAt = 0;
  const k = reelsAllAt;
  const p = items[k];
  const next = () => {
    reelsAllHeld = null;
    reelsAllAt = k + 1;
    btn.textContent = reelsAllAt >= items.length
      ? "All " + items.length + " saved"
      : "Save reel " + (reelsAllAt + 1) + " of " + items.length;
  };

  if (reelsAllHeld && reelsAllHeld.k === k) {
    try { await navigator.share({ files: [reelsAllHeld.file] }); next(); }
    catch { btn.textContent = "Save reel " + (k + 1) + " of " + items.length; }
    return;
  }

  btn.dataset.busy = "1";
  btn.textContent = "Preparing " + (k + 1) + " of " + items.length;
  try {
    const res = await fetch(evSrc(p));
    if (!res.ok || !res.body) throw new Error("status " + res.status);
    const total = Number(res.headers.get("Content-Length")) || 0;
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (total) btn.textContent = "Preparing " + (k + 1) + " of " + items.length + ", " + Math.min(99, Math.round(got / total * 100)) + "%";
    }
    const file = new File(parts, p.name, { type: res.headers.get("Content-Type") || "video/mp4" });
    delete btn.dataset.busy;
    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) throw new Error("no share sheet");
    reelsAllHeld = { k, file };
    try { await navigator.share({ files: [file] }); next(); }
    // the tap went stale while it loaded: the reel is here, one more tap saves it
    catch { btn.textContent = "Save reel " + (k + 1) + " of " + items.length; }
  } catch (err) {
    console.error("could not prepare the reel:", err);
    delete btn.dataset.busy;
    // the plain way, one reel per tap, which every phone understands
    location.href = evSrc(p);
    next();
  }
}

/* ============ AN EVENT ============ */
/* The whole page, for an event. The client sends this one address to
   everybody who was there. A guest leaves a name and an email, then
   scrolls every photo in a grid that keeps each one's own shape, opens
   any of them large, and downloads the ones they want.

   Each photo is three files in the client's deliveries: the original
   (month "event"), a large view ("event-v") and a small one for the grid
   ("event-t"), the last two made by the editor when it uploads. The list
   and each photo's shape are in the plan (data.event.photos), so the
   grid is laid out before a single picture has loaded.

   The sign-in is a gate on this page, kept in this browser once passed.
   It tells the studio who came; it does not lock the files. */
const EV_MONTH = "event";
const evUrl = (name, size) =>
  `${CONFIG.submitUrl}/file?client=${encodeURIComponent(CLIENT)}` +
  `&month=${EV_MONTH}${size ? "-" + size : ""}&name=${encodeURIComponent(name)}`;
const evJpg = (p, size) => evUrl(p.name.replace(/\.[^.]+$/, "") + ".jpg", size);
const evIsFilm = (p) => p.kind === "film";
// a delivered reel carries its own address; an event photo is found by
// name, with a small and a large copy made when it was uploaded
const evSrc = (p) => p.url || evUrl(p.name);
const evSmall = (p) => p.url || evJpg(p, "t");
const evLarge = (p) => p.url || evJpg(p, "v");

let evPhotos = [];
let evAt = 0;

function setupEventOnly(data) {
  document.body.classList.add("reels-only", "event-only");
  const shell = document.querySelector(".pt-shell");
  if (!shell) return;
  for (const view of shell.querySelectorAll(".pt-view")) view.hidden = true;

  const ev = data.event || {};
  evPhotos = (ev.photos || []).filter((p) => p && p.name && p.w > 0 && p.h > 0);
  const day = ev.date
    ? new Date(ev.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : "";

  // the bar at the top already carries the client's name, so a title is
  // only shown when the event has one of its own
  const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const ownTitle = ev.title && !same(ev.title, data.name);

  const page = document.createElement("div");
  page.className = "ev";
  page.innerHTML = `
    <div class="pt-intro">
      <div>
        <p class="pt-eyebrow">${esc(day || "The photos")}</p>
        ${ownTitle ? `<h1 class="pt-display">${esc(ev.title)}</h1>` : ""}
        <p class="pt-lede" id="ev-lede"></p>
      </div>
    </div>
    <form class="pt-pane ev-gate" id="ev-gate" hidden novalidate>
      <p class="ev-gate-title">Who's looking?</p>
      <p class="muted">Leave your name and email and the photos open.</p>
      <label class="field"><span>Your name</span><input id="ev-name" type="text" autocomplete="name" maxlength="80" required></label>
      <label class="field"><span>Your email</span><input id="ev-email" type="email" autocomplete="email" maxlength="120" required></label>
      <input id="ev-website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">
      <button class="ev-go" type="submit" id="ev-go">See the photos</button>
      <p class="ev-msg" id="ev-msg" role="status"></p>
      <p class="privacy-line" style="font-size:0.74rem;color:var(--dim);line-height:1.6">
        Your name and email go to Noir au Noir, who made these photos, so we know who was there and
        can reach you about them. Want them removed? <a href="mailto:info@noiraunoir.com" style="color:inherit">Ask</a>.
      </p>
    </form>
    <div id="ev-body" hidden>
      <div class="ev-grid" id="ev-grid"></div>
      <p class="ev-by">Photos by Noir au Noir. <a href="../call/">Book a call</a></p>
    </div>`;
  shell.appendChild(page);

  if (!evPhotos.length) {
    $("ev-lede").textContent = "The photos land here as soon as they are edited.";
    return;
  }

  let known = false;
  try { known = !!localStorage.getItem("noir-event:" + CLIENT); } catch { /* asked again next time */ }
  if (known) openEvent();
  else {
    $("ev-lede").textContent = evPhotos.length + (evPhotos.length === 1 ? " photo" : " photos") + " from the day.";
    $("ev-gate").hidden = false;
    $("ev-gate").addEventListener("submit", joinEvent);
  }
}

async function joinEvent(e) {
  e.preventDefault();
  const msg = $("ev-msg");
  const name = $("ev-name").value.trim();
  const email = $("ev-email").value.trim();
  if (name.length < 2) { msg.textContent = "Your name, so we know who you are."; $("ev-name").focus(); return; }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) { msg.textContent = "That email doesn't look complete."; $("ev-email").focus(); return; }

  const btn = $("ev-go");
  btn.disabled = true;
  msg.textContent = "";
  try {
    const res = await fetch(`${CONFIG.submitUrl}/event/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client: CLIENT, name, email, website: $("ev-website").value })
    });
    if (res.status === 400) {
      msg.textContent = (await res.json()).error || "Check your name and email.";
      btn.disabled = false;
      return;
    }
    // anything else (the relay busy or down) must not keep a guest from the photos
  } catch { /* the same: let them in */ }

  try { localStorage.setItem("noir-event:" + CLIENT, JSON.stringify({ name, email })); } catch { /* asked again next time */ }
  openEvent();
}

function openEvent() {
  $("ev-gate").hidden = true;
  $("ev-body").hidden = false;
  $("ev-lede").textContent = evPhotos.length + (evPhotos.length === 1 ? " photo" : " photos") +
    ". Tap one to see it large and download it.";

  const grid = $("ev-grid");
  grid.innerHTML = "";
  evPhotos.forEach((p, i) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "ev-tile";
    tile.setAttribute("aria-label", "Photo " + (i + 1) + " of " + evPhotos.length);
    if (evIsFilm(p)) {
      const v = document.createElement("video");
      v.src = evUrl(p.name) + "#t=0.1";
      v.muted = true; v.playsInline = true; v.preload = "metadata";
      tile.appendChild(v);
      tile.insertAdjacentHTML("beforeend", '<span class="ev-play" aria-hidden="true">&#9654;</span>');
    } else {
      const img = document.createElement("img");
      img.src = evJpg(p, "t");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      // a small file that is missing leaves a quiet tile, not a broken picture
      img.addEventListener("error", () => img.remove());
      tile.appendChild(img);
    }
    tile.addEventListener("click", () => showEventPhoto(i));
    grid.appendChild(tile);
  });

  layEvent();
  let soon = 0;
  addEventListener("resize", () => { clearTimeout(soon); soon = setTimeout(layEvent, 120); });
  buildEventBox();
}

/* Rows of equal height, each photo as wide as its shape asks, every
   full row stretched to the edge. The last row keeps the usual height
   rather than blowing two photos up to fill the line. */
function layEvent() {
  const grid = $("ev-grid");
  if (grid) layGrid(grid, evPhotos);
}

function layGrid(grid, items) {
  const width = grid.clientWidth;
  const gap = 8; // the same gap the stylesheet gives .ev-grid
  const aim = width < 640 ? 180 : 250; // three upright photos to a row on a phone, not four
  const tiles = [...grid.children];

  let row = [], sum = 0;
  const flush = (last) => {
    if (!row.length) return;
    const room = width - gap * (row.length - 1);
    const h = last ? Math.min(aim, room / sum) : room / sum;
    let used = 0;
    row.forEach((t, k) => {
      // the last one in a full row takes what is left, so rounding never wraps the row
      const w = (!last && k === row.length - 1) ? room - used : Math.floor(t._r * h);
      used += w;
      t.style.width = w + "px";
      t.style.height = Math.round(h) + "px";
    });
    row = []; sum = 0;
  };

  tiles.forEach((t, i) => {
    const p = items[i];
    t._r = p.w / p.h;
    row.push(t);
    sum += t._r;
    if (sum * aim + gap * (row.length - 1) >= width) flush(false);
  });
  flush(true);
}

/* One photo, large, in a glass box over the dimmed gallery rather than
   across the whole screen. The box is sized from the photo's own shape,
   so it is the right size at once: the small picture, already on the
   device, fills it, and the large view replaces it when it has arrived. */
function buildEventBox() {
  if ($("ev-box")) return;
  const box = document.createElement("div");
  box.className = "ev-box";
  box.id = "ev-box";
  box.hidden = true;
  box.innerHTML = `
    <button type="button" class="ev-arrow prev" id="ev-prev" aria-label="Previous">&larr;</button>
    <div class="ev-card" role="dialog" aria-modal="true" aria-label="Photo">
      <div class="ev-top">
        <span id="ev-count"></span>
        <button type="button" class="ev-x" id="ev-x" aria-label="Close">&times;</button>
      </div>
      <div class="ev-stage" id="ev-stage"></div>
      <div class="ev-bar">
        <button type="button" class="ev-ghost" id="ev-note" hidden>Change something</button>
        <a class="ev-get" id="ev-get" href="#">Download</a>
      </div>
    </div>
    <button type="button" class="ev-arrow next" id="ev-next" aria-label="Next">&rarr;</button>`;
  document.body.appendChild(box);

  $("ev-x").addEventListener("click", closeEventPhoto);
  $("ev-get").addEventListener("click", getEventPhoto);
  $("ev-note").addEventListener("click", () => { const p = evPhotos[evAt]; closeEventPhoto(); openFilm(p); });
  $("ev-prev").addEventListener("click", () => showEventPhoto(evAt - 1));
  $("ev-next").addEventListener("click", () => showEventPhoto(evAt + 1));
  // a click on the dimmed gallery around the box closes it
  box.addEventListener("click", (e) => { if (e.target === box) closeEventPhoto(); });
  addEventListener("resize", () => { if (!box.hidden) sizeEventPhoto(); });
  addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "Escape") closeEventPhoto();
    if (e.key === "ArrowLeft") showEventPhoto(evAt - 1);
    if (e.key === "ArrowRight") showEventPhoto(evAt + 1);
  });

  // a swipe left or right moves on, the way a phone's own photos do
  let from = null;
  box.addEventListener("touchstart", (e) => { from = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    if (from === null) return;
    const dx = e.changedTouches[0].clientX - from;
    from = null;
    if (Math.abs(dx) > 50) showEventPhoto(evAt + (dx < 0 ? 1 : -1));
  });
}

function showEventPhoto(i) {
  if (i < 0 || i >= evPhotos.length) return;
  evAt = i;
  const p = evPhotos[i];
  const stage = $("ev-stage");
  stage.innerHTML = "";

  if (evIsFilm(p)) {
    const v = document.createElement("video");
    v.src = evSrc(p);
    v.controls = true; v.playsInline = true; v.autoplay = true;
    stage.appendChild(v);
  } else {
    const img = document.createElement("img");
    img.alt = "";
    img.src = evSmall(p);
    const big = new Image();
    big.onload = () => { if (evAt === i) img.src = big.src; };
    big.src = evLarge(p);
    stage.appendChild(img);
  }

  sizeEventPhoto();
  if (!evHeld || evHeld.i !== i) { evHeld = null; $("ev-get").textContent = "Download"; }
  $("ev-count").textContent = (i + 1) + " / " + evPhotos.length;
  $("ev-get").href = evSrc(p);
  // only on a client's own delivery: event guests are not asked for edits
  $("ev-note").hidden = !(p.month && evIsFilm(p));
  $("ev-prev").disabled = i === 0;
  $("ev-next").disabled = i === evPhotos.length - 1;
  $("ev-box").hidden = false;
  document.documentElement.style.overflow = "hidden";
}

/* Getting the photo. Sending the browser to the file's address and hoping
   it saves it works on a computer and fails quietly on many phones and
   inside apps. So the page fetches the photo itself, showing how far it
   is, and then hands it over the way the device expects: a phone gets
   its own share sheet, where Save Image puts it in Photos; a computer
   gets a file saved under the photo's own name.

   A phone only opens the share sheet on a tap, and a tap goes stale
   while a large photo loads. When that happens the button turns into
   "Save photo" and the second tap, with the photo already here, opens
   it at once. A film is too large to hold in memory, so it still goes
   by its address. */
let evHeld = null; // { i, file }: a photo fetched and waiting for a tap

async function getEventPhoto(e) {
  const i = evAt;
  const p = evPhotos[i];
  if (!p || evIsFilm(p)) return; // the link's own address does it
  e.preventDefault();

  const btn = $("ev-get");
  if (btn.dataset.busy) return;
  if (evHeld && evHeld.i === i) { handOver(evHeld.file, i); return; }

  btn.dataset.busy = "1";
  btn.textContent = "Preparing...";
  try {
    const res = await fetch(evSrc(p));
    if (!res.ok || !res.body) throw new Error("status " + res.status);
    const total = Number(res.headers.get("Content-Length")) || 0;
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (total && evAt === i) btn.textContent = "Preparing " + Math.min(99, Math.round(got / total * 100)) + "%";
    }
    const type = res.headers.get("Content-Type") || "image/jpeg";
    const file = new File(parts, p.name, { type });
    delete btn.dataset.busy;
    if (evAt !== i) return; // they moved on to another photo
    evHeld = { i, file };
    handOver(file, i);
  } catch (err) {
    console.error("could not fetch the photo:", err);
    delete btn.dataset.busy;
    btn.textContent = "Download";
    // the old way, which is still better than nothing
    location.href = evSrc(p);
  }
}

async function handOver(file, i) {
  const btn = $("ev-get");
  const settle = (text) => {
    btn.textContent = text;
    setTimeout(() => { if (evAt === i && !btn.dataset.busy) btn.textContent = evHeld && evHeld.i === i ? "Save photo" : "Download"; }, 2200);
  };
  const phone = matchMedia("(pointer: coarse)").matches;

  if (phone && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      settle("Saved");
    } catch (err) {
      // closed without choosing, or the tap went stale while it loaded:
      // either way the photo is here, and one more tap opens the sheet
      btn.textContent = "Save photo";
    }
    return;
  }

  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  evHeld = null;
  settle("Downloaded");
}

/* The size of the photo inside the box. On a computer the whole box
   takes about three quarters of the window's height, so there is air
   around it and the gallery shows behind; a phone uses what it has. */
function sizeEventPhoto() {
  const p = evPhotos[evAt];
  const shown = $("ev-stage") && $("ev-stage").firstElementChild;
  if (!p || !shown) return;
  const phone = innerWidth < 640;
  const bars = 150; // the counter, the button and the box's own padding
  const maxW = phone ? innerWidth - 44 : Math.min(innerWidth * 0.62, 1100);
  const maxH = phone ? innerHeight - 230 : innerHeight * 0.76 - bars;
  const scale = Math.min(maxW / p.w, maxH / p.h);
  shown.style.width = Math.max(120, Math.round(p.w * scale)) + "px";
  shown.style.height = Math.max(90, Math.round(p.h * scale)) + "px";
}

function closeEventPhoto() {
  $("ev-box").hidden = true;
  $("ev-stage").innerHTML = "";
  document.documentElement.style.overflow = "";
}

/* ============ ASKING FOR A CHANGE ============ */
/* The film, and next to it one field. Starting to type stops the film,
   so the note lands on the second they were looking at. */
function openFilm({ month, name, url }) {
  const box = document.createElement("div");
  box.className = "ev-box film-box";
  box.innerHTML = `
    <div class="ev-card" role="dialog" aria-modal="true" aria-label="Watch and comment">
      <div class="ev-top"><span class="film-name">${esc(name)}</span>
        <button type="button" class="ev-x" aria-label="Close">&times;</button></div>
      <div class="film-body">
        <video controls playsinline preload="metadata"></video>
        <div class="film-side">
          <p class="film-how">Stop the film where something should change and write it down. We get it straight away.</p>
          <form>
            <label class="field"><span>At <b class="film-time">0:00</b></span>
              <textarea rows="3" maxlength="500" placeholder="Cut this part a little shorter"></textarea></label>
            <button class="ev-go">Send</button>
            <p class="ev-msg" role="status"></p>
          </form>
          <div class="film-notes"></div>
        </div>
      </div>
    </div>`;
  const v = box.querySelector("video");
  const area = box.querySelector("textarea");
  const msg = box.querySelector(".ev-msg");
  const send = box.querySelector(".ev-go");
  const clock = (n) => Math.floor(n / 60) + ":" + String(Math.floor(n) % 60).padStart(2, "0");
  const showTime = () => { box.querySelector(".film-time").textContent = clock(v.currentTime || 0); };
  v.src = url;
  v.addEventListener("timeupdate", showTime);
  v.addEventListener("seeked", showTime);
  v.addEventListener("error", () => { msg.textContent = "This film does not play here. Download it, and write the time in your note."; });
  area.addEventListener("focus", () => v.pause());

  const list = async () => {
    try {
      const res = await fetch(CONFIG.submitUrl + "/notes?client=" + encodeURIComponent(CLIENT) + "&month=" + encodeURIComponent(month) + "&name=" + encodeURIComponent(name), { cache: "no-store" });
      if (!res.ok) return;
      const notes = (await res.json()).notes || [];
      const wrap = box.querySelector(".film-notes");
      wrap.innerHTML = notes.length ? '<p class="film-how">What you asked</p>' : "";
      for (const n of notes) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "film-note" + (n.done ? " done" : "");
        b.innerHTML = "<b>" + clock(n.at) + "</b><span>" + esc(n.text) + (n.done ? " <i>Done</i>" : "") + "</span>";
        b.addEventListener("click", () => { v.pause(); v.currentTime = n.at; });
        wrap.appendChild(b);
      }
    } catch { /* writing still works without the list */ }
  };

  box.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = area.value.trim();
    if (!text) { msg.textContent = "Write what should change first."; area.focus(); return; }
    send.disabled = true;
    msg.textContent = "Sending...";
    try {
      const res = await fetch(CONFIG.submitUrl + "/note", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client: CLIENT, month, name, at: v.currentTime || 0, text })
      });
      if (!res.ok) throw new Error(String(res.status));
      area.value = "";
      msg.textContent = "Sent. We will look at it.";
      list();
    } catch (err) {
      console.error("note failed:", err);
      msg.textContent = "Could not send that. Try again in a minute.";
    } finally { send.disabled = false; }
  });

  const close = () => {
    v.pause();
    v.removeAttribute("src");
    v.load();
    box.remove();
    removeEventListener("keydown", onKey);
    document.documentElement.style.overflow = "";
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  box.querySelector(".ev-x").addEventListener("click", close);
  // a half written note is not thrown away by a tap beside the box
  box.addEventListener("click", (e) => { if (e.target === box && !area.value.trim()) close(); });
  addEventListener("keydown", onKey);
  document.body.appendChild(box);
  document.documentElement.style.overflow = "hidden";
  list();
}
