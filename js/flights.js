/* js/flights.js — এয়ারপোর্ট/এয়ারলাইন সার্চ, ফ্লাইট সেগমেন্ট, API */
/* --- Dropdowns & Pickers --- */

function bindSearchPicker(inputEl, flagName, getItems, onPick) {
  if (!inputEl || inputEl.dataset[flagName] === "1") return;
  inputEl.dataset[flagName] = "1";
  const parent = inputEl.parentElement;
  parent.classList.add("code-picker-wrap");
  const menu = document.createElement("div");
  menu.className = "code-dropdown";
  parent.appendChild(menu);

  function render() {
    const items = getItems(inputEl.value.trim()) || [];
    if (!items.length) {
      menu.innerHTML = "<div class='code-opt'><span class='c-badge'>---</span><span>খুঁজে পাওয়া যায়নি</span></div>";
      menu.classList.add("open");
      return;
    }
    menu.innerHTML = items.map(function (it, idx) {
      return "<div class='code-opt" + (idx === 0 ? " active" : "") + "' data-idx='" + idx + "'><span class='c-badge'>" + it.badge + "</span><span>" + it.label + "</span></div>";
    }).join("");
    menu.querySelectorAll(".code-opt").forEach(function (optEl) {
      optEl.addEventListener("mousedown", function (e) {
        e.preventDefault();
        const picked = items[Number(optEl.getAttribute("data-idx"))];
        if (!picked) return;
        inputEl.value = picked.value;
        menu.classList.remove("open");
        if (typeof onPick === "function") onPick(picked.raw, picked.value);
      });
    });
    menu.classList.add("open");
  }

  inputEl.addEventListener("focus", render);
  inputEl.addEventListener("click", render);
  inputEl.addEventListener("input", function () { render(); if (typeof onPick === "function") onPick(null, inputEl.value.trim().toUpperCase()); });
  inputEl.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && menu.classList.contains("open")) {
      const first = menu.querySelector(".code-opt[data-idx]");
      if (first) { e.preventDefault(); first.dispatchEvent(new MouseEvent("mousedown")); }
    }
  });
  inputEl.addEventListener("blur", function () { setTimeout(function () { menu.classList.remove("open"); }, 150); });
}

function attachAirportDropdown(inputEl, onPickCallback) {
  bindSearchPicker(inputEl, "pickerAttached", function (raw) {
    const q = raw.toLowerCase();
    return AIRPORT_LIST.map(function (ap) {
      let sc = 0;
      const code = ap.code.toLowerCase(), name = ap.name.toLowerCase(), ctry = (ap.country || "").toLowerCase();
      if (!q) sc = 1; else if (code === q) sc = 100; else if (code.startsWith(q)) sc = 80;
      else if (name.startsWith(q)) sc = 60; else if (name.includes(" " + q) || name.includes(", " + q)) sc = 40;
      else if (ctry.startsWith(q)) sc = 30; else if (code.includes(q) || name.includes(q) || ctry.includes(q)) sc = 10;
      return { ap: ap, sc: sc };
    }).filter(function (r) { return r.sc > 0; })
      .sort(function (a, b) { return b.sc !== a.sc ? b.sc - a.sc : a.ap.code.localeCompare(b.ap.code); })
      .slice(0, 150).map(function (r) {
        return { badge: r.ap.code, label: r.ap.name + (r.ap.country ? " (" + r.ap.country + ")" : ""), value: r.ap.code, raw: r.ap.code };
      });
  }, function (raw, val) { if (typeof onPickCallback === "function") onPickCallback(val); });
}

