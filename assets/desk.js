/* The desk
   ------------------------------------------------------------
   What the relay keeps about his own work, read once and shared by the
   sheets that need it: Today, Sales, Shoot day and Feedback. And the
   Today sheet itself: what needs him, what is coming, and the things he
   does most, so most mornings end on this one screen.

   Loaded after dashboard.js and agenda.js, whose helpers it uses.
   ------------------------------------------------------------ */

window.Desk = (() => {
  const URL_ = "https://kresha-idea-box.vollerodaniele.workers.dev";
  const listeners = [];
  let reading = null;

  const desk = {
    data: null,
    error: "",
    // told every time something changes, so every sheet shows the same
    onChange(fn) { listeners.push(fn); if (desk.data) fn(); },
    changed() { for (const fn of listeners) { try { fn(); } catch (err) { console.error("desk listener failed:", err); } } },

    async load(again) {
      if (reading) return reading;
      if (desk.data && !again) return desk.data;
      reading = (async () => {
        try {
          const res = await fetch(URL_ + "/desk", { headers: { "X-Studio-Key": token() }, cache: "no-store" });
          if (!res.ok) throw new Error("the relay said " + res.status);
          const data = await res.json();
          // an older relay answers this address with something else entirely
          if (!Array.isArray(data.leads)) throw new Error("the relay does not know this page yet");
          desk.data = data;
          desk.error = "";
        } catch (err) {
          console.error("desk load failed:", err);
          desk.error = err.message;
        } finally { reading = null; }
        desk.changed();
        return desk.data;
      })();
      return reading;
    },

    async post(action, body) {
      const res = await fetch(URL_ + "/desk/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Studio-Key": token() },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error("the relay said " + res.status);
      return res.json();
    },

    // kind is "lead" or "day"; the page shows it at once and says so if it did not save
    async save(kind, record, quiet) {
      const list = desk.data ? desk.data[kind + "s"] : null;
      if (!list) throw new Error(desk.error || "not loaded yet");
      const at = list.findIndex((r) => r.id === record.id);
      const was = at < 0 ? null : list[at];
      if (at < 0) list.unshift(record); else list[at] = record;
      if (!quiet) desk.changed();
      try { await desk.post("save", { kind, record }); }
      catch (err) {
        const now = list.indexOf(record);
        if (now >= 0) { if (was) list[now] = was; else list.splice(now, 1); }
        desk.changed();
        throw err;
      }
    },
    async remove(kind, id) {
      await desk.post("remove", { kind, id });
      desk.data[kind + "s"] = desk.data[kind + "s"].filter((r) => r.id !== id);
      desk.changed();
    },
    id: () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")
  };
  return desk;
})();

/* ============ TIME ZONES ============ */
/* He works from abroad part of the year. The zone his call hours are in
   is where he is; Belgium is where most of his clients are. */
const HOME_TZ = "Europe/Brussels";
let studioTz = (() => { try { return localStorage.getItem("noir-tz") || HOME_TZ; } catch { return HOME_TZ; } })();
const zoneCity = (tz) => tz === HOME_TZ ? "Belgium" : String(tz).split("/").pop().replace(/_/g, " ");

// a wall clock time in one zone, as a wall clock time in another
function inZone(date, time, from, to) {
  const parts = (ms, tz) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const wall = Date.parse(date + "T" + time + ":00Z");
  const offset = (ms) => { const p = parts(ms, from); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ms; };
  const ms = wall - offset(wall - offset(wall));
  const p = parts(ms, to);
  return { ms, date: p.year + "-" + p.month + "-" + p.day, time: p.hour + ":" + p.minute };
}
const todayIn = (tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
const plusDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const shortDate = (iso) => { const d = new Date(iso + "T12:00:00"); return isNaN(d) ? iso : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };

function drawClocks() {
  const now = new Date();
  const zones = [...new Set([studioTz, HOME_TZ])];
  if (zones.length < 2) zones.push("America/Los_Angeles");
  const html = zones.map((tz) => `<span class="clock"><b>${now.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" })}</b>
    <i>${escHtml(zoneCity(tz))}, ${now.toLocaleDateString("en-GB", { timeZone: tz, weekday: "short" })}</i></span>`).join("");
  for (const el of document.querySelectorAll("[data-clocks]")) el.innerHTML = html;
}

/* ============ TODAY ============ */
let todayCalls = null;     // what /call/list last said
let todayShoots = null;

onReady(() => {
  if (!document.getElementById("today-needs")) return;
  whenUnlocked(() => { drawClocks(); setInterval(drawClocks, 15000); if (hasKey()) Desk.load(); });
  whenSheet("today", loadToday);
  Desk.onChange(drawToday);
  // back on this tab after a while: what it says should be true again
  let left = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { left = Date.now(); return; }
    if (left && Date.now() - left > 5 * 60000 && sheetNow === "today" && hasKey()) loadToday();
  });
});

