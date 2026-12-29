/* A release or NDA as a sheet of paper
   ------------------------------------------------------------
   Used by the page people sign on and by the dashboard, so what he
   prints later is what they saw. White on purpose: it is printed.
   ------------------------------------------------------------ */
window.Paper = (() => {
  const KINDS = {
    camera: { name: "On camera", title: "Set Visitor & Talent Release Agreement", who: "Signatory", role: "Your role on set", roleHint: "Model, guest, client, crew" },
    place: { name: "Location", title: "Location Release Agreement", who: "Grantor", role: "You are the", roleHint: "Owner, tenant, manager", company: "Company, if any" },
    nda: { name: "NDA", title: "Non-Disclosure and Confidentiality Agreement", who: "Recipient", role: "Your role", roleHint: "Freelancer, model, client", company: "Company, if any" }
  };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // "# " a section, "## " a clause, "- " a point, anything else a paragraph
  function words(text) {
    const box = document.createDocumentFragment();
    let list = null;
    for (const line of String(text || "").split("\n")) {
      if (line.startsWith("- ")) { if (!list) { list = el("ul"); box.appendChild(list); } list.appendChild(el("li", "", line.slice(2))); continue; }
      list = null;
      if (line.startsWith("## ")) box.appendChild(el("h4", "", line.slice(3)));
      else if (line.startsWith("# ")) box.appendChild(el("h3", "", line.slice(2)));
      else if (line.trim()) box.appendChild(el("p", "", line));
    }
    return box;
  }

  const when = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }); };

  function table(rows) {
    const t = el("dl", "paper-rows");
    for (const [k, v] of rows) if (v) { const r = el("div"); r.append(el("dt", "", k), el("dd", "", v)); t.appendChild(r); }
    return t;
  }

  function ink(src, name) {
    const i = el("img", "paper-ink");
    if (/^data:image\/png;base64,/.test(src || "")) i.src = src;
    i.alt = "Signature of " + name;
    return i;
  }

  // form: what was made in the dashboard. signed: the person, or nothing yet.
  function sheet(form, signed) {
    const k = KINDS[form.kind] || KINDS.camera;
    const s = el("article", "paper");
    s.append(el("p", "paper-mark", "NOIR AU NOIR"), el("h2", "", form.title));
    s.appendChild(table([
      ["Company", "Noir au Noir"],
      [form.kind === "nda" ? "Purpose" : "Production", form.project], ["Location", form.place], [form.kind === "place" ? "Shoot dates" : "Date", form.date],
      ["Agreed areas", form.areas], ["Fee", form.kind === "place" ? form.fee || "None" : ""]
    ]));
    s.appendChild(words(form.text));
    if (signed) {
      const p = signed.person, end = el("section", "paper-signed");
      end.append(el("h3", "", k.who), table([["Name", p.name], [form.kind === "camera" ? "Role on set" : "Role", p.role], ["Company", p.company], ["Email", p.email], ["Phone", p.phone], ["Age", form.kind === "camera" ? signed.adult ? "18 or older" : "Under 18" : ""], ["Signed", when(signed.at)]]), ink(signed.ink, p.name));
      if (!signed.adult) end.append(el("h3", "", "Parent or legal guardian"), table([["Name", signed.guardian], ["Signed", when(signed.at)]]), ink(signed.guardianInk, signed.guardian));
      end.append(el("h3", "", "On behalf of the Company"), table([["Company", "Noir au Noir"], ["Issued by", form.by], ["Issued", when(form.made)]]), el("p", "paper-ref", "Signed electronically at noiraunoir.com. Reference " + form.id + " / " + signed.id));
      s.appendChild(end);
    }
    return s;
  }

  // prints one sheet and nothing around it; the file is named after what it is
  function print(node, name) {
    const hold = el("div", "paper-print"), was = document.title;
    hold.appendChild(node.cloneNode(true));
    document.body.appendChild(hold);
    document.documentElement.classList.add("printing-paper");
    document.title = name;
    const done = () => { hold.remove(); document.documentElement.classList.remove("printing-paper"); document.title = was; removeEventListener("afterprint", done); };
    addEventListener("afterprint", done);
    Promise.all([...hold.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))).then(() => window.print());
  }

  return { KINDS, sheet, words, print, when };
})();