function attachAirlineDropdown(inputEl, onPickAirline) {
  bindSearchPicker(inputEl, "airlinePicker", function (raw) {
    const q = raw.toLowerCase();
    return AIRLINE_LIST.map(function (al) {
      let sc = 0;
      const name = (al.name || "").toLowerCase(), iata = (al.iata || "").toLowerCase();
      if (!q) sc = 1; else if (iata === q || name === q) sc = 100; else if (iata.startsWith(q) || name.startsWith(q)) sc = 80;
      else if (name.includes(" " + q)) sc = 50; else if (name.includes(q) || iata.includes(q)) sc = 20;
      return { al: al, sc: sc };
    }).filter(function (r) { return r.sc > 0; })
      .sort(function (a, b) { return b.sc !== a.sc ? b.sc - a.sc : a.al.name.localeCompare(b.al.name); })
      .slice(0, 50).map(function (r) { return { badge: r.al.iata || "AIR", label: r.al.name, value: r.al.name, raw: r.al }; });
  }, function (alObj, val) {
    const found = alObj || AIRLINE_LIST.find(function (x) { return x.name.toLowerCase() === val.toLowerCase() || (x.iata && x.iata.toLowerCase() === val.toLowerCase()); });
    if (found && typeof onPickAirline === "function") onPickAirline(found);
  });
}

attachAirportDropdown(document.getElementById("fromCode"));
attachAirportDropdown(document.getElementById("toCode"));

function attach24HourPicker(inputEl, onChangeCb) {
  if (!inputEl || inputEl.dataset.t24Attached === "1") return;
  inputEl.dataset.t24Attached = "1";
  const parent = inputEl.parentElement;
  parent.classList.add("code-picker-wrap");
  const box = document.createElement("div");
  box.className = "time24-box";
  parent.appendChild(box);
  const hours = Array.from({ length: 24 }, function (_, i) { return String(i).padStart(2, "0"); });
  const mins = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];

  function renderBox() {
    const norm = normalize24Time(inputEl.value, "08:00"), parts = norm.split(":");
    box.innerHTML =
      "<div class='time24-cols'>" +
        "<div class='time24-list'>" + hours.map(function (h) { return "<div class='time24-item" + (h === parts[0] ? " picked" : "") + "' data-h='" + h + "'>" + h + "</div>"; }).join("") + "</div>" +
        "<div class='time24-list'>" + mins.map(function (m) { return "<div class='time24-item" + (m === parts[1] ? " picked" : "") + "' data-m='" + m + "'>" + m + "</div>"; }).join("") + "</div>" +
      "</div>" +
      "<div class='time24-foot'><span>24h: <strong>" + norm + "</strong></span><button type='button' class='btn-t24-done'>OK</button></div>";

    box.querySelectorAll(".time24-item[data-h]").forEach(function (el) {
      el.addEventListener("mousedown", function (e) { e.preventDefault(); inputEl.value = el.getAttribute("data-h") + ":" + normalize24Time(inputEl.value, "08:00").split(":")[1]; renderBox(); if (onChangeCb) onChangeCb(); });
    });
    box.querySelectorAll(".time24-item[data-m]").forEach(function (el) {
      el.addEventListener("mousedown", function (e) { e.preventDefault(); inputEl.value = normalize24Time(inputEl.value, "08:00").split(":")[0] + ":" + el.getAttribute("data-m"); renderBox(); if (onChangeCb) onChangeCb(); });
    });
    const doneBtn = box.querySelector(".btn-t24-done");
    if (doneBtn) doneBtn.addEventListener("mousedown", function (e) { e.preventDefault(); inputEl.value = normalize24Time(inputEl.value, "08:00"); box.classList.remove("open"); if (onChangeCb) onChangeCb(); });
  }

  ["focus", "click"].forEach(function (ev) { inputEl.addEventListener(ev, function () { renderBox(); box.classList.add("open"); }); });
  ["change", "blur"].forEach(function (ev) {
    inputEl.addEventListener(ev, function () {
      if (inputEl.value.trim()) inputEl.value = normalize24Time(inputEl.value, "08:00");
      if (ev === "blur") setTimeout(function () { box.classList.remove("open"); }, 150);
      if (onChangeCb) onChangeCb();
    });
  });
}

