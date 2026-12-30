// Vanguard Marshal. One capture per event, from the in-game Alliance Rewards mail, which lists everyone who was ranked.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozVanguard = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const DAYS = 14; // What the page opens with: two weeks, counted back from the newest event.
  let period = ""; // Which events the summary has: the last two weeks, or all of them.

  // One capture per event, the newest reading of it, with the latest event first.
  function events(captures) {
    const seen = {};
    (captures || []).forEach(function (c) { if (!seen[c.run] || c.capturedAt > seen[c.run].capturedAt) seen[c.run] = c; });
    return Object.keys(seen).sort().reverse().map(function (k) { return seen[k]; });
  }

  function recent(list) {
    if (!list.length) return [];
    const at = function (e) { return Date.parse(e.run + "T00:00:00Z"); };
    return list.filter(function (e) { return at(list[0]) - at(e) < DAYS * 864e5; });
  }

  function total(e) { return e.members.reduce(function (s, m) { return s + m.damage; }, 0); }

  // Everyone on the member list, plus people in any event who have since left (no rank). count is every event a
  // member was ever in, so it never depends on which events the table shows.
  function roster(list, capture) {
    const rows = {};
    const row = function (name, rank) { return rows[name] = rows[name] || { name: name, rank: rank, damage: {}, count: 0 }; };
    ((capture && capture.members) || []).forEach(function (m) { row(m.name, m.rank); });
    list.forEach(function (e) { e.members.forEach(function (m) { const r = row(m.name, null); r.damage[e.run] = m.damage; r.count += 1; }); });
    return Object.keys(rows).map(function (k) { return rows[k]; });
  }

  // What a member did in an event: the damage, 0 when they were a member and had no score, or null when they weren't one.
  // Someone with an unknown join date counts as a member from the first event they were in.
  function score(m, e, list, people) {
    if (m.damage[e.run] != null) return m.damage[e.run];
    if (!people) return null;
    const was = people.at(m.name, root.KozMembership.serverDay(e.startedAt));
    const scored = function (test) { return list.some(function (x) { return m.damage[x.run] != null && test(x.run); }); };
    // Someone who left on an unknown date only counts up to the last event they were in.
    const until = !people.past(m.name) || people.left(m.name) || scored(function (run) { return run > e.run; });
    return was || (was === null && until && scored(function (run) { return run < e.run; })) ? 0 : null;
  }

  // Whether an empty cell means "not in the alliance then". When the file can't tell, the cell stays a dash.
  function away(m, e, people) { return !!people && people.at(m.name, root.KozMembership.serverDay(e.startedAt)) === false; }

  // As the game writes it: 2.76G is 2,760,000,000.
  function short(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(2) + "G";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    return (n / 1e3).toFixed(2) + "K";
  }

  // members: the newest member list. membership: who has left (KozMembership.build).
  function view(captures, members, membership) {
    const t = root.KozI18n.t;
    const lang = root.KozI18n.lang();
    const make = root.KozUI.make;
    const G = root.KozGrid;
    const F = root.KozFields;
    const list = events(captures);
    if (!list.length) return G.page("vanguard", [root.KozUI.missing(t("vanguard.missing"))]);
    const late = recent(list);
    const read = list.map(function (e) { return e.capturedAt; }).sort().pop();
    const damage = function (r, v) { return short(v); };
    const box = make("div");
    let table = null;

    function summary() {
      const totals = t("vanguard.totals");
      const mvp = t("vanguard.mvp");
      if (table) G.retire(table);
      table = G.table({
        key: "vanguard-summary", sort: ["run", -1], pager: false, widest: 140, rows: (period ? list : late).map(function (e) { return { name: e.run, e: e, mvp: e.members[0] }; }),
        cols: [
          { key: "run", label: t("vanguard.event"), name: true, band: totals, value: function (r) { return r.e.run; }, cell: function (r, v) { return root.KozData.formatDay(v, lang); },
            title: function (r) { return t("vanguard.started", { when: root.KozData.formatStamp(r.e.startedAt, lang) }); } },
          { key: "level", label: t("vanguard.level"), num: true, band: totals, value: function (r) { return r.e.difficulty; } },
          { key: "members", label: t("members.title"), num: true, band: totals, value: function (r) { return r.e.members.length; } },
          { key: "total", label: t("vanguard.damage"), num: true, band: totals, value: function (r) { return total(r.e); }, cell: damage,
            info: { label: t("vanguard.damage"), body: [make("p", {}, [t("vanguard.rounded")])] } },
          // The game's MVP is whoever did the most damage, so it is always first place.
          { key: "mvp", label: t("allies.name"), asc: true, band: mvp, divide: true, value: function (r) { return r.mvp.name.toLowerCase(); }, cell: function (r) { return r.mvp.name; } },
          { key: "mvpDamage", label: t("vanguard.damage"), num: true, band: mvp, value: function (r) { return r.mvp.damage; }, cell: damage },
          { key: "mvpAttacks", label: t("vanguard.attacks"), num: true, band: mvp, value: function (r) { return r.e.mvpAttacks; } }
        ]
      });
      box.replaceChildren(table);
    }
    summary();
    const page = G.page("vanguard", [
      G.line(read, [G.title(t("vanguard.summary"), t("vanguard.filed", { n: list.length })),
        // Older events are one choice away, and the choice only shows once there are some.
        list.length > late.length ? root.KozUI.dropdown({ id: "vanguard-period", label: t("nav.events"), value: period, options: [{ key: "", label: t("vanguard.recent") }, { key: "all", label: t("members.all") }],
          pick: function (key) { period = key; G.close(); summary(); } }) : null]),
      box
    ]);
    if (!members || !Array.isArray(members.members)) {
      page.append(root.KozUI.missing(t("members.missing")));
      return page;
    }

    const count = function (key, label, from, to) { return { key: key, label: label, test: function (r) { return r.count >= from && r.count <= to; } }; };
    page.append(G.line(null, [G.title(t("vanguard.records"), t("vanguard.byMember"))]), G.table({
      key: "vanguard-records", find: true, gone: membership ? F.gone : null, sort: [late[0].run, -1], empty: t("grid.noData"), notes: [t("members.notIn")],
      rows: roster(list, members).map(function (m) { return Object.assign({ member: m.name }, m); }),
      cols: [F.nameColumn()].concat(F.columns([]), {
        key: "count", label: t("vanguard.count"), num: true, value: function (r) { return r.count; },
        filter: [count("0", t("vanguard.never"), 0, 0), count("1", t("vanguard.from", { a: 1, b: 3 }), 1, 3), count("4", t("vanguard.from", { a: 4, b: 6 }), 4, 6), count("7", t("vanguard.more", { n: 7 }), 7, Infinity)]
      }, list.map(function (e) {
        return { key: e.run, label: root.KozData.formatStamp(e.run, lang, true), mark: t("vanguard.lvl", { n: e.difficulty }), num: true, on: late.includes(e), value: function (r) { return score(r, e, list, membership); },
          cell: function (r, v) { return v == null ? (away(r, e, membership) ? "*" : "–") : v === 0 ? make("span", { class: "none" }, ["0"]) : short(v); } };
      }))
    }));
    return page;
  }

  return { view: view, events: events, recent: recent, roster: roster, score: score, total: total, short: short };
});
