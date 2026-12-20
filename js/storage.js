/* js/storage.js — Agency, Segment, Ticket সেভ (ব্রাউজারে) ও ব্যাকআপ */
/* --- Agency --- */
function getSavedAgencies() { return readArr(KEYS.agencies); }
function setSavedAgencies(list) { writeVal(KEYS.agencies, list); }
function getActiveAgency() { try { return JSON.parse(localStorage.getItem(KEYS.activeAgency) || "null"); } catch (e) { return null; } }
function setActiveAgency(obj) {
  writeVal(KEYS.activeAgency, obj && obj.name ? { name: String(obj.name).trim().toUpperCase(), contact: String(obj.contact || "").trim() } : null);
}

function refreshAgencyDropdown(selectedName) {
  const sel = document.getElementById("savedAgencySelect");
  if (!sel) return;
  const list = getSavedAgencies();
  sel.innerHTML = "<option value=''>-- সেভ করা Agency সিলেক্ট করুন (" + list.length + ") --</option>";
  list.forEach(function (item, idx) {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = item.name + (item.contact ? " | " + item.contact : "");
    if (selectedName && item.name.toUpperCase() === selectedName.toUpperCase()) opt.selected = true;
    sel.appendChild(opt);
  });
}

(function initAgency() {
  const nameEl = document.getElementById("agencyName"), contactEl = document.getElementById("agencyContact");
  const selEl = document.getElementById("savedAgencySelect"), saveBtn = document.getElementById("btnSaveAgency"), delBtn = document.getElementById("btnDeleteAgency");
  if (!nameEl || !contactEl || !selEl || !saveBtn || !delBtn) return;

  let list = getSavedAgencies();
  const active = getActiveAgency();
  if (active && active.name) {
    nameEl.value = active.name;
    contactEl.value = active.contact || "";
  } else if (!list.length && nameEl.value.trim()) {
    const initObj = { name: nameEl.value.trim().toUpperCase(), contact: contactEl.value.trim() };
    list = [initObj];
    setSavedAgencies(list);
    setActiveAgency(initObj);
  } else if (list.length > 0) {
    nameEl.value = list[0].name;
    contactEl.value = list[0].contact || "";
    setActiveAgency(list[0]);
  }
  refreshAgencyDropdown(nameEl.value.trim().toUpperCase());

  selEl.addEventListener("change", function () {
    const idx = parseInt(selEl.value, 10), cur = getSavedAgencies();
    if (!isNaN(idx) && cur[idx]) {
      nameEl.value = cur[idx].name;
      contactEl.value = cur[idx].contact || "";
      setActiveAgency(cur[idx]);
    }
  });

  [nameEl, contactEl].forEach(function (el) {
    el.addEventListener("input", function () {
      setActiveAgency({ name: nameEl.value.trim().toUpperCase(), contact: contactEl.value.trim() });
    });
  });

  saveBtn.addEventListener("click", function () {
    const nameVal = nameEl.value.trim().toUpperCase(), contactVal = contactEl.value.trim();
    if (!nameVal) { nameEl.focus(); return; }
    const obj = { name: nameVal, contact: contactVal }, cur = getSavedAgencies();
    const idx = cur.findIndex(function (x) { return x.name.toUpperCase() === nameVal; });
    if (idx >= 0) cur[idx] = obj;
    else cur.unshift(obj);
    setSavedAgencies(cur);
    setActiveAgency(obj);
    refreshAgencyDropdown(nameVal);
  });

  delBtn.addEventListener("click", function () {
    const cur = getSavedAgencies();
    let idx = parseInt(selEl.value, 10);
    if (isNaN(idx) || !cur[idx]) idx = cur.findIndex(function (x) { return x.name.toUpperCase() === nameEl.value.trim().toUpperCase(); });
    if (idx < 0 || !cur[idx]) return;
    const removed = cur.splice(idx, 1)[0];
    setSavedAgencies(cur);
    refreshAgencyDropdown();
    if (removed && nameEl.value.trim().toUpperCase() === removed.name.toUpperCase()) {
      if (cur.length > 0) {
        nameEl.value = cur[0].name;
        contactEl.value = cur[0].contact || "";
        setActiveAgency(cur[0]);
        refreshAgencyDropdown(cur[0].name);
      } else {
        nameEl.value = "";
        contactEl.value = "";
        setActiveAgency(null);
      }
    }
  });
})();

/* --- Segments (Airport Code + Travel Date), Customers & OCR --- */
function getSavedSegments() { return readArr(KEYS.segments); }
function setSavedSegments(list) { writeVal(KEYS.segments, list); }