/* --- Legs & Search --- */
/* আগের তারিখগুলো পিকারে বন্ধ থাকবে: Return >= Departure, প্রতিটি Arrival >= তার Departure, পরের সেগমেন্ট >= আগের Arrival */
function refreshDateLimits() {
  const travel = document.getElementById("travelDate"), ret = document.getElementById("returnDate");
  const outBox = document.getElementById("outboundLegsContainer"), retBox = document.getElementById("returnLegsContainer");
  if (!travel || !outBox || !retBox) return;
  if (ret) ret.min = travel.value || "";
  let prev = travel.value || "";
  function walk(box) {
    box.querySelectorAll(".leg-card").forEach(function (card) {
      const dep = card.querySelector(".l-dep-date"), arr = card.querySelector(".l-arr-date");
      if (!dep || !arr) return;
      dep.min = prev || "";
      arr.min = dep.value || prev || "";
      prev = arr.value || dep.value || prev;
    });
  }
  walk(outBox);
  walk(retBox);
}
document.addEventListener("change", function (e) {
  if (e.target && e.target.matches && e.target.matches('input[type="date"]')) refreshDateLimits();
});
(function observeLegContainers() {
  const opts = { childList: true };
  ["outboundLegsContainer", "returnLegsContainer"].forEach(function (id) {
    const el = document.getElementById(id);
    if (el && typeof MutationObserver !== "undefined") new MutationObserver(refreshDateLimits).observe(el, opts);
  });
})();

