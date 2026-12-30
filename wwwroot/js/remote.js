const els = {
  connBadge: document.getElementById("connBadge"),
  carLabel: document.getElementById("carLabel"),
  rpmReadout: document.getElementById("rpmReadout"),
  statusLine: document.getElementById("statusLine"),
  startBtn: document.getElementById("startBtn"),
  startText: document.getElementById("startText"),
  revBtn: document.getElementById("revBtn"),
  lockBtn: document.getElementById("lockBtn"),
  lightsBtn: document.getElementById("lightsBtn"),
  hazardsBtn: document.getElementById("hazardsBtn"),
  hornBtn: document.getElementById("hornBtn"),
  carPicker: document.getElementById("carPicker"),
  modeBtns: document.querySelectorAll("[data-mode]")
};

const connection = new signalR.HubConnectionBuilder()
  .withUrl("/carHub", {
    skipNegotiation: true,
    transport: signalR.HttpTransportType.WebSockets
  })
  .withAutomaticReconnect()
  .build();

function vibrate(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

connection.on("StateUpdated", (s) => {
  els.carLabel.textContent = s.activeCar.name;
  els.rpmReadout.textContent = `${s.rpm.toLocaleString()} RPM`;
  els.statusLine.textContent = s.lastEvent;

  els.startBtn.className = "start-btn " + s.ignitionState.toLowerCase();
  els.startText.textContent = s.ignitionState === "Running"
    ? "STOP"
    : s.ignitionState === "Cranking"
      ? "CRANKING"
      : "START";

  els.lockBtn.textContent = s.isLocked ? "Unlock" : "Lock";
  els.lockBtn.classList.toggle("active", s.isLocked);
  els.lightsBtn.classList.toggle("active", s.headlightsOn);
  els.hazardsBtn.classList.toggle("active", s.hazardsOn);
  els.revBtn.disabled = s.ignitionState !== "Running";

  els.modeBtns.forEach((b) => b.classList.toggle("active", b.dataset.mode === s.driveMode));

  if (els.carPicker.children.length === 0) {
    s.cars.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "chip";
      btn.dataset.id = c.id;
      btn.textContent = c.brand;
      btn.addEventListener("click", () => {
        vibrate(25);
        connection.send("SelectCar", c.id).catch(() => {});
      });
      els.carPicker.appendChild(btn);
    });
  }
  Array.from(els.carPicker.children).forEach((b) => {
    b.classList.toggle("active", b.dataset.id === s.activeCarId);
  });
});

connection.on("RpmUpdated", (rpm) => {
  els.rpmReadout.textContent = `${rpm.toLocaleString()} RPM`;
});

connection.onreconnecting(() => {
  els.connBadge.textContent = "RECONNECTING";
  els.connBadge.classList.remove("online");
});

connection.onreconnected(() => {
  els.connBadge.textContent = "PAIRED";
  els.connBadge.classList.add("online");
  connection.invoke("RegisterClient", "remote").catch(() => {});
});

connection.onclose(() => {
  els.connBadge.textContent = "OFFLINE";
  els.connBadge.classList.remove("online");
});

els.startBtn.addEventListener("click", async () => {
  vibrate([45, 30, 80]);
  try {
    const res = await connection.invoke("ToggleEngine");
    if (res && !res.ok) {
      els.statusLine.textContent = res.message;
      vibrate([100, 50, 100]);
    }
  } catch {}
});

els.lockBtn.addEventListener("click", () => { vibrate(35); connection.send("ToggleLock").catch(() => {}); });
els.lightsBtn.addEventListener("click", () => { vibrate(25); connection.send("ToggleHeadlights").catch(() => {}); });
els.hazardsBtn.addEventListener("click", () => { vibrate(25); connection.send("ToggleHazards").catch(() => {}); });
els.hornBtn.addEventListener("click", () => { vibrate(90); connection.send("TriggerHorn").catch(() => {}); });

els.modeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    vibrate(25);
    connection.send("SetDriveMode", btn.dataset.mode).catch(() => {});
  });
});

// Fire-and-forget press-and-hold throttle pedal
const pressGas = (e) => {
  e.preventDefault();
  if (els.revBtn.disabled) return;
  vibrate(20);
  els.revBtn.classList.add("pressed");
  connection.send("SetThrottle", 1.0).catch(() => {});
};
const releaseGas = () => {
  if (!els.revBtn.classList.contains("pressed")) return;
  els.revBtn.classList.remove("pressed");
  connection.send("SetThrottle", 0.0).catch(() => {});
};
els.revBtn.addEventListener("pointerdown", pressGas);
els.revBtn.addEventListener("pointerup", releaseGas);
els.revBtn.addEventListener("pointerleave", releaseGas);
els.revBtn.addEventListener("pointercancel", releaseGas);

connection.start()
  .then(() => {
    els.connBadge.textContent = "PAIRED";
    els.connBadge.classList.add("online");
    return connection.invoke("RegisterClient", "remote");
  })
  .catch(() => {
    els.connBadge.textContent = "OFFLINE";
  });