// When each member joined and who has left. Dates are server days, which start at 5 PM Mountain Time, as in the game.
// Everything is kept and compared as "2026-12-21", so sorting and filtering run straight through a new year.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozMembership = api;
})(typeof self !== "undefined" ? self : this, function () {
  const RECENT = [15, 30, 60, 90];

  // The server day at a moment: "2026-12-22" from 5 PM Mountain Time on Dec 21.
  function serverDay(at) { return new Date(at).toISOString().slice(0, 10); }

  // Whether a join date is within the last n days. False when it isn't known.
  function within(joined, n, now) {
    return !!joined && (Date.parse(serverDay(now) + "T00:00:00Z") - Date.parse(joined + "T00:00:00Z")) / 864e5 <= n;
  }

  // capture: the newest file in data/membership. list: the newest member list, for anyone the file doesn't have.
  function build(capture, list) {
    const now = {};
    const gone = {};
    const before = {};
    ((capture && capture.members) || []).forEach(function (m) { now[m.name] = m; });
    ((capture && capture.past) || []).forEach(function (m) { gone[m.name] = m; });
    ((capture && capture.earlier) || []).forEach(function (m) { before[m.name] = m.left; });
    const listed = new Set(((list && list.members) || []).map(function (m) { return m.name; }));
    const joined = function (name) { const m = now[name] || gone[name]; return (m && m.joined) || null; };
    const left = function (name) { return (gone[name] && gone[name].left) || null; };
    const past = function (name) { return !!gone[name] || (listed.size > 0 && !now[name] && !listed.has(name)); };

    // Whether someone was a member when an event started, or null when the file can't tell. Events start right after
    // the server day does, so joining that same day counts as after it.
    function at(name, day) {
      if (past(name)) {
        // An exit from before the log starts has no date, only the day it had happened by.
        const out = left(name) || (gone[name] && gone[name].leftBy);
        if (out && day > out) return false;
        return joined(name) ? day > joined(name) : null;
      }
      if (!joined(name) || day > joined(name)) return joined(name) ? true : null;
      return before[name] && day <= before[name] ? null : false;
    }
    return { capturedAt: capture ? capture.capturedAt : null, gone: Object.keys(gone), joined: joined, left: left, past: past, at: at };
  }

  return { build: build, within: within, serverDay: serverDay, RECENT: RECENT };
});