function createLegCard(direction, index, preset) {
  const d = preset || {}, div = document.createElement("div");
  div.className = "leg-card" + (direction === "ret" ? " ret-card" : "");
  div.dataset.direction = direction;

  const uid = direction + "_" + index + "_" + Math.floor(Math.random() * 100000);
  const flightListId = "fl_" + uid, acListId = "ac_" + uid, durListId = "dur_" + uid;
  const durOpts = COMMON_DURATIONS.map(function (x) { return "<option value='" + esc(x) + "'></option>"; }).join("");
  const acOpts = AIRCRAFT_LIST.map(function (x) { return "<option value='" + esc(x) + "'></option>"; }).join("");
  const initDepTime = d.depTime ? normalize24Time(d.depTime, "") : "", initArrTime = d.arrTime ? normalize24Time(d.arrTime, "") : "", bagVal = d.baggage || "";
  const bagOpt = function (v, label) { return "<option value='" + esc(v) + "'" + (bagVal === v ? " selected" : "") + ">" + label + "</option>"; };

  div.innerHTML =
    "<div class='leg-card-head'><span>" + (direction === "out" ? "Outbound Leg" : "Return Leg") + " #" + (index + 1) + "</span>" + (index > 0 || direction === "ret" ? "<button type='button' class='btn-del-leg'>মুছুন</button>" : "<span></span>") + "</div>" +
    "<div class='grid-leg'>" +
      "<div><label>Airline</label><input type='text' class='l-airline' value='" + esc(d.airline || "") + "' placeholder='Select or type Airline' autocomplete='off' /></div>" +
      "<div><label>Flight No</label><input type='text' class='l-flight' list='" + flightListId + "' value='" + esc(d.flight || "") + "' placeholder='Select or type Flight No' autocomplete='off' /><datalist id='" + flightListId + "'></datalist></div>" +
      "<div><label>Aircraft</label><input type='text' class='l-aircraft' list='" + acListId + "' value='" + esc(d.aircraft || "") + "' placeholder='Select or type Aircraft' autocomplete='off' /><datalist id='" + acListId + "'>" + acOpts + "</datalist></div>" +
      "<div><label>Flight Time</label><input type='text' class='l-duration' list='" + durListId + "' value='" + esc(d.duration || "") + "' placeholder='Auto by Timezone (or edit)' autocomplete='off' /><datalist id='" + durListId + "'>" + durOpts + "</datalist></div>" +
    "</div>" +
    "<div class='grid-leg'>" +
      "<div><label>Departure Code</label><input type='text' class='l-dep-code' value='" + esc(d.depCode || "") + "' placeholder='DAC' autocomplete='off' /></div>" +
      "<div><label>Arrival Code</label><input type='text' class='l-arr-code' value='" + esc(d.arrCode || "") + "' placeholder='Select Arrival Code' autocomplete='off' /></div>" +
      "<div><label>Cabin</label><input type='text' class='l-cabin' value='" + esc(d.cabin || "Economy (L)") + "' /></div>" +
      "<div><label>Baggage</label><select class='l-baggage'>" +
        bagOpt("", "Select Baggage") + bagOpt("ADT -> 20.0 kg", "20 kg") + bagOpt("ADT -> 25.0 kg", "25 kg") + bagOpt("ADT -> 30.0 kg", "30 kg") + bagOpt("ADT -> 35.0 kg", "35 kg") + bagOpt("ADT -> 40.0 kg", "40 kg") +
      "</select></div>" +
    "</div>" +
    "<div class='grid-leg'>" +
      "<div><label>Departure Date</label><input type='date' class='l-dep-date' value='" + esc(d.depDate || "") + "' /></div>" +
      "<div><label>Departure Time (24h, লোকাল)</label><input type='text' class='l-dep-time' value='" + esc(initDepTime) + "' placeholder='HH:MM (e.g. 15:45)' autocomplete='off' /></div>" +
      "<div><label>Arrival Date (খালি রাখলে অটো)</label><input type='date' class='l-arr-date' value='" + esc(d.arrDate || "") + "' /></div>" +
      "<div><label>Arrival Time (24h, লোকাল)</label><input type='text' class='l-arr-time' value='" + esc(initArrTime) + "' placeholder='HH:MM (e.g. 18:15)' autocomplete='off' /></div>" +
    "</div>" +
    "<div class='grid-leg'>" +
      "<div><label>Departure Airport</label><input type='text' class='l-dep-airport' value='" + esc(d.depAirport || "") + "' placeholder='Departure Airport' /></div>" +
      "<div><label>Dep Terminal (ঐচ্ছিক)</label><input type='text' class='l-dep-term' value='" + esc(d.depTerm || "") + "' placeholder='যেমন: 2' /></div>" +
      "<div><label>Arrival Airport</label><input type='text' class='l-arr-airport' value='" + esc(d.arrAirport || "") + "' placeholder='Arrival Airport' /></div>" +
      "<div><label>Arr Terminal (ঐচ্ছিক)</label><input type='text' class='l-arr-term' value='" + esc(d.arrTerm || "") + "' placeholder='যেমন: 3' /></div>" +
    "</div>" +
    "<div class='tz-note'></div>";

  const delBtn = div.querySelector(".btn-del-leg");
  if (delBtn) delBtn.addEventListener("click", function () { div.remove(); });

  const flightDl = div.querySelector("#" + flightListId), acDl = div.querySelector("#" + acListId);
  attachAirlineDropdown(div.querySelector(".l-airline"), function (alObj) {
    flightDl.innerHTML = "";
    if (alObj && Array.isArray(alObj.flights)) alObj.flights.forEach(function (fn) { const o = document.createElement("option"); o.value = fn; flightDl.appendChild(o); });
    if (alObj && Array.isArray(alObj.aircrafts) && alObj.aircrafts.length) {
      acDl.innerHTML = "";
      alObj.aircrafts.forEach(function (ac) { const o = document.createElement("option"); o.value = ac; acDl.appendChild(o); });
    }
  });

  const depCodeEl = div.querySelector(".l-dep-code"), arrCodeEl = div.querySelector(".l-arr-code");
  const depApEl = div.querySelector(".l-dep-airport"), arrApEl = div.querySelector(".l-arr-airport");
  const depDateEl = div.querySelector(".l-dep-date"), depTimeEl = div.querySelector(".l-dep-time");
  const arrDateEl = div.querySelector(".l-arr-date"), arrTimeEl = div.querySelector(".l-arr-time");
  const durationEl = div.querySelector(".l-duration"), tzNoteEl = div.querySelector(".tz-note");

  let manualDurationOverride = false;
  if (d.duration && d.duration.trim()) {
    const expected = calculateDuration(d.depDate, d.depTime, d.arrDate, d.arrTime, d.depCode, d.arrCode);
    if (expected && expected !== d.duration.trim()) manualDurationOverride = true;
  }
  let arrDateAuto = !d.arrDate;

  function updateTzNote() {
    const dc = depCodeEl.value.trim().toUpperCase(), ac = arrCodeEl.value.trim().toUpperCase();
    const missing = [];
    if (dc && !getAirportTimeZone(dc)) missing.push(dc);
    if (ac && !getAirportTimeZone(ac)) missing.push(ac);
    tzNoteEl.textContent = missing.length ? "⚠ " + missing.join(", ") + " এর টাইম জোন ডেটা নেই—Flight Time ও Arrival Date হাতে দিন।" : "";
  }

  function autoDur() {
    if (arrDateAuto) arrDateEl.value = inferArrivalDate(depDateEl.value, depTimeEl.value, depCodeEl.value, arrTimeEl.value, arrCodeEl.value);
    refreshDateLimits();
    updateTzNote();
    if (manualDurationOverride) return;
    const calc = calculateDuration(depDateEl.value, depTimeEl.value, arrDateEl.value, arrTimeEl.value, depCodeEl.value, arrCodeEl.value);
    if (calc) durationEl.value = calc;
  }

  function bindAirport(codeEl, apEl) {
    attachAirportDropdown(codeEl, function (codeVal) {
      const c = (codeVal !== undefined ? codeVal : codeEl.value).trim().toUpperCase();
      apEl.value = !c ? "" : (AIRPORT_NAMES[c] || (c.length === 3 ? c + " Airport" : apEl.value));
      manualDurationOverride = false;
      autoDur();
    });
  }
  bindAirport(depCodeEl, depApEl);
  bindAirport(arrCodeEl, arrApEl);
  [depTimeEl, arrTimeEl].forEach(function (tEl) { attach24HourPicker(tEl, function () { manualDurationOverride = false; autoDur(); }); });
  depDateEl.addEventListener("change", function () { manualDurationOverride = false; autoDur(); });
  arrDateEl.addEventListener("change", function () { arrDateAuto = !arrDateEl.value; manualDurationOverride = false; autoDur(); });
  ["input", "change"].forEach(function (ev) { durationEl.addEventListener(ev, function () { manualDurationOverride = Boolean(durationEl.value.trim()); }); });
  if (!d.duration) autoDur(); else updateTzNote();
  return div;
}

