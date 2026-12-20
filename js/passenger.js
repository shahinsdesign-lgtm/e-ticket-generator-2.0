/* js/passenger.js — যাত্রী, পাসপোর্ট স্ক্যান (OCR/MRZ), সেভ করা কাস্টমার */
function getSavedCustomers() { return readArr(KEYS.customers); }
function setSavedCustomers(list) { writeVal(KEYS.customers, list); }

function inferGenderFromType(typeStr, fallback) {
  const t = String(typeStr || "").toLowerCase();
  if (t.indexOf("female") !== -1) return "Female";
  if (t.indexOf("male") !== -1) return "Male";
  return fallback || "Male";
}

function inferTypeFromGenderAndType(genderVal, curType) {
  const cur = String(curType || "Male Adult");
  if (genderVal === "Female") return cur.indexOf("Child") !== -1 ? "Female Child" : (cur === "Infant" ? "Infant" : "Female Adult");
  if (genderVal === "Male") return cur.indexOf("Child") !== -1 ? "Male Child" : (cur === "Infant" ? "Infant" : "Male Adult");
  return cur;
}

function inferTitleFromGenderAndType(genderVal, typeStr) {
  const t = String(typeStr || "").toLowerCase();
  const g = String(genderVal || inferGenderFromType(typeStr, "Male"));
  if (t.indexOf("female child") !== -1 || t === "miss") return "Miss";
  if (t.indexOf("male child") !== -1 || t === "mstr") return "Mstr";
  if (g === "Female") return "Ms";
  return "Mr";
}

function syncRowFromTitle(rowEl) {
  if (!rowEl) return;
  const titleSel = rowEl.querySelector(".p-title");
  const gSel = rowEl.querySelector(".p-gender");
  const tSel = rowEl.querySelector(".p-type");
  if (!titleSel) return;

  const cleanTitle = PASSENGER_TITLES.indexOf(titleSel.value) !== -1 ? titleSel.value : "Mr";
  titleSel.value = cleanTitle;

  if (cleanTitle === "Mr") {
    if (gSel) gSel.value = "Male";
    if (tSel && String(tSel.value).indexOf("Child") === -1 && tSel.value !== "Infant") tSel.value = "Male Adult";
  } else if (cleanTitle === "Mstr") {
    if (gSel) gSel.value = "Male";
    if (tSel) tSel.value = "Male Child";
  } else if (cleanTitle === "Miss") {
    if (gSel) gSel.value = "Female";
    if (tSel) tSel.value = "Female Child";
  } else if (cleanTitle === "Ms" || cleanTitle === "Mrs") {
    if (gSel) gSel.value = "Female";
    if (tSel && String(tSel.value).indexOf("Child") === -1 && tSel.value !== "Infant") tSel.value = "Female Adult";
  }
}

function refreshCustomerDropdown() {
  const sel = document.getElementById("savedCustomerSelect");
  if (!sel) return;
  const list = getSavedCustomers();
  sel.innerHTML = "<option value=''>-- সেভ করা Customer সিলেক্ট করুন (" + list.length + ") --</option>";
  list.forEach(function (c, idx) {
    const g = c.gender || inferGenderFromType(c.type, "Male");
    const ttl = c.title || inferTitleFromGenderAndType(g, c.type);
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = ttl + ". " + c.name + " | " + g + " | " + c.type + " | PP: " + c.passport;
    sel.appendChild(opt);
  });
}

function saveCustomerRecord(name, gender, type, passport, title, dob, expiry, nat) {
  const cleanName = String(name || "").trim().toUpperCase().replace(/\s+/g, " ");
  const cleanPass = String(passport || "").trim().toUpperCase();
  if (!cleanName || cleanName.startsWith("PASSENGER ") || cleanName.length > 45 || /([A-Z])\1{4,}/.test(cleanName)) return;
  const finalType = type || "Male Adult";
  const finalGender = gender || inferGenderFromType(finalType, "Male");
  const finalTitle = (title && PASSENGER_TITLES.indexOf(title) !== -1) ? title : inferTitleFromGenderAndType(finalGender, finalType);
  const list = getSavedCustomers();
  const idx = list.findIndex(function (x) { return (cleanPass && cleanPass !== "N/A" && cleanPass !== "NUMBER" && x.passport === cleanPass) || x.name === cleanName; });
  const entry = { title: finalTitle, name: cleanName, gender: finalGender, type: finalType, passport: cleanPass || "N/A", dob: dob || "", expiry: expiry || "", nat: String(nat || "").toUpperCase().slice(0, 3) };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  setSavedCustomers(list);
  refreshCustomerDropdown();
}

