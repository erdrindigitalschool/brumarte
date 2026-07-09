// Reservation system (client-side)
// Moved from inline script in reservations.html.
(function () {
  const STORAGE_KEY = "brumarte_reservations_v1";

  const form = document.getElementById("reservationForm");
  if (!form) return;

  const statusEl = document.getElementById("reservationStatus");
  const slotRow = document.getElementById("slotRow");

  const dateInput = form.elements["date"];
  const timeSelect = form.elements["time"];

  const listEl = document.getElementById("reservationsList");
  const noReservationsEl = document.getElementById("noReservations");
  const clearAllBtn = document.getElementById("clearAllBtn");


  const fieldErrors = {
    name: form.querySelector('[data-error-for="name"]'),
    contact: form.querySelector('[data-error-for="contact"]'),
    date: form.querySelector('[data-error-for="date"]'),
    time: form.querySelector('[data-error-for="time"]'),
    partySize: form.querySelector('[data-error-for="partySize"]'),
  };

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toISODate(d) {
    const yyyy = d.getFullYear();
    const mm = pad2(d.getMonth() + 1);
    const dd = pad2(d.getDate());
    return `${yyyy}-${mm}-${dd}`;
  }

  function parseISODate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function generateSlotsForDate(isoDate) {
    // Mon-Thu: 11:00-22:00; Fri-Sat: 11:00-00:00-ish; Sun: 11:00-22:00
    const d = parseISODate(isoDate);
    const wd = d.getDay(); // 0 Sun .. 6 Sat

    let startHour = 11;
    let endHour = 22;
    let includeLate = false;

    if (wd === 5 || wd === 6) {
      startHour = 11;
      endHour = 23;
      includeLate = true; // add 23:30
    } else if (wd === 0) {
      startHour = 11;
      endHour = 22;
    } else {
      startHour = 11;
      endHour = 22;
    }

    const slots = [];
    for (let hour = startHour; hour <= endHour; hour++) {
      for (const minute of [0, 30]) {
        const t = `${pad2(hour)}:${pad2(minute)}`;

        if (!includeLate && hour === endHour && minute === 30) continue;
        if (includeLate === true && hour === 23 && minute === 30) {
          slots.push(t);
        } else if (!(includeLate === true && hour === 23 && minute === 30)) {
          slots.push(t);
        }
      }
    }

    return Array.from(new Set(slots)).sort();
  }

  function getReservations() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function setReservations(next) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function uuid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function clearErrors() {
    Object.values(fieldErrors).forEach((el) => {
      if (el) el.textContent = "";
    });
  }

  function setError(field, message) {
    const el = fieldErrors[field];
    if (el) el.textContent = message;
  }

  function validate() {
    clearErrors();
    statusEl.textContent = "";

    let ok = true;

    const name = form.elements["name"].value.trim();
    const contact = form.elements["contact"].value.trim();
    const date = form.elements["date"].value;
    const time = form.elements["time"].value;
    const partySize = Number(form.elements["partySize"].value);

    if (!name) {
      ok = false;
      setError("name", "Name is required.");
    } else if (name.length < 2) {
      ok = false;
      setError("name", "Please enter a valid name.");
    }

    if (!contact) {
      ok = false;
      setError("contact", "Phone or Email is required.");
    }

    if (!date) {
      ok = false;
      setError("date", "Date is required.");
    } else {
      const chosen = parseISODate(date);
      const todayISO = toISODate(new Date());
      const min = parseISODate(todayISO);
      if (chosen < min) {
        ok = false;
        setError("date", "Date cannot be in the past.");
      }
    }

    if (!time) {
      ok = false;
      setError("time", "Please select a time.");
    }

    if (!Number.isFinite(partySize) || partySize < 1 || partySize > 20) {
      ok = false;
      setError("partySize", "Party size must be between 1 and 20.");
    }

    return ok;
  }

  function formatReservation(r) {
    const dateObj = parseISODate(r.date);
    const weekday = dateObj.toLocaleDateString(undefined, { weekday: "short" });
    const niceDate = dateObj.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });

    return `${weekday}, ${niceDate} at ${r.time}`;
  }

  function renderSlots(isoDate) {
    slotRow.innerHTML = "";
    if (!isoDate) return;

    const slots = generateSlotsForDate(isoDate);
    const frag = document.createDocumentFragment();

    slots.forEach((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn";
      btn.textContent = t;
      btn.dataset.time = t;

      btn.addEventListener("click", () => {
        timeSelect.value = t;
        slotRow.querySelectorAll(".slot-btn").forEach((x) => {
          x.setAttribute("aria-pressed", "false");
        });
        btn.setAttribute("aria-pressed", "true");

        statusEl.textContent = "";
        clearErrors();
      });

      frag.appendChild(btn);
    });

    slotRow.appendChild(frag);

    if (timeSelect.value) {
      const current = slotRow.querySelector(`.slot-btn[data-time="${timeSelect.value}"]`);
      if (current) current.setAttribute("aria-pressed", "true");
    }
  }

  function syncTimeSelectOptions() {
    const iso = dateInput.value;
    if (!iso) return;

    const slots = generateSlotsForDate(iso);
    const current = timeSelect.value;

    timeSelect.innerHTML = `<option value="">Select a time</option>`;
    slots.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t;
      timeSelect.appendChild(opt);
    });

    if (current && slots.includes(current)) timeSelect.value = current;
  }

  function renderReservations() {
    const reservations = getReservations();
    listEl.innerHTML = "";

    if (!reservations.length) {
      noReservationsEl.style.display = "block";
      return;
    }

    noReservationsEl.style.display = "none";

    reservations.sort((a, b) => {
      const aKey = `${a.date}T${a.time}`;
      const bKey = `${b.date}T${b.time}`;
      return aKey.localeCompare(bKey);
    });

    const frag = document.createDocumentFragment();

    reservations.forEach((r) => {
      const row = document.createElement("div");
      row.className = "reservation-row";

      const meta = document.createElement("div");
      meta.className = "reservation-meta";

      const title = document.createElement("div");
      title.className = "reservation-title";
      title.textContent = `${r.name} • ${r.partySize} guests`;

      const subtitle = document.createElement("div");
      subtitle.className = "reservation-subtitle";
      subtitle.textContent = formatReservation(r);

      meta.appendChild(title);
      meta.appendChild(subtitle);

      const actions = document.createElement("div");
      actions.className = "reservation-actions";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-secondary btn-small";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", () => {
        const next = getReservations().filter((x) => x.id !== r.id);
        setReservations(next);
        renderReservations();
      });

      actions.appendChild(cancelBtn);

      row.appendChild(meta);
      row.appendChild(actions);

      frag.appendChild(row);
    });

    listEl.appendChild(frag);
  }

  function setMinDateToday() {
    const todayISO = toISODate(new Date());
    dateInput.min = todayISO;
    if (!dateInput.value) dateInput.value = todayISO;
    renderSlots(dateInput.value);
    syncTimeSelectOptions();
  }

  // Events
  dateInput.addEventListener("change", () => {
    timeSelect.value = "";
    clearErrors();
    renderSlots(dateInput.value);
    syncTimeSelectOptions();
  });

  clearAllBtn.addEventListener("click", () => {
    setReservations([]);
    renderReservations();
  });

  timeSelect.addEventListener("change", () => {
    const t = timeSelect.value;
    if (!t) return;
    const btn = slotRow.querySelector(`.slot-btn[data-time="${t}"]`);
    slotRow.querySelectorAll(".slot-btn").forEach((x) => x.setAttribute("aria-pressed", "false"));
    if (btn) btn.setAttribute("aria-pressed", "true");
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    if (!validate()) {
      statusEl.textContent = "Please correct the highlighted fields.";
      statusEl.classList.add("error");
      return;
    }

    const reservation = {
      id: uuid(),
      name: form.elements["name"].value.trim(),
      contact: form.elements["contact"].value.trim(),
      date: form.elements["date"].value,
      time: form.elements["time"].value,
      partySize: Number(form.elements["partySize"].value),
      notes: form.elements["notes"].value.trim(),
      createdAt: new Date().toISOString(),
    };

    const next = getReservations();
    next.push(reservation);
    setReservations(next);
    renderReservations();

    statusEl.textContent = "Reservation saved! (Stored in your browser)";
    statusEl.classList.remove("error");
    statusEl.classList.add("success");

    form.reset();
    setMinDateToday();

    setTimeout(() => {
      statusEl.textContent = "";
      statusEl.className = "form-status";
    }, 4500);
  });

  // Init
  setMinDateToday();
  renderReservations();
})();


