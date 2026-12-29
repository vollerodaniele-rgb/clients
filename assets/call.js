/* Booking a call
   ------------------------------------------------------------
   The same shape as a client picking a shoot date, pointed at
   somebody who is not a client yet. Tapping a time only chooses
   it; booking is a separate press, so a mis-tap costs nothing.

   Times come from the relay and disappear the moment somebody
   takes one, so two people cannot book the same slot.
   ------------------------------------------------------------ */

const RELAY = "https://kresha-idea-box.vollerodaniele.workers.dev";

const $ = (id) => document.getElementById(id);
let picked = null;

/* The studio's hours can be in another zone (he works from abroad part
   of the year). The relay says which; every time on this page is shown
   in the visitor's own zone, and the original is what gets booked. */
const HERE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
const CALL_INFO = fetch(RELAY + "/call/video", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}));

document.addEventListener("DOMContentLoaded", () => {
  // wired once, here. Wiring it at the top of the file as well is how
  // one press becomes two bookings.
  $("book").addEventListener("click", book);
  load();
});

/* Two modes, one page. With an id in the hash it is somebody's personal
   link and greets them by name. Without one it is the open booking
   page. The hash rather than a query because this link gets pasted
   into mail and chat clients that rewrite what they touch. */
const HASH = location.hash.replace(/^#/, "").trim();

/* A third way in. "move-" in front of the secret keeps it apart from
   an invitation id, which is the same alphabet and could otherwise be
   mistaken for one. */
const MOVING = HASH.startsWith("move-") ? HASH.slice(5) : "";

/* A fourth: "by-" in front of a partner's name is that partner's own
   booking link. It is the open booking page, with their name on it, and
   whoever books through it is credited to them, the same as from their
   page or the reels page. The prefix keeps it apart from an invitation
   id for the same reason "move-" does. */
const BY = !MOVING && HASH.startsWith("by-") ? HASH.slice(3).toLowerCase() : "";
const INVITE = MOVING || BY ? "" : HASH;

// the line about the studio is for strangers; a personal link knows us
if (HASH && !BY && document.getElementById("studio-line")) document.getElementById("studio-line").hidden = true;

/* Who sent them. Only kept once the relay has confirmed the partner
   exists, so a stray #by-anything never credits anybody, and kept in
   the place sentBy() below reads when the booking is made. */
(async function () {
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(BY)) return;

  let partner;
  try {
    const res = await fetch(`${RELAY}/ref?id=${encodeURIComponent(BY)}`, { cache: "no-store" });
    if (!res.ok) return;
    partner = await res.json();
  } catch (err) {
    console.error("partner lookup failed:", err);
    return;
  }

  try {
    localStorage.setItem("noir-ref", JSON.stringify({ id: BY, at: Date.now() }));
  } catch { /* a blocked storage only costs the attribution */ }

  const sent = document.getElementById("call-sent");
  if (sent && partner.name) {
    sent.textContent = partner.name + " sent you this." +
      (partner.discount ? " Because of that, " + partner.discount + "." : "");
    sent.hidden = false;
  }

  // counted after the page is up, so it never delays anything
  fetch(`${RELAY}/ref/seen`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: BY })
  }).catch(() => { /* a missed count is not worth a broken page */ });
})();

