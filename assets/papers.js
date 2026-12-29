/* Paperwork
   ------------------------------------------------------------
   Releases and NDAs. He makes a form for a shoot, sends the link or
   hands over his phone, and sees who signed. The text of a form is fixed
   the moment it is made; a new wording means a new form.
   Needs desk.js, paper.js and paper-texts.js.
   ------------------------------------------------------------ */
window.Papers = (() => {
  const URL_ = "https://kresha-idea-box.vollerodaniele.workers.dev";
  const LAWS = {
    be: { name: "Belgium", law: "the laws of Belgium", courts: "the courts of Antwerp, Belgium" },
    ca: { name: "California", law: "the laws of the State of California, United States", courts: "the state and federal courts located in Los Angeles County, California" }
  };
  // what the signing page says first; the last one names the fines, so nobody is surprised by them
  const POINTS = {
    camera: ["We may film, photograph and record you on this shoot.", "We and our clients may use those images anywhere, also in advertising, without an end date and without paying you extra.",
      "Do not post or share anything from the set unless we approve it in writing.", "Posting without approval costs EUR 750 for the first item on each platform, then EUR 5,000 per item, per platform, per day."],
    place: ["We may enter the location on the agreed dates to film and photograph it.", "We and our clients may use those images anywhere, also in advertising, without an end date.",
      "We leave the place as we found it and repair damage we cause.", "You confirm that you own the place or may sign for it."],
    nda: ["You keep everything we share with you private.", "You use it only for our work together.", "This lasts five years after we share something, and longer for trade secrets."]
  };
  let forms = null, error = "", openId = "", making = null, reading = null;
  const listeners = [];
  const link = (f) => location.origin + "/sign/#" + f.id;
  const many = (n) => n === 0 ? "Nobody signed yet" : n === 1 ? "1 person signed" : n + " people signed";

  async function call(path, body) {
    const res = await fetch(URL_ + path, { method: body ? "POST" : "GET", cache: "no-store", headers: { "X-Studio-Key": token(), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "the relay said " + res.status);
    return data;
  }
  function load(again) {
    if (reading) return reading;
    if (forms && !again) return Promise.resolve(forms);
    reading = (async () => {
      try { const d = await call("/papers"); if (!Array.isArray(d.forms)) throw new Error("the relay does not know this page yet"); forms = d.forms; error = ""; }
      catch (err) { console.error("paperwork failed:", err); error = err.message; }
      reading = null; draw(true); for (const fn of listeners) fn();
      return forms;
    })();
    return reading;
  }

  function draw(news) {
    const wrap = document.getElementById("paper-body");
    if (!wrap || (news && making && wrap.querySelector("form"))) return;
    if (!forms) { wrap.innerHTML = '<p class="muted">' + (error ? "Could not read your paperwork (" + escHtml(error) + ")." : "Reading...") + "</p>"; return; }
    wrap.innerHTML = "";
    if (making) { wrap.appendChild(maker()); return; }
    const one = forms.find((f) => f.id === openId);
    if (one) { wrap.appendChild(detail(one)); return; }
    if (error) wrap.insertAdjacentHTML("beforeend", '<p class="muted" style="margin-bottom:1rem">Could not refresh (' + escHtml(error) + ").</p>");
    if (!forms.length) {
      const p = document.createElement("div");
      p.className = "panel";
      p.innerHTML = '<p class="today-clear">No forms yet.</p><p class="how" style="margin-bottom:1rem">Make one for a shoot, then send the link or let people sign on your phone.</p>';
      const row = document.createElement("div"); row.className = "row";
      for (const k of ["place", "camera", "nda"]) row.appendChild(deskButton(Paper.KINDS[k].name, () => add({ kind: k }), k === "place"));
      p.appendChild(row); wrap.appendChild(p); return;
    }
    const group = (title, list) => {
      if (!list.length) return;
      if (title) wrap.insertAdjacentHTML("beforeend", '<p class="muted" style="margin:1.6rem 0 0.7rem">' + title + "</p>");
      for (const f of list) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "gear-shoot";
        b.innerHTML = `<span class="gear-shoot-what"><b>${escHtml(Paper.KINDS[f.kind].name)}${f.project ? ": " + escHtml(f.project) : ""}</b><span class="muted">${escHtml([f.date, f.place, many(f.signed.length)].filter(Boolean).join(" · "))}</span></span>`;
        b.addEventListener("click", () => { openId = f.id; draw(); scrollTo({ top: 0 }); });
        wrap.appendChild(b);
      }
    };
    group("", forms.filter((f) => !f.closed));
    group("Closed", forms.filter((f) => f.closed));
  }

  /* ---------- a new form ---------- */
  function add(from) { making = { kind: "camera", ...from }; openId = ""; draw(); scrollTo({ top: 0 }); }

  function maker() {
    const box = document.createElement("form"), was = forms[0] || {};
    box.className = "panel"; box.noValidate = true;
    const v = (s) => escHtml(s || "").replace(/"/g, "&quot;");
    const field = (id, label, value, max, hint) => `<label class="field" data-f="${id}"><span>${label}</span><input id="pp-${id}" type="text" maxlength="${max}" value="${v(value)}" placeholder="${v(hint)}" autocomplete="off"></label>`;
    const here = was.law || (/^America\//.test(studioTz) ? "ca" : "be");
    box.innerHTML = `<div class="lead-top"></div>
      <div class="bc-kinds sales-chips">${["place", "camera", "nda"].map((k) => `<button type="button" class="bc-kind" data-k="${k}">${Paper.KINDS[k].name}</button>`).join("")}</div>
      <p class="muted" id="pp-what" style="margin-bottom:1rem"></p>
      <div class="lead-fields">${field("project", "Production", making.project, 120, "Clinic film for Cynthetic Medi")}${field("place", "Address", making.place, 200, "Street, number, city")}${field("date", "Dates", making.date, 60, "12 January 2027")}
        ${field("areas", "Which areas", making.areas, 300, "Reception, two rooms, parking")}${field("fee", "Fee you pay, if any", making.fee, 120, "Leave empty for no fee")}
        <label class="field"><span>Law that applies</span><select id="pp-law">${Object.entries(LAWS).map(([id, l]) => `<option value="${id}"${id === here ? " selected" : ""}>${l.name}</option>`).join("")}</select></label></div>
      <p class="muted" style="margin:1.4rem 0 0.7rem">Your side. This is remembered for the next form.</p>
      <div class="lead-fields">${field("company", "Official company name", was.company, 100, "As it is registered")}${field("address", "Registered address", was.address, 160, "Street, number, city, country")}${field("by", "Who signs it out", was.by, 80, "Your full name")}</div>
      <div class="row" style="margin-top:1.2rem"></div><p class="form-msg" id="pp-msg" role="status" style="margin-top:0.6rem"></p>
      <details class="fold" style="margin-top:1rem"><summary>Read the text first</summary><div id="pp-text"></div></details>`;
    const get = (id) => box.querySelector("#pp-" + id).value.trim();
    const msg = (t) => { box.querySelector("#pp-msg").textContent = t; };
    const build = () => {
      const l = LAWS[get("law")], k = making.kind, f = { kind: k, law: get("law"), title: Paper.KINDS[k].title, points: POINTS[k], shoot: making.shoot || "" };
      for (const id of ["project", "place", "date", "areas", "fee", "company", "address", "by"]) f[id] = get(id);
      if (k !== "place") f.areas = f.fee = "";
      if (k === "nda") f.place = f.date = "";
      const put = { company: [f.company, f.address].filter(Boolean).join(", "), law: l.law, courts: l.courts };
      f.text = PAPER_TEXTS[k].replace(/\{(company|law|courts)\}/g, (_, w) => put[w]);
      return f;
    };
    const paint = () => {
      const k = making.kind;
      for (const b of box.querySelectorAll("[data-k]")) b.setAttribute("aria-pressed", String(b.dataset.k === k));
      box.querySelector("#pp-what").textContent = { place: "The owner or manager signs that you may film there.", camera: "Everybody who can be seen, and every visitor on set, signs this one. One link works for all of them.", nda: "For freelancers, models and partners who hear or see things that are not public yet." }[k];
      for (const id of ["areas", "fee"]) box.querySelector(`[data-f="${id}"]`).hidden = k !== "place";
      for (const id of ["place", "date"]) box.querySelector(`[data-f="${id}"]`).hidden = k === "nda";
      box.querySelector('[data-f="project"] span').textContent = k === "nda" ? "What it is about" : "Production";
      box.querySelector("#pp-text").replaceChildren(Paper.sheet(build()));
    };
    for (const b of box.querySelectorAll("[data-k]")) b.addEventListener("click", () => { making.kind = b.dataset.k; paint(); });
    box.addEventListener("input", () => { msg(""); paint(); });
    box.addEventListener("submit", (e) => { e.preventDefault(); make.click(); });
    box.querySelector(".lead-top").appendChild(deskButton("← Back", () => { making = null; draw(); }));
    const make = deskButton("Make the form", async () => {
      const f = build();
      for (const [id, text] of [["project", "Say what it is for."], ...(f.kind === "nda" ? [] : [["place", "Fill in the address."], ["date", "Fill in the date."]]), ["company", "Fill in your official company name."], ["address", "Fill in your registered address."], ["by", "Fill in who signs it out."]])
        if (!f[id]) { msg(text); box.querySelector("#pp-" + id).focus(); return; }
      msg("Making it...");
      try { const d = await call("/papers/new", f); forms.unshift(d.form); making = null; openId = d.form.id; draw(); scrollTo({ top: 0 }); for (const fn of listeners) fn(); }
      catch (err) { console.error("form not made:", err); msg("Not made: " + err.message + ". What you typed is still here."); }
    }, true);
    box.querySelector(".row").appendChild(make);
    paint();
    return box;
  }

  /* ---------- one form ---------- */
  function detail(f) {
    const box = document.createElement("div"), k = Paper.KINDS[f.kind];
    box.appendChild(deskButton("← Paperwork", () => { openId = ""; draw(); }));
    const top = document.createElement("div");
    top.className = "panel day-top"; top.style.marginTop = "1rem";
    top.innerHTML = `<p class="day-when">${escHtml(k.name)}${f.closed ? ", closed" : ""}</p><h2>${escHtml(f.project || k.title)}</h2><p class="day-line">${escHtml([f.date, f.place].filter(Boolean).join(", "))}</p><p class="muted">${escHtml([f.areas, f.fee ? "Fee: " + f.fee : "", (LAWS[f.law] || LAWS.be).name + " law"].filter(Boolean).join(" · "))}</p><div class="row day-acts" style="margin-top:1rem"></div><p class="form-msg" id="pd-msg" role="status" style="margin-top:0.6rem"></p>`;
    const acts = top.querySelector(".day-acts"), msg = (t) => { top.querySelector("#pd-msg").textContent = t; };
    const guard = (run) => async (b) => { try { await run(b); } catch (err) { console.error("paperwork:", err); msg("That did not work: " + err.message + "."); } };
    if (!f.closed) {
      const text = `Hi, before we film, please read and sign this (${k.title}):\n${link(f)}`;
      acts.append(deskButton("Copy link", async (b) => { const ok = await copyText(link(f)); b.textContent = ok ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = "Copy link"; }, 1800); }, true),
        deskLink("WhatsApp", "https://wa.me/?text=" + encodeURIComponent(text)), deskLink("Sign on this device", link(f)));
    }
    acts.appendChild(deskButton("Refresh", () => load(true)));
    box.appendChild(top);

    const list = document.createElement("div");
    list.className = "panel";
    list.innerHTML = "<h2>" + many(f.signed.length) + "</h2>";
    for (const s of f.signed) {
      const row = document.createElement("div");
      row.className = "need";
      row.innerHTML = `<div class="need-what"><b>${escHtml(s.name)}</b><span>${escHtml([s.role, s.adult ? "" : "under 18", s.at ? Paper.when(s.at) : ""].filter(Boolean).join(" · "))}</span></div><div class="need-acts"></div>`;
      row.lastChild.append(deskButton("Open", guard(() => view(f, s))), dangerButton("Delete", async () => {
        try { await call("/papers/drop", { id: f.id, sign: s.id }); f.signed = f.signed.filter((x) => x !== s); draw(); for (const fn of listeners) fn(); }
        catch (err) { msg("Not deleted: " + err.message + "."); }
      }));
      list.appendChild(row);
    }
    box.appendChild(list);

    const end = document.createElement("div"); end.className = "row";
    end.appendChild(deskButton(f.closed ? "Open it again" : "Close this form", guard(async () => { await call("/papers/close", { id: f.id, closed: !f.closed }); f.closed = !f.closed; draw(); })));
    if (!f.signed.length) end.appendChild(dangerButton("Remove", async () => { try { await call("/papers/remove", { id: f.id }); forms = forms.filter((x) => x !== f); openId = ""; draw(); for (const fn of listeners) fn(); } catch (err) { msg("Not removed: " + err.message + "."); } }));
    box.appendChild(end);
    return box;
  }

  async function view(f, s) {
    const { record } = await call("/papers/signed?form=" + encodeURIComponent(f.id) + "&id=" + encodeURIComponent(s.id));
    const wrap = document.getElementById("paper-body"), paper = Paper.sheet(record.form, record), row = document.createElement("div");
    row.className = "row"; row.style.marginBottom = "1rem";
    row.append(deskButton("← Back", () => { draw(); }), deskButton("Print or save as PDF", () => Paper.print(paper, record.form.title + ", " + record.person.name), true));
    wrap.replaceChildren(row, paper); scrollTo({ top: 0 });
  }

  onReady(() => {
    if (!document.getElementById("paper-body")) return;
    whenSheet("paper", () => { draw(); load(); });
    document.addEventListener("sheet", (e) => { if (e.detail === "paper") { draw(true); } });
  });

  return {
    load, onChange: (fn) => listeners.push(fn), many,
    add(from) { showSheet("paper"); load().then(() => forms && add(from || {})); },
    open(id) { openId = id; making = null; showSheet("paper"); draw(); },
    forShoot: (shoot) => (forms || []).filter((f) => f.shoot === shoot && !f.closed)
  };
})();
