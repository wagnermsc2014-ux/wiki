// The dashboard: a line of stats, then a count per insight and the events, beside a panel for what recurs. Everything
// here is worked out from the captures on file. A part without its data is left out.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozDashboard = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const TOP = 5;
  const DAY = 864e5;
  const KEY = "koz-dash-closed";
  const tab = { best: "duel", movers: "vm" }; // Which event each tabbed table shows.
  let closed = {}; // Sections the reader has folded, kept in this browser.
  try { closed = JSON.parse(root.localStorage.getItem(KEY)) || {}; } catch (e) { /* nothing saved */ }

  // Big movers: several kinds of notable result in the newest event. Starting rules, meant to change.
  // ranks: [{ name: rank }], newest first. jump: how many places above their usual counts. fresh: a first appearance counts too.
  // Each result: { name, rank, usual, runs, first (1, 3 or 5), fresh }.
  function notable(ranks, jump, fresh) {
    const now = ranks[0] || {};
    return Object.keys(now).map(function (n) {
      const was = ranks.slice(1).filter(function (o) { return o[n]; }).map(function (o) { return o[n]; });
      if (!was.length) return fresh ? { name: n, rank: now[n], fresh: true, big: 50 } : null;
      const usual = Math.round(was.reduce(function (s, x) { return s + x; }, 0) / was.length);
      const first = was.length > 1 && [1, 3, 5].find(function (x) { return now[n] <= x && Math.min.apply(null, was) > x; });
      const out = { name: n, rank: now[n], usual: usual, runs: was.length };
      if (first) return Object.assign(out, { first: first, big: 100 - first });
      return usual - now[n] >= jump ? Object.assign(out, { big: 2 + (usual - now[n]) / 100 }) : null;
    }).filter(Boolean).sort(function (a, b) { return b.big - a.big || a.rank - b.rank; });
  }

  // The newest Gold Mine: Group A plays first and Group B 17 hours later, so both are one event. rows: anything with at.
  function newestMine(rows) {
    const list = rows.slice().sort(function (a, b) { return b.at.localeCompare(a.at); });
    return list.filter(function (b) { return Date.parse(list[0].at) - Date.parse(b.at) < DAY; });
  }

  function view(d) {
    const t = root.KozI18n.t;
    const UI = root.KozUI, make = UI.make, D = root.KozDuel, C = root.KozCaptains, V = root.KozVanguard, M = root.KozMembers, G = root.KozGrid, Data = root.KozData;
    const lang = root.KozI18n.lang();
    const stamp = function (v) { return Data.formatStamp(v, lang, true); };
    const day = function (v) { return Data.formatStamp(v, lang, true, true); };
    // In a table Portuguese drops the "de" in "25 de dez.", so a date stays on one line.
    const brief = function (v) { return day(v).replace(" de ", " "); };
    const mil = function (n) { return (n / 1e6).toFixed(1) + "M"; };
    const page = make("div", { class: "dash" }, [UI.heading(t("dash.title"))]);
    if (!d.members) {
      page.append(UI.missing(t("members.missing")));
      return page;
    }
    const list = M.joined(d.members, d.rankings);
    const here = new Set(list.map(function (m) { return m.name; }));

    // One small table. cols: labels. rows: cells, text or nodes. shares: column widths in percent.
    function table(cols, rows, shares) {
      return make("div", { class: "tbl" }, [make("table", {}, [
        make("colgroup", {}, shares.map(function (w) { return make("col", { style: "width:" + w + "%" }); })),
        make("thead", {}, [make("tr", {}, cols.map(function (c) { return make("th", { scope: "col" }, [c]); }))]),
        make("tbody", {}, rows.map(function (r) { return make("tr", {}, r.map(function (c, i) { return make(i ? "td" : "th", { scope: i ? null : "row", class: i ? null : "name" }, [c]); })); }))
      ])]);
    }
    function block(title, o, kids) {
      return make("section", { class: "dblock" }, [make("h3", {}, [o.href ? make("a", { class: "lk", href: "#/" + o.href }, [title]) : title, o.note ? make("small", {}, [" " + o.note]) : null])].concat(kids));
    }
    // Every section has the same header: a title that folds it, and when its data is from.
    function section(key, title, note, kids, cls) {
      const body = make("div", { class: "dbody " + (cls || ""), id: "dash-" + key, hidden: closed[key] ? "" : null }, kids);
      const button = make("button", { type: "button", "aria-expanded": String(!closed[key]), "aria-controls": "dash-" + key, onclick: function () {
        closed[key] = !closed[key];
        body.hidden = closed[key];
        button.setAttribute("aria-expanded", String(!closed[key]));
        try { root.localStorage.setItem(KEY, JSON.stringify(closed)); } catch (e) { /* not kept */ }
      } }, [title]);
      return make("section", { class: "dsection" }, [make("div", { class: "dhead" }, [make("h2", {}, [button]), note ? make("span", { class: "stampline" }, [note]) : null]), body]);
    }
    function grid(kids) { return make("div", { class: "dgrid" }, kids); }
    // One table with a tab for each event. items: [{ key, label, draw }]
    function tabbed(key, label, items) {
      const box = make("div");
      const fill = function (focus) {
        const now = items.find(function (x) { return x.key === tab[key]; }) || items[0];
        box.replaceChildren(make("div", { class: "ttabs", role: "group", "aria-label": label }, items.map(function (x) {
          return make("button", { type: "button", "data-key": x.key, "aria-pressed": String(x === now), onclick: function () { tab[key] = x.key; fill(true); } }, [x.label]);
        })), now.draw());
        if (focus) box.querySelector('[data-key="' + now.key + '"]').focus();
      };
      fill();
      return box;
    }

    // ---- Alliance stats
    const power = list.reduce(function (s, m) { return s + (m.power || 0); }, 0);
    const at = Date.parse(d.members.capturedAt);
    const nobody = function () { return make("p", { class: "dnone" }, [t("dash.nobody")]); };
    const before = d.older.rankings.find(function (r) { return at - Date.parse(r.capturedAt) >= 7 * DAY; });
    const since = root.KozMembership.serverDay(at - 7 * DAY);
    const people = d.people;
    const newest = function (names, when) { return names.filter(function (n) { return when(n) && when(n) >= since; }).sort(function (a, b) { return when(b).localeCompare(when(a)) || a.localeCompare(b); }); };
    const joined = people ? newest(Array.from(here), people.joined) : [];
    const left = people ? newest(people.gone, people.left) : [];
    const stats = section("stats", t("dash.stats"), stamp(d.members.capturedAt), [
      make("p", {}, [make("b", {}, [String(list.length)]), " " + t("dash.nMembers")]),
      make("p", {}, [make("b", {}, [M.short(power)]), " " + t("dash.power"), before ? make("small", {}, [" " + t("dash.nOn", { n: M.short(before.members.reduce(function (s, m) { return s + m.power; }, 0)), date: day(before.capturedAt) })]) : null]),
      people ? make("p", { class: "pair" }, [make("span", {}, [make("b", {}, [String(joined.length)]), " " + t("dash.nJoined") + ", ", make("b", {}, [String(left.length)]), " " + t("dash.nLeft") + " ", make("small", {}, [t("dash.since", { date: day(since) })])]),
        G.info("dash-moves", t("dash.moves"), [make("p", {}, [make("b", {}, [t("dash.whoJoined") + " "]), joined.join(", ") || t("dash.nobody")]), make("p", {}, [make("b", {}, [t("dash.whoLeft") + " "]), left.join(", ") || t("dash.nobody")])])]) : null
    ], "dstats gridpage");

    // ---- Events and performance
    const duel = d.duel;
    const us = "KOZ";
    const them = duel ? duel.alliances.find(function (a) { return a.tag !== us; }) : null;
    const score = them ? D.score(duel, us, them.tag) : null;
    const ours = duel ? duel.players.filter(function (p) { return p.alliance === us; }) : [];
    const name = function (i) { return t("duel." + D.DAYS[i]); };
    const days = duel ? table([t("dash.day"), us, them ? them.tag : "–"], D.DAYS.map(function (x, i) {
      const sum = function (tag) { return tag && D.covered(duel, tag, i) ? D.dayTotal(duel, tag, i) : null; };
      const a = sum(us), b = sum(them && them.tag);
      const cell = function (n, other) { return n === null ? "–" : make("span", { class: other !== null && n > other ? "ahead" : null }, [mil(n)]); };
      return [name(i), cell(a, b), cell(b, a)];
    }), [28, 36, 36]) : null;
    const billions = function (n) { return (n / 1e9).toFixed(1) + "G"; };
    const thousands = function (n) { return (n / 1e3).toFixed(1) + "K"; };
    const marshals = V.events(d.vanguard);
    const bosses = d.worldboss.slice().sort(function (a, b) { return b.run.localeCompare(a.run); });
    const battles = newestMine(root.KozGoldMine.battles(d.goldmine));
    const result = function (win, a, b) { return make("span", {}, [UI.result(win), " " + t("dash.scores", { a: a, b: b })]); };
    const local = function (at) { const x = new Date(at); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
    const bossPage = function (e) { return "world-boss/" + e.event.toLowerCase().replace(/ /g, "-"); };
    const link = function (href, text) { return make("a", { class: "lk", href: "#/" + href }, [text]); };
    // Everything that has finished: the newest of each event.
    const done = battles.map(function (b) { return { run: local(b.at), href: "gold-mine", name: t("mine.title") + " " + b.group, cell: result(b.win, thousands(b.gold), thousands(b.opponent.gold)) }; })
      .concat(marshals.slice(0, 1).map(function (e) { return { run: e.run, href: "vanguard", name: t("vanguard.title"), cell: t("dash.vmResult", { damage: billions(e.totalDamage || V.total(e)), n: e.members.length }) }; }))
      .concat(bosses.filter(function (e, i) { return bosses.findIndex(function (x) { return x.event === e.event; }) === i; }).map(function (e) { const s = root.KozWorldBoss.sums(e); return { run: e.run, href: bossPage(e), name: e.event, cell: s.away ? result(s.win, billions(s.home.totalDamage), billions(s.away.totalDamage)) : s.home.totalDamage == null ? "–" : billions(s.home.totalDamage) }; }))
      .sort(function (a, b) { return b.run.localeCompare(a.run); });
    // Who did best, and who did better than they usually do
    const nth = function (n) {
      const x = n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th";
      return t("dash.nth", { n: n }) + (lang === "en" ? x : "");
    };
    const top = function (rows) { return rows.slice(0, TOP); };
    const boss = bosses[0];
    const bossName = function () { return boss.event.replace("Tusk ", ""); };
    const bossRows = boss ? boss.players.filter(function (p) { return p.alliance === us; }) : [];
    const mine = newestMine(d.minePoints).reduce(function (all, e) { return all.concat(e.members.map(function (m) { return { name: m.name, points: m.points, group: e.group }; })); }, []).sort(function (a, b) { return b.points - a.points; });
    const best = [
      duel ? { key: "duel", label: t("dash.tabDuel"), draw: function () { return table([t("dash.name"), t("dash.weekPoints")], top(ours.slice().sort(function (a, b) { return b.total - a.total; })).map(function (p) { return [p.name, mil(p.total)]; }), [55, 45]); } } : null,
      mine.length ? { key: "mine", label: t("mine.title"), draw: function () { return table([t("dash.name"), t("dash.points"), t("mine.group")], top(mine).map(function (m) { return [m.name, V.short(m.points), m.group]; }), [42, 36, 22]); } } : null,
      marshals.length ? { key: "vm", label: t("dash.tabVm"), draw: function () { return table([t("dash.name"), t("dash.damageOn", { date: brief(marshals[0].run) })], top(marshals[0].members).map(function (m) { return [m.name, V.short(m.damage)]; }), [55, 45]); } } : null,
      boss ? { key: "boss", label: t("boss.title"), draw: function () { return table([t("dash.name"), bossName() + " " + brief(boss.run)], top(bossRows).map(function (p) { return [p.name, V.short(p.damage)]; }), [55, 45]); } } : null
    ].filter(Boolean);

    // Why a result is notable, in a few words.
    const why = function (m) {
      if (m.fresh) return t("dash.firstBoss", { boss: bossName() });
      const than = t(m.runs > 1 ? "dash.usually" : "dash.lastTime", { place: nth(m.usual) });
      if (!m.first) return than.charAt(0).toUpperCase() + than.slice(1);
      return (m.first === 1 ? t("dash.firstBest", { place: nth(1) }) : t("dash.firstTop", { n: m.first })) + ", " + than;
    };
    const movers = function (rows, when) {
      const now = top(rows.filter(function (m) { return here.has(m.name); }));
      return now.length ? table([t("dash.name"), when, t("dash.why")], now.map(function (m) { return [m.name, nth(m.rank), why(m)]; }), [32, 23, 45]) : nobody();
    };
    const dayRanks = [];
    let lastDay = null;
    d.duelWeeks.forEach(function (w) {
      for (let i = 5; i >= 0; i -= 1) {
        if (w.days[i] !== "final") continue;
        if (!lastDay) lastDay = name(i);
        const out = {};
        w.players.filter(function (p) { return p.alliance === us && p.days[i]; }).sort(function (a, b) { return b.days[i] - a.days[i]; }).forEach(function (p, n) { out[p.name] = n + 1; });
        if (Object.keys(out).length) dayRanks.push(out);
      }
    });
    const ranked = function (rows) { const out = {}; rows.forEach(function (m) { out[m.name] = m.rank; }); return out; };
    const same = !boss ? [] : bosses.filter(function (e) { return e.event === boss.event; }).map(function (e) { return ranked(e.players.filter(function (p) { return p.alliance === us; })); });
    const moved = [
      dayRanks.length > 1 ? { key: "duel", label: t("dash.tabDuel"), draw: function () { return movers(notable(dayRanks, 25), t("dash.dayRank", { day: lastDay })); } } : null,
      marshals.length > 1 ? { key: "vm", label: t("dash.tabVm"), draw: function () { return movers(notable(marshals.map(function (e) { return ranked(e.members); }), 10), t("dash.rankOn", { date: brief(marshals[0].run) })); } } : null,
      boss ? { key: "boss", label: t("boss.title"), draw: function () { return movers(same.length > 1 ? notable(same, 10, true) : [], t("dash.rankOn", { date: brief(boss.run) })); } } : null
    ].filter(Boolean);

    const log = C.history(d.captains);
    const often = C.turns(log).filter(function (x) { return here.has(x.name) && x.count >= C.OFTEN; }).length;
    const never = C.gaps(log, d.members, d.plan).never.length;
    const oldest = d.duelWeeks.length ? d.duelWeeks[d.duelWeeks.length - 1].week : null;
    const events = section("events", t("dash.events"), duel ? t("dash.duelAt", { at: stamp(duel.capturedAt) }) : null, [grid([
      duel ? block(t("duel.title") + ": " + us + (them ? " vs " + them.tag : "") + (score ? " | " + score[0] + " - " + score[1] : ""), { href: "duel" }, [days]) : null,
      done.length ? block(t("dash.results"), {}, [table([t("dash.event"), t("dash.date"), t("dash.result")], done.map(function (x) { return [link(x.href, x.name), brief(x.run), x.cell]; }), [38, 17, 45])]) : null
    ]), best.length || moved.length ? grid([
      best.length ? block(t("dash.best"), {}, [tabbed("best", t("dash.byEvent", { title: t("dash.best") }), best)]) : null,
      moved.length ? block(t("dash.movers"), {}, [tabbed("movers", t("dash.byEvent", { title: t("dash.movers") }), moved)]) : null
    ]) : null]);

    // ---- Insights: how many members each one lists. The names are on its own page.
    const counts = root.KozInsights.counts(d);
    const summary = root.KozInsights.sentence(d);
    const insights = counts.length ? section("insights", t("ins.title"), oldest ? t("dash.captures", { from: day(oldest), to: day(d.members.capturedAt) }) : null, [
      summary ? make("p", {}, summary.concat(" ", link("insights", t("dash.seeSummary")))) : null,
      table([t("dash.insight"), t("dash.who"), t("dash.counts")], counts.map(function (c) { return [link("insights/" + c.id, c.title), String(c.n), c.what]; }), [36, 24, 40])
    ]) : null;

    // ---- Recurring
    const captains = table([t("dash.day"), t("dash.captain")], C.calendar(d.plan, log, new Date()).slice(0, 7).map(function (r) {
      return [Data.formatDay(r.date, lang), r.name || make("span", { class: "dnone" }, [t("captains.open")])];
    }), [42, 58]);
    // Group B's battle, while only Group A's result is on file.
    const played = battles.length === 1 && battles[0].group === "A" ? new Date(Date.parse(battles[0].at) + 17 * 36e5) : null;
    const from = log.length ? day(log[log.length - 1].at) : "";
    const neverLine = make("span", { class: "gridpage dtip" }, [link("captains/never-scheduled", t("captains.never")), G.info("dash-turns", t("captains.never"), [make("p", {}, [t("captains.neverRule")])])]);
    const panel = make("aside", {}, [section("recurring", t("dash.recurring"), null, [
      block(t("dash.captains"), { href: "captains/schedule" }, [captains, d.plan ? make("p", { class: "dnote" }, [t(d.plan.live ? "dash.sheet" : "dash.saved", { at: stamp(d.plan.capturedAt) })]) : null]),
      log.length ? block(t("captains.turnsCard"), { note: t("dash.since", { date: from }) }, [table([t("dash.times"), t("dash.who")], [
        [link("captains/three-or-more", t("dash.often", { n: C.OFTEN })), String(often)],
        [neverLine, String(never)]
      ], [58, 42])]) : null,
      played ? block(t("mine.title"), { href: "gold-mine" }, [table([t("mine.group"), t("dash.battle")], [["B", make("span", {}, [new Intl.DateTimeFormat({ es: "es", pt: "pt-BR" }[lang] || "en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(played), played < new Date() ? make("small", { class: "under" }, [t("dash.pending")]) : null])]], [28, 72])]) : null
    ], "dpanel")]);

    page.append(stats, make("div", { class: "dcols" }, [make("div", { class: "dmain" }, [insights, events].filter(Boolean)), panel]));
    return page;
  }

  return { view: view, notable: notable, newestMine: newestMine };
});