async function load() {
  try {
    const url = MOVING
      ? `${RELAY}/call/booking?m=${encodeURIComponent(MOVING)}`
      : INVITE
        ? `${RELAY}/call/invite?id=${encodeURIComponent(INVITE)}`
        : `${RELAY}/call/slots`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      $("title").textContent = "This link has expired";
      $("intro").textContent = "Ask for a new one and we will find a time.";
      return;
    }

    const data = await res.json();
    const info = await CALL_INFO;
    const there = info.tz || "Europe/Brussels";
    toVisitor(data, there);

    if (data.name) {
      $("title").textContent = data.name + ", pick a time";
    }

    if (MOVING) {
      $("title").textContent = "Move your call";
      $("intro").textContent =
        "You have " + longDate(data.booked.date) + " at " + data.booked.time +
        ". Pick a different time and that one goes back on offer.";

      if (!data.slots.length) {
        $("intro").textContent =
          "You have " + longDate(data.booked.date) + " at " + data.booked.time +
          ", and there is nothing else free at the moment. Reply to the email and we will find something.";
        return;
      }

      /* Who they are is already on the booking, so the form asks for
         nothing. All that is in question is the new hour. */
      for (const id of ["who", "mail", "phone", "about"]) {
        const f = $(id);
        if (f && f.closest("label")) f.closest("label").hidden = true;
      }
      const via = document.getElementById("via-wrap");
      if (via) via.hidden = true;
      $("book").textContent = "Move it";

      if (data.mode === "hours") drawCalendar(data.slots);
      else draw(data.slots);
      return;
    }

    // their link, already used
    if (data.booked) {
      $("title").textContent = "You are booked in";
      $("intro").textContent =
        longDate(data.booked.date) + " at " + data.booked.time +
        ". Check your email for the confirmation. Reply to it if you need to move.";
      return;
    }

    if (!data.slots.length) {
      $("intro").textContent = INVITE
        ? "Those times have all gone. Reply to the message this came in and we will find another."
        : "There are no times on offer at the moment. Send a message instead and we will find one.";
      return;
    }

    $("intro").textContent = data.note ||
      `Pick a time that suits you. ${data.minutes} minutes, no pitch.`;
    if (data.shifted) {
      const zone = document.createElement("p");
      zone.className = "pick-lede";
      zone.style.fontSize = "0.85rem";
      zone.textContent = "Times are shown in your own time (" + zoneName(HERE) + ").";
      $("intro").after(zone);
    }

    if (data.mode === "hours") drawCalendar(data.slots);
    else draw(data.slots);
  } catch (err) {
    console.error("slots failed:", err);
    $("intro").textContent = "Could not load the times right now. Try again in a minute.";
  }
}

function draw(slots) {
  const wrap = $("slots");
  wrap.innerHTML = "";

  for (const slot of slots) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pick-card";
    btn.setAttribute("aria-pressed", "false");
    btn.innerHTML = `
      <span class="pick-day">${esc(longDate(slot.date))}</span>
      <span class="pick-meta">${esc(slot.time)}</span>
      <span class="pick-cta">Pick this one</span>
    `;
    btn.addEventListener("click", () => choose(slot, btn));
    wrap.appendChild(btn);
  }
}

/* ============ A WINDOW OF HOURS ============ */
/* When he offers opening hours rather than three times, the relay
   still sends one flat list of free {date, time}. This groups it into
   a month you can page through, and the hours for whichever day you
   tap. Nothing about booking changes: a day and an hour still end up
   as the same picked slot. */

let byDay = new Map();
let showing = "";      // first of the month on screen, as YYYY-MM-01

function drawCalendar(slots) {
  /* This page is sent to strangers and its markup and its script are
     cached separately, so for ten minutes after a change a visitor can
     hold the old page and the new script. That happened: the calendar
     reached for an element the old page does not have, threw, and the
     whole thing reported "could not load the times".

     A booking page that says nothing works is worse than one that
     looks plainer, so an older page falls back to the list it already
     knows how to draw. Capped, because a month of open hours is
     hundreds of them and nobody scrolls that. */
  if (!$("cal-wrap") || !$("cal") || !$("hours")) {
    draw(slots.slice(0, 12));
    return;
  }

  byDay = new Map();
  for (const s of slots) {
    if (!byDay.has(s.date)) byDay.set(s.date, []);
    // the whole slot, not just its hour: .src is what the relay books
    byDay.get(s.date).push(s);
  }

  const first = [...byDay.keys()].sort()[0];
  if (!first) return;

  showing = first.slice(0, 8) + "01";
  $("cal-wrap").hidden = false;
  $("cal-back").addEventListener("click", () => shiftMonth(-1));
  $("cal-next").addEventListener("click", () => shiftMonth(1));
  paintMonth();
}

