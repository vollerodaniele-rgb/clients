/* Gear
   ------------------------------------------------------------
   Everything the studio owns, the kit each kind of shoot takes, and a
   packing list per shoot that is ticked on the phone before leaving.

   A new shoot starts as a copy of its kit, so the list is ready the
   moment it exists, and changing one shoot never changes the kit. The
   other way round is a button: "make this the kit".

   Kept on the relay behind the studio key, never in this public repo.
   A copy stays in the browser too, so the list still opens in a
   basement with no signal, and is saved again when there is.
   ------------------------------------------------------------ */

const GEAR_RELAY = "https://kresha-idea-box.vollerodaniele.workers.dev";
const GEAR_LOCAL = "noir-gear";
const GEAR_CATS = ["Camera", "Lens", "Audio", "Light", "Support", "Power", "Media", "Bags", "Other"];
const GEAR_KINDS = [
  { id: "restaurant", name: "Restaurant" },
  { id: "event", name: "Event" },
  { id: "fashion", name: "Fashion" },
  { id: "other", name: "Other" }
];
const kindName = (id) => (GEAR_KINDS.find((k) => k.id === id) || GEAR_KINDS[3]).name;

let gear = null;          // { items, kits, shoots }
let gearView = "pack";    // pack | gear
let gearOpen = null;      // id of the shoot being packed
let gearTimer = null;
let gearDirty = false;

onReady(() => {
  const wrap = document.getElementById("gear-body");
  if (!wrap) return;
  whenSheet("gear", loadGear);
  for (const b of document.querySelectorAll("[data-gear-view]")) {
    b.addEventListener("click", () => { gearView = b.dataset.gearView; gearOpen = null; drawGear(); });
  }
  // a save still waiting when the tab closes goes now rather than never
  window.addEventListener("pagehide", () => { if (gearDirty) saveGear(true); });
  window.addEventListener("online", () => { if (gearDirty) saveGear(); });
});

const gearId = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("");
const blankGear = () => ({ items: [], kits: { restaurant: [], event: [], fashion: [], other: [] }, shoots: [] });

function gearStatus(text) {
  const el = document.getElementById("gear-status");
  if (el) el.textContent = text;
}

async function loadGear() {
  gearStatus("Reading your gear...");
  let local = null;
  try { local = JSON.parse(localStorage.getItem(GEAR_LOCAL) || "null"); } catch { /* none */ }

  try {
    const res = await fetch(GEAR_RELAY + "/gear", { headers: { "X-Studio-Key": token() }, cache: "no-store" });
    if (!res.ok) throw new Error("relay said " + res.status);
    const { gear: remote } = await res.json();
    // a local copy that never reached the relay is newer than the relay
    if (local && local.unsaved) { gear = local; gearDirty = true; saveGear(); }
    else gear = remote || local || blankGear();
    gearStatus(gearDirty ? "Saving what was changed offline..." : "");
  } catch (err) {
    console.error("gear load failed:", err);
    gear = local || blankGear();
    gearStatus(local ? "No connection: showing the copy on this device. Changes save when you are back online." : "Could not reach the relay.");
  }
  for (const k of GEAR_KINDS) if (!gear.kits[k.id]) gear.kits[k.id] = [];
  drawGear();
}

function changed() {
  gearDirty = true;
  try { localStorage.setItem(GEAR_LOCAL, JSON.stringify({ ...gear, unsaved: true })); } catch { /* full */ }
  gearStatus("Saving...");
  clearTimeout(gearTimer);
  gearTimer = setTimeout(saveGear, 700);
  drawGear();
}

