/* Shoot day
   ------------------------------------------------------------
   One shoot on one screen, for a phone held in one hand: when, where
   with a map a tap away, who to ring at the door, the shots to tick,
   and whether the gear is packed. What the client's page already knows
   is read from there; what he adds stays private on the relay.
   ------------------------------------------------------------ */

window.ShootDay = (() => {
  let shoots = null;
  let slug = "";
  let timer = 0;
  let failed = "";

  const recordFor = (s) => ((Desk.data && Desk.data.days) || []).find((d) => d.id === s.slug + "-" + s.date);

  async function load() {
    try {
      const names = (await listClientNames()).filter((n) => n !== "demo");
      const all = await Promise.all(names.map(async (n) => {
        try {
          const plan = await planOf(n);
          return plan.nextShoot && plan.nextShoot.date ? { slug: n, name: plan.name || n, date: plan.nextShoot.date, plan } : null;
        } catch { return null; }
      }));
      shoots = all.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
    } catch (err) { console.error("shoot day failed:", err); failed = err.message; shoots = []; }
    await Promise.all([loadContacts(), Desk.load(), hasKey() ? Papers.load() : null, gear || !hasKey() ? null : loadGear()]);
    draw();
  }

  function draw() {
    const wrap = document.getElementById("day-body");
    if (!wrap) return;
    if (wrap.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    if (!shoots) { wrap.innerHTML = '<p class="muted">Reading your shoots...</p>'; return; }
    wrap.innerHTML = "";
    if (failed) wrap.innerHTML = '<p class="muted">Could not read the shoots (' + escHtml(failed) + ").</p>";
    const today = todayIn(studioTz);
    const ahead = shoots.filter((s) => s.date >= today);
    const one = shoots.find((s) => s.slug === slug) || (ahead.length === 1 ? ahead[0] : null);
    if (one) { wrap.appendChild(sheet(one, ahead.length > 1)); return; }
    if (!ahead.length) {
      wrap.insertAdjacentHTML("beforeend", '<div class="panel"><p class="today-clear">No shoot planned.</p><p class="how">Put a date under Next shoot in a client\'s editor and its day sheet appears here.</p></div>');
      return;
    }
    for (const s of ahead) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gear-shoot";
      b.innerHTML = `<span class="gear-shoot-what"><b>${escHtml(s.name)}</b><span class="muted">${escHtml(shortDate(s.date))}${s.plan.nextShoot.time ? ", " + escHtml(s.plan.nextShoot.time) : ""}${s.plan.nextShoot.location ? " · " + escHtml(s.plan.nextShoot.location) : ""}</span></span>`;
      b.addEventListener("click", () => { slug = s.slug; draw(); scrollTo({ top: 0 }); });
      wrap.appendChild(b);
    }
  }

  // the private half, started from what the client's plan already lists
  function dayOf(s) {
    const saved = recordFor(s);
    if (saved) return saved;
    const items = [...((s.plan.filmPlan && s.plan.filmPlan.items) || []).map((i) => i.what), ...(s.plan.nextShoot.checklist || []).map((c) => typeof c === "string" ? c : (c && (c.what || c.text)) || "")].filter(Boolean);
    return { id: s.slug + "-" + s.date, slug: s.slug, date: s.date, shots: items.map((text) => ({ text, done: false })), who: "", phone: "", note: "" };
  }

  function sheet(s, many) {
    const box = document.createElement("div");
    const n = s.plan.nextShoot;
    const c = contacts[s.slug] || {};
    const day = dayOf(s);
    day.shots = day.shots || [];
    const days = Math.round((Date.parse(s.date) - Date.parse(todayIn(studioTz))) / 86400000);
    const msg = (t) => say("day-msg", t);
    // quiet: a redraw while he moves from a field to a button would swallow the tap
    const keep = async (quiet) => {
      clearTimeout(timer);
      msg("Saving...");
      try { await Desk.save("day", day, quiet === true); msg("Saved"); }
      catch (err) { msg("Not saved: " + err.message); }
    };

    if (many || days < 0) { const b = deskButton("← Shoots", () => { slug = ""; draw(); }); b.style.marginBottom = "1rem"; box.appendChild(b); }

    const top = document.createElement("div");
    top.className = "panel day-top";
    const person = day.who || c.person || "";
    const phone = day.phone || c.phone || "";
    top.innerHTML = `
      <p class="day-when">${days === 0 ? "Today" : days === 1 ? "Tomorrow" : days > 1 ? "In " + days + " days" : "Done"}</p>
      <h2>${escHtml(s.name)}</h2>
      <p class="day-line">${escHtml(shortDate(s.date))}${n.time ? ", " + escHtml(n.time) : ", no time set"}</p>
      ${n.focus ? `<p class="muted">${escHtml(n.focus)}</p>` : ""}
      <p class="day-line" style="margin-top:0.8rem">${n.location ? escHtml(n.location) : '<span class="muted">No address yet</span>'}</p>
      ${person || phone ? `<p class="muted">${escHtml([person, phone].filter(Boolean).join(", "))}</p>` : ""}
      <div class="row day-acts" style="margin-top:1rem"></div>`;
    const acts = top.querySelector(".day-acts");
    if (n.location) acts.appendChild(deskLink("Route", "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(n.location), true));
    const ring = callLink(phone, !n.location);
    if (ring) acts.appendChild(ring);
    acts.appendChild(deskButton("Share", async (b) => {
      const text = asText(s, day, person, phone);
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ text }); } catch { /* closed */ } return; }
      const ok = await copyText(text);
      b.textContent = ok ? "Copied" : "Could not copy";
      setTimeout(() => { b.textContent = "Share"; }, 1800);
    }));
    acts.appendChild(deskLink("Edit the shoot", "../" + s.slug + "/admin.html"));
    box.appendChild(top);

    // the shots
    const shots = document.createElement("div");
    shots.className = "panel";
    const done = day.shots.filter((x) => x.done).length;
    shots.innerHTML = `<h2>Shots <span class="muted">${day.shots.length ? done + " of " + day.shots.length : ""}</span></h2>`;
    day.shots.forEach((shot, i) => {
      const row = document.createElement("div");
      row.className = "gear-tick" + (shot.done ? " on" : "");
      const tick = document.createElement("button");
      tick.type = "button";
      tick.className = "gear-tick-main";
      tick.setAttribute("aria-pressed", String(!!shot.done));
      tick.innerHTML = `<span class="gear-box" aria-hidden="true">${shot.done ? "&#10003;" : ""}</span><span>${escHtml(shot.text)}</span>`;
      tick.addEventListener("click", () => { shot.done = !shot.done; keep(); });
      const x = document.createElement("button");
      x.type = "button";
      x.className = "gear-x";
      x.innerHTML = "&times;";
      x.setAttribute("aria-label", "Remove " + shot.text);
      x.addEventListener("click", () => { day.shots.splice(i, 1); keep(); });
      row.append(tick, x);
      shots.appendChild(row);
    });
    const add = document.createElement("form");
    add.className = "row day-add";
    add.innerHTML = '<label class="field" style="flex:1"><span>Add a shot</span><input id="day-shot" type="text" maxlength="160" placeholder="Chef plating, close up" autocomplete="off"></label><button class="btn-mini solid" style="align-self:flex-end">Add</button>';
    add.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = add.querySelector("input");
      const text = f.value.trim();
      if (!text) return;
      day.shots.push({ text, done: false });
      f.blur();
      await keep();
      const again = document.getElementById("day-shot");
      if (again) again.focus();
    });
    shots.appendChild(add);
    box.appendChild(shots);

    // the gear
    const g = document.createElement("div");
    g.className = "panel";
    const pack = gear && gear.shoots.find((x) => x.date === s.date);
    g.innerHTML = "<h2>Gear</h2>";
    if (pack) {
      const live = pack.items.filter(itemById);
      const packed = live.filter((id) => pack.packed.includes(id)).length;
      g.insertAdjacentHTML("beforeend", `<p class="day-line">${live.length ? packed === live.length ? "All packed" : packed + " of " + live.length + " packed" : "The list is still empty"}</p>`);
      const b = deskButton("Open the list", () => { gearView = "pack"; gearOpen = pack.id; showSheet("gear"); drawGear(); });
      b.style.marginTop = "0.8rem";
      g.appendChild(b);
    } else {
      g.insertAdjacentHTML("beforeend", '<p class="muted" style="margin-bottom:0.8rem">No packing list for this day yet.</p>');
      g.appendChild(deskButton("Make a packing list", () => {
        gearView = "pack"; gearOpen = null; showSheet("gear"); drawGear();
        const t = document.getElementById("gs-title");
        if (t) { t.value = s.name; document.getElementById("gs-date").value = s.date; }
      }));
    }
    box.appendChild(g);

    // who signed, and the forms still to make for this shoot
    const w = document.createElement("div");
    w.className = "panel";
    w.innerHTML = "<h2>Paperwork</h2>";
    const key = s.slug + "-" + s.date;
    for (const [kind, what] of [["place", "Permission for the place"], ["camera", "People on camera"]]) {
      const f = Papers.forShoot(key).find((x) => x.kind === kind);
      const row = document.createElement("div");
      row.className = "need";
      row.innerHTML = `<div class="need-what"><b>${what}</b><span>${f ? Papers.many(f.signed.length) : "No form yet"}</span></div><div class="need-acts"></div>`;
      row.lastChild.appendChild(f ? deskButton("Open", () => Papers.open(f.id)) : deskButton("Make it", () => Papers.add({ kind, shoot: key, project: s.name, place: n.location || "", date: new Date(s.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) })));
      w.appendChild(row);
    }
    box.appendChild(w);

    // what only he needs to know
    const more = document.createElement("div");
    more.className = "panel";
    more.innerHTML = `<h2>Only for you</h2><div class="lead-fields">
      <label class="field"><span>Contact on the day</span><input id="day-who" type="text" maxlength="60"></label>
      <label class="field"><span>Their phone</span><input id="day-phone" type="tel" maxlength="30"></label></div>
      <label class="field" style="margin-top:0.8rem"><span>Notes</span><textarea id="day-note" rows="3" maxlength="2000" placeholder="Parking, door code, who to ask for"></textarea></label>
      <p class="form-msg" id="day-msg" role="status" style="margin-top:0.5rem"></p>`;
    for (const k of ["who", "phone", "note"]) {
      const f = more.querySelector("#day-" + k);
      f.value = day[k] || (k === "who" ? c.person || "" : k === "phone" ? c.phone || "" : "");
      f.addEventListener("input", () => { day[k] = f.value; msg("Saving..."); clearTimeout(timer); timer = setTimeout(() => keep(true), 900); });
      f.addEventListener("change", () => keep(true));
    }
    box.appendChild(more);
    return box;
  }

  function asText(s, day, person, phone) {
    const n = s.plan.nextShoot;
    return [s.name + ", " + shortDate(s.date) + (n.time ? ", " + n.time : ""), n.location || "",
      n.location ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(n.location) : "",
      person || phone ? "Contact: " + [person, phone].filter(Boolean).join(", ") : "",
      day.shots.length ? "\nShots:\n" + day.shots.map((x) => "- " + x.text).join("\n") : "",
      day.note ? "\n" + day.note : ""].filter(Boolean).join("\n");
  }

  onReady(() => {
    if (!document.getElementById("day-body")) return;
    Desk.onChange(() => { if (shoots) draw(); });
    Papers.onChange(() => { if (shoots) draw(); });
    whenSheet("day", () => { draw(); load(); });
    document.addEventListener("sheet", (e) => { if (e.detail === "day" && shoots) draw(); });
  });

  return { open(which) { slug = which; draw(); } };
})();