const outContainer = document.getElementById("outboundLegsContainer"), retContainer = document.getElementById("returnLegsContainer");
const fromCodeInput = document.getElementById("fromCode"), travelDateInput = document.getElementById("travelDate");
const initialDepCode = (fromCodeInput.value.trim() || "DAC").toUpperCase();
outContainer.appendChild(createLegCard("out", 0, { depCode: initialDepCode, depAirport: AIRPORT_NAMES[initialDepCode] || "", arrCode: "", arrAirport: "" }));

fromCodeInput.addEventListener("input", function () {
  const firstLeg = outContainer.querySelector(".leg-card");
  if (firstLeg) { firstLeg.querySelector(".l-dep-code").value = (fromCodeInput.value.trim() || "DAC").toUpperCase(); firstLeg.querySelector(".l-dep-code").dispatchEvent(new Event("input")); }
});
travelDateInput.addEventListener("change", function () {
  const firstLeg = outContainer.querySelector(".leg-card");
  if (firstLeg && travelDateInput.value) {
    if (!firstLeg.querySelector(".l-dep-date").value) {
      firstLeg.querySelector(".l-dep-date").value = travelDateInput.value;
      firstLeg.querySelector(".l-dep-date").dispatchEvent(new Event("change"));
    }
  }
  refreshAllPassengerRows();
});

document.getElementById("btnAddOutLeg").addEventListener("click", function () {
  const cards = outContainer.querySelectorAll(".leg-card"), last = cards[cards.length - 1];
  const nextDep = last ? last.querySelector(".l-arr-code").value.trim().toUpperCase() : "";
  const nextDate = last ? (last.querySelector(".l-arr-date").value || last.querySelector(".l-dep-date").value) : "";
  outContainer.appendChild(createLegCard("out", cards.length, { depCode: nextDep, depAirport: nextDep ? (AIRPORT_NAMES[nextDep] || nextDep + " Airport") : "", arrCode: "", arrAirport: "", depDate: nextDate }));
});

