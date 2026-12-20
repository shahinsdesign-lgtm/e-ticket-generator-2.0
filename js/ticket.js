/* js/ticket.js — টিকিট তৈরি, রেন্ডার, হিস্ট্রি, প্রিন্ট */
function buildBookingRef(legs, agencyName) {
  const rawDate = (legs && legs[0] && legs[0].depDate) || document.getElementById("travelDate").value || todayISO();
  const prefix = (String(agencyName || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || "BKG").padEnd(3, "X");
  const base = prefix + (rawDate.replace(/[^0-9]/g, "").slice(0, 8) || todayISO().replace(/-/g, ""));
  const used = {};
  getSavedTickets().forEach(function (x) { used[x.bookingRef] = true; });
  let ref = "";
  for (let i = 0; i < 50; i++) {
    ref = base + String(Math.floor(10000 + Math.random() * 90000));   // শেষ ৫ সংখ্যা র‍্যান্ডম
    if (!used[ref]) break;                                              // আগের টিকিটের সাথে মিললে নতুন সংখ্যা
  }
  return ref;
}
function dayDiff(dateA, dateB) {
  const a = isoToDate(dateA), b = isoToDate(dateB);
  return (a && b) ? Math.round((b - a) / 86400000) : 0;
}

function renderItineraryWithLayovers(legs) {
  let html = "";
  legs.forEach(function (leg, idx) {
    const plus = dayDiff(leg.depDate, leg.arrDate);
    const plusBadge = plus > 0 ? " <span class='day-plus'>+" + plus + "</span>" : "";
    const aircraftTxt = leg.aircraft ? " | Aircraft Model - " + esc(leg.aircraft) : "";
    const depTerm = leg.depTerm ? " | " + esc(leg.depTerm) : "", arrTerm = leg.arrTerm ? " | " + esc(leg.arrTerm) : "";
    html += "<div class='leg-block'><div class='leg-route-bar'><span>" + esc(leg.depAirport) + " (" + esc(leg.depCode) + ") &rarr; " + esc(leg.arrAirport) + " (" + esc(leg.arrCode) + ")</span></div>" +
      "<div class='leg-airline-bar'>" + esc(leg.airline) + " | Flight No - " + esc(leg.flight) + aircraftTxt + "</div>" +
      "<table class='leg-detail-table'><thead><tr><th>Date</th><th>Time</th><th>Flight Info</th><th>Flight Time</th><th>Cabin</th><th>Baggage</th></tr></thead><tbody>" +
      "<tr><td>" + esc(formatTicketDisplayDate(leg.depDate)) + "</td><td><span class='time-txt'>" + esc(leg.depTime) + "</span></td><td>Departs: <strong>" + esc(leg.depAirport) + " (" + esc(leg.depCode) + ")</strong>" + depTerm + "</td><td rowspan='2'><strong>" + esc(leg.duration || "—") + "</strong></td><td rowspan='2'>" + esc(leg.cabin) + "</td><td rowspan='2'>" + esc(leg.baggage || "As per airline") + "</td></tr>" +
      "<tr><td>" + esc(formatTicketDisplayDate(leg.arrDate)) + "</td><td><span class='time-txt'>" + esc(leg.arrTime) + "</span>" + plusBadge + "</td><td>Arrival: <strong>" + esc(leg.arrAirport) + " (" + esc(leg.arrCode) + ")</strong>" + arrTerm + "</td></tr>" +
      "</tbody></table></div>";
    const next = legs[idx + 1];
    if (next && (next.direction === "ret") !== (leg.direction === "ret")) {
      html += "<div class='dir-divider'>RETURN JOURNEY</div>";
    } else if (next) {
      const layoverTime = calculateLayover(leg, next);
      html += "<div class='layover-bar'>Connection at " + esc(leg.arrAirport) + " (" + esc(leg.arrCode) + ")" + (layoverTime ? " &middot; Layover " + esc(layoverTime) : "") + " &rarr; Next flight: " + esc(next.airline) + " (" + esc(next.flight) + ")</div>";
    }
  });
  return html;
}

const STATUS_MAP = {
  confirmed: { text: "ITINERARY CONFIRMED", cls: "st-ok" },
  itinerary: { text: "ITINERARY ONLY", cls: "st-info" },
  hold: { text: "ON HOLD / NOT TICKETED", cls: "st-hold" }
};

function renderTicketSheet(tkt, doScroll) {
  if (!tkt) return;
  document.title = tkt.bookingRef;
  const st = STATUS_MAP[tkt.status] || STATUS_MAP.confirmed;
  const hasTicketNo = (tkt.passengers || []).some(function (p) { return p.ticketNo; });
  document.getElementById("outAgencyName").textContent = tkt.agencyName;
  document.getElementById("outAgencyContact").textContent = tkt.agencyContact;
  document.getElementById("outBookingRef").textContent = "BOOKING REF: " + tkt.bookingRef;
  const titleEl = document.getElementById("outTitle"), statusEl = document.getElementById("outStatus");
  if (titleEl) titleEl.textContent = hasTicketNo ? "ELECTRONIC TICKET" : "FLIGHT ITINERARY";
  if (statusEl) { statusEl.textContent = st.text; statusEl.className = "et-status"; }
  const footer = document.getElementById("outFooterNote");
  if (footer) footer.textContent = hasTicketNo ? "Electronic Ticket" : "Electronic Itinerary";
  const issEl = document.getElementById("outIssuedDate");
  if (issEl) { issEl.textContent = tkt.issuedText ? "Issued: " + tkt.issuedText : ""; issEl.style.display = tkt.issuedText ? "" : "none"; }

  const pnrTxt = tkt.pnr ? esc(tkt.pnr) : "N/A";
  document.getElementById("outPassengerRows").innerHTML = (tkt.passengers || []).map(function (p) {
    return "<tr><td><strong>" + esc(formatPassengerDisplayName(p.name, p.title, p.type, p.gender)) + "</strong></td><td>" + esc(p.type) + "</td><td>" + esc(p.passport || "N/A") + "</td><td><strong>" + pnrTxt + "</strong></td><td>" + esc(p.ticketNo || "—") + "</td></tr>";
  }).join("");
  document.getElementById("itineraryBox").innerHTML = renderItineraryWithLayovers(tkt.legs || []);
  document.getElementById("ticketSheetWrap").style.display = "block";
  if (doScroll) document.getElementById("ticketSheetWrap").scrollIntoView({ behavior: "smooth" });
}

function renderSavedTicketToSheet(tkt) { renderTicketSheet(tkt, true); }

function refreshTicketHistoryUI(filterQuery) {
  const wrap = document.getElementById("savedTicketsList"), countEl = document.getElementById("savedTicketCount");
  if (!wrap) return;
  const q = (filterQuery || "").trim().toLowerCase(), all = getSavedTickets();
  if (countEl) countEl.textContent = String(all.length);
  const filtered = all.filter(function (t) {
    if (!q) return true;
    const paxText = (t.passengers || []).map(function (p) { return p.name + " " + p.passport; }).join(" ").toLowerCase();
    return (t.bookingRef || "").toLowerCase().includes(q) || (t.pnr || "").toLowerCase().includes(q) || (t.routeSummary || "").toLowerCase().includes(q) || paxText.includes(q);
  });
  if (!filtered.length) { wrap.innerHTML = "<div style='font-size:12.5px;color:#64748b;padding:8px;'>এখনো কোনো টিকিট সেভ করা নেই।</div>"; return; }
  wrap.innerHTML = "";
  filtered.forEach(function (t) {
    const paxNames = (t.passengers || []).map(function (p) { return formatPassengerDisplayName(p.name, p.title, p.type, p.gender); }).join(", ");
    const item = document.createElement("div");
    item.className = "history-item";
    item.innerHTML = "<div class='history-meta'><strong>" + esc(t.bookingRef) + "</strong> | PNR: <strong>" + esc(t.pnr || "N/A") + "</strong> | " + esc(t.routeSummary || "") + "<br/><small>Passenger: " + esc(paxNames) + " | Agency: " + esc(t.agencyName) + "</small></div>" +
      "<div class='history-btns'><button type='button' class='btn-view-tkt'>টিকিট খুলুন / PDF</button><button type='button' class='btn-dup-tkt'>কপি করে নতুন বানান</button><button type='button' class='btn-del-tkt'>মুছুন</button></div>";
    item.querySelector(".btn-view-tkt").addEventListener("click", function () { renderSavedTicketToSheet(t); });
    item.querySelector(".btn-dup-tkt").addEventListener("click", function () {
      const first = (t.legs || [])[0] || {}, last = (t.legs || [])[(t.legs || []).length - 1] || {};
      const outLegs = (t.legs || []).filter(function (l) { return l.direction !== "ret"; });
      const retLegs = (t.legs || []).filter(function (l) { return l.direction === "ret"; });
      const lastOut = outLegs[0] ? outLegs[outLegs.length - 1] : first;
      loadLegsIntoFormAndApply(t.legs || [], first.depCode, outLegs.length ? lastOut.arrCode : last.arrCode, first.depDate, retLegs[0] ? retLegs[0].depDate : "");
      if (document.getElementById("agencyName")) { document.getElementById("agencyName").value = t.agencyName || ""; document.getElementById("agencyContact").value = t.agencyContact || ""; }
      if (document.getElementById("docStatus")) document.getElementById("docStatus").value = t.status || "hold";
      if (document.getElementById("airlinePnr")) document.getElementById("airlinePnr").value = "";
      document.getElementById("ticketSheetWrap").style.display = "none";
      window.scrollTo({ top: 0, behavior: "smooth" });
      alert("ফ্লাইট সেগমেন্টগুলো ফর্মে বসানো হয়েছে। এখন নতুন যাত্রী ও PNR দিয়ে টিকিট তৈরি করুন।");
    });
    item.querySelector(".btn-del-tkt").addEventListener("click", function () {
      if (!confirm("এই টিকিট হিস্ট্রি থেকে মুছতে চান?\n" + t.bookingRef)) return;
      setSavedTickets(getSavedTickets().filter(function (x) { return x.bookingRef !== t.bookingRef; }));
      refreshTicketHistoryUI(document.getElementById("historySearchInput").value);
    });
    wrap.appendChild(item);
  });
}

document.getElementById("btnIssueTicket").addEventListener("click", function () {
  if (!selectedLegs.length) { alert("আগে '+ Quick Manual Flight' দিয়ে ফ্লাইট সেট করুন অথবা API থেকে ফ্লাইট যোগ করুন।"); return; }
  const v = validateLegs(selectedLegs, (document.getElementById("travelDate") || {}).value || "", (document.getElementById("returnDate") || {}).value || "");
  if (v.errors.length) { alert("ফ্লাইট সেগমেন্টে ভুল আছে:\n\n- " + v.errors.join("\n- ")); return; }

  const agencyName = (document.getElementById("agencyName").value || "").trim().toUpperCase(), agencyContact = (document.getElementById("agencyContact").value || "").trim();
  if (!agencyName) { alert("Agency / Brand Name দিন।"); document.getElementById("agencyName").focus(); return; }
  setActiveAgency({ name: agencyName, contact: agencyContact });

  const pnr = ((document.getElementById("airlinePnr") || {}).value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const status = (document.getElementById("docStatus") || {}).value || "hold";

  const savedPax = [], problems = [], ageNotes = [];
  const lastLegDate = (selectedLegs[selectedLegs.length - 1] || {}).arrDate || "";
  const rows = document.querySelectorAll("#passengersList .passenger-row");
  rows.forEach(function (r, idx) {
    const rawName = r.querySelector(".p-name").value.trim().toUpperCase().replace(/\s+/g, " ");
    if (!rawName) { problems.push("যাত্রী #" + (idx + 1) + " এর নাম দিন।"); return; }
    const type = r.querySelector(".p-type").value;
    const gender = r.querySelector(".p-gender") ? r.querySelector(".p-gender").value : inferGenderFromType(type, "Male");
    const title = r.querySelector(".p-title") ? r.querySelector(".p-title").value : inferTitleFromGenderAndType(gender, type);
    const passport = r.querySelector(".p-passport").value.trim().toUpperCase();
    const dob = r.querySelector(".p-dob") ? r.querySelector(".p-dob").value : "";
    const expiry = r.querySelector(".p-expiry") ? r.querySelector(".p-expiry").value : "";
    const ticketNo = r.querySelector(".p-ticketno") ? r.querySelector(".p-ticketno").value.trim().replace(/[^0-9-]/g, "") : "";
    if (!passport) problems.push(rawName + ": Passport No দেওয়া নেই (টিকিটে N/A দেখাবে)।");
    if (dob && lastLegDate) {
      const d = isoToDate(dob), a = isoToDate(lastLegDate);
      if (d && a) {
        const tOut = resolvePassengerType("M", d, getTravelRefDate()).replace("Male ", ""), tBack = resolvePassengerType("M", d, a).replace("Male ", "");
        if (tOut !== tBack) ageNotes.push(rawName + ": যাওয়ার সময় " + tOut + ", ফেরার সময় " + tBack + " — এয়ারলাইনের নিয়ম দেখে নিন।");
      }
    }
    const nat = r.querySelector(".p-nat") ? r.querySelector(".p-nat").value.trim().toUpperCase() : "";
    savedPax.push({ title: title, name: rawName, gender: gender, type: type, passport: passport, dob: dob, expiry: expiry, nat: nat, ticketNo: ticketNo });
  });
  if (!savedPax.length) { alert("অন্তত একজন যাত্রীর নাম দিন।"); return; }
  const nameMissing = problems.filter(function (p) { return p.indexOf("নাম দিন") !== -1; });
  if (nameMissing.length) { alert(nameMissing.join("\n")); return; }
  const soft = problems.concat(ageNotes, v.warnings);
  if (soft.length && !confirm("সতর্কতা:\n\n- " + soft.join("\n- ") + "\n\nতবুও টিকিট তৈরি করবেন?")) return;

  savedPax.forEach(function (p) { saveCustomerRecord(p.name, p.gender, p.type, p.passport, p.title, p.dob, p.expiry, p.nat); });

  const bookingRef = buildBookingRef(selectedLegs, agencyName);
  const now = new Date();
  const firstLeg = selectedLegs[0], lastLeg = selectedLegs[selectedLegs.length - 1];
  const tkt = { bookingRef: bookingRef, pnr: pnr, status: status, issuedAt: now.toISOString(), issuedText: fmtIssued(now), agencyName: agencyName, agencyContact: agencyContact,
    routeSummary: firstLeg.depCode + " -> " + lastLeg.arrCode + " (" + firstLeg.depDate + ")", passengers: savedPax, legs: JSON.parse(JSON.stringify(selectedLegs)) };
  const tickets = getSavedTickets().filter(function (x) { return x.bookingRef !== bookingRef; });
  tickets.unshift(tkt);
  setSavedTickets(tickets);
  renderTicketSheet(tkt, false);
  refreshTicketHistoryUI(document.getElementById("historySearchInput").value);
  if (window.refreshBackupReminder) window.refreshBackupReminder();
  document.getElementById("ticketSheetWrap").scrollIntoView({ behavior: "smooth" });
});

document.getElementById("btnPrintPdf").addEventListener("click", function () {
  const currentRef = (document.getElementById("outBookingRef").textContent || "").replace(/^BOOKING REF:\s*/i, "").trim();
  if (currentRef) document.title = currentRef;
  window.print();
});

let activeSegmentIdx = -1;

(function initManagers() {
  refreshSegmentDropdown();
  refreshTicketHistoryUI("");
  const segSel = document.getElementById("savedSegmentSelect"), saveSegBtn = document.getElementById("btnSaveSegment"), updSegBtn = document.getElementById("btnUpdateSegment"), delSegBtn = document.getElementById("btnDeleteSegment");

  /* ফর্মে এখন যা আছে সেখান থেকেই Segment তৈরি হয় (এডিট করা তথ্যও ধরে) */
  function collectSegmentEntry() {
    const depDateVal = document.getElementById("travelDate").value || "", retDateVal = document.getElementById("returnDate").value || "";
    const outDate = depDateVal || todayISO(), retDate = retDateVal || outDate;
    let legs = readContainerLegs(outContainer, "out", outDate).concat(readContainerLegs(retContainer, "ret", retDate));
    if (!legs.length) legs = selectedLegs.slice();
    const fromVal = document.getElementById("fromCode").value.trim().toUpperCase(), toVal = document.getElementById("toCode").value.trim().toUpperCase();
    if (!legs.length && !fromVal && !toVal) { alert("আগে Airport Code এবং Travel Date দিন অথবা ফ্লাইট সেগমেন্ট সেট করুন।"); return null; }
    if (!legs.length) legs = [{ direction: "out", airline: "", flight: "", aircraft: "", duration: "", depCode: fromVal, arrCode: toVal, depAirport: AIRPORT_NAMES[fromVal] || fromVal, arrAirport: AIRPORT_NAMES[toVal] || toVal, depTerm: "", arrTerm: "", depDate: depDateVal, arrDate: "", depTime: "", arrTime: "", cabin: "Economy (L)", baggage: "" }];
    return {
      title: buildSegmentLabel(legs, fromVal, toVal),
      fromCode: fromVal || (legs[0] && legs[0].depCode) || "", toCode: toVal || (legs[legs.length - 1] && legs[legs.length - 1].arrCode) || "",
      travelDate: depDateVal, returnDate: retDateVal, legs: JSON.parse(JSON.stringify(legs))
    };
  }

  function setActiveSegment(idx) {
    activeSegmentIdx = idx;
    if (updSegBtn) updSegBtn.disabled = idx < 0;
  }
  setActiveSegment(-1);

  if (saveSegBtn) saveSegBtn.addEventListener("click", function () {
    const entry = collectSegmentEntry();
    if (!entry) return;
    const list = getSavedSegments(), existingIdx = list.findIndex(function (x) { return x.title === entry.title; });
    if (existingIdx >= 0) list[existingIdx] = entry; else list.unshift(entry);
    setSavedSegments(list);
    refreshSegmentDropdown(entry.title);
    setActiveSegment(list.findIndex(function (x) { return x.title === entry.title; }));
    alert("Flight Segment সেভ হয়েছে:\n" + entry.title);
  });

  if (updSegBtn) updSegBtn.addEventListener("click", function () {
    const list = getSavedSegments();
    if (activeSegmentIdx < 0 || !list[activeSegmentIdx]) { alert("আগে ড্রপডাউন থেকে একটি সেভ করা Segment সিলেক্ট করে এডিট করুন, তারপর আপডেট চাপুন।"); return; }
    const entry = collectSegmentEntry();
    if (!entry) return;
    list[activeSegmentIdx] = entry;
    setSavedSegments(list);
    refreshSegmentDropdown(entry.title);
    setActiveSegment(list.findIndex(function (x) { return x.title === entry.title; }));
    alert("Segment আপডেট হয়েছে:\n" + entry.title);
  });

  if (segSel) segSel.addEventListener("change", function () {
    const idx = parseInt(segSel.value, 10), list = getSavedSegments();
    if (!isNaN(idx) && list[idx]) {
      const s = list[idx];
      loadLegsIntoFormAndApply(s.legs || [], s.fromCode, s.toCode, s.travelDate, s.returnDate);
      const box = document.getElementById("manualBox");
      if (box) box.style.display = "block";
      setActiveSegment(idx);
    } else setActiveSegment(-1);
  });

  if (delSegBtn && segSel) delSegBtn.addEventListener("click", function () {
    const idx = parseInt(segSel.value, 10), list = getSavedSegments();
    if (isNaN(idx) || !list[idx]) { alert("ডিলিট করার জন্য ড্রপডাউন থেকে একটি সেভ করা Segment সিলেক্ট করুন।"); return; }
    if (!confirm("এই Segment মুছতে চান?\n" + list[idx].title)) return;
    list.splice(idx, 1);
    setSavedSegments(list);
    refreshSegmentDropdown();
    setActiveSegment(-1);
  });

  const searchInput = document.getElementById("historySearchInput"), exportBtn = document.getElementById("btnExportBackup"), importBtn = document.getElementById("btnImportBackup"), importFile = document.getElementById("importBackupFile");
  const remindEl = document.getElementById("backupReminder");
  function refreshReminder() {
    if (!remindEl) return;
    const txt = backupReminderText();
    remindEl.textContent = txt;
    remindEl.style.display = txt ? "block" : "none";
  }
  window.refreshBackupReminder = refreshReminder;
  refreshReminder();

  if (searchInput) searchInput.addEventListener("input", function () { refreshTicketHistoryUI(searchInput.value); });
  if (exportBtn) exportBtn.addEventListener("click", function () {
    const blob = new Blob([JSON.stringify(exportAllData(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "eticket_backup_" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    markBackupDone();
    refreshReminder();
  });
  if (importBtn && importFile) {
    importBtn.addEventListener("click", function () { importFile.click(); });
    importFile.addEventListener("change", function () {
      const file = importFile.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        try {
          const data = JSON.parse(ev.target.result);
          if (!confirm("Restore করলে বর্তমান সেভ করা ডাটা এই ফাইলের ডাটা দিয়ে বদলে যাবে। এগিয়ে যাবেন?")) return;
          if (Array.isArray(data.agencies)) { setSavedAgencies(data.agencies); refreshAgencyDropdown(); }
          if (Array.isArray(data.segments)) { setSavedSegments(data.segments); refreshSegmentDropdown(); }
          if (Array.isArray(data.customers)) { setSavedCustomers(data.customers); refreshCustomerDropdown(); }
          if (Array.isArray(data.tickets)) { setSavedTickets(data.tickets); refreshTicketHistoryUI(""); }
          if (data.serials && typeof data.serials === "object") { try { localStorage.setItem(KEYS.serials, JSON.stringify(data.serials)); } catch (e) {} }
          markBackupDone();
          refreshReminder();
          alert("সব ডাটা সফলভাবে Restore হয়েছে!");
        } catch (err) {
          alert("সঠিক Backup JSON ফাইল সিলেক্ট করুন।");
        }
        importFile.value = "";
      };
      reader.readAsText(file);
    });
  }
})();


/* ---- টিকিটের PDF শেয়ার / ডাউনলোড ---- */
async function buildTicketPdfBlob() {
  const el = document.getElementById("eticketSheet");
  if (typeof html2canvas === "undefined" || !window.jspdf) throw new Error("libs");
  const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: "#ffffff", windowWidth: 1000, scrollX: 0, scrollY: 0 });
  const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = 210, pageH = 297, margin = 8;
  const contentW = pageW - margin * 2, contentH = pageH - margin * 2;
  const mmPerPx = contentW / canvas.width;
  const totalMm = canvas.height * mmPerPx;
  if (totalMm <= contentH * 1.3) {
    /* এক পাতায় ধরে যায় (দরকার হলে একটু ছোট করে) */
    const k = Math.min(1, contentH / totalMm);
    const w = contentW * k, h = totalMm * k;
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", margin + (contentW - w) / 2, margin, w, h);
  } else {
    const slicePx = Math.floor(contentH / mmPerPx);
    for (let y = 0, page = 0; y < canvas.height; y += slicePx, page++) {
      const sh = Math.min(slicePx, canvas.height - y);
      const part = document.createElement("canvas");
      part.width = canvas.width; part.height = sh;
      part.getContext("2d").drawImage(canvas, 0, y, canvas.width, sh, 0, 0, canvas.width, sh);
      if (page > 0) pdf.addPage();
      pdf.addImage(part.toDataURL("image/jpeg", 0.95), "JPEG", margin, margin, contentW, sh * mmPerPx);
    }
  }
  return pdf.output("blob");
}

(function initPdfShare() {
  const btn = document.getElementById("btnSharePdf"), status = document.getElementById("pdfShareStatus");
  if (!btn) return;
  function say(msg) { if (status) status.textContent = msg || ""; }
  btn.addEventListener("click", async function () {
    const ref = (document.getElementById("outBookingRef").textContent || "").replace("BOOKING REF:", "").trim() || "ticket";
    btn.disabled = true;
    say("PDF তৈরি হচ্ছে...");
    try {
      const blob = await buildTicketPdfBlob();
      const file = new File([blob], ref + ".pdf", { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: ref }); say(""); }
        catch (e) { say(e && e.name === "AbortError" ? "" : "শেয়ার করা যায়নি, PDF ডাউনলোড হচ্ছে..."); if (!e || e.name !== "AbortError") downloadBlob(blob, ref + ".pdf"); }
      } else {
        downloadBlob(blob, ref + ".pdf");
        say("PDF ডাউনলোড হয়েছে (এই ডিভাইসে সরাসরি শেয়ার মেনু নেই)।");
      }
    } catch (err) {
      say("PDF তৈরি করা যায়নি। ইন্টারনেট চালু আছে কিনা দেখুন, অথবা 'PDF টিকিট সেভ / প্রিন্ট করুন' ব্যবহার করুন।");
    } finally {
      btn.disabled = false;
    }
  });
})();

function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
}