const FORBIDDEN_WORDS = ["EMERGENCY", "CONTACT", "NATIONALITY", "AUTHORITY", "PASSPORT", "PERSONAL", "SURNAME", "GIVEN", "NAME", "NAMES", "DATE", "BIRTH", "PLACE", "ISSUE", "EXPIRY", "TYPE", "CODE", "COUNTRY", "SEX", "BANGLADESH", "REPUBLIC", "PEOPLES", "GOVERNMENT", "HOLDER", "SIGNATURE", "NUMBER", "NO", "DOCUMENT", "DOC", "PROFESSION", "OCCUPATION"];
const BLOCKED_PASSPORT = ["CONTACT", "EMERGENCY", "PASSPORT", "PERSONAL", "NATIONAL", "NATIONALITY", "AUTHORITY", "DOCUMENT", "BANGLADESH", "REPUBLIC", "PEOPLES", "GOVERNMENT", "SIGNATURE", "HOLDER", "SURNAME", "GIVEN", "NUMBER", "EXPIRY", "ISSUE", "BIRTH"];
const MONTH_MAP = { JAN: 0, JANUARY: 0, FEB: 1, FEBRUARY: 1, MAR: 2, MARCH: 2, APR: 3, APRIL: 3, MAY: 4, JUN: 5, JUNE: 5, JUL: 6, JULY: 6, AUG: 7, AUGUST: 7, SEP: 8, SEPT: 8, SEPTEMBER: 8, OCT: 9, OCTOBER: 9, NOV: 10, NOVEMBER: 10, DEC: 11, DECEMBER: 11 };

function cleanExtractedName(raw) {
  return String(raw || "").replace(/<+/g, " ").replace(/[^A-Z\s'-]/g, " ").replace(/\s+/g, " ").trim()
    .split(" ").map(function (w) {
      let c = w.replace(/([A-Z])\1{2,}/g, "");
      if (c.length >= 6 && /^K[BCDFGHJKLMNPQRSTVWXYZ][A-Z]+$/.test(c)) c = c.slice(1);
      return c;
    }).filter(function (w) { return w.length >= 2 && FORBIDDEN_WORDS.indexOf(w) === -1; }).join(" ").trim();
}

function normalizePassportCandidate(rawVal) {
  const v = String(rawVal || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!v || v.length !== 9) return "";
  const isBlocked = function (s) {
    const deOb = s.replace(/0/g, "O").replace(/1/g, "I").replace(/5/g, "S");
    return BLOCKED_PASSPORT.indexOf(s) !== -1 || BLOCKED_PASSPORT.indexOf(deOb) !== -1;
  };
  if (isBlocked(v)) return "";
  if (/^[A-Z][A-Z0-9]{8}$/.test(v)) {
    const d8 = v.slice(1).replace(/O/g, "0").replace(/I/g, "1");
    if (/^\d{8}$/.test(d8) && !isBlocked(v[0] + d8)) return v[0] + d8;
  }
  if (/^[A-Z]{2}[A-Z0-9]{7}$/.test(v)) {
    const d7 = v.slice(2).replace(/O/g, "0").replace(/I/g, "1");
    if (/^\d{7}$/.test(d7) && !isBlocked(v.slice(0, 2) + d7)) return v.slice(0, 2) + d7;
  }
  return "";
}

function findPassportInString(str) {
  const cands = String(str || "").toUpperCase().match(/[A-Z]{1,2}[A-Z0-9]{7,8}/g) || [];
  for (let i = 0; i < cands.length; i++) {
    const norm = normalizePassportCandidate(cands[i]);
    if (norm) return norm;
  }
  return "";
}

function parseMrzYYMMDD(yymmdd, isBirthDate) {
  const m = String(yymmdd || "").match(/^(\d{2})(\d{2})(\d{2})$/);
  if (!m) return null;
  const yy = parseInt(m[1], 10), mm = parseInt(m[2], 10) - 1, dd = parseInt(m[3], 10);
  if (mm < 0 || mm > 11 || dd < 1 || dd > 31) return null;
  const curYY = new Date().getFullYear() % 100;
  const fullYear = isBirthDate ? (yy > curYY ? 1900 + yy : 2000 + yy) : (yy <= curYY + 15 ? 2000 + yy : 1900 + yy);
  const dt = new Date(Date.UTC(fullYear, mm, dd));
  return isNaN(dt.getTime()) ? null : dt;
}

function parseHumanDateString(rawDateStr) {
  const s = String(rawDateStr || "").trim().toUpperCase();
  if (!s) return null;
  let m = s.match(/\b(\d{1,2})\s+([A-Z]{3,9})\s+(\d{4})\b/);
  if (m && MONTH_MAP[m[2]] !== undefined) return new Date(Date.UTC(parseInt(m[3], 10), MONTH_MAP[m[2]], parseInt(m[1], 10)));
  m = s.match(/\b(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})\b/);
  if (m) return new Date(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)));
  m = s.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/);
  if (m) {
    const p1 = parseInt(m[1], 10), p2 = parseInt(m[2], 10), yr = parseInt(m[3], 10);
    return new Date(Date.UTC(yr, (p1 <= 12 && p2 > 12 ? p1 : p2) - 1, p1 <= 12 && p2 > 12 ? p2 : p1));
  }
  return null;
}

