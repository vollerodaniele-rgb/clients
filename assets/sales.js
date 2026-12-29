/* Sales
   ------------------------------------------------------------
   Everybody he is trying to win, in the order it happens: write to
   them, send an idea, send a proposal, client. Each one carries the day
   he should be back in touch, and that day puts them on Today and in
   the morning message. Sending a page sets it by itself, five days on.
   ------------------------------------------------------------ */

window.Sales = (() => {
  const STAGES = [
    { id: "new", name: "To contact" },
    { id: "talking", name: "In touch" },
    { id: "idea", name: "Idea sent" },
    { id: "proposal", name: "Proposal sent" },
    { id: "won", name: "Client" },
    { id: "lost", name: "Not now" }
  ];
  const WAIT = 5;   // days before following up
  let openId = "";
  let adding = false;
  let filter = "active";

  const list = () => (Desk.data && Desk.data.leads) || [];
  const today = () => todayIn(studioTz);
  const ago_ = (iso) => { const n = Math.round((Date.parse(today()) - Date.parse(iso)) / 86400000); return n <= 0 ? "today" : n === 1 ? "yesterday" : n + " days ago"; };

  function line(l) {
    const seen = l.proposal && ((Desk.data && Desk.data.proposals) || []).find((p) => p.slug === "proposal:" + l.proposal);
    const bits = [];
    if (seen && seen.accepted) bits.push("accepted the proposal");
    else {
      if (l.stage === "proposal" && l.sent) bits.push("proposal sent " + ago_(l.sent));
      if (l.stage === "idea" && l.sent) bits.push("idea sent " + ago_(l.sent));
      if (seen && seen.opens) bits.push("opened " + seen.opens + " time" + (seen.opens === 1 ? "" : "s"));
    }
    if (l.next && l.stage !== "won" && l.stage !== "lost") bits.push(l.next < today() ? "was due " + shortDate(l.next) : l.next === today() ? "due today" : "back in touch " + shortDate(l.next));
    if (!bits.length && l.contact) bits.push(l.contact);
    return bits.join(" · ");
  }

  /* ---------- the list ---------- */
  function draw(news) {
    const wrap = document.getElementById("sales-body");
    if (!wrap) return;
    // news from elsewhere never pulls an open form out from under him
    if (news && (adding || openId) && wrap.querySelector(".lead-form")) return;
    if (!Desk.data) {
      wrap.innerHTML = '<p class="muted">' + (Desk.error ? "Could not read your pipeline (" + escHtml(Desk.error) + ")." : "Reading...") + "</p>";
      return;
    }
    wrap.innerHTML = "";
    if (adding) { wrap.appendChild(form({ id: Desk.id(), name: "", stage: "new", next: today() }, true)); return; }
    const one = openId && list().find((l) => l.id === openId);
    if (one) { wrap.appendChild(form(one, false)); return; }
    openId = "";

    if (!list().length) {
      const p = document.createElement("div");
      p.className = "panel";
      p.innerHTML = '<p class="today-clear">Nobody here yet.</p><p class="how" style="margin-bottom:1rem">Add the people you want to work with. When you send one of them an idea or a proposal from here, they move along and you are reminded after five days.</p>';
      p.appendChild(deskButton("Bring in the proposals I already sent", bringIn, true));
      wrap.appendChild(p);
      return;
    }

    const chips = document.createElement("div");
    chips.className = "bc-kinds sales-chips";
    for (const [id, name] of [["active", "Active"], ["won", "Clients"], ["lost", "Not now"]]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "bc-kind";
      b.setAttribute("aria-pressed", String(filter === id));
      b.textContent = name + " " + list().filter((l) => id === "active" ? l.stage !== "won" && l.stage !== "lost" : l.stage === id).length;
      b.addEventListener("click", () => { filter = id; draw(); });
      chips.appendChild(b);
    }
    wrap.appendChild(chips);

    const board = document.createElement("div");
    board.className = "board";
    for (const s of STAGES) {
      if (filter === "active" ? s.id === "won" || s.id === "lost" : s.id !== filter) continue;
      const here = list().filter((l) => l.stage === s.id).sort((a, b) => (a.next || "9").localeCompare(b.next || "9") || a.name.localeCompare(b.name));
      const col = document.createElement("section");
      col.className = "col" + (here.length ? "" : " empty");
      col.innerHTML = `<h2>${s.name} <i>${here.length}</i></h2>`;
      for (const l of here) {
        const due = l.next && l.next <= today() && s.id !== "won" && s.id !== "lost";
        const b = document.createElement("button");
        b.type = "button";
        b.className = "lead" + (due ? " due" : "");
        b.innerHTML = `<b>${escHtml(l.name)}</b><span>${escHtml(line(l))}</span>`;
        b.addEventListener("click", () => { openId = l.id; draw(); scrollTo({ top: 0 }); });
        col.appendChild(b);
      }
      board.appendChild(col);
    }
    if (filter !== "active") board.classList.add("one");
    wrap.appendChild(board);
  }

  /* ---------- one person ---------- */
  function form(l, fresh) {
    const box = document.createElement("div");
    box.className = "panel lead-form";
    const field = (id, label, value, type, extra) => `<label class="field"><span>${label}</span><input id="ld-${id}" type="${type || "text"}" value="${escHtml(value || "").replace(/"/g, "&quot;")}" ${extra || ""}></label>`;
    box.innerHTML = `
      <div class="lead-top"></div>
      <div class="lead-fields">
        ${field("name", "Company or name", l.name, "text", 'maxlength="60" placeholder="Fema Clinic"')}
        ${field("contact", "Who you speak to", l.contact, "text", 'maxlength="60"')}
        ${field("phone", "Phone", l.phone, "tel", 'maxlength="30"')}
        ${field("email", "Email", l.email, "email", 'maxlength="120"')}
        <label class="field"><span>Where it stands</span><select id="ld-stage">${STAGES.map((s) => `<option value="${s.id}"${s.id === l.stage ? " selected" : ""}>${s.name}</option>`).join("")}</select></label>
        ${field("next", "Back in touch on", l.next, "date")}
      </div>
      <label class="field" style="margin-top:0.8rem"><span>Notes</span><textarea id="ld-note" rows="3" maxlength="2000" placeholder="What they want, what you promised">${escHtml(l.note || "")}</textarea></label>
      <div class="row" id="ld-save-row" style="margin-top:1rem"></div>
      <p class="form-msg" id="ld-msg" style="margin-top:0.6rem"></p>`;

    const get = (id) => box.querySelector("#ld-" + id).value.trim();
    const msg = (t) => { box.querySelector("#ld-msg").textContent = t; };
    const collect = () => ({ ...l, name: get("name"), contact: get("contact"), phone: get("phone"), email: get("email"), stage: get("stage"), next: get("next"), note: get("note") });
    const leave = () => { openId = ""; adding = false; document.activeElement.blur(); draw(); };

    // moving somebody along sets the day to be back in touch, unless he chose one
    let ownDay = false;
    box.querySelector("#ld-next").addEventListener("change", () => { ownDay = true; });
    box.querySelector("#ld-stage").addEventListener("change", (e) => {
      const st = e.target.value;
      if (ownDay) return;
      if (st === "idea" || st === "proposal" || st === "talking") box.querySelector("#ld-next").value = plusDays(today(), WAIT);
      if (st === "won" || st === "lost") box.querySelector("#ld-next").value = "";
    });

    const store = async () => {
      const now = collect();
      if (!now.name) { msg("Give them a name."); box.querySelector("#ld-name").focus(); return false; }
      if (now.stage !== l.stage && (now.stage === "idea" || now.stage === "proposal")) now.sent = today();
      if (fresh) now.made = new Date().toISOString();
      msg("Saving...");
      try { await Desk.save("lead", now); return true; }
      catch (err) { msg("Not saved: " + err.message + ". What you typed is still here."); return false; }
    };

    const top = box.querySelector(".lead-top");
    top.appendChild(deskButton("← Back", leave));
    const row = box.querySelector("#ld-save-row");
    row.appendChild(deskButton(fresh ? "Add" : "Save", async () => { if (await store()) leave(); }, true));
    if (!fresh) {
      row.appendChild(dangerButton("Remove", async () => { try { await Desk.remove("lead", l.id); leave(); } catch (err) { msg("Not removed: " + err.message); } }));
      if (l.stage !== "won" && l.stage !== "lost") box.appendChild(followUp(l));
    }
    if (fresh) setTimeout(() => box.querySelector("#ld-name").focus(), 0);
    return box;
  }

  /* The message is ready; he only sends it. Nothing here goes out by
     itself: WhatsApp or mail opens with the text in it. */
  function followUp(l) {
    const box = document.createElement("div");
    box.className = "lead-follow";
    const page = l.stage === "proposal" && l.proposal ? location.origin + "/p/" + l.proposal + "/" : l.stage === "idea" && l.idea ? location.origin + "/i/" + l.idea + "/" : "";
    const who = greetable((l.contact || "").split(/\s+/)[0] || "");
    const texts = {
      nl: `Hey${who ? " " + who : ""}, ` + (l.stage === "proposal" ? "heb je ons voorstel al kunnen bekijken? Als iets niet klopt of je hebt vragen, pas ik het graag aan."
        : l.stage === "idea" ? "heb je ons idee al kunnen bekijken? Ik ben benieuwd wat je ervan vindt."
        : "ik kom nog even terug op ons contact. Heb je deze week tijd voor een kort gesprek?") + (page ? "\n\n" + page : "") + (l.stage === "proposal" || l.stage === "idea" ? "" : "\n\n" + location.origin + "/call/"),
      en: `Hey${who ? " " + who : ""}, ` + (l.stage === "proposal" ? "did you get a chance to look at our proposal? If something is off or you have a question, I am happy to change it."
        : l.stage === "idea" ? "did you get a chance to look at our idea? I would love to hear what you think."
        : "just coming back to you. Do you have time for a short call this week?") + (page ? "\n\n" + page : "") + (l.stage === "proposal" || l.stage === "idea" ? "" : "\n\n" + location.origin + "/call/")
    };
    let lang = "nl";
    try { lang = localStorage.getItem("noir-lang") === "en" ? "en" : "nl"; } catch { /* Dutch then */ }
    box.innerHTML = `<h2>Follow up</h2>
      <div class="bc-kinds" style="margin:0 0 0.7rem"><button type="button" class="bc-kind" data-l="nl">Nederlands</button><button type="button" class="bc-kind" data-l="en">English</button></div>
      <label class="field"><span>The message, change what you like</span><textarea id="ld-text" rows="5"></textarea></label><div class="row" style="margin-top:0.8rem"></div>`;
    const area = box.querySelector("textarea");
    const paint = () => { area.value = texts[lang]; for (const b of box.querySelectorAll("[data-l]")) b.setAttribute("aria-pressed", String(b.dataset.l === lang)); };
    for (const b of box.querySelectorAll("[data-l]")) b.addEventListener("click", () => { lang = b.dataset.l; try { localStorage.setItem("noir-lang", lang); } catch { /* fine */ } paint(); });
    paint();
    const row = box.querySelector(".row");
    // wa.me wants the country in front; a Belgian 0470 becomes 32470
    let digits = String(l.phone || "").replace(/[^\d+]/g, "").replace(/^\+/, "").replace(/^00/, "");
    if (/^0\d{8,9}$/.test(digits)) digits = "32" + digits.slice(1);
    const go = (text, make) => {
      const a = deskLink(text, "#", true);
      a.addEventListener("click", () => { a.href = make(area.value); });
      a.target = "_blank";
      a.rel = "noopener";
      return a;
    };
    if (digits.length >= 9) row.appendChild(go("WhatsApp", (t) => "https://wa.me/" + digits + "?text=" + encodeURIComponent(t)));
    if (l.email) row.appendChild(go("Mail", (t) => "mailto:" + l.email + "?subject=" + encodeURIComponent("Noir au Noir") + "&body=" + encodeURIComponent(t)));
    row.appendChild(deskButton("Copy", async (b) => { const ok = await copyText(area.value); b.textContent = ok ? "Copied" : "Select it"; setTimeout(() => { b.textContent = "Copy"; }, 1800); }));
    row.appendChild(deskButton("Done, remind me in " + WAIT + " days", async () => {
      const keep = list().find((x) => x.id === l.id) || l;
      await Desk.save("lead", { ...keep, stage: keep.stage === "new" ? "talking" : keep.stage, next: plusDays(today(), WAIT), asked: (keep.asked || 0) + 1 });
      openId = "";
      draw();
    }));
    return box;
  }

  /* ---------- filling itself ---------- */
  /* A proposal or an idea made in the dashboard moves that name along,
     or adds it. Quiet when it fails: the page itself was made. */
  async function sent(kind, name, slug) {
    try {
      if (!await Desk.load()) return;
      const same = list().find((l) => l.name.trim().toLowerCase() === name.trim().toLowerCase());
      // a client who gets a new proposal is not pushed back down the board
      const stage = same && same.stage === "won" ? "won" : kind === "idea" && same && same.stage === "proposal" ? "proposal" : kind;
      await Desk.save("lead", { ...(same || { id: Desk.id(), name, made: new Date().toISOString() }), stage, [kind]: slug, sent: today(), next: stage === "won" ? "" : plusDays(today(), WAIT) });
    } catch (err) { console.error("could not move them along:", err); }
  }

  async function bringIn(btn) {
    btn.textContent = "Reading...";
    const headers = { Accept: "application/vnd.github+json", Authorization: "Bearer " + token() };
    const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/proposals`, { headers, cache: "no-store" });
    if (!res.ok) throw new Error("GitHub said " + res.status);
    const slugs = (await res.json()).filter((f) => f.name.endsWith(".json") && !f.name.startsWith("_")).map((f) => f.name.slice(0, -5));
    for (const slug of slugs) {
      const d = await (await fetch(`../proposals/${slug}.json`, { cache: "no-store" })).json();
      const seen = ((Desk.data && Desk.data.proposals) || []).find((p) => p.slug === "proposal:" + slug);
      await Desk.save("lead", { id: Desk.id(), name: d.client || slug, proposal: slug, stage: seen && seen.accepted ? "won" : "proposal", next: seen && seen.accepted ? "" : today(), made: new Date().toISOString() });
    }
    draw();
  }

  onReady(() => {
    if (!document.getElementById("sales-body")) return;
    Desk.onChange(() => draw(true));
    whenSheet("sales", () => { draw(); Desk.load(); });
    document.addEventListener("sheet", (e) => { if (e.detail !== "sales" && (openId || adding)) { openId = ""; adding = false; } else if (e.detail === "sales") draw(); });
  });

  return {
    add(from) { adding = true; openId = ""; draw(); if (from) for (const k of ["name", "contact", "phone", "email"]) { const f = document.getElementById("ld-" + k); if (f && from[k]) f.value = from[k]; } },
    open(id) { openId = id; adding = false; draw(); },
    line, sent
  };
})();
