/* js/core.js — সেটিং, সহায়ক ফাংশন, টাইম জোন ও তারিখ-সময়ের হিসাব, ভ্যালিডেশন */
const API_KEY = "bded5930e45582d5fb57ae642515cc90";
const KEYS = {
  agencies: "eticket_saved_agencies_final",
  activeAgency: "eticket_active_agency_v1",
  segments: "eticket_saved_segments_v1",
  customers: "eticket_saved_customers_v1",
  tickets: "eticket_saved_tickets_v1",
  serials: "eticket_booking_serials_v1",
  lastBackup: "eticket_last_backup_v1"
};
let selectedLegs = [];
let flightsCache = [];

/* --- ছোট সহায়ক ফাংশন --- */
function esc(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function todayISO() { return new Date().toISOString().slice(0, 10); }
function addDaysISO(iso, n) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)).toISOString().slice(0, 10);
}
function isoToDate(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
}
function dateToISO(d) { return d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : ""; }
function isApiKeySet() { return /^[A-Za-z0-9]{16,}$/.test(String(API_KEY || "").trim()); }
function fmtIssued(d) {
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const p = function (n) { return String(n).padStart(2, "0"); };
  return d.getDate() + " " + M[d.getMonth()] + " " + d.getFullYear() + ", " + p(d.getHours()) + ":" + p(d.getMinutes());
}
function fmtTerminal(v) {
  const t = String(v || "").trim();
  if (!t) return "";
  return /^terminal/i.test(t) ? t : "Terminal: " + t;
}

const PASSENGER_TITLES = ["Mr", "Ms", "Mrs", "Mstr", "Miss"];

const AIRPORT_LIST = (typeof AIRPORTS_DB !== "undefined" && Array.isArray(AIRPORTS_DB)) ? AIRPORTS_DB : [];
const AIRLINE_LIST = (typeof AIRLINES_DB !== "undefined" && Array.isArray(AIRLINES_DB)) ? AIRLINES_DB : [];
const TZ_MAP = (typeof AIRPORT_TIMEZONES !== "undefined" && AIRPORT_TIMEZONES) ? AIRPORT_TIMEZONES : {};
const AIRPORT_NAMES = {};
AIRPORT_LIST.forEach(function (ap) {
  if (ap && ap.code && ap.tz && !TZ_MAP[String(ap.code).toUpperCase()]) TZ_MAP[String(ap.code).toUpperCase()] = ap.tz;
});
AIRPORT_LIST.forEach(function (ap) {
  if (ap && ap.code && ap.name) AIRPORT_NAMES[String(ap.code).toUpperCase()] = String(ap.name);
});

const COMMON_DURATIONS = ["0h 50m", "1h 15m", "1h 45m", "2h 15m", "2h 30m", "3h 00m", "3h 30m", "4h 15m", "5h 00m", "6h 30m", "7h 45m", "8h 50m", "9h 15m", "11h 30m", "12h 45m", "14h 20m", "16h 00m"];
const COMMON_AIRCRAFTS = ["Boeing 777-300ER", "Boeing 787-8", "Boeing 787-9", "Boeing 737-800", "Airbus A320", "Airbus A321neo", "Airbus A330-300", "Airbus A350-900", "Airbus A380-800", "Dash 8-400", "ATR 72-600"];
const AIRCRAFT_LIST = (typeof AIRCRAFT_DB !== "undefined" && Array.isArray(AIRCRAFT_DB) && AIRCRAFT_DB.length) ? AIRCRAFT_DB : COMMON_AIRCRAFTS;

function readArr(key) {
  try {
    const p = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(p) ? p : [];
  } catch (e) {
    return [];
  }
}

