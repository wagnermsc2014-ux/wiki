// Alliance Duel. The points are captured from the game. The tier is a calculation made here, from RULE; it is never
// saved with the points. fields.js shows it on every table that lists members.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozDuel = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat"];
  const WORTH = [1, 2, 2, 2, 2, 4]; // What each day won is worth in the week's score.
  // Starting values come from the REAP sheets. need: null means "all counted days but one".
  const RULE = { top: 2600000, active: 1000000, engaged: 540000, need: null, open: false };
  let week = ""; // The week that shows.

  function countedDays(capture, r) {
    return DAYS.map(function (d, i) { return i; }).filter(function (i) {
      return capture.days[i] === "final" || (r.open && capture.days[i] === "open");
    });
  }

  // Days before a player joined (null) don't count for or against them.
  function tierOf(player, capture, r) {
    const points = countedDays(capture, r).map(function (i) { return player.days[i]; }).filter(function (v) { return v != null; });
    if (!points.length) return "";
    if (!points.some(function (v) { return v > 0; })) return "inactive";
    const need = Math.max(1, Math.min(points.length, r.need == null ? points.length - 1 : r.need));
    const hits = function (mark) { return points.filter(function (v) { return v >= mark; }).length >= need; };
    return hits(r.top) ? "top" : hits(r.active) ? "active" : hits(r.engaged) ? "engaged" : "coasting";
  }

  function average(player, capture) {
    const points = countedDays(capture, { open: false }).map(function (i) { return player.days[i]; }).filter(function (v) { return v != null; });
    return points.length ? Math.round(points.reduce(function (s, v) { return s + v; }, 0) / points.length) : null;
  }

  function dayTotal(capture, tag, i) {
    return capture.players.reduce(function (s, p) { return s + (p.alliance === tag && p.days[i] != null ? p.days[i] : 0); }, 0);
  }

  // Whether a day's points are on file for an alliance. A report can cover one alliance and not the other.
  function covered(capture, tag, i) {
    return capture.days[i] !== "none" && capture.players.some(function (p) { return p.alliance === tag && p.days[i] != null; });
  }

  // The week so far as [KOZ, opponent], or null unless every closed day is on file for both.
  function score(capture, us, them) {
    const closed = DAYS.map(function (d, i) { return i; }).filter(function (i) { return capture.days[i] === "final"; });
    if (!closed.length || !closed.every(function (i) { return covered(capture, us, i) && covered(capture, them, i); })) return null;
    const out = [0, 0];
    closed.forEach(function (i) {
      const a = dayTotal(capture, us, i);
      const b = dayTotal(capture, them, i);
      if (a !== b) out[a > b ? 0 : 1] += WORTH[i];
    });
    return out;
  }

  function points(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(3) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return Math.round(n / 1e3) + "K";
    return String(n);
  }

  function full(a) { return a.tag + (a.name ? " " + a.name : ""); }

  // Days with points to look at: closed ones, and the open one if it was captured part way.
  function seenDays(capture) { return DAYS.filter(function (d, i) { return capture.days[i] !== "none"; }); }

  // Who had no points on a day, for the dashboard and its links (#/duel/no-points-tue). Only days the player was in.
  function noPoints(player, day) { return player.days[DAYS.indexOf(day)] === 0; }

  // weeks: the newest capture of every week, newest first. low: a day's list the dashboard links to, always of the
  // newest week. people: who has left (KozMembership.build).
  function view(weeks, low, people) {
    const t = root.KozI18n.t;
    const G = root.KozGrid;
    const page = G.page("duel", []);
    if (!weeks.length) {
      page.append(root.KozUI.missing(t("duel.missing")));
      return page;
    }
    if ((low && G.arriving()) || !weeks.some(function (w) { return w.week === week; })) week = weeks[0].week;
    const box = root.KozUI.make("div");
    let table = null;
    function build(focus) {
      const capture = weeks.find(function (w) { return w.week === week; });
      if (table) G.retire(table);
      table = players(capture, capture === weeks[0] ? low : "", people);
      box.replaceChildren(headline(capture, weeks, function (key) { week = key; G.close(); build(true); }), table);
      if (focus) box.querySelector("#duel-week").focus();
    }
    build();
    page.append(box);
    return page;
  }

  function sides(capture) {
    const us = capture.alliances.find(function (a) { return a.tag === "KOZ"; });
    return [us, capture.alliances.find(function (a) { return a !== us; })];
  }

  // Who plays whom, the score, and the week, which can be changed.
  function headline(capture, weeks, pick) {
    const t = root.KozI18n.t;
    const G = root.KozGrid;
    const both = sides(capture);
    const s = score(capture, both[0].tag, both[1].tag);
    const over = capture.days.every(function (d) { return d === "final"; });
    const said = !s ? null : s[0] === s[1] ? t("duel.tied", { a: s[0], b: s[1] })
      : t(over ? "duel.won" : "duel.leading", { tag: both[s[0] > s[1] ? 0 : 1].tag, a: Math.max(s[0], s[1]), b: Math.min(s[0], s[1]) });
    return G.line(capture.capturedAt, [G.title(t("duel.versus", { a: full(both[0]), b: full(both[1]) }), said),
      root.KozUI.dropdown({ id: "duel-week", label: t("duel.week"), value: capture.week, pick: pick, options: weeks.map(function (w) {
        return { key: w.week, label: t("duel.versus", { a: root.KozFields.brief(w.week), b: sides(w)[1].tag }) };
      }) })]);
  }

  // Both alliances in one list, with their totals on top.
  function players(capture, low, people) {
    const t = root.KozI18n.t;
    const make = root.KozUI.make;
    const F = root.KozFields;
    const both = sides(capture);
    const theirs = capture.players.some(function (p) { return p.alliance === both[1].tag; });
    const exact = function (r, v) { return v == null ? null : v.toLocaleString("en-US"); };
    const cell = function (r, v) { return v == null ? "–" : points(v); };
    const rows = capture.players.map(function (p) { return Object.assign({}, p, { member: p.alliance === "KOZ" ? p.name : null }); });
    const place = { key: "place", label: t("boss.place"), num: true, asc: true, value: function (r) { return r.place; } };
    const total = { key: "total", label: t("duel.total"), num: true, value: function (r) { return r.total; }, cell: function (r, v) { return make("b", {}, [points(v)]); }, title: exact };
    const alliance = { key: "alliance", label: t("duel.alliance"), asc: true, value: function (r) { return r.alliance; }, cell: function (r, v) { return v; },
      filter: (theirs ? both : both.slice(0, 1)).map(function (a) { return { key: a.tag, label: full(a), test: function (r) { return r.alliance === a.tag; } }; }) };
    const days = DAYS.map(function (d, i) {
      const away = function (r) { return covered(capture, r.alliance, i); };
      return { key: d, label: t("duel." + d), num: true, sub: capture.days[i] === "open" ? t("duel.open") : null, value: function (r) { return r.days[i]; },
        cell: function (r, v) { return v == null ? (away(r) ? "*" : "–") : points(v); }, title: function (r, v) { return v == null ? (away(r) ? t("duel.notIn") : null) : exact(r, v); } };
    });
    const avg = { key: "avg", label: t("duel.avg"), num: true, value: function (r) { return average(r, capture); }, cell: cell, title: exact };
    const name = F.nameColumn(t("duel.player"));
    // On a phone the points come before the alliance, which is already in the pinned rows and the filter.
    const phone = root.matchMedia("(max-width: 600px)").matches;
    const cols = phone ? [name, place, total].concat(F.columns([]), days, avg, alliance) : [name, place, alliance].concat(F.columns([]), days, total, avg);

    // Alliance against alliance. Week totals only compare when both have the same days on file.
    const sums = both.map(function (a) { return DAYS.map(function (d, i) { return covered(capture, a.tag, i) ? dayTotal(capture, a.tag, i) : null; }); });
    const even = sums[0].every(function (v, i) { return (v == null) === (sums[1][i] == null); });
    const pinned = both.map(function (a, n) {
      const other = sums[1 - n];
      const show = function (v, ahead) { return v == null ? "–" : make("span", { class: ahead ? "ahead" : null, title: v.toLocaleString("en-US") }, [points(v)]); };
      const add = function (list) { return list.reduce(function (x, v) { return x + (v || 0); }, 0); };
      const out = { name: full(a), alliance: a.tag, total: show(add(sums[n]) || null, even && add(sums[n]) > add(other)) };
      DAYS.forEach(function (d, i) { out[d] = show(sums[n][i], other[i] != null && sums[n][i] > other[i]); });
      return out;
    });

    const lowDay = seenDays(capture).find(function (d) { return low === "no-points-" + d; });
    const marked = rows.some(function (r) { return r.days.some(function (v, i) { return v == null && covered(capture, r.alliance, i); }); });
    return root.KozGrid.table({
      key: "duel-" + capture.week, rows: rows, cols: cols, sort: ["total", -1], find: true, gone: people ? F.gone : null, pinned: pinned, home: "#/duel",
      other: t("duel.others", { tag: both[1].tag }), empty: t("grid.noData"), place: { over: DAYS.concat("total", "avg"), scope: ["alliance"] },
      only: lowDay ? { label: t("duel.noPoints", { day: t("duel." + lowDay) }), test: function (r) { return r.alliance === "KOZ" && noPoints(r, lowDay); } } : null,
      notes: [theirs ? null : t("duel.noOpponent", { tag: both[1].tag }), function (st) { return marked || st.past ? t("duel.away") : null; }]
    });
  }

  return { view: view, full: full, seenDays: seenDays, noPoints: noPoints, tierOf: tierOf, average: average, covered: covered, dayTotal: dayTotal, score: score, points: points, RULE: RULE, DAYS: DAYS };
});