async function saveGear(leaving) {
  clearTimeout(gearTimer);
  const body = JSON.stringify({ gear: { items: gear.items, kits: gear.kits, shoots: gear.shoots } });
  try {
    const res = await fetch(GEAR_RELAY + "/gear/save", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Studio-Key": token() },
      body,
      keepalive: !!leaving && body.length < 60000
    });
    if (!res.ok) throw new Error("relay said " + res.status);
    gearDirty = false;
    try { localStorage.setItem(GEAR_LOCAL, JSON.stringify(gear)); } catch { /* full */ }
    gearStatus("Saved");
    setTimeout(() => { if (!gearDirty) gearStatus(""); }, 1500);
  } catch (err) {
    console.error("gear save failed:", err);
    gearStatus("Not saved yet: kept on this device, it saves when you are back online.");
  }
}

/* ============ DRAWING ============ */

function drawGear() {
  for (const b of document.querySelectorAll("[data-gear-view]")) {
    b.setAttribute("aria-pressed", String(b.dataset.gearView === gearView));
  }
  const wrap = document.getElementById("gear-body");
  wrap.innerHTML = "";
  if (!gear) return;
  if (gearView === "gear") drawInventory(wrap);
  else if (gearOpen && gear.shoots.some((s) => s.id === gearOpen)) drawShoot(wrap, gear.shoots.find((s) => s.id === gearOpen));
  else { gearOpen = null; drawShoots(wrap); }
}