function formatSegmentDateLabel(legsList) {
  const legs = Array.isArray(legsList) ? legsList : [];
  const mainDepDate = (document.getElementById("travelDate") && document.getElementById("travelDate").value) || "";
  const mainRetDate = (document.getElementById("returnDate") && document.getElementById("returnDate").value) || "";

  const outLegs = legs.filter(function (l) { return l && l.direction !== "ret"; });
  const retLegs = legs.filter(function (l) { return l && l.direction === "ret"; });

  const firstOutDate = mainDepDate || (outLegs[0] && outLegs[0].depDate) || (legs[0] && legs[0].depDate) || "";
  const firstRetDate = mainRetDate || (retLegs[0] && retLegs[0].depDate) || "";

  if (firstOutDate && firstRetDate) return firstOutDate + " -> " + firstRetDate;
  if (firstOutDate) return firstOutDate;

  const dates = Array.from(new Set(legs.map(function (l) { return l.depDate; }).filter(Boolean)));
  return dates.length ? dates.join(" / ") : "No Date";
}

function buildSegmentLabel(legsList, fromCodeVal, toCodeVal) {
  const legs = Array.isArray(legsList) ? legsList : [];
  const topFrom = String(fromCodeVal || (document.getElementById("fromCode") && document.getElementById("fromCode").value) || "").trim().toUpperCase();
  const topTo = String(toCodeVal || (document.getElementById("toCode") && document.getElementById("toCode").value) || "").trim().toUpperCase();

  let routeStr = "";
  if (topFrom && topTo && legs.length <= 1) {
    routeStr = topFrom + " -> " + topTo;
  } else {
    const routeParts = [];
    legs.forEach(function (l, i) {
      if (i === 0) routeParts.push((topFrom || l.depCode || "").toUpperCase());
      routeParts.push((l.arrCode || "").toUpperCase());
    });
    routeStr = routeParts.filter(Boolean).join(" -> ");
    if (!routeStr && (topFrom || topTo)) {
      routeStr = (topFrom || "DEP") + " -> " + (topTo || "ARR");
    }
  }

  const dateStr = formatSegmentDateLabel(legs);
  const flights = legs.map(function (l) { return l.flight; }).filter(Boolean).join(", ");
  let label = (routeStr || "Segment") + " | Date: " + dateStr;
  if (flights) label += " [" + flights + "]";
  return label;
}

function refreshSegmentDropdown(selectedTitle) {
  const sel = document.getElementById("savedSegmentSelect");
  if (!sel) return;
  const list = getSavedSegments();
  sel.innerHTML = "<option value=''>-- Airport Code ও Travel Date অনুযায়ী Flight Segment সিলেক্ট করুন (" + list.length + ") --</option>";
  list.forEach(function (seg, idx) {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = seg.title;
    if (selectedTitle && seg.title === selectedTitle) opt.selected = true;
    sel.appendChild(opt);
  });
}


/* --- Tickets --- */
function getSavedTickets() { return readArr(KEYS.tickets); }
function setSavedTickets(list) { writeVal(KEYS.tickets, list); }

/* --- Booking serial (এজেন্সি-৩অক্ষর + তারিখ + ক্রমিক নম্বর) --- */
function readObj(key) {
  try { const p = JSON.parse(localStorage.getItem(key) || "{}"); return (p && typeof p === "object" && !Array.isArray(p)) ? p : {}; }
  catch (e) { return {}; }
}
function nextSerial(key) {
  const all = readObj(KEYS.serials);
  all[key] = (parseInt(all[key], 10) || 0) + 1;
  try { localStorage.setItem(KEYS.serials, JSON.stringify(all)); } catch (e) {}
  return all[key];
}

/* --- Backup / Restore --- */
function exportAllData() {
  return {
    version: 2, exportedAt: new Date().toISOString(),
    agencies: getSavedAgencies(), segments: getSavedSegments(), customers: getSavedCustomers(), tickets: getSavedTickets(),
    serials: readObj(KEYS.serials)
  };
}
function markBackupDone() {
  try { localStorage.setItem(KEYS.lastBackup, JSON.stringify({ at: new Date().toISOString(), tickets: getSavedTickets().length })); } catch (e) {}
}
/* ১০টা নতুন টিকিট বা ৭ দিন পার হলে মনে করিয়ে দেয় */
function backupReminderText() {
  const tickets = getSavedTickets().length, cust = getSavedCustomers().length;
  if (!tickets && !cust) return "";
  const last = readObj(KEYS.lastBackup);
  if (!last.at) return "⚠ এখনো ব্যাকআপ নেওয়া হয়নি। 'Backup ডাউনলোড' চেপে ফাইলটা Google Drive-এ রেখে দিন।";
  const days = Math.floor((Date.now() - new Date(last.at).getTime()) / 86400000);
  const added = tickets - (parseInt(last.tickets, 10) || 0);
  if (days >= 7 || added >= 10) return "⚠ শেষ ব্যাকআপের পর " + (added > 0 ? added + "টি নতুন টিকিট" : days + " দিন") + " পার হয়েছে। নতুন ব্যাকআপ নিন।";
  return "";
}