document.getElementById("btnCopyOutbound").addEventListener("click", function () {
  const outCards = Array.from(outContainer.querySelectorAll(".leg-card")).reverse();
  if (!outCards.length) return;
  retContainer.innerHTML = "";
  const retDate = document.getElementById("returnDate").value || "";
  outCards.forEach(function (c, i) {
    const dCode = c.querySelector(".l-arr-code").value.trim().toUpperCase(), aCode = c.querySelector(".l-dep-code").value.trim().toUpperCase();
    /* ফিরতির সময়/ফ্লাইট নম্বর আলাদা হয়, তাই কপি হয় না — নিজে দিন */
    retContainer.appendChild(createLegCard("ret", i, {
      airline: c.querySelector(".l-airline").value, aircraft: c.querySelector(".l-aircraft").value,
      depCode: dCode, arrCode: aCode, depAirport: dCode ? (AIRPORT_NAMES[dCode] || dCode + " Airport") : "", arrAirport: aCode ? (AIRPORT_NAMES[aCode] || aCode + " Airport") : "",
      depTerm: c.querySelector(".l-arr-term").value, arrTerm: c.querySelector(".l-dep-term").value,
      depDate: retDate, cabin: c.querySelector(".l-cabin").value, baggage: c.querySelector(".l-baggage").value
    }));
  });
});

document.getElementById("btnAddRetLeg").addEventListener("click", function () {
  const cards = retContainer.querySelectorAll(".leg-card"), last = cards[cards.length - 1];
  const nextDep = last ? last.querySelector(".l-arr-code").value.trim().toUpperCase() : "";
  const nextDate = last ? (last.querySelector(".l-arr-date").value || last.querySelector(".l-dep-date").value) : (document.getElementById("returnDate").value || "");
  retContainer.appendChild(createLegCard("ret", cards.length, { depCode: nextDep, depAirport: nextDep ? (AIRPORT_NAMES[nextDep] || nextDep + " Airport") : "", arrCode: "", arrAirport: "", depDate: nextDate }));
});

document.getElementById("btnManualToggle").addEventListener("click", function () { document.getElementById("manualBox").classList.toggle("open"); });

function readContainerLegs(containerEl, direction, fallbackDate, errors) {
  const result = [], label = direction === "out" ? "যাওয়া" : "ফিরতি";
  let prevArr = "";
  containerEl.querySelectorAll(".leg-card").forEach(function (c, i) {
    const v = function (sel) { return c.querySelector(sel).value.trim(); };
    const depCode = v(".l-dep-code").toUpperCase(), arrCode = v(".l-arr-code").toUpperCase();
    const airline = v(".l-airline"), flight = v(".l-flight");
    if (!arrCode && !airline && !flight && !v(".l-dep-time") && !v(".l-arr-time")) return;
    const dDate = v(".l-dep-date") || (i === 0 ? fallbackDate : prevArr) || "";
    const dTime = normalize24Time(v(".l-dep-time"), ""), aTime = normalize24Time(v(".l-arr-time"), "");
    if (errors) {
      const tag = label + " সেগমেন্ট #" + (i + 1) + ": ";
      if (!depCode) errors.push(tag + "Departure Code দিন।");
      if (!arrCode) errors.push(tag + "Arrival Code দিন।");
      if (!airline) errors.push(tag + "Airline দিন।");
      if (!flight) errors.push(tag + "Flight No দিন।");
      if (!dDate) errors.push(tag + "Departure Date দিন।");
      if (!dTime) errors.push(tag + "Departure Time দিন (যেমন 15:45)।");
      if (!aTime) errors.push(tag + "Arrival Time দিন (যেমন 18:15)।");
    }
    const aDate = v(".l-arr-date") || inferArrivalDate(dDate, dTime, depCode, aTime, arrCode) || dDate;
    prevArr = aDate;
    result.push({
      direction: direction, airline: airline, flight: flight.toUpperCase(),
      aircraft: v(".l-aircraft"),
      duration: v(".l-duration") || calculateDuration(dDate, dTime, aDate, aTime, depCode, arrCode),
      depCode: depCode, arrCode: arrCode,
      depAirport: v(".l-dep-airport") || AIRPORT_NAMES[depCode] || depCode,
      arrAirport: v(".l-arr-airport") || AIRPORT_NAMES[arrCode] || arrCode,
      depTerm: fmtTerminal(v(".l-dep-term")), arrTerm: fmtTerminal(v(".l-arr-term")),
      depDate: dDate, arrDate: aDate, depTime: dTime, arrTime: aTime,
      cabin: v(".l-cabin") || "Economy (L)", baggage: c.querySelector(".l-baggage").value || ""
    });
  });
  return result;
}

