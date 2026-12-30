// World Boss. One page per boss, since heroes and factions get
// different bonuses against each. One capture per event. The game ranks only the top 100 players, from one kingdom or two.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozWorldBoss = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const HOME = 127;
  const OURS = "KOZ";
  const RECENT = 6; // Event columns that start on.

  const t = function (k, v) { return root.KozI18n.t(k, v); };
  const make = function (a, b, c) { return root.KozUI.make(a, b, c); };
  const short = function (n) { return root.KozVanguard.short(n); };
  const exact = function (r, v) { return v == null ? null : v.toLocaleString("en-US"); };

  function sums(e) {
    const home = e.kingdoms.find(function (k) { return k.kingdom === HOME; });
    const away = e.kingdoms.find(function (k) { return k.kingdom !== HOME; }) || null;
    return { home: home, away: away, win: away ? home.totalDamage > away.totalDamage : null, listed: e.players.filter(function (p) { return p.alliance === OURS; }).length };
  }
  // One player across events. The game's font mixes up some letters, so capitals don't make someone new.
  function who(p) { return p.kingdom + " " + p.name.toLowerCase(); }
  // A boss's address: #/world-boss/tusk-butcher
  function slug(boss) { return boss.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }
  // On a phone the damage comes before the alliance, as on the Duel page.
  function phone() { return root.matchMedia("(max-width: 600px)").matches; }

  function summary(boss, list) {
    const side = function (mine) {
      return function (r, v) { return v == null ? "–" : make("span", { class: r.s.away && r.s.win === mine ? "ahead" : null }, [(v / 1e9).toFixed(1) + "G"]); };
    };
    return root.KozGrid.table({
      key: "boss-events-" + boss, sort: ["run", -1], pager: false, widest: 140, empty: t("boss.noRival"),
      rows: list.map(function (e) { return { name: e.run, e: e, s: sums(e) }; }),
      cols: [
        { key: "run", label: t("vanguard.event"), name: true, value: function (r) { return r.e.run; },
          cell: function (r, v) { return root.KozData.formatDay(v, root.KozI18n.lang()); } },
        { key: "opponent", label: t("mine.opponent"), num: true, value: function (r) { return r.s.away ? r.s.away.kingdom : null; }, cell: function (r, v) { return v == null ? "–" : t("boss.kingdom", { n: v }); } },
        { key: "win", label: t("mine.result"), value: function (r) { return r.s.win == null ? null : r.s.win ? 1 : 0; }, cell: function (r, v) { return v == null ? "–" : root.KozUI.result(v === 1); } },
        { key: "home", label: t("boss.home", { n: HOME }), num: true, value: function (r) { return r.s.home.totalDamage; }, cell: side(true),
          info: { label: t("boss.home", { n: HOME }), body: [make("p", {}, [t("boss.totals")])] } },
        { key: "away", label: t("boss.away"), num: true, value: function (r) { return r.s.away ? r.s.away.totalDamage : null; }, cell: side(false) },
        { key: "listed", label: t("boss.listed"), num: true, value: function (r) { return r.s.listed; } }
      ]
    });
  }

  // One row per player over a boss's events, the newest first, so the name and alliance are the newest too.
  function players(list) {
    const rows = {};
    list.forEach(function (e) {
      e.players.forEach(function (p) {
        const r = rows[who(p)] = rows[who(p)] || { name: p.name, kingdom: p.kingdom, alliance: p.alliance, member: p.alliance === OURS ? p.name : null, at: {} };
        r.at[e.run] = p;
      });
    });
    return Object.keys(rows).map(function (k) { return rows[k]; });
  }

  // Everyone ranked in any of the boss's events, with their damage and rank in each. It opens on KOZ.
  function rankings(boss, list) {
    const F = root.KozFields;
    const all = players(list);
    const each = function (key) { return Array.from(new Set(all.map(function (r) { return r[key]; }))); };
    const about = [
      { key: "alliance", label: t("duel.alliance"), asc: true, value: function (r) { return r.alliance.toLowerCase(); }, cell: function (r) { return r.alliance; },
        filter: each("alliance").sort(function (a, b) { return (b === OURS) - (a === OURS) || a.localeCompare(b); }).map(function (a) { return { key: a, label: a, test: function (r) { return r.alliance === a; } }; }) },
      { key: "kingdom", label: t("boss.from"), on: false, num: true, asc: true, value: function (r) { return r.kingdom; },
        filter: each("kingdom").sort(function (a, b) { return a - b; }).map(function (k) { return { key: String(k), label: t("boss.kingdom", { n: k }), test: function (r) { return r.kingdom === k; } }; }) }
    ];
    const events = list.map(function (e, i) {
      return { key: e.run, label: F.brief(e.run), num: true, on: i < RECENT, value: function (r) { return r.at[e.run] ? r.at[e.run].damage : null; }, title: exact,
        cell: function (r, v) { return v == null ? "–" : make("span", {}, [short(v), make("small", { class: "beside" }, ["#" + r.at[e.run].rank])]); } };
    });
    return root.KozGrid.table({
      key: "boss-players-" + boss, begin: { alliance: [OURS] }, find: true, gone: F.gone, sort: [list[0].run, -1], rows: all, empty: t("boss.out"), notes: [t("boss.key")],
      cols: [F.nameColumn(t("duel.player"))].concat(phone() ? [] : about, F.columns([]), events, phone() ? about : [])
    });
  }

  // arg: the boss in the address. Without one, the boss of the newest event.
  function view(captures, arg) {
    const G = root.KozGrid;
    const all = root.KozVanguard.events(captures);
    if (!all.length) return G.page("worldboss", [root.KozUI.missing(t("boss.missing"))]);
    const bosses = Array.from(new Set(all.slice().reverse().map(function (e) { return e.event; })));
    const boss = bosses.find(function (b) { return slug(b) === arg; }) || all[0].event;
    const list = all.filter(function (e) { return e.event === boss; });
    const read = list.map(function (e) { return e.capturedAt; }).sort().pop();
    return G.page("worldboss", [G.line(read, [root.KozUI.subtabs(t("boss.title"), bosses.map(function (b) { return { label: b, href: "#/world-boss/" + slug(b), on: b === boss }; }))]), summary(boss, list), G.line(null, [G.title(t("boss.rankings"))]), rankings(boss, list)]);
  }

  return { view: view, sums: sums, players: players };
});
