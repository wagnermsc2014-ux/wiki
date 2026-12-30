// Shared data files. Every data set keeps one file per capture, and every capture says when it was taken.
// staff/data/<set>/index.json lists the captures; the newest one is what the council shows.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozData = api;
})(typeof self !== "undefined" ? self : this, function () {
  const LOCALE = { en: "en-US", es: "es", pt: "pt-BR" };

  // "2026-12-13" when only the day is known, or a full time with its offset ("2026-12-15T22:01:00-07:00").
  function parseStamp(value) {
    const text = String(value || "");
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (day) {
      const at = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
      return at.getMonth() === Number(day[2]) - 1 ? { at: at, dayOnly: true } : null;
    }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
    const at = new Date(text);
    return Number.isNaN(at.getTime()) ? null : { at: at, dayOnly: false };
  }

  // brief: the reader already knows the year and time zone (their own), as in a column of dates.
  function formatStamp(value, lang, brief, dateOnly) {
    const stamp = parseStamp(value);
    if (!stamp) return "";
    const opts = { month: "short", day: "numeric" };
    if (!brief) opts.year = "numeric";
    if (!stamp.dayOnly && !dateOnly) Object.assign(opts, { hour: "numeric", minute: "2-digit" }, brief ? {} : { timeZoneName: "short" });
    return new Intl.DateTimeFormat(LOCALE[lang] || LOCALE.en, opts).format(stamp.at);
  }

  // "Wed, Dec 16", for planned days.
  function formatDay(value, lang) {
    const stamp = parseStamp(value);
    return stamp ? new Intl.DateTimeFormat(LOCALE[lang] || LOCALE.en, { weekday: "short", month: "short", day: "numeric" }).format(stamp.at) : "";
  }

  // The date in Mountain Time, as "2026-12-16". Leaders plan in it, and the game resets at 5 PM there.
  function mountainDay(at) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  }

  function newestFirst(captures) {
    return (captures || []).filter(function (c) { return c && c.file && parseStamp(c.capturedAt); })
      .sort(function (a, b) { return parseStamp(b.capturedAt).at - parseStamp(a.capturedAt).at; });
  }

  async function latest(set, fetchJson) {
    const index = await fetchJson("data/" + set + "/index.json");
    const first = newestFirst(index && index.captures)[0];
    return first ? fetchJson("data/" + set + "/" + first.file) : null;
  }

  // Every capture of a set, newest first, for records the game may stop showing.
  async function all(set, fetchJson) {
    const index = await fetchJson("data/" + set + "/index.json");
    const files = await Promise.all(newestFirst(index && index.captures).map(function (c) { return fetchJson("data/" + set + "/" + c.file); }));
    return files.filter(Boolean);
  }

  // The game shows "Online", "11m ago", "5h ago" or "2d ago". Hours make those sortable.
  function hoursSince(text) {
    if (!text) return null;
    if (/^online$/i.test(text)) return 0;
    const m = /^(\d+)\s*([mhd]) ago$/i.exec(text);
    return m ? Number(m[1]) * { m: 1 / 60, h: 1, d: 24 }[m[2].toLowerCase()] : null;
  }

  return { parseStamp: parseStamp, formatStamp: formatStamp, formatDay: formatDay, mountainDay: mountainDay, newestFirst: newestFirst, latest: latest, all: all, hoursSince: hoursSince };
});