function showBanner() {
  const b = document.getElementById("selectedBanner");
  if (!selectedLegs.length) { b.style.display = "none"; return; }
  b.style.display = "block";
  const v = validateLegs(selectedLegs, (document.getElementById("travelDate") || {}).value || "", (document.getElementById("returnDate") || {}).value || "");
  let html = "মোট " + selectedLegs.length + "টি ফ্লাইট সেগমেন্ট প্রস্তুত:<br/>" + selectedLegs.map(function (s, i) {
    return esc((i + 1) + ". " + s.airline + " (" + s.flight + ") : " + s.depCode + " -> " + s.arrCode + " (" + s.depDate + " " + s.depTime + " - " + s.arrTime + (s.duration ? " | " + s.duration : "") + ")");
  }).join("<br/>");
  const msgs = v.errors.map(function (m) { return "❌ " + m; }).concat(v.warnings.map(function (m) { return "⚠ " + m; }));
  if (msgs.length) html += "<div class='banner-warn'>" + msgs.map(esc).join("<br/>") + "</div>";
  b.innerHTML = html;
  document.getElementById("passengerSection").style.display = "block";
}

function loadLegsIntoFormAndApply(legsList, fromVal, toVal, savedTravelDate, savedReturnDate) {
  if (!Array.isArray(legsList) || !legsList.length) return;
  outContainer.innerHTML = "";
  retContainer.innerHTML = "";
  const outLegs = legsList.filter(function (x) { return x.direction !== "ret"; });
  const retLegs = legsList.filter(function (x) { return x.direction === "ret"; });
  (outLegs.length ? outLegs : [legsList[0]]).forEach(function (leg, i) { outContainer.appendChild(createLegCard("out", i, leg)); });
  retLegs.forEach(function (leg, i) { retContainer.appendChild(createLegCard("ret", i, leg)); });
  if (fromVal) document.getElementById("fromCode").value = fromVal;
  if (toVal) document.getElementById("toCode").value = toVal;
  if (savedTravelDate) document.getElementById("travelDate").value = savedTravelDate;
  else if (legsList[0] && legsList[0].depDate) document.getElementById("travelDate").value = legsList[0].depDate;
  if (savedReturnDate) document.getElementById("returnDate").value = savedReturnDate;
  else if (retLegs[0] && retLegs[0].depDate) document.getElementById("returnDate").value = retLegs[0].depDate;
  selectedLegs = JSON.parse(JSON.stringify(legsList));
  showBanner();
}

document.getElementById("btnApplyManual").addEventListener("click", function () {
  const outDate = document.getElementById("travelDate").value || "", retDate = document.getElementById("returnDate").value || "";
  const errors = [];
  const legs = readContainerLegs(outContainer, "out", outDate, errors).concat(readContainerLegs(retContainer, "ret", retDate, errors));
  if (!legs.length) { alert("অন্তত একটি ফ্লাইট সেগমেন্টের তথ্য দিন।"); return; }
  const v = validateLegs(legs, outDate, retDate);
  const all = errors.concat(v.errors);
  if (all.length) { alert("এই ভুলগুলো ঠিক করুন:\n\n- " + all.join("\n- ")); return; }
  selectedLegs = legs;
  showBanner();
});