function shiftMonth(by) {
  const d = new Date(showing + "T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + by);
  showing = d.toISOString().slice(0, 8) + "01";
  paintMonth();
  $("hours").hidden = true;
}

function paintMonth() {
  const grid = $("cal");
  const start = new Date(showing + "T12:00:00Z");

  $("cal-month").textContent = start.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  // a month with nothing free in it should not be reachable in the
  // first place, but paging can land on one
  const days = [...byDay.keys()].sort();
  $("cal-back").disabled = showing <= days[0].slice(0, 8) + "01";
  $("cal-next").disabled = showing >= days[days.length - 1].slice(0, 8) + "01";

  grid.innerHTML = "";
  for (const name of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) {
    const head = document.createElement("div");
    head.className = "cal-head";
    head.textContent = name;
    grid.appendChild(head);
  }

  // Monday first, which is how a week reads here
  const lead = (start.getUTCDay() + 6) % 7;
  for (let i = 0; i < lead; i++) {
    const pad = document.createElement("div");
    pad.className = "cal-cell empty";
    grid.appendChild(pad);
  }

  const inMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  for (let day = 1; day <= inMonth; day++) {
    const iso = showing.slice(0, 8) + String(day).padStart(2, "0");
    const free = byDay.get(iso);

    const cell = document.createElement(free ? "button" : "div");
    cell.className = "cal-cell" + (free ? " free" : "");
    if (free) {
      cell.type = "button";
      cell.setAttribute("aria-label", longDate(iso) + ", " + free.length + " times");
      cell.addEventListener("click", () => showHours(iso, cell));
    }
    cell.innerHTML = `<span class="cal-num">${day}</span>` +
      (free ? `<span class="cal-free">${free.length}</span>` : "");
    grid.appendChild(cell);
  }
}

function showHours(date, cell) {
  for (const c of document.querySelectorAll(".cal-cell.free")) c.classList.toggle("on", c === cell);

  const wrap = $("hours");
  wrap.hidden = false;
  wrap.innerHTML = `<p class="hour-day">${esc(longDate(date))}</p>`;

  const list = document.createElement("div");
  list.className = "hour-row";

  for (const slot of byDay.get(date)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hour";
    btn.textContent = slot.time;
    btn.addEventListener("click", () => {
      for (const h of list.querySelectorAll(".hour")) h.classList.toggle("chosen", h === btn);
      chooseHour(slot);
    });
    list.appendChild(btn);
  }

  wrap.appendChild(list);
}

function chooseHour(slot) {
  picked = slot;
  $("chosen").textContent = longDate(slot.date) + " at " + slot.time + ".";
  $("details").hidden = false;
  $("msg").textContent = "";
  $("who").focus();
}

function choose(slot, btn) {
  picked = slot;

  for (const card of document.querySelectorAll(".pick-card")) {
    const on = card === btn;
    card.classList.toggle("chosen", on);
    card.setAttribute("aria-pressed", on ? "true" : "false");
    const cta = card.querySelector(".pick-cta");
    if (cta) cta.textContent = on ? "Chosen" : "Pick this one";
  }

  $("chosen").textContent = longDate(slot.date) + " at " + slot.time + ".";
  $("details").hidden = false;
  $("msg").textContent = "";
  $("who").focus();
}

async function book() {
  const msg = $("msg");
  const btn = $("book");
  if (!picked) { msg.textContent = "Pick a time first."; return; }

  if (MOVING) return move(msg, btn);

  const name = $("who").value.trim();
  const email = $("mail").value.trim();

  if (!name) { msg.textContent = "Please add your name."; $("who").focus(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    msg.textContent = "Please add an email I can confirm it to.";
    $("mail").focus();
    return;
  }

  const via = chosenVia();
  const phone = $("phone").value.trim();
  if (via === "phone" && !/^[+(\d][\d\s()./-]{5,}$/.test(phone)) {
    msg.textContent = "Please add a number I can call you on.";
    $("phone").focus();
    return;
  }

  btn.disabled = true;
  msg.textContent = "Booking...";

  try {
    const res = await fetch(`${RELAY}/call/book`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: (picked.src || picked).date,
        time: (picked.src || picked).time,
        guestTz: HERE,
        name,
        email,
        phone: via === "phone" ? phone : "",
        via,
        note: $("about").value.trim(),
        invite: INVITE,
        ref: sentBy(),
        website: $("website").value
      })
    });

    if (res.status === 409) {
      // somebody else took it while this page was open
      msg.textContent = "That time has just gone. Pick another.";
      btn.disabled = false;
      load();
      return;
    }
    if (!res.ok) throw new Error(String(res.status));

    done(name, email, via === "phone" ? phone : "");
  } catch (err) {
    console.error("booking failed:", err);
    msg.textContent = "Could not book that. Try again in a minute.";
    btn.disabled = false;
  }
}

/* Swapping one hour for another. Nothing is asked for and nothing is
   confirmed twice: the relay frees the old one in the same step. */