function writeVal(key, val) {
  try {
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {}
}

function getAirportTimeZone(code) {
  const c = String(code || "").trim().toUpperCase();
  if (TZ_MAP[c]) return TZ_MAP[c];
  const found = AIRPORT_LIST.find(function (x) { return x && String(x.code || "").toUpperCase() === c; });
  return (found && found.tz) || "";   // জানা না থাকলে খালি — ভুল জোন ধরে নেওয়া হবে না
}

function normalize24Time(val, fallback) {
  const m = String(val || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback || "";
  return String(Math.min(23, Math.max(0, parseInt(m[1], 10)))).padStart(2, "0") + ":" + String(Math.min(59, Math.max(0, parseInt(m[2], 10)))).padStart(2, "0");
}

function zonedLocalToUtcMs(dateStr, timeStr, timeZone) {
  const normTime = normalize24Time(timeStr, "");
  if (!dateStr || !normTime) return NaN;
  const d = dateStr.split("-").map(Number), t = normTime.split(":").map(Number);
  if (d.length !== 3 || t.length !== 2 || d.concat(t).some(isNaN)) return NaN;
  if (!timeZone) return NaN;
  let utcGuess = Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1], 0);
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
    for (let i = 0; i < 3; i++) {
      const map = {};
      fmt.formatToParts(new Date(utcGuess)).forEach(function (p) { if (p.type !== "literal") map[p.type] = p.value; });
      const zHour = parseInt(map.hour === "24" ? "0" : map.hour, 10);
      const zonedAsUtc = Date.UTC(parseInt(map.year, 10), parseInt(map.month, 10) - 1, parseInt(map.day, 10), zHour, parseInt(map.minute, 10), parseInt(map.second, 10));
      utcGuess += (Date.UTC(d[0], d[1] - 1, d[2], t[0], t[1], 0) - zonedAsUtc);
    }
  } catch (e) { return NaN; }
  return utcGuess;
}

function formatMinutesDuration(diffMins) {
  if (isNaN(diffMins) || diffMins <= 0) return "";
  return Math.floor(diffMins / 60) + "h " + String(diffMins % 60).padStart(2, "0") + "m";
}

