/* Video calls
   ------------------------------------------------------------
   One block at the top of the agenda: is Zoom working, so each video
   call booked on /call/ gets its own meeting? And a backup link, his
   personal room, used if Zoom is not set up or refuses.

   Zoom's keys live on the relay as secrets. This page never sees them,
   only whether they work.
   ------------------------------------------------------------ */

onReady(() => {
  if (!document.getElementById("meet-panel")) return;
  whenSheet("agenda", drawMeet);
  const save = document.getElementById("meet-save");
  if (save) save.addEventListener("click", saveMeetLink);
});

async function drawMeet() {
  const panel = document.getElementById("meet-panel");
  const state = document.getElementById("meet-state");
  panel.hidden = false;

  try {
    const res = await fetch(RELAY + "/video/link", { headers: { "X-Studio-Key": token() }, cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const v = await res.json();
    document.getElementById("meet-link").value = v.link || "";

    if (v.zoom === "ok") {
      state.textContent = "Zoom is on: every video call gets its own meeting, moved and cancelled with the call.";
    } else if (v.zoom === "off") {
      state.textContent = v.link
        ? "Zoom keys are not set yet, so video calls get the backup link below."
        : "Zoom keys are not set yet and there is no backup link, so the booking page only offers phone calls.";
    } else {
      state.textContent = "Zoom is not working: " + v.zoom + ". " +
        (v.link ? "Video calls get the backup link until it is fixed." : "Add a backup link below so video calls still get one.");
    }
  } catch (err) {
    console.error("video status failed:", err);
    state.textContent = "Could not ask the relay about video calls.";
  }
}

async function saveMeetLink() {
  const msg = document.getElementById("meet-msg");
  const link = document.getElementById("meet-link").value.trim();
  const btn = document.getElementById("meet-save");
  if (link && !/^https:\/\//.test(link)) { msg.textContent = "The link must start with https://"; return; }
  btn.disabled = true;
  msg.textContent = "Saving...";
  try {
    const res = await fetch(RELAY + "/video/link", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Studio-Key": token() },
      body: JSON.stringify({ link })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || String(res.status));
    msg.textContent = link ? "Saved." : "Backup link removed.";
    drawMeet();
  } catch (err) {
    msg.textContent = "Not saved: " + err.message;
  } finally {
    btn.disabled = false;
  }
}