async function move(msg, btn) {
  btn.disabled = true;
  msg.textContent = "Moving...";

  try {
    const res = await fetch(`${RELAY}/call/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ m: MOVING, date: (picked.src || picked).date, time: (picked.src || picked).time, guestTz: HERE })
    });

    if (res.status === 409) {
      msg.textContent = "That time has just gone. Pick another.";
      btn.disabled = false;
      load();
      return;
    }
    if (!res.ok) throw new Error(String(res.status));

    document.querySelector("main").innerHTML = `
      <p class="transfer-kicker">NOIR AU NOIR</p>
      <h1 class="transfer-title">Moved.</h1>
      <p class="transfer-note">
        ${esc(longDate(picked.date))} at ${esc(picked.time)}. A new confirmation is on its
        way, with a calendar invitation. The old time is back on offer.
      </p>
      <p class="transfer-expiry">Need to move it again? The link in that email still works.</p>
    `;
    document.title = "Moved";
  } catch (err) {
    console.error("move failed:", err);
    msg.textContent = "Could not move it. Try again in a minute.";
    btn.disabled = false;
  }
}

function done(name, email, phoneUsed) {
  document.querySelector("main").innerHTML = `
    <p class="transfer-kicker">NOIR AU NOIR</p>
    <h1 class="transfer-title">We are on.</h1>
    <p class="transfer-note">
      ${esc(longDate(picked.date))} at ${esc(picked.time)}. A confirmation is on its way to
      ${esc(email)}, with a calendar invitation. ${phoneUsed
        ? "I will call you on " + esc(phoneUsed) + "."
        : "It is a video call: the link is in that email."}
    </p>
    <p class="transfer-expiry">Something come up? Reply to that email and we will move it.</p>
  `;
  document.title = "Booked";
}

/* If they came here from a partner's page, or by a partner's own
   booking link, its id was left behind. Only honoured for a couple of
   hours, so somebody who looked
   at a partner page last week and books today is not credited to them.
   The fee is real money, so a stale attribution is worse than none. */
function sentBy() {
  try {
    const saved = JSON.parse(localStorage.getItem("noir-ref") || "null");
    if (!saved || !saved.id) return "";
    if (Date.now() - Number(saved.at) > 2 * 60 * 60 * 1000) return "";
    return saved.id;
  } catch {
    return "";
  }
}

function longDate(iso) {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

function esc(s) {
  const div = document.createElement("div");
  div.textContent = s == null ? "" : String(s);
  return div.innerHTML;
}


/* Video is only offered once the studio has a way to make the link,
   and the page only ever learns that, never a link itself. */
(async function offerVideo() {
  try {
    const v = await CALL_INFO;
    if (!v.on) return;
    const name = document.getElementById("via-name");
    if (name && v.name) name.textContent = v.name;
    const wrap = document.getElementById("via-wrap");
    if (wrap && !MOVING) wrap.hidden = false;
  } catch { /* phone only, as before */ }
})();

/* Phone or video. Phone is the default because it is what most people
   picked before there was a choice; video hides the number, which a
   Meet does not need. */
function chosenVia() {
  const on = document.querySelector('.via-btn[aria-checked="true"]');
  return on && on.dataset.via === "video" ? "video" : "phone";
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest && e.target.closest(".via-btn");
  if (!btn) return;
  for (const b of document.querySelectorAll(".via-btn")) b.setAttribute("aria-checked", String(b === btn));
  const wrap = document.getElementById("phone-wrap");
  if (wrap) wrap.hidden = btn.dataset.via === "video";
  const msg = document.getElementById("msg");
  if (msg) msg.textContent = "";
});


/* ============ TIME ZONES ============ */
/* A wall clock time in one zone, as the same instant in another. */
function zoneOffset(ts, tz) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hour12: false, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  }).formatToParts(new Date(ts));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const hour = p.hour === "24" ? 0 : Number(p.hour);
  return (Date.UTC(+p.year, +p.month - 1, +p.day, hour, +p.minute, +p.second) - ts) / 60000;
}

function shiftZone(date, time, from, to) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let ts = wall - zoneOffset(wall, from) * 60000;
  ts = wall - zoneOffset(ts, from) * 60000;
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: to, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date(ts));
  const g = (t) => (f.find((x) => x.type === t) || {}).value;
  return { date: g("year") + "-" + g("month") + "-" + g("day"), time: g("hour") + ":" + g("minute") };
}

/* Every slot (and an existing booking) becomes the visitor's own time,
   keeping the original under .src for booking. Nothing changes when
   both sides are in the same zone. */
function toVisitor(data, there) {
  if (!HERE || HERE === there) return;
  try {
    data.slots = (data.slots || []).map((s) => ({ ...shiftZone(s.date, s.time, there, HERE), src: { date: s.date, time: s.time } }))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    if (data.booked && data.booked.date) data.booked = { ...data.booked, ...shiftZone(data.booked.date, data.booked.time, there, HERE) };
    data.shifted = true;
  } catch (err) {
    console.error("could not convert the times:", err);
  }
}

function zoneName(tz) {
  return String(tz || "").split("/").pop().replace(/_/g, " ");
}