async function loadToday() {
  document.getElementById("today-quick").innerHTML = "";
  drawQuick();
  const calls = (async () => {
    try {
      const res = await fetch(AGENDA_RELAY + "/call/list", { headers: { "X-Studio-Key": token() }, cache: "no-store" });
      if (!res.ok) throw new Error("the relay said " + res.status);
      todayCalls = await res.json();
      if (todayCalls.tz) {
        studioTz = todayCalls.tz;
        try { localStorage.setItem("noir-tz", studioTz); } catch { /* not remembered */ }
        drawClocks();
      }
    } catch (err) { console.error("today could not read the calls:", err); todayCalls = { failed: true }; }
  })();
  const shoots = shootsFromClients().then((s) => { todayShoots = s.filter((x) => x.slug !== "demo"); })
    .catch((err) => { console.error("today could not read the shoots:", err); todayShoots = null; });
  await Promise.all([calls, shoots, Desk.load(true)]);
  drawToday();
}

function needRow(title, detail, ...buttons) {
  const row = document.createElement("div");
  row.className = "need";
  row.innerHTML = `<div class="need-what"><b>${escHtml(title)}</b>${detail ? `<span>${escHtml(detail)}</span>` : ""}</div>`;
  const acts = document.createElement("div");
  acts.className = "need-acts";
  acts.append(...buttons.filter(Boolean));
  row.appendChild(acts);
  return row;
}

function deskButton(text, run, solid) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "btn-mini" + (solid ? " solid" : "");
  b.textContent = text;
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await run(b); }
    catch (err) { console.error(text + " failed:", err); b.textContent = "Did not save"; setTimeout(() => { b.textContent = text; }, 2500); }
    finally { b.disabled = false; }
  });
  return b;
}

function deskLink(text, href, solid) {
  const a = document.createElement("a");
  a.className = "btn-mini" + (solid ? " solid" : "");
  a.href = href;
  a.textContent = text;
  if (/^https:/.test(href)) { a.target = "_blank"; a.rel = "noopener"; }
  return a;
}
const callLink = (phone, solid) => phone ? deskLink("Call", "tel:" + String(phone).replace(/[^\d+]/g, ""), solid) : null;

function dueLeads() {
  const today = todayIn(studioTz);
  return ((Desk.data && Desk.data.leads) || [])
    .filter((l) => l.next && l.next <= today && l.stage !== "won" && l.stage !== "lost")
    .sort((a, b) => a.next.localeCompare(b.next));
}