document.getElementById("btnApiSearch").addEventListener("click", async function () {
  const dep = document.getElementById("fromCode").value.trim().toUpperCase(), arr = document.getElementById("toCode").value.trim().toUpperCase();
  const list = document.getElementById("flightList");
  list.style.display = "block";
  if (!isApiKeySet()) { list.innerHTML = "<p>API Key সেট করা নেই। app.js এর প্রথম লাইনে নিজের Key বসান, অথবা '+ Quick Manual Flight' ব্যবহার করুন।</p>"; return; }
  list.innerHTML = "<p>ফ্লাইট খোঁজা হচ্ছে...</p>";
  let url = "https://api.aviationstack.com/v1/flights?access_key=" + encodeURIComponent(API_KEY);
  if (dep) url += "&dep_iata=" + encodeURIComponent(dep);
  if (arr) url += "&arr_iata=" + encodeURIComponent(arr);

  try {
    const data = await (await fetch(url)).json();
    if (data && data.error) { list.innerHTML = "<p>API সমস্যা: " + esc(data.error.message || data.error.code || "অজানা ত্রুটি") + "</p>"; return; }
    if (!data.data || !data.data.length) { list.innerHTML = "<p>API-তে ফ্লাইট পাওয়া যায়নি। '+ Quick Manual Flight' দিয়ে সেগমেন্ট সেট করুন।</p>"; return; }
    flightsCache = data.data.slice(0, 8);
    list.innerHTML = "";
    const timeOf = function (o) { return (o && o.scheduled) ? o.scheduled.slice(11, 16) : ""; };
    flightsCache.forEach(function (f, i) {
      const airline = (f.airline && f.airline.name) || "Airline", code = (f.flight && (f.flight.iata || f.flight.number)) || "N/A";
      const dCode = (f.departure && f.departure.iata) || dep || "DEP", aCode = (f.arrival && f.arrival.iata) || arr || "ARR";
      const item = document.createElement("div");
      item.className = "flight-card";
      item.innerHTML = "<div><strong>" + esc(airline) + " (" + esc(code) + ")</strong><br/><small>" + esc(dCode) + " (" + esc(timeOf(f.departure) || "--:--") + ") -> " + esc(aCode) + " (" + esc(timeOf(f.arrival) || "--:--") + ")</small></div><button type='button' class='btn-select' data-index='" + i + "'>সেগমেন্টে যোগ করুন</button>";
      list.appendChild(item);
    });
    list.querySelectorAll(".btn-select").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const f = flightsCache[Number(btn.getAttribute("data-index"))];
        const dCode = (f.departure && f.departure.iata) || dep || "", aCode = (f.arrival && f.arrival.iata) || arr || "";
        const dTime = normalize24Time(timeOf(f.departure), ""), aTime = normalize24Time(timeOf(f.arrival), "");
        const fDate = document.getElementById("travelDate").value || f.flight_date || "";
        const aDate = inferArrivalDate(fDate, dTime, dCode, aTime, aCode) || fDate;
        selectedLegs.push({
          direction: "out", airline: (f.airline && f.airline.name) || "", flight: (f.flight && (f.flight.iata || f.flight.number)) || "",
          aircraft: (f.aircraft && (f.aircraft.iata || f.aircraft.icao)) || "", duration: calculateDuration(fDate, dTime, aDate, aTime, dCode, aCode),
          depCode: dCode, arrCode: aCode, depAirport: AIRPORT_NAMES[dCode] || dCode, arrAirport: AIRPORT_NAMES[aCode] || aCode,
          depTerm: fmtTerminal(f.departure && f.departure.terminal), arrTerm: fmtTerminal(f.arrival && f.arrival.terminal),
          depDate: fDate, arrDate: aDate, depTime: dTime, arrTime: aTime, cabin: "Economy (L)", baggage: ""
        });
        showBanner();
      });
    });
  } catch (e) {
    list.innerHTML = "<p>API কল করতে সমস্যা হয়েছে (ইন্টারনেট বা API Key/প্ল্যান চেক করুন)। '+ Quick Manual Flight' ব্যবহার করুন।</p>";
  }
});