function formatTicketDisplayDate(dateStr) {
  const m = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(dateStr || "");
  const year = parseInt(m[1], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const dt = new Date(Date.UTC(year, monthIdx, day));
  if (isNaN(dt.getTime())) return String(dateStr || "");

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayName = days[dt.getUTCDay()];
  const dayNum = String(day).padStart(2, "0");
  const monthName = months[dt.getUTCMonth()];
  return dayName + ", " + dayNum + " " + monthName + " " + year;
}

function inferArrivalDate(depDate, depTime, depCode, arrTime, arrCode) {
  const dt = normalize24Time(depTime, ""), at = normalize24Time(arrTime, "");
  if (!depDate || !dt || !at) return "";
  const startUtc = zonedLocalToUtcMs(depDate, dt, getAirportTimeZone(depCode));
  if (isNaN(startUtc)) return "";
  for (let i = 0; i <= 3; i++) {
    const d = addDaysISO(depDate, i);
    const endUtc = zonedLocalToUtcMs(d, at, getAirportTimeZone(arrCode));
    if (!isNaN(endUtc) && endUtc > startUtc) return d;
  }
  return "";
}

function legMinutes(depDate, depTime, arrDate, arrTime, depCode, arrCode) {
  const dt = normalize24Time(depTime, ""), at = normalize24Time(arrTime, "");
  if (!depDate || !dt || !at) return NaN;
  const aDate = arrDate || inferArrivalDate(depDate, dt, depCode, at, arrCode);
  if (!aDate) return NaN;
  const startUtc = zonedLocalToUtcMs(depDate, dt, getAirportTimeZone(depCode));
  const endUtc = zonedLocalToUtcMs(aDate, at, getAirportTimeZone(arrCode));
  if (isNaN(startUtc) || isNaN(endUtc)) return NaN;
  return Math.round((endUtc - startUtc) / 60000);
}

function calculateDuration(depDate, depTime, arrDate, arrTime, depCode, arrCode) {
  return formatMinutesDuration(legMinutes(depDate, depTime, arrDate, arrTime, depCode, arrCode));
}

function layoverMinutes(prevLeg, nextLeg) {
  if (!prevLeg || !nextLeg) return NaN;
  const prevAt = normalize24Time(prevLeg.arrTime, ""), nextDt = normalize24Time(nextLeg.depTime, "");
  const prevDate = prevLeg.arrDate || prevLeg.depDate, nextDate = nextLeg.depDate || prevDate;
  if (!prevAt || !nextDt || !prevDate || !nextDate) return NaN;
  const tz = getAirportTimeZone(prevLeg.arrCode || nextLeg.depCode);
  const startUtc = zonedLocalToUtcMs(prevDate, prevAt, tz);
  const endUtc = zonedLocalToUtcMs(nextDate, nextDt, tz);
  if (isNaN(startUtc) || isNaN(endUtc)) return NaN;
  return Math.round((endUtc - startUtc) / 60000);
}

function calculateLayover(prevLeg, nextLeg) {
  return formatMinutesDuration(layoverMinutes(prevLeg, nextLeg));
}

/* ফ্লাইট সেগমেন্টের ভুল (errors) ও সতর্কতা (warnings) বের করে */
function validateLegs(legs, travelDateVal, returnDateVal) {
  const errors = [], warnings = [];
  if (travelDateVal && returnDateVal && returnDateVal < travelDateVal) errors.push("Return Date, Departure Date এর আগে হতে পারে না।");
  const groups = { out: [], ret: [] };
  legs.forEach(function (l) { groups[l.direction === "ret" ? "ret" : "out"].push(l); });
  ["out", "ret"].forEach(function (dir) {
    const arr = groups[dir], label = dir === "out" ? "যাওয়া" : "ফিরতি";
    arr.forEach(function (l, i) {
      const tag = label + " #" + (i + 1) + " (" + l.depCode + "→" + l.arrCode + "): ";
      if (!getAirportTimeZone(l.depCode) || !getAirportTimeZone(l.arrCode)) {
        warnings.push(tag + "এই এয়ারপোর্টের টাইম জোন ডেটা নেই, তাই ফ্লাইট টাইম অটো হিসাব হয়নি।");
      } else {
        const mins = legMinutes(l.depDate, l.depTime, l.arrDate, l.arrTime, l.depCode, l.arrCode);
        if (isNaN(mins)) warnings.push(tag + "সময় বা তারিখ অসম্পূর্ণ।");
        else if (mins <= 0) errors.push(tag + "Arrival, Departure এর পরে নয়। তারিখ ও সময় (দুই এয়ারপোর্টের লোকাল টাইম) আবার দেখুন।");
        else if (mins > 22 * 60) warnings.push(tag + "ফ্লাইট টাইম ২২ ঘণ্টার বেশি। তারিখ ঠিক আছে কিনা দেখুন।");
      }
      const next = arr[i + 1];
      if (next) {
        if (next.depCode && l.arrCode && next.depCode !== l.arrCode) warnings.push(tag + "পরের ফ্লাইট অন্য এয়ারপোর্ট (" + next.depCode + ") থেকে ছাড়ছে।");
        const lay = layoverMinutes(l, next);
        if (!isNaN(lay)) {
          if (lay < 0) errors.push(tag + "পরের কানেক্টিং ফ্লাইট এই ফ্লাইট নামার আগেই ছাড়ছে।");
          else if (lay < 45) warnings.push(tag + "কানেকশন সময় মাত্র " + lay + " মিনিট।");
          else if (lay > 24 * 60) warnings.push(tag + "লে-ওভার ২৪ ঘণ্টার বেশি।");
        }
      }
    });
  });
  if (groups.out.length && groups.ret.length) {
    const lastOut = groups.out[groups.out.length - 1], firstRet = groups.ret[0];
    const outEnd = lastOut.arrDate || lastOut.depDate, retStart = firstRet.depDate;
    if (outEnd && retStart && retStart < outEnd) errors.push("ফিরতি ফ্লাইট, যাওয়ার ফ্লাইট পৌঁছানোর আগের তারিখে দেওয়া হয়েছে।");
  }
  return { errors: errors, warnings: warnings };
}