function drawToday() {
  const wrap = document.getElementById("today-needs");
  if (!wrap) return;
  const d = Desk.data;
  const rows = [];

  for (const r of (d && d.refused) || []) {
    if (r.solved) continue;
    rows.push(needRow((r.name || "Somebody") + " tried to book a call and could not",
      [r.phone, r.email, whenAsked(r.at)].filter(Boolean).join(" · "),
      callLink(r.phone, true), !r.phone && r.email ? deskLink("Mail", "mailto:" + r.email, true) : null,
      deskButton("Done", async () => { await Desk.post("refused", { id: r.id }); d.refused = d.refused.filter((x) => x.id !== r.id); Desk.changed(); })));
  }
  for (const a of (todayCalls && todayCalls.asks) || []) {
    if (a.done) continue;
    rows.push(needRow("Call " + (a.name || "somebody") + " back", [a.phone, "asked " + whenAsked(a.at), a.reels ? a.reels.count + " reels" : ""].filter(Boolean).join(" · "),
      callLink(a.phone, true), deskButton("Called", async () => { await askAction("called", { id: a.id, done: true }); a.done = true; drawToday(); })));
  }
  for (const l of dueLeads()) {
    rows.push(needRow("Follow up with " + l.name, Sales.line(l),
      deskButton("Open", () => { showSheet("sales"); Sales.open(l.id); }, true)));
  }
  const open = {};
  for (const n of (d && d.notes) || []) if (!n.done) (open[n.client] = open[n.client] || []).push(n);
  for (const [client, list] of Object.entries(open)) {
    rows.push(needRow(client.toUpperCase() + " asked for " + list.length + " change" + (list.length === 1 ? "" : "s"),
      "“" + list[0].text.slice(0, 90) + (list[0].text.length > 90 ? "..." : "") + "”", deskButton("Open", () => showSheet("notes"), true)));
  }

  placeCount("today", rows.length);
  placeCount("sales", dueLeads().length);
  placeCount("clients", Object.values(open).flat().length);

  wrap.innerHTML = "";
  const failed = [Desk.error && !d ? "Sales and feedback could not be read (" + Desk.error + ")." : "",
    todayCalls && todayCalls.failed ? "Your calls could not be read." : ""].filter(Boolean);
  for (const f of failed) {
    const p = document.createElement("p");
    p.className = "muted today-line";
    p.textContent = f;
    wrap.appendChild(p);
  }
  if (rows.length) wrap.append(...rows);
  else if (!d && !Desk.error || !todayCalls) wrap.insertAdjacentHTML("beforeend", '<p class="muted today-line">Looking...</p>');
  else if (!failed.length) wrap.insertAdjacentHTML("beforeend", '<p class="today-clear">Nothing is waiting on you.</p>');

  drawWeek();
}

function drawWeek() {
  const wrap = document.getElementById("today-week");
  if (!todayCalls && !todayShoots) { wrap.innerHTML = '<p class="muted today-line">Looking...</p>'; return; }
  const today = todayIn(studioTz);
  const end = plusDays(today, 7);
  const items = [];
  for (const s of todayShoots || []) if (s.date >= today && s.date <= end) items.push({ ...s, sort: s.date + (s.time || "00:00") });
  for (const b of (todayCalls && todayCalls.booked) || []) {
    if (!b.date || b.date < today || b.date > end) continue;
    const there = inZone(b.date, b.time || "00:00", studioTz, studioTz);
    if (there.ms + (b.minutes || 30) * 60000 < Date.now()) continue;
    items.push({ ...b, kind: "call", sort: b.date + b.time });
  }
  items.sort((a, b) => a.sort.localeCompare(b.sort));

  wrap.innerHTML = "";
  if (!items.length) {
    const next = (todayShoots || []).filter((s) => s.date > end).sort((a, b) => a.date.localeCompare(b.date))[0];
    wrap.innerHTML = '<p class="muted today-line">Nothing in the next seven days.' +
      (next ? " Next shoot: " + escHtml(next.who) + ", " + escHtml(shortDate(next.date)) + "." : "") + "</p>";
    return;
  }
  let day = "";
  for (const e of items) {
    if (e.date !== day) {
      day = e.date;
      const h = document.createElement("p");
      h.className = "link-head";
      h.textContent = day === today ? "Today" : day === plusDays(today, 1) ? "Tomorrow" : shortDate(day);
      wrap.appendChild(h);
    }
    if (e.kind === "shoot") {
      wrap.appendChild(needRow((e.time ? e.time + "  " : "") + "Shoot, " + e.who, e.where || e.what,
        deskButton("Shoot day", () => { showSheet("day"); ShootDay.open(e.slug); }, true)));
      continue;
    }
    const other = studioTz === HOME_TZ ? (e.guestTz && e.guestTz !== HOME_TZ ? e.guestTz : "") : HOME_TZ;
    const o = other ? inZone(e.date, e.time, studioTz, other) : null;
    wrap.appendChild(needRow(e.time + "  " + (e.via === "video" ? "Video call, " : "Call, ") + e.name,
      [o ? o.time + (o.date !== e.date ? " the next day" : "") + " in " + zoneCity(other) : "", e.via === "video" ? "" : e.phone, e.note ? "“" + e.note.slice(0, 80) + "”" : ""].filter(Boolean).join(" · "),
      e.via === "video" && /^https:/.test(e.meet || "") ? deskLink("Join", e.meet, true) : callLink(e.phone, true)));
  }
}

