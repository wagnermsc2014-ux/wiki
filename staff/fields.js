// What is known about each member, and the columns that show it. Any table with a row per member can show any of them,
// so a rank or a tier reads and filters the same everywhere. Someone in another alliance has none of it.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozFields = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const RANKS = ["R5", "R4", "R3", "R2", "R1"];
  const TIERS = ["top", "active", "engaged", "coasting", "inactive"];
  const KEYS = ["rank", "power", "castle", "lastLogin", "kills", "donations", "joined", "tier"];
  const TIER_DAYS = 6;
  let facts = {};
  let people = null;
  let days = [];

  // The newest finished Duel days on file, oldest first, and each member's points on their own newest ones, across weeks.
  // Every new capture updates them. weeks: one capture per week, newest first.
  function recentDays(weeks) {
    const used = [];
    const points = {};
    (weeks || []).forEach(function (w) {
      for (let i = w.days.length - 1; i >= 0; i -= 1) {
        if (w.days[i] !== "final") continue;
        if (used.length < TIER_DAYS) used.unshift(new Date(Date.parse(w.week + "T00:00:00Z") + i * 864e5).toISOString().slice(0, 10));
        w.players.forEach(function (p) {
          if (p.alliance !== "KOZ" || p.days[i] == null) return;
          const list = points[p.name] = points[p.name] || [];
          if (list.length < TIER_DAYS) list.push(p.days[i]);
        });
      }
    });
    return { days: used, points: points };
  }
  function tier(points) {
    return root.KozDuel.tierOf({ days: points }, { days: Array(TIER_DAYS).fill("final") }, root.KozDuel.RULE) || null;
  }

  // s: the council's shared data (app.js). weeks: as for recentDays.
  function load(s, weeks) {
    const recent = recentDays(weeks);
    people = s.people;
    days = recent.days;
    facts = {};
    const now = s.members ? root.KozMembers.joined(s.members, s.rankings) : [];
    now.concat(people ? root.KozMembers.former(people, s.older.members, s.older.rankings) : []).forEach(function (m) {
      facts[m.name] = Object.assign({}, m, { joined: people ? people.joined(m.name) : null, left: people ? people.left(m.name) : null, tier: recent.points[m.name] ? tier(recent.points[m.name]) : null });
    });
  }

  // "Dec 15 to 18 and Dec 21 to 22"
  function spans(list) {
    const runs = [];
    list.forEach(function (d) {
      const last = runs[runs.length - 1];
      if (last && Date.parse(d) - Date.parse(last[1]) === 864e5) last[1] = d;
      else runs.push([d, d]);
    });
    return runs.map(function (r) { return r[0] === r[1] ? brief(r[0]) : range(r[0], r[1]); }).join(" " + root.KozI18n.t("mine.and") + " ");
  }
  function brief(date) { return root.KozData.formatStamp(date, root.KozI18n.lang(), true, true); }
  // "Dec 21 to 27", or "Dec 28 to Jan 3". Only English can leave the second month out, since its day comes last.
  function range(from, to) {
    const same = root.KozI18n.lang() === "en" && from.slice(0, 7) === to.slice(0, 7);
    return root.KozI18n.t("grid.range", { from: brief(from), to: same ? String(Number(to.slice(8))) : brief(to) });
  }

  // A row's member is its name in the alliance, or nothing for anyone else.
  function gone(r) { return !!r.member && !!people && people.past(r.member); }
  function nameColumn(label) {
    return { key: "name", label: label || root.KozI18n.t("allies.name"), name: true, asc: true, value: function (r) { return r.name.toLowerCase(); }, cell: function (r) { return r.name + (gone(r) ? "*" : ""); } };
  }

  // on: which of them start out showing.
  function columns(on) {
    const t = root.KozI18n.t;
    const lang = root.KozI18n.lang();
    const M = root.KozMembers;
    const of = function (r) { return (r.member && facts[r.member]) || {}; };
    const get = function (key) { return function (r) { const v = of(r)[key]; return v == null ? null : v; }; };
    const exact = function (r, v) { return v == null ? null : v.toLocaleString("en-US"); };
    const short = function (r, v) { return v == null ? "–" : M.short(v); };
    const date = function (r, v) { return v ? root.KozData.formatStamp(v, lang) : "–"; };
    const choice = function (key, label, test) { return { key: key, label: label, test: test }; };
    const age = function (r) { const j = of(r).joined; return j ? (Date.now() - Date.parse(j + "T00:00:00Z")) / 864e5 : null; };
    const aged = function (key, from, to) { return choice(key, t("members.joined" + key), function (r) { const v = age(r); return v != null && v > from && v <= to; }); };
    const all = {
      rank: { label: t("col.rank"), group: true, cell: function (r, v) { return v ? root.KozUI.badge(v) : "–"; }, filter: RANKS.map(function (x) { return choice(x, x, function (r) { return of(r).rank === x; }); }) },
      power: { label: t("stat.power"), num: true, cell: short, title: exact },
      castle: { label: t("stat.castle"), num: true },
      lastLogin: { label: t("members.lastLogin"), asc: true, value: function (r) { return root.KozData.hoursSince(of(r).lastLogin); },
        cell: function (r) { return root.KozUI.make("span", { class: M.daysOff(of(r)) >= 1 ? "away" : null }, [of(r).lastLogin || "–"]); },
        filter: ["0", "1", "2", "3"].map(function (k) { return choice(k, t("members.login" + k), function (r) { const d = M.daysOff(of(r)); return d != null && Math.min(d, 3) === Number(k); }); }) },
      kills: { label: t("stat.kills"), num: true, cell: short, title: exact },
      donations: { label: t("members.weekly"), num: true, cell: function (r, v) { return v == null ? "–" : exact(r, v); },
        filter: [choice("0", t("members.noneGiven"), function (r) { return of(r).donations === 0; }), choice("1", t("members.donated"), function (r) { return of(r).donations > 0; })] },
      joined: { label: t("members.joined"), cell: date, filter: [aged("15", -9, 15), aged("30", 15, 30), aged("60", 30, 60), aged("90", 60, Infinity)] },
      tier: { label: t("duel.tier"), group: true, value: function (r) { const i = TIERS.indexOf(of(r).tier); return i < 0 ? null : -i; },
        cell: function (r, v) { return v == null ? "–" : root.KozUI.badge("tier-" + of(r).tier, t("tier." + of(r).tier)); },
        note: days.length ? t("members.tierNote", { n: days.length, days: spans(days) }) : null,
        filter: TIERS.map(function (k) { return choice(k, t("tier." + k), function (r) { return of(r).tier === k; }); }) }
    };
    return KEYS.map(function (key) { return Object.assign({ key: key, member: true, on: on.includes(key), value: get(key) }, all[key]); });
  }

  // When past members left. It shows with them, on a table where that is the point.
  function leftColumn() {
    const t = root.KozI18n.t;
    return { key: "left", label: t("members.left"), on: function (st) { return st.past; }, value: function (r) { return r.member && facts[r.member] ? facts[r.member].left : null; }, cell: function (r, v) { return v ? root.KozData.formatStamp(v, root.KozI18n.lang()) : "–"; } };
  }

  return { load: load, leftColumn: leftColumn, columns: columns, nameColumn: nameColumn, gone: gone, range: range, brief: brief, recentDays: recentDays };
});
