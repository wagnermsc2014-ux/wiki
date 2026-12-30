// The captain rotation officers keep in a Google Sheet, read when the council opens and each time someone
// opens or comes back to the Captain's Log, so a change there needs no
// release. The sheet has one row per day with the dates filled in; officers only change the Captain column. When it
// can't be read, the page falls back to the last copy this browser read or the one saved with the release, whichever
// is newer. The setup is in docs/COUNCIL.md.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozRotation = api;
})(typeof self !== "undefined" ? self : this, function () {
  const SHEET = "https://docs.google.com/spreadsheets/d/1s90MRgQkGWEwh0Q3sszBd3pmIk7Vhy8vfnFbyjQBo9w/";
  // By the tab's own number, so renaming it breaks nothing.
  const TAB = "gid=0";
  const LINK = SHEET + "edit#" + TAB;
  const CSV = SHEET + "gviz/tq?tqx=out:csv&headers=1&" + TAB;
  const WAIT = 5000;
  const LONGEST = 40;
  const KEPT = "koz-council-rotation";

  // CSV text to rows of cells. A quoted cell may hold commas, line breaks and doubled quotes.
  function cells(text) {
    const rows = [[""]];
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      const row = rows[rows.length - 1];
      if (quoted) {
        if (c !== '"') row[row.length - 1] += c;
        else if (text[i + 1] === '"') { row[row.length - 1] += c; i += 1; }
        else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ",") row.push("");
      else if (c === "\n") rows.push([""]);
      else if (c !== "\r") row[row.length - 1] += c;
    }
    return rows;
  }

  function isDay(text) {
    const at = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(text + "T00:00:00Z") : null;
    return !!at && !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text;
  }

  function fold(name) { return name.trim().replace(/\s+/g, " ").toLowerCase(); }

  // The sheet as a schedule, or null when it isn't the rotation: Google answers with some other page or tab rather
  // than an error. Any name is kept, since a new or renamed member may not be on the member list yet; one that is on
  // it gets the list's spelling. A row counts as skipped only when it has a name and its day can't be used.
  function parse(text, readAt, names) {
    const rows = cells(String(text || ""));
    const head = rows[0].map(fold);
    const d = head.indexOf("date");
    const c = head.indexOf("captain");
    if (d < 0 || c < 0) return null;
    const known = {};
    (names || []).forEach(function (n) { known[fold(n)] = n; });
    const by = {};
    let days = 0;
    let skipped = 0;
    rows.slice(1).forEach(function (r) {
      const date = (r[d] || "").trim();
      const name = (r[c] || "").trim().replace(/\s+/g, " ").slice(0, LONGEST);
      if (isDay(date)) days += 1;
      if (!name) return;
      if (!isDay(date) || by[date]) { skipped += 1; return; }
      by[date] = known[fold(name)] || name;
    });
    if (!days) return null;
    return { live: true, capturedAt: readAt, skipped: skipped, turns: Object.keys(by).sort().map(function (date) { return { date: date, name: by[date] }; }) };
  }

  // The sheet's text, or null. It never holds the page up for long, and never fails it.
  async function read() {
    const stop = new AbortController();
    const timer = setTimeout(function () { stop.abort(); }, WAIT);
    try {
      const res = await fetch(CSV, { cache: "no-store", credentials: "omit", signal: stop.signal });
      return res.ok ? await res.text() : null;
    } catch (err) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // The last copy of the sheet this browser read, for when a later read fails. It is only kept once it has parsed.
  function keep(text, readAt) {
    try { localStorage.setItem(KEPT, JSON.stringify({ text: text, readAt: readAt })); } catch (err) { /* not kept */ }
  }
  function kept(names) {
    try {
      const copy = JSON.parse(localStorage.getItem(KEPT));
      const plan = copy && Number.isFinite(Date.parse(copy.readAt)) ? parse(copy.text, copy.readAt, names) : null;
      return plan ? Object.assign(plan, { live: false }) : null;
    } catch (err) {
      return null;
    }
  }

  // The newer of two saved schedules, either of which may be missing.
  function newer(a, b) {
    if (!a || !b) return a || b || null;
    return Date.parse(a.capturedAt) >= Date.parse(b.capturedAt) ? a : b;
  }

  // How many letters have to change to turn one name into the other.
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, function (_, i) { return i; });
    for (let i = 1; i <= a.length; i += 1) {
      const next = [i];
      for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      row = next;
    }
    return row[b.length];
  }

  // The one member a name is probably a typo of: one letter off, or two in a longer name. Null when none or several fit.
  function closest(name, names) {
    const a = fold(name);
    const most = a.length < 4 ? 0 : a.length < 7 ? 1 : 2;
    const near = names.map(function (n) { return { name: n, off: distance(a, fold(n)) }; }).filter(function (x) { return x.off > 0 && x.off <= most; }).sort(function (x, y) { return x.off - y.off; });
    return near.length && (near.length === 1 || near[0].off < near[1].off) ? near[0].name : null;
  }

  return { LINK: LINK, parse: parse, read: read, keep: keep, kept: kept, newer: newer, closest: closest };
});