function drawQuick() {
  const wrap = document.getElementById("today-quick");
  const tiles = [
    ["sales", "Add someone to sales", () => { showSheet("sales"); Sales.add(); }],
    ["proposals", "Make a proposal", () => { showSheet("proposals"); openFold("prop-new", "prop-client"); }],
    ["files", "Send files", () => showSheet("files")],
    ["clients", "Add a client", () => { showSheet("clients"); openFold("add-client-toggle", "new-name"); }],
    ["agenda", "Copy booking link", (b) => copyBookingLink(b.querySelector("span"))],
    ["gear", "Pack gear", () => showSheet("gear")]
  ];
  for (const [icon, name, run] of tiles) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "quick";
    b.innerHTML = menuIcon(icon) + "<span>" + name + "</span>";
    b.addEventListener("click", () => run(b));
    wrap.appendChild(b);
  }
}

/* ============ FEEDBACK ============ */
/* What clients wrote on their films, film by film, as a list to tick. */
let notesShowDone = false;
onReady(() => {
  if (!document.getElementById("notes-list")) return;
  Desk.onChange(drawNotes);
  whenSheet("notes", () => { drawNotes(); Desk.load(); });
});

function drawNotes() {
  const wrap = document.getElementById("notes-list");
  if (!Desk.data) {
    wrap.innerHTML = '<p class="muted">' + (Desk.error ? "Could not read the feedback (" + escHtml(Desk.error) + ")." : "Reading...") + "</p>";
    return;
  }
  const all = Desk.data.notes;
  const shown = all.filter((n) => notesShowDone || !n.done);
  const done = all.filter((n) => n.done).length;
  wrap.innerHTML = "";
  if (!shown.length) {
    wrap.innerHTML = '<p class="today-clear">' + (all.length ? "Everything is done." : "No feedback yet.") + "</p>" +
      (all.length ? "" : '<p class="how">Clients open a film on their page, stop it where something should change, and write it down. It lands here and on your Telegram.</p>');
  }
  const films = new Map();
  for (const n of shown) {
    const key = n.client + "/" + n.month + "/" + n.name;
    if (!films.has(key)) films.set(key, []);
    films.get(key).push(n);
  }
  for (const list of films.values()) {
    const f = list[0];
    const block = document.createElement("div");
    block.className = "panel film";
    const url = AGENDA_RELAY + "/file?client=" + encodeURIComponent(f.client) + "&month=" + encodeURIComponent(f.month) + "&name=" + encodeURIComponent(f.name);
    block.innerHTML = `<div class="film-top"><div class="need-what"><b>${escHtml(f.client.toUpperCase())}</b><span>${escHtml(f.name)}</span></div></div>`;
    block.querySelector(".film-top").appendChild(deskLink("Watch", url));
    for (const n of list.sort((a, b) => a.at - b.at)) {
      const row = document.createElement("div");
      row.className = "gear-tick" + (n.done ? " on" : "");
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "gear-tick-main";
      tick.setAttribute("aria-pressed", String(!!n.done));
      tick.innerHTML = `<span class="gear-box" aria-hidden="true">${n.done ? "&#10003;" : ""}</span>
        <span class="film-at">${Math.floor(n.at / 60)}:${String(n.at % 60).padStart(2, "0")}</span><span>${escHtml(n.text)}</span>`;
      tick.addEventListener("click", async () => {
        n.done = !n.done;
        Desk.changed();
        try { await Desk.post("note", { client: n.client, id: n.id, done: n.done }); }
        catch { n.done = !n.done; Desk.changed(); say("notes-msg", "That did not save. Try again."); }
      });
      row.appendChild(tick);
      block.appendChild(row);
    }
    wrap.appendChild(block);
  }
  if (done) {
    wrap.appendChild(deskButton(notesShowDone ? "Hide what is done" : "Show " + done + " done", () => { notesShowDone = !notesShowDone; drawNotes(); }));
  }
}