function getTravelRefDate() {
  const el = document.getElementById("travelDate");
  const v = (el && el.value) || (selectedLegs[0] && selectedLegs[0].depDate) || todayISO();
  return isoToDate(v) || new Date();
}

function ageOn(dobDate, refDate) {
  let age = refDate.getUTCFullYear() - dobDate.getUTCFullYear();
  const md = refDate.getUTCMonth() - dobDate.getUTCMonth();
  if (md < 0 || (md === 0 && refDate.getUTCDate() < dobDate.getUTCDate())) age--;
  return age;
}

/* বয়স হিসাব হয় ভ্রমণের (Departure) তারিখে — পাসপোর্টের মেয়াদের তারিখে নয় */
function resolvePassengerType(genderChar, dobDate, refDate) {
  const g = String(genderChar || "").toUpperCase();
  if (dobDate && !isNaN(dobDate.getTime())) {
    const ref = (refDate && !isNaN(refDate.getTime())) ? refDate : new Date();
    const age = ageOn(dobDate, ref);
    if (age >= 0) {
      if (age < 2) return "Infant";
      if (age < 12) return g === "M" ? "Male Child" : (g === "F" ? "Female Child" : "Child");
      return g === "F" ? "Female Adult" : "Male Adult";
    }
  }
  return g === "F" ? "Female Adult" : (g === "M" ? "Male Adult" : "");
}

function formatPassengerDisplayName(rawName, titleVal, passengerType, genderVal) {
  const clean = String(rawName || "").trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const chosenTitle = (titleVal && PASSENGER_TITLES.indexOf(titleVal) !== -1)
    ? titleVal
    : inferTitleFromGenderAndType(genderVal, passengerType);
  const withoutExistingTitle = clean.replace(/^(MR\.?|MRS\.?|MISS|MS\.?|MSTR\.?)\s+/i, "").trim();
  return chosenTitle + " " + (withoutExistingTitle || clean);
}

/* ---- MRZ (পাসপোর্টের নিচের <<< লাইন) পড়া ও check digit যাচাই ---- */
function mrzCharValue(ch) {
  if (ch === "<") return 0;
  if (/[0-9]/.test(ch)) return parseInt(ch, 10);
  return ch.charCodeAt(0) - 55;
}
function mrzCheckDigit(str) {
  const w = [7, 3, 1];
  let s = 0;
  for (let i = 0; i < str.length; i++) s += mrzCharValue(str[i]) * w[i % 3];
  return s % 10;
}
function mrzFixDigits(s) {
  return String(s || "").replace(/[OQD]/g, "0").replace(/[IL]/g, "1").replace(/Z/g, "2").replace(/S/g, "5").replace(/B/g, "8");
}
function mrzFieldOk(field, chk) {
  return /^\d$/.test(chk) && mrzCheckDigit(field) === parseInt(chk, 10);
}

function parseMrzLine2(raw) {
  const c = String(raw || "").replace(/\s+/g, "").toUpperCase();
  const out = { doc: "", docOk: false, dob: null, dobOk: false, sex: "", exp: null, expOk: false };
  if (c.length < 40) return out;
  const line = c.slice(0, 44).padEnd(44, "<");

  const docRaw = line.slice(0, 9), docChk = mrzFixDigits(line[9]);
  if (mrzFieldOk(docRaw, docChk)) { out.doc = docRaw.replace(/</g, ""); out.docOk = true; }
  else {
    const alt = normalizePassportCandidate(docRaw);
    if (alt && mrzFieldOk(alt, docChk)) { out.doc = alt; out.docOk = true; }
    else out.doc = normalizePassportCandidate(docRaw) || "";
  }

  const dobRaw = mrzFixDigits(line.slice(13, 19)), dobChk = mrzFixDigits(line[19]);
  if (mrzFieldOk(dobRaw, dobChk)) { const d = parseMrzYYMMDD(dobRaw, true); if (d) { out.dob = d; out.dobOk = true; } }

  const sex = line[20];
  if (sex === "M" || sex === "F") out.sex = sex;

  const expRaw = mrzFixDigits(line.slice(21, 27)), expChk = mrzFixDigits(line[27]);
  if (mrzFieldOk(expRaw, expChk)) { const d = parseMrzYYMMDD(expRaw, false); if (d) { out.exp = d; out.expOk = true; } }
  return out;
}

