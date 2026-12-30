// Gold Mine Conquest. Battle results from the in-game record, and each player's points from the results mail.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozGoldMine = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const DAY = 864e5;
  let shown = "A"; // Which group's players show under the battles.
  let chosen = ""; // Which event they are from. Empty is the newest.

  // The game may keep only the latest battles, so every capture is read and repeats are dropped.
  function battles(captures) {
    const seen = {};
    (captures || []).forEach(function (c) { c.battles.forEach(function (b) { seen[b.at] = seen[b.at] || b; }); });
    return Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return b.at.localeCompare(a.at); });
  }

  // Group A plays first and Group B 17 hours later, so both are one event. Newest first, Group A first in each.
  // rows: anything with at.
  function events(rows) {
    const out = [];
    rows.slice().sort(function (a, b) { return a.at.localeCompare(b.at); }).forEach(function (r) {
      const last = out[out.length - 1];
      if (last && Date.parse(r.at) - Date.parse(last.key) < DAY) last.rows.push(r);
      else out.push({ key: r.at, rows: [r] });
    });
    return out.reverse();
  }

  // An alliance's short name, or its full name cut to 16 characters while the short one isn't on file.
  function short(o) {
    const letters = Array.from(o.tag || o.name);
    return o.tag || letters.length <= 16 ? letters.join("") : letters.slice(0, 15).join("").trim() + "…";
  }

  // "Dec 24 and 25". Only English can leave the second month out, since its day comes last.
  function days(e) {
    const all = e.rows.map(function (r) { return root.KozFields.brief(r.at); });
    return all.map(function (d, i) { return i && root.KozI18n.lang() === "en" && d.split(" ")[0] === all[0].split(" ")[0] ? d.split(" ")[1] : d; })
      .filter(function (d, i, a) { return a.indexOf(d) === i; }).join(" " + root.KozI18n.t("mine.and") + " ");
  }

  // points: one capture per battle, with the points of each KOZ player.
  function view(captures, points, people) {
    const t = root.KozI18n.t;
    const lang = root.KozI18n.lang();
    const make = root.KozUI.make;
    const G = root.KozGrid;
    const list = battles(captures);
    if (!list.length) return G.page("goldmine", [root.KozUI.missing(t("mine.missing"))]);
    const wins = list.filter(function (b) { return b.win; }).length;
    const gold = function (b, v) { return v.toLocaleString("en-US"); };
    // Both tables are updated together, so one date covers the page: the newest capture either of them has.
    const read = captures.concat(points || []).map(function (c) { return c.capturedAt; }).sort(function (a, b) { return Date.parse(b) - Date.parse(a); })[0];
    const page = G.page("goldmine", [
      G.line(read, [G.title(t("mine.battles"), t("mine.record", { wins: wins, losses: list.length - wins }))]),
      G.table({
        key: "battles", fixed: true, widest: 100,
        // Two rows an event, Group A first, so there is nothing to sort.
        sections: function () {
          return events(list).map(function (e, i) {
            return { key: e.key, open: !i, rows: e.rows, label: [make("b", {}, [days(e)])] };
          });
        },
        rows: list,
        cols: [
          { key: "at", label: t("mine.battle"), name: true, value: function (b) { return b.at; }, cell: function (b) { return root.KozData.formatStamp(b.at, lang, true); } },
          { key: "group", label: t("mine.group"), value: function (b) { return b.group; } },
          { key: "opponent", label: t("mine.opponent"), value: function (b) { return short(b.opponent); },
            cell: function (b) { const o = b.opponent; return make("span", { title: short(o) === (o.tag || o.name) ? null : o.name }, [short(o), make("small", {}, [" #" + o.kingdom])]); } },
          { key: "win", label: t("mine.result"), value: function (b) { return b.win ? 1 : 0; }, cell: function (b) { return root.KozUI.result(b.win); } },
          { key: "gold", label: t("mine.ourGold"), num: true, value: function (b) { return b.gold; }, cell: gold },
          { key: "theirGold", label: t("mine.theirGold"), num: true, value: function (b) { return b.opponent.gold; }, cell: gold },
          { key: "players", label: t("mine.ourPlayers"), num: true, value: function (b) { return b.players; } },
          { key: "theirPlayers", label: t("mine.theirPlayers"), num: true, value: function (b) { return b.opponent.players; } }
        ]
      })
    ]);
    if (points && points.length) page.append(players(points, people));
    return page;
  }

  // Who played in one event, and their points: a table with a tab for each group, with the choice of event
  // at the row's right end.
  function players(points, people) {
    const t = root.KozI18n.t;
    const make = root.KozUI.make;
    const G = root.KozGrid;
    const F = root.KozFields;
    const all = events(points);
    const box = make("div", { class: "below" });
    let table = null;

    function build(focus) {
      const event = all.find(function (e) { return e.key === chosen; }) || all[0];
      const now = event.rows.find(function (r) { return r.group === shown; }) || event.rows[0];
      const alternates = now.alternates || [];
      const name = F.nameColumn();
      const strip = make("div", { class: "ttabs", role: "group", "aria-label": t("boss.players") }, event.rows.map(function (r) {
        return make("button", { type: "button", "data-key": r.group, "aria-pressed": String(r === now), onclick: function () { shown = r.group; G.close(); build('[data-key="' + r.group + '"]'); } }, [t("mine.groupN", { g: r.group }), make("small", {}, [String(r.members.length)])]);
      }));
      const row = make("div", { class: "tabrow" }, [strip, root.KozUI.dropdown({ id: "mine-event", label: t("mine.event"), value: event.key,
        options: all.map(function (e) { return { key: e.key, label: days(e) }; }), pick: function (key) { chosen = key; G.close(); build("#mine-event"); } })]);
      if (table) G.retire(table);
      table = G.table({
        key: "mine-players", under: "battles", tabs: row, follow: row, find: true, sort: ["points", -1], pager: false, empty: t("grid.noData"),
        rows: now.members.map(function (m) { return { name: m.name, member: m.name, points: m.points }; }),
        cols: [Object.assign({}, name, { cell: function (r) { return alternates.includes(r.name) ? make("span", {}, [name.cell(r), make("small", {}, [" " + t("mine.alt")])]) : name.cell(r); } }), { key: "points", label: t("mine.points"), num: true, value: function (r) { return r.points; }, cell: function (r, v) { return v.toLocaleString("en-US"); } }].concat(F.columns(["rank", "power", "castle"])),
        notes: [people && now.members.some(function (m) { return people.past(m.name); }) ? t("members.notIn") : null, now.alternates ? null : t("mine.noAlternates")]
      });
      box.replaceChildren(G.line(null, [G.title(t("boss.players"))]), table);
      if (focus) box.querySelector(focus).focus();
    }
    build();
    return box;
  }

  return { view: view, battles: battles, events: events, short: short };
});
