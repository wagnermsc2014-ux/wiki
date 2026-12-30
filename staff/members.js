// The member table. Rank, castle and last login come from the Member List capture. Power, kills and
// donations come from the Rankings capture, which has exact numbers for everyone. Nothing is edited here.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozMembers = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  // One row per member on the Member List. Its own power is the fallback for anyone not yet in the rankings.
  function joined(capture, rankings) {
    const rows = {};
    ((rankings && rankings.members) || []).forEach(function (r) { rows[r.name] = r; });
    return capture.members.map(function (m) {
      const r = rows[m.name] || {};
      return { name: m.name, rank: m.rank, castle: m.castle, lastLogin: m.lastLogin, power: r.power == null ? m.power : r.power, kills: r.kills == null ? null : r.kills, donations: r.donations == null ? null : r.donations };
    });
  }

  // People who have left, with what was last captured about them. Last login and donations only mean something
  // while someone is a member, so they stay empty. captures and rankings: every file, newest first.
  function former(people, captures, rankings) {
    const last = function (files, name) {
      for (const c of files || []) { const m = c.members.find(function (x) { return x.name === name; }); if (m) return m; }
      return {};
    };
    return people.gone.map(function (name) {
      const m = last(captures, name);
      const r = last(rankings, name);
      const or = function (v, w) { return v == null ? (w == null ? null : w) : v; };
      return { name: name, rank: or(m.rank), castle: or(m.castle), lastLogin: null, power: or(r.power, m.power), kills: or(r.kills), donations: null };
    });
  }

  // Whole days offline when captured: 0 is under a day. null when the login wasn't captured.
  function daysOff(m) {
    const h = root.KozData.hoursSince(m.lastLogin);
    return h == null ? null : Math.floor(h / 24);
  }

  // The lists the dashboard links to, as #/members/<key>.
  const LOW = {
    "offline-1": function (m) { return daysOff(m) === 1; },
    "offline-2": function (m) { return daysOff(m) === 2; },
    "offline-3": function (m) { return daysOff(m) >= 3; },
    "no-donations": function (m) { return m.donations === 0; }
  };

  function short(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(n);
  }

  // The lists the dashboard links to, as the filters they turn on.
  const LISTS = { "offline-1": { lastLogin: ["1"] }, "offline-2": { lastLogin: ["2"] }, "offline-3": { lastLogin: ["3"] }, "no-donations": { donations: ["0"] } };

  // low: one of those lists. people: who has left (KozMembership.build). What the columns show comes from fields.js.
  function view(capture, rankings, low, people) {
    const t = root.KozI18n.t;
    const G = root.KozGrid;
    const F = root.KozFields;
    if (!capture || !Array.isArray(capture.members)) return G.page("members", [root.KozUI.missing(t("members.missing"))]);
    const list = joined(capture, rankings);
    const power = list.reduce(function (s, m) { return s + (m.power || 0); }, 0);
    const names = list.map(function (m) { return m.name; }).concat(people ? people.gone : []);
    const cols = [F.nameColumn()].concat(F.columns(["rank", "power", "castle", "lastLogin", "kills", "donations", "joined", "tier"]));
    cols.splice(cols.length - 1, 0, F.leftColumn());
    return G.page("members", [
      G.line(capture.capturedAt, [G.title(t("members.count", { n: list.length }), t("members.totalPower", { n: short(power) }))]),
      G.table({
        key: "members", rows: Array.from(new Set(names)).map(function (n) { return { name: n, member: n }; }), cols: cols, sort: ["power", -1], find: true, gone: people ? F.gone : null,
        preset: LISTS[low] || null, home: "#/members", empty: t("grid.noData"), notes: [function (st) { return st.past ? t("members.pastNote") : null; }]
      })
    ]);
  }

  return { view: view, joined: joined, former: former, daysOff: daysOff, short: short, LOW: LOW };
});