const itemById = (id) => gear.items.find((i) => i.id === id);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function button(text, cls, onClick) {
  const b = el("button", cls || "btn-mini", text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

/* ---------- the shoots ---------- */

function drawShoots(wrap) {
  if (!gear.items.length) {
    const p = el("p", "how", "Start in My gear: add what you own and tick which kind of shoot each piece goes on. Then every new shoot here starts with its list ready.");
    wrap.appendChild(p);
  }

  const form = el("div", "row");
  form.style.marginTop = "0.6rem";
  form.innerHTML = `
    <label class="field" style="flex:2;min-width:10rem"><span>Shoot</span>
      <input id="gs-title" type="text" maxlength="60" placeholder="Sakas December"></label>
    <label class="field" style="min-width:8rem"><span>Date</span>
      <input id="gs-date" type="date"></label>
    <label class="field" style="min-width:8rem"><span>Kind</span>
      <select id="gs-kind">${GEAR_KINDS.map((k) => `<option value="${k.id}">${k.name}</option>`).join("")}</select></label>`;
  const make = button("New shoot", "btn-mini solid", () => {
    const title = document.getElementById("gs-title").value.trim();
    if (!title) { document.getElementById("gs-title").focus(); return; }
    const kind = document.getElementById("gs-kind").value;
    const shoot = {
      id: gearId(), title, kind,
      date: document.getElementById("gs-date").value || "",
      // a copy, so editing this shoot never edits the kit
      items: (gear.kits[kind] || []).filter(itemById),
      packed: [],
      made: new Date().toISOString()
    };
    gear.shoots.unshift(shoot);
    gearOpen = shoot.id;
    changed();
  });
  make.style.alignSelf = "flex-end";
  form.appendChild(make);
  wrap.appendChild(form);

  if (!gear.shoots.length) return;

  // coming up first, soonest at the top; then the rest, newest first
  const today = new Date().toISOString().slice(0, 10);
  const ahead = gear.shoots.filter((s) => !s.date || s.date >= today).sort((a, b) => (a.date || "9").localeCompare(b.date || "9"));
  const past = gear.shoots.filter((s) => s.date && s.date < today).sort((a, b) => b.date.localeCompare(a.date));

  for (const [title, list] of [["Coming up", ahead], ["Done", past]]) {
    if (!list.length) continue;
    wrap.appendChild(el("p", "link-head", title));
    for (const s of list) {
      const row = el("button", "gear-shoot");
      row.type = "button";
      const live = s.items.filter(itemById);
      const done = live.filter((id) => s.packed.includes(id)).length;
      row.innerHTML = `
        <span class="gear-shoot-what"><b>${escHtml(s.title)}</b>
          <span class="muted">${escHtml(kindName(s.kind))}${s.date ? " · " + escHtml(gearDay(s.date)) : ""}</span></span>
        <span class="gear-count${live.length && done === live.length ? " full" : ""}">${done}/${live.length}</span>`;
      row.addEventListener("click", () => { gearOpen = s.id; drawGear(); window.scrollTo({ top: 0 }); });
      wrap.appendChild(row);
    }
  }
}

function gearDay(iso) {
  const d = new Date(iso + "T12:00:00");
  return isNaN(d) ? iso : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/* ---------- one shoot, being packed ---------- */

function drawShoot(wrap, s) {
  s.items = s.items.filter(itemById);
  s.packed = s.packed.filter((id) => s.items.includes(id));
  const done = s.packed.length;
  const total = s.items.length;

  const top = el("div", "gear-top");
  top.appendChild(button("← Shoots", "btn-mini", () => { gearOpen = null; drawGear(); }));
  const head = el("div", "gear-head");
  head.innerHTML = `<b>${escHtml(s.title)}</b><span class="muted">${escHtml(kindName(s.kind))}${s.date ? " · " + escHtml(gearDay(s.date)) : ""}</span>`;
  top.appendChild(head);
  wrap.appendChild(top);

  const bar = el("div", "gear-bar");
  const fill = el("span");
  fill.style.width = total ? Math.round((done / total) * 100) + "%" : "0";
  bar.appendChild(fill);
  wrap.appendChild(bar);
  wrap.appendChild(el("p", "gear-progress", !total ? "Nothing on this list yet." :
    done === total ? "All " + total + " packed. Good shoot." : done + " of " + total + " packed"));

  for (const cat of GEAR_CATS) {
    const ids = s.items.filter((id) => itemById(id).cat === cat);
    if (!ids.length) continue;
    wrap.appendChild(el("p", "link-head", cat));
    for (const id of ids) {
      const item = itemById(id);
      const on = s.packed.includes(id);
      const row = el("div", "gear-tick" + (on ? " on" : ""));
      const tick = el("button", "gear-tick-main");
      tick.type = "button";
      tick.setAttribute("aria-pressed", String(on));
      tick.innerHTML = `<span class="gear-box" aria-hidden="true">${on ? "&#10003;" : ""}</span><span>${escHtml(item.name)}</span>`;
      tick.addEventListener("click", () => {
        s.packed = on ? s.packed.filter((x) => x !== id) : [...s.packed, id];
        changed();
      });
      const drop = button("×", "gear-x", () => {
        s.items = s.items.filter((x) => x !== id);
        s.packed = s.packed.filter((x) => x !== id);
        changed();
      });
      drop.setAttribute("aria-label", "Take " + item.name + " off this list");
      row.append(tick, drop);
      wrap.appendChild(row);
    }
  }

  // anything owned but not on this list can be added for this shoot only
  const missing = gear.items.filter((i) => !s.items.includes(i.id));
  if (missing.length) {
    const add = el("div", "row");
    add.style.marginTop = "1.4rem";
    const label = el("label", "field");
    label.style.flex = "1";
    label.style.minWidth = "12rem";
    label.innerHTML = `<span>Add for this shoot</span>`;
    const pick = document.createElement("select");
    pick.innerHTML = GEAR_CATS.map((cat) => {
      const list = missing.filter((i) => i.cat === cat);
      return list.length ? `<optgroup label="${cat}">${list.map((i) => `<option value="${i.id}">${escHtml(i.name)}</option>`).join("")}</optgroup>` : "";
    }).join("");
    label.appendChild(pick);
    const go = button("Add", "btn-mini solid", () => { if (pick.value) { s.items.push(pick.value); changed(); } });
    go.style.alignSelf = "flex-end";
    add.append(label, go);
    wrap.appendChild(add);
  }

  const tools = el("div", "row");
  tools.style.marginTop = "1.4rem";
  tools.append(
    button("Untick all", "btn-mini", () => { s.packed = []; changed(); }),
    button("Make this the " + kindName(s.kind) + " kit", "btn-mini", () => {
      if (!confirm("New " + kindName(s.kind) + " shoots will start with these " + total + " items. Shoots you already made stay as they are.")) return;
      gear.kits[s.kind] = [...s.items];
      changed();
    }),
    button("Delete shoot", "btn-mini", () => {
      if (!confirm("Delete the list for " + s.title + "? Your gear stays.")) return;
      gear.shoots = gear.shoots.filter((x) => x.id !== s.id);
      gearOpen = null;
      changed();
    })
  );
  wrap.appendChild(tools);
}

/* ---------- what is owned ---------- */

function drawInventory(wrap) {
  wrap.appendChild(el("p", "how",
    "Everything you own. The letters say which kind of shoot it goes on: R restaurant, E event, F fashion, O other. A new shoot starts with every piece lit for its kind."));

  const form = el("div", "row");
  form.innerHTML = `
    <label class="field" style="flex:2;min-width:12rem"><span>Add gear</span>
      <textarea id="gg-names" rows="3" placeholder="Sony FX3&#10;24-70 f2.8 GM II&#10;one per line"></textarea></label>
    <label class="field" style="min-width:8rem"><span>Category</span>
      <select id="gg-cat">${GEAR_CATS.map((c) => `<option>${c}</option>`).join("")}</select></label>`;
  const add = button("Add", "btn-mini solid", () => {
    const box = document.getElementById("gg-names");
    const cat = document.getElementById("gg-cat").value;
    const names = box.value.split(/\r?\n/).map((n) => n.trim().slice(0, 80)).filter(Boolean);
    if (!names.length) { box.focus(); return; }
    const have = new Set(gear.items.map((i) => i.name.toLowerCase()));
    for (const name of names) {
      if (have.has(name.toLowerCase())) continue;
      have.add(name.toLowerCase());
      gear.items.push({ id: gearId(), name, cat });
    }
    changed();
    const again = document.getElementById("gg-cat");
    if (again) again.value = cat; // adding a run of lenses keeps Lens chosen
  });
  add.style.alignSelf = "flex-end";
  form.appendChild(add);
  wrap.appendChild(form);

  if (!gear.items.length) return;
  wrap.appendChild(el("p", "muted", gear.items.length + " pieces")).style.cssText = "font-size:0.8rem;margin-top:1rem";

  for (const cat of GEAR_CATS) {
    const list = gear.items.filter((i) => i.cat === cat).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) continue;
    wrap.appendChild(el("p", "link-head", cat));
    for (const item of list) {
      const row = el("div", "gear-item");
      row.appendChild(el("span", "gear-item-name", item.name));
      const kits = el("span", "gear-kits");
      for (const k of GEAR_KINDS) {
        const on = (gear.kits[k.id] || []).includes(item.id);
        const chip = button(k.name[0], "gear-kit" + (on ? " on" : ""), () => {
          const kit = gear.kits[k.id];
          gear.kits[k.id] = on ? kit.filter((x) => x !== item.id) : [...kit, item.id];
          changed();
        });
        chip.title = (on ? "On " : "Not on ") + "the " + k.name.toLowerCase() + " kit";
        chip.setAttribute("aria-pressed", String(on));
        chip.setAttribute("aria-label", k.name + " kit");
        kits.appendChild(chip);
      }
      const drop = button("×", "gear-x", () => {
        if (!confirm("Remove " + item.name + " from your gear, every kit and every list?")) return;
        gear.items = gear.items.filter((i) => i.id !== item.id);
        for (const k of Object.keys(gear.kits)) gear.kits[k] = gear.kits[k].filter((x) => x !== item.id);
        changed();
      });
      drop.setAttribute("aria-label", "Remove " + item.name);
      row.append(kits, drop);
      wrap.appendChild(row);
    }
  }
}