function findMrzPair(text) {
  const lines = String(text || "").toUpperCase().split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ""); }).filter(function (l) { return l.length >= 36; });
  let l1 = "", l2 = "";
  for (let i = 0; i < lines.length; i++) {
    if (!l1 && /^P[<A-Z]/.test(lines[i]) && lines[i].indexOf("<<") !== -1) { l1 = lines[i]; l2 = lines[i + 1] || ""; }
  }
  if (!l2) l2 = lines.find(function (l) { return l !== l1 && /\d{6}\d[MF<]\d{6}/.test(l); }) || "";
  return { l1: l1, l2: l2 };
}

function mrzScore(m) { return (m.docOk ? 1 : 0) + (m.dobOk ? 1 : 0) + (m.expOk ? 1 : 0) + (m.sex ? 1 : 0); }

function parsePassportOcrText(rawText, mrzRaw, refDate) {
  const cleanUpper = String(rawText || "").toUpperCase();
  const lines = cleanUpper.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  let passportNo = "", fullName = "", genderChar = "", dobDate = null, expiryDate = null, nationality = "";
  const verified = { doc: false, dob: false, exp: false };

  /* ধাপ ১: MRZ থেকে (সবচেয়ে নির্ভরযোগ্য) */
  const pairA = findMrzPair(mrzRaw), pairB = findMrzPair(rawText);
  const mA = parseMrzLine2(pairA.l2), mB = parseMrzLine2(pairB.l2);
  const useA = mrzScore(mA) >= mrzScore(mB);
  const pair = useA ? pairA : pairB, mrz = useA ? mA : mB;
  const l1 = pair.l1 || pairA.l1 || pairB.l1;
  if (l1) {
    const natM = l1.slice(2, 5).replace(/</g, "");
    if (/^[A-Z]{3}$/.test(natM)) nationality = natM;
    const afterCountry = l1.slice(5), dbl = afterCountry.indexOf("<<");
    if (dbl !== -1) {
      fullName = (cleanExtractedName(afterCountry.slice(dbl + 2).split("<<")[0]) + " " + cleanExtractedName(afterCountry.slice(0, dbl))).trim().replace(/\s+/g, " ");
    }
  }
  if (mrz.doc) { passportNo = mrz.doc; verified.doc = mrz.docOk; }
  if (mrz.dob) { dobDate = mrz.dob; verified.dob = true; }
  if (mrz.exp) { expiryDate = mrz.exp; verified.exp = true; }
  if (mrz.sex) genderChar = mrz.sex;

  /* ধাপ ২: পুরো পাতার লেখা থেকে (MRZ না পেলে বা কিছু বাদ পড়লে) */
  if (!fullName) {
    const mrz1 = lines.find(function (l) { const c = l.replace(/\s+/g, ""); return /^P[<A-Z]{1,2}[A-Z]{3}/.test(c) && c.indexOf("<<") !== -1; });
    if (mrz1) {
      const afterCountry = mrz1.replace(/\s+/g, "").slice(5), dbl = afterCountry.indexOf("<<");
      if (dbl !== -1) fullName = (cleanExtractedName(afterCountry.slice(dbl + 2).split("<<")[0]) + " " + cleanExtractedName(afterCountry.slice(0, dbl))).trim().replace(/\s+/g, " ");
    }
  }
  if (!passportNo) {
    const ppMatch = cleanUpper.match(/(?:PASSPORT\s*(?:NO|NUMBER)?|DOC\s*NO|DOCUMENT\s*NO)[\s:.#-]*([A-Z0-9]{9})\b/);
    if (ppMatch) passportNo = normalizePassportCandidate(ppMatch[1]);
  }
  if (!passportNo) passportNo = findPassportInString(cleanUpper);
  if (!dobDate) {
    const dobMatch = cleanUpper.match(/(?:DATE\s*OF\s*BIRTH|DOB|BIRTH\s*DATE)[\s:.#-]*([^\n]{6,22})/);
    if (dobMatch) dobDate = parseHumanDateString(dobMatch[1]);
  }
  if (!expiryDate) {
    const expMatch = cleanUpper.match(/(?:DATE\s*OF\s*EXPIRY|EXPIRY\s*DATE|EXPIRATION)[\s:.#-]*([^\n]{6,22})/);
    if (expMatch) expiryDate = parseHumanDateString(expMatch[1]);
  }
  if (!fullName) {
    const gM = cleanUpper.match(/(?:GIVEN\s*NAMES?|FIRST\s*NAME)[\s:.#-]*([A-Z\s'-]{2,50})/);
    const sM = cleanUpper.match(/(?:SURNAME|LAST\s*NAME|FAMILY\s*NAME)[\s:.#-]*([A-Z\s'-]{2,50})/);
    const gVal = gM ? cleanExtractedName(gM[1].split(/\n|SURNAME|DATE|SEX|NATIONALITY|EMERGENCY|PASSPORT/)[0]) : "";
    const sVal = sM ? cleanExtractedName(sM[1].split(/\n|GIVEN|DATE|SEX|NATIONALITY|EMERGENCY|PASSPORT/)[0]) : "";
    if (gVal || sVal) fullName = (gVal + " " + sVal).trim().replace(/\s+/g, " ");
  }
  if (fullName && fullName.length > 55) fullName = "";
  if (!genderChar) {
    const sx = cleanUpper.match(/\bSEX[\s:.#-]*([FM])\b/);
    if (sx) genderChar = sx[1];
    else if (/\bFEMALE\b/.test(cleanUpper)) genderChar = "F";
    else if (/\bMALE\b/.test(cleanUpper)) genderChar = "M";
  }
  const detectedType = resolvePassengerType(genderChar, dobDate, refDate || getTravelRefDate());
  const detectedGender = genderChar === "F" ? "Female" : (genderChar === "M" ? "Male" : inferGenderFromType(detectedType, ""));
  const detectedTitle = inferTitleFromGenderAndType(detectedGender, detectedType);
  return { title: detectedTitle, name: fullName, gender: detectedGender, passport: passportNo, type: detectedType, dob: dateToISO(dobDate), expiry: dateToISO(expiryDate), nationality: nationality, verified: verified };
}

function resizeImageForOcr(file, maxDim) {
  return new Promise(function (resolve) {
    const limit = maxDim || 1800, reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        let w = img.width, h = img.height;
        if (w <= limit && h <= limit) { resolve(file); return; }
        if (w > h) { h = Math.round((h * limit) / w); w = limit; } else { w = Math.round((w * limit) / h); h = limit; }
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        canvas.toBlob(function (blob) { resolve(blob || file); }, "image/jpeg", 0.92);
      };
      img.onerror = function () { resolve(file); };
      img.src = ev.target.result;
    };
    reader.onerror = function () { resolve(file); };
    reader.readAsDataURL(file);
  });
}

/* ছবির নিচের ৩৫% কেটে বড় করে সাদা-কালো করে (MRZ অংশ আলাদা করে পড়ার জন্য) */
function cropMrzArea(fileOrBlob) {
  return new Promise(function (resolve) {
    const url = URL.createObjectURL(fileOrBlob), img = new Image();
    img.onload = function () {
      const cropH = Math.round(img.height * 0.35), srcY = img.height - cropH;
      const scale = Math.min(2.5, 2200 / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(cropH * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, srcY, img.width, cropH, 0, 0, canvas.width, canvas.height);
      try {
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height), px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          const v = g > 135 ? 255 : (g < 90 ? 0 : (g - 90) * 255 / 45);
          px[i] = px[i + 1] = px[i + 2] = v;
        }
        ctx.putImageData(data, 0, 0);
      } catch (e) {}
      URL.revokeObjectURL(url);
      canvas.toBlob(function (b) { resolve(b || fileOrBlob); }, "image/png");
    };
    img.onerror = function () { URL.revokeObjectURL(url); resolve(fileOrBlob); };
    img.src = url;
  });
}

async function runPassportOcr(file) {
  const prepared = await resizeImageForOcr(file, 1800);
  let fullText = "", mrzText = "";
  try {
    const full = await Tesseract.recognize(prepared, "eng");
    fullText = (full && full.data && full.data.text) || "";
  } catch (e) {}
  try {
    const crop = await cropMrzArea(prepared);
    const worker = await Tesseract.createWorker("eng");
    await worker.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<", tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    const r = await worker.recognize(crop);
    mrzText = (r && r.data && r.data.text) || "";
    await worker.terminate();
  } catch (e) {}
  return { fullText: fullText, mrzText: mrzText };
}

function updateExpiryWarning(rowEl) {
  const warnEl = rowEl.querySelector(".p-exp-warn"), expEl = rowEl.querySelector(".p-expiry");
  if (!warnEl) return;
  warnEl.textContent = "";
  const exp = isoToDate(expEl && expEl.value);
  if (!exp) return;
  const ref = getTravelRefDate();
  const limit = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 6, ref.getUTCDate()));
  if (exp < ref) warnEl.textContent = "⚠ ভ্রমণের আগেই পাসপোর্টের মেয়াদ শেষ!";
  else if (exp < limit) warnEl.textContent = "⚠ ভ্রমণের তারিখ থেকে মেয়াদ ৬ মাসের কম।";
}

/* জন্মতারিখ থেকে Passenger Type ও Title নিজে ঠিক হয় (ভ্রমণের তারিখের বয়স ধরে) */
function updateRowFromDob(rowEl) {
  if (!rowEl) return;
  const dobEl = rowEl.querySelector(".p-dob"), gSel = rowEl.querySelector(".p-gender"), tSel = rowEl.querySelector(".p-type"), titleSel = rowEl.querySelector(".p-title");
  const dob = isoToDate(dobEl && dobEl.value);
  if (dob && tSel) {
    const gChar = gSel && gSel.value === "Female" ? "F" : "M";
    const t = resolvePassengerType(gChar, dob, getTravelRefDate());
    if (t) {
      tSel.value = t;
      if (titleSel) {
        const isKid = t.indexOf("Child") !== -1 || t === "Infant";
        if (isKid || titleSel.value === "Mstr" || titleSel.value === "Miss") titleSel.value = inferTitleFromGenderAndType(gSel ? gSel.value : "Male", t);
      }
    }
  }
  updateExpiryWarning(rowEl);
}

function refreshAllPassengerRows() {
  document.querySelectorAll("#passengersList .passenger-row").forEach(updateRowFromDob);
}

function attachPassportOcrToRow(rowEl) {
  if (!rowEl) return;
  const titleSel = rowEl.querySelector(".p-title");
  const gSel = rowEl.querySelector(".p-gender");
  const tSel = rowEl.querySelector(".p-type");
  const dobEl = rowEl.querySelector(".p-dob"), expEl = rowEl.querySelector(".p-expiry"), natEl = rowEl.querySelector(".p-nat");

  if (dobEl) dobEl.max = todayISO();
  if (rowEl.dataset.syncAttached !== "1" && titleSel && gSel && tSel) {
    rowEl.dataset.syncAttached = "1";
    titleSel.addEventListener("change", function () { syncRowFromTitle(rowEl); });
    gSel.addEventListener("change", function () {
      tSel.value = inferTypeFromGenderAndType(gSel.value, tSel.value);
      titleSel.value = inferTitleFromGenderAndType(gSel.value, tSel.value);
      updateRowFromDob(rowEl);
    });
    tSel.addEventListener("change", function () {
      const g = inferGenderFromType(tSel.value, "");
      if (g) gSel.value = g;
      titleSel.value = inferTitleFromGenderAndType(gSel.value, tSel.value);
    });
    if (dobEl) dobEl.addEventListener("change", function () { updateRowFromDob(rowEl); });
    if (expEl) expEl.addEventListener("change", function () { updateExpiryWarning(rowEl); });
  }

  const fileInput = rowEl.querySelector(".p-passport-file"), statusEl = rowEl.querySelector(".p-ocr-status");
  const nameInput = rowEl.querySelector(".p-name"), passInput = rowEl.querySelector(".p-passport");
  if (!fileInput || fileInput.dataset.ocrAttached === "1") return;
  fileInput.dataset.ocrAttached = "1";

  function setStatus(msg, color) { if (statusEl) { statusEl.textContent = msg; statusEl.style.color = color; } }

  fileInput.addEventListener("change", async function () {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (typeof Tesseract === "undefined") { setStatus("OCR লাইব্রেরি লোড হয়নি (ইন্টারনেট চেক করুন)।", "#b91c1c"); return; }
    setStatus("পাসপোর্ট স্ক্যান হচ্ছে... (১০-৩০ সেকেন্ড লাগতে পারে)", "#0369a1");
    try {
      const ocr = await runPassportOcr(file);
      const parsed = parsePassportOcrText(ocr.fullText, ocr.mrzText, getTravelRefDate());
      if (parsed.title && titleSel) titleSel.value = parsed.title;
      if (parsed.name && nameInput) nameInput.value = parsed.name;
      if (parsed.gender && gSel) gSel.value = parsed.gender;
      if (parsed.type && tSel) tSel.value = parsed.type;
      else if (parsed.gender && tSel) tSel.value = inferTypeFromGenderAndType(parsed.gender, tSel.value);
      if (parsed.passport && passInput) passInput.value = parsed.passport;
      if (parsed.dob && dobEl) dobEl.value = parsed.dob;
      if (parsed.expiry && expEl) expEl.value = parsed.expiry;
      if (parsed.nationality && natEl) natEl.value = parsed.nationality;
      updateRowFromDob(rowEl);

      if (parsed.name || parsed.passport) {
        saveCustomerRecord(nameInput ? nameInput.value : parsed.name, gSel ? gSel.value : parsed.gender, tSel ? tSel.value : "Male Adult",
          passInput ? passInput.value : parsed.passport, titleSel ? titleSel.value : parsed.title, dobEl ? dobEl.value : parsed.dob, expEl ? expEl.value : parsed.expiry, natEl ? natEl.value : parsed.nationality);
        const v = parsed.verified, missing = [];
        if (!v.doc) missing.push("পাসপোর্ট নম্বর");
        if (!v.dob) missing.push("জন্মতারিখ");
        if (!v.exp) missing.push("মেয়াদ");
        if (!missing.length) setStatus("✔ নম্বর, জন্মতারিখ ও মেয়াদ check digit দিয়ে মিলেছে। নামটা পাসপোর্টের সাথে চোখে মিলিয়ে নিন।", "#15803d");
        else setStatus("⚠ যাচাই হয়নি: " + missing.join(", ") + " — পাসপোর্টের সাথে মিলিয়ে নিন। নামও মিলিয়ে নিন।", "#b45309");
      } else {
        setStatus("স্পষ্ট তথ্য পাওয়া যায়নি—ছবি সোজা ও পরিষ্কার দিন, নয়তো হাতে লিখুন।", "#b45309");
      }
    } catch (err) {
      setStatus("স্ক্যানে সমস্যা হয়েছে।", "#b91c1c");
    } finally {
      fileInput.value = "";
    }
  });
}


/* --- Passengers, Issue & History --- */
function buildPassengerRowHtml(canDelete) {
  const titleOptions = PASSENGER_TITLES.map(function (ttl) {
    return "<option value='" + ttl + "'>" + ttl + "</option>";
  }).join("");

  return (
    "<div class='p-box'><label>Title</label><select class='p-title'>" + titleOptions + "</select></div>" +
    "<div class='p-box p-wide'><label>Full Name</label><input type='text' class='p-name' placeholder='PASSENGER FULL NAME' /><div class='p-ocr-wrap'><label class='p-ocr-label'>Upload Passport (Image/Scan)<input type='file' class='p-passport-file' accept='image/*' style='display:none;' /></label><span class='p-ocr-status'></span></div></div>" +
    "<div class='p-box'><label>Gender</label><select class='p-gender'><option value='Male'>Male</option><option value='Female'>Female</option></select></div>" +
    "<div class='p-box'><label>Date of Birth</label><input type='date' class='p-dob' /></div>" +
    "<div class='p-box'><label>Passenger Type</label><select class='p-type'><option value='Male Adult'>Male Adult</option><option value='Female Adult'>Female Adult</option><option value='Male Child'>Male Child</option><option value='Female Child'>Female Child</option><option value='Child'>Child</option><option value='Infant'>Infant</option></select></div>" +
    "<div class='p-box'><label>Passport Number</label><input type='text' class='p-passport' placeholder='A00000000' /></div>" +
    "<div class='p-box'><label>Passport Expiry</label><input type='date' class='p-expiry' /><small class='p-exp-warn'></small></div>" +
    "<div class='p-box'><label>Nationality (code)</label><input type='text' class='p-nat' placeholder='BGD' maxlength='3' autocomplete='off' /></div>" +
    "<div class='p-box'><label>Ticket No</label><input type='text' class='p-ticketno' placeholder='খালি থাকলে ব্ল্যাঙ্ক থাকবে' autocomplete='off' /></div>" +
    (canDelete ? "<button type='button' class='btn-remove'>X</button>" : "")
  );
}

(function buildInitialPassengerRow() {
  const firstRow = document.querySelector("#passengersList .passenger-row");
  if (!firstRow) return;
  firstRow.innerHTML = buildPassengerRowHtml(false);
  attachPassportOcrToRow(firstRow);
  syncRowFromTitle(firstRow);
})();

document.getElementById("btnAddPassenger").addEventListener("click", function () {
  const wrap = document.getElementById("passengersList"), row = document.createElement("div");
  row.className = "passenger-row";
  row.innerHTML = buildPassengerRowHtml(true);
  row.querySelector(".btn-remove").addEventListener("click", function () { row.remove(); });
  attachPassportOcrToRow(row);
  syncRowFromTitle(row);
  wrap.appendChild(row);
});


/* ---- সেভ করা যাত্রীর ম্যানেজার: খোঁজা, ব্যবহার করা, আলাদা করে মুছে ফেলা ---- */
function fillRowFromCustomer(row, c) {
  const gVal = c.gender || inferGenderFromType(c.type, "Male");
  const tVal = c.title || inferTitleFromGenderAndType(gVal, c.type);
  const set = function (sel, v) { const el = row.querySelector(sel); if (el) el.value = v; };
  set(".p-title", tVal); set(".p-name", c.name); set(".p-gender", gVal); set(".p-type", c.type);
  set(".p-passport", c.passport === "N/A" ? "" : c.passport); set(".p-dob", c.dob || ""); set(".p-expiry", c.expiry || ""); set(".p-nat", c.nat || "");
  updateRowFromDob(row);
}

function getTargetPassengerRow() {
  const rows = document.querySelectorAll("#passengersList .passenger-row");
  let target = Array.from(rows).find(function (r) { return !r.querySelector(".p-name").value.trim(); });
  if (!target) {
    document.getElementById("btnAddPassenger").click();
    const updated = document.querySelectorAll("#passengersList .passenger-row");
    target = updated[updated.length - 1];
  }
  return target;
}

function renderCustomerManager() {
  const wrap = document.getElementById("custList"), search = document.getElementById("custSearch");
  if (!wrap) return;
  const q = ((search && search.value) || "").trim().toLowerCase();
  const all = getSavedCustomers();
  wrap.innerHTML = "";
  let shown = 0;
  all.forEach(function (c, idx) {
    const text = (c.name + " " + c.passport + " " + (c.nat || "")).toLowerCase();
    if (q && text.indexOf(q) === -1) return;
    shown++;
    const g = c.gender || inferGenderFromType(c.type, "Male");
    const ttl = c.title || inferTitleFromGenderAndType(g, c.type);
    const row = document.createElement("div");
    row.className = "cust-item";
    row.innerHTML = "<div class='cust-meta'><strong>" + esc(ttl + ". " + c.name) + "</strong><small>" + esc(c.type) + " | PP: " + esc(c.passport) + (c.dob ? " | DOB: " + esc(c.dob) : "") + (c.expiry ? " | Exp: " + esc(c.expiry) : "") + (c.nat ? " | " + esc(c.nat) : "") + "</small></div>" +
      "<div class='cust-btns'><button type='button' class='btn-cust-use'>ব্যবহার</button><button type='button' class='btn-cust-del'>মুছুন</button></div>";
    row.querySelector(".btn-cust-use").addEventListener("click", function () { const t = getTargetPassengerRow(); if (t) fillRowFromCustomer(t, c); });
    row.querySelector(".btn-cust-del").addEventListener("click", function () {
      if (!confirm("এই যাত্রীকে সেভ করা তালিকা থেকে মুছতে চান?\n" + c.name + " | PP: " + c.passport)) return;
      const list = getSavedCustomers();
      list.splice(idx, 1);
      setSavedCustomers(list);
      refreshCustomerDropdown();
      renderCustomerManager();
    });
    wrap.appendChild(row);
  });
  if (!shown) wrap.innerHTML = "<div class='cust-empty'>" + (all.length ? "কোনো মিল পাওয়া যায়নি।" : "এখনো কোনো যাত্রী সেভ করা নেই।") + "</div>";
}

(function initCustomerManager() {
  refreshCustomerDropdown();
  const sel = document.getElementById("savedCustomerSelect"), btn = document.getElementById("btnCustManage"), panel = document.getElementById("custManager"), search = document.getElementById("custSearch");
  if (sel) sel.addEventListener("change", function () {
    const idx = parseInt(sel.value, 10), list = getSavedCustomers();
    if (!isNaN(idx) && list[idx]) { const t = getTargetPassengerRow(); if (t) fillRowFromCustomer(t, list[idx]); }
    sel.value = "";
  });
  if (btn && panel) btn.addEventListener("click", function () {
    const open = panel.style.display !== "block";
    panel.style.display = open ? "block" : "none";
    btn.textContent = open ? "বন্ধ করুন" : "ম্যানেজ / মুছুন";
    if (open) renderCustomerManager();
  });
  if (search) search.addEventListener("input", renderCustomerManager);
})();
