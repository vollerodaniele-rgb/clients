/* Video calls
   ------------------------------------------------------------
   One line at the top of the agenda: is Google connected, so video
   calls booked on /call/ get a Meet link? Connect it once from here;
   Google asks for permission and sends the browser back.

   The connection lives on the relay. This page never sees Google's
   permission, only whether there is one.
   ------------------------------------------------------------ */

onReady(() => {
  const panel = document.getElementById("meet-panel");
  if (!panel) return;
  whenSheet("agenda", drawMeet);
});

async function drawMeet() {
  const panel = document.getElementById("meet-panel");
  const state = document.getElementById("meet-state");
  const go = document.getElementById("meet-go");
  panel.hidden = false;

  let s;
  try {
    const res = await fetch(RELAY + "/google/status", { headers: { "X-Studio-Key": token() }, cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    s = await res.json();
  } catch (err) {
    console.error("google status failed:", err);
    state.textContent = "Could not ask the relay about Google.";
    go.hidden = true;
    return;
  }

  go.hidden = false;
  go.onclick = null;

  if (!s.ready) {
    state.textContent = "Not set up yet: the relay needs the Google app id and secret first.";
    go.hidden = true;
    return;
  }

  if (s.connected && !s.broken) {
    state.textContent = "Google Meet is on" + (s.email ? " for " + s.email : "") +
      ". Video calls get their link and land in your Google Calendar.";
    go.textContent = "Disconnect";
    go.onclick = async () => {
      if (!confirm("Disconnect Google? Video calls will still be booked, but without a Meet link.")) return;
      go.disabled = true;
      try {
        await fetch(RELAY + "/google/forget", { method: "POST", headers: { "X-Studio-Key": token() } });
      } finally {
        go.disabled = false;
        drawMeet();
      }
    };
    return;
  }

  state.textContent = s.broken
    ? "Google stopped working. Video calls are booked without a Meet link until you reconnect."
    : "Not connected. Video calls are booked, but without a Meet link.";
  go.textContent = s.broken ? "Reconnect Google" : "Connect Google";
  go.onclick = async () => {
    go.disabled = true;
    try {
      const res = await fetch(RELAY + "/google/start", { method: "POST", headers: { "X-Studio-Key": token() } });
      const out = await res.json();
      if (!res.ok || !out.url) throw new Error(out.error || String(res.status));
      location.href = out.url;
    } catch (err) {
      console.error("google connect failed:", err);
      state.textContent = "Could not start: " + err.message;
      go.disabled = false;
    }
  };
}
