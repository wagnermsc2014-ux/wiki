// Ship Captains, on two pages. Schedule has one row per day, in weeks: past days from the in-game Alliance Log, days to come from the leaders'
// own rotation sheet (rotation.js), shown as it is. The sheet also fills in days the log hasn't been read for yet. The days it leaves out are added as open. By member counts turns.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozCaptains = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  // The Monday of week 1, the week Kingdom Chronicles Day 1 was in (Fri, Nov 6, 2026).
  const WEEK1 = "2026-11-02";
  const OFTEN = 3; // Turns that count as many.

  // The log may drop old entries, so every capture is read and repeats are dropped.
  function history(captures) {
    const seen = {};
    (captures || []).forEach(function (c) { c.appointments.forEach(function (a) { seen[a.at + a.captain] = a; }); });
    return Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return b.at.localeCompare(a.at); });
  }

  function turns(list) {
    const by = {};
    list.forEach(function (a) {
      by[a.captain] = by[a.captain] || { name: a.captain, count: 0, last: a.at, by: a.by };
      by[a.captain].count += 1;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.count - a.count || b.last.localeCompare(a.last); });
  }

  // Everyone on the member list, with or without a turn, plus captains who have since left (no rank).
  function roster(list, capture) {
    const rows = {};
    ((capture && capture.members) || []).forEach(function (m) { rows[m.name] = { name: m.name, rank: m.rank, count: 0, last: null, by: null }; });
    turns(list).forEach(function (p) { rows[p.name] = { name: p.name, rank: rows[p.name] ? rows[p.name].rank : null, count: p.count, last: p.last, by: p.by }; });
    return Object.keys(rows).map(function (k) { return rows[k]; });
  }

  // Planned turns still to come: from today on, leaving out a day the log already has a captain for.
  // A turn belongs to the evening it starts, so both sides are compared by their date in Mountain Time.
  function upcoming(plan, list, now) {
    const today = root.KozData.mountainDay(now);
    const done = list.map(function (a) { return root.KozData.mountainDay(new Date(a.at)); });
    return ((plan && plan.turns) || []).filter(function (p) { return p.date >= today && !done.includes(p.date); });
  }

  // How each day's captain is chosen, from the R5's notice in the game (Dec 7, 2026).
  const RULES = [["captains.dayRotation", "captains.ruleRotation"], ["captains.dayChoice", "captains.ruleChoice"], ["captains.dayLeaders", "captains.ruleLeaders"], ["captains.dayTopR3", "captains.ruleTopR3"], ["captains.dayTopR4", "captains.ruleTopR4"]];

  // Who can be captain Monday to Wednesday by that notice, and of those, who has had no turn, who isn't
  // planned, and who is neither (never).
  function gaps(list, capture, plan) {
    const had = new Set(list.map(function (a) { return a.captain; }));
    const planned = new Set(((plan && plan.turns) || []).map(function (p) { return p.name; }));
    const eligible = ((capture && capture.members) || []).filter(function (m) { return ["R3", "R2"].includes(m.rank) && m.castle >= 20; }).map(function (m) { return m.name; });
    const noTurn = eligible.filter(function (n) { return !had.has(n); });
    const unscheduled = eligible.filter(function (n) { return !planned.has(n); });
    return { eligible: eligible, noTurn: noTurn, unscheduled: unscheduled, never: noTurn.filter(function (n) { return !planned.has(n); }) };
  }

  function addDays(date, n) { return new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10); }
  function weekday(date) { return new Date(date + "T00:00:00Z").getUTCDay(); }
  // A Duel week runs Monday to Saturday, and its ranking decides that Saturday and the Sunday after.
  function monday(date) { return addDays(date, -((weekday(date) + 6) % 7)); }

  // The planned turns, plus every other day of this week and next. Those have no captain yet.
  function calendar(plan, list, now) {
    const today = root.KozData.mountainDay(now);
    const done = list.map(function (a) { return root.KozData.mountainDay(new Date(a.at)); });
    const rows = upcoming(plan, list, now).map(function (p) { return { date: p.date, name: p.name }; });
    for (let date = today; date <= addDays(monday(today), 13); date = addDays(date, 1)) {
      if (done.includes(date) || rows.some(function (r) { return r.date === date; })) continue;
      rows.push({ date: date, name: null });
    }
    return rows.sort(function (a, b) { return a.date.localeCompare(b.date); });
  }

  // The sheet's captain for a day. A saved schedule is only a plan, so it says nothing about a day that is over.
  function entered(plan, date) {
    const turn = plan && plan.live ? plan.turns.find(function (p) { return p.date === date; }) : null;
    return turn ? turn.name : null;
  }

  // Every day in one list: the log's, then the days since it was last read, then the days to come. A day since then
  // has the sheet's captain until the log is read; turns are counted from the log only.
  function timeline(plan, list, now) {
    const today = root.KozData.mountainDay(now);
    const past = list.map(function (a) { return { date: root.KozData.mountainDay(new Date(a.at)), name: a.captain, by: a.by, at: a.at, past: true }; });
    if (past.length) for (let date = addDays(past[0].date, 1); date < today; date = addDays(date, 1)) past.push({ date: date, name: entered(plan, date), past: true, unread: true });
    return past.concat(calendar(plan, list, now)).sort(function (a, b) { return a.date.localeCompare(b.date); });
  }

  // Every date from the first on file to the end of its last week, so no week has a hole in it.
  function everyDay(rows, today) {
    const by = {};
    rows.forEach(function (r) { (by[r.date] = by[r.date] || []).push(r); });
    const dates = Object.keys(by).sort();
    const out = [];
    if (!dates.length) return out;
    for (let date = dates[0]; date <= addDays(monday(dates[dates.length - 1]), 6); date = addDays(date, 1)) out.push.apply(out, by[date] || [{ date: date, name: null, past: date < today, unread: date < today }]);
    return out;
  }

  // The weeks in reading order: this week, the ones to come, then past ones with the newest first.
  function weeks(rows, today) {
    const here = monday(today);
    const all = Array.from(new Set(rows.map(function (r) { return monday(r.date); }))).sort();
    return all.filter(function (m) { return m >= here; }).concat(all.filter(function (m) { return m < here; }).reverse())
      .map(function (m) { return { monday: m, number: Math.round((Date.parse(m) - Date.parse(WEEK1)) / 6048e5) + 1, past: m < here, near: m === here || m === addDays(here, 7) }; });
  }

  function missing() { return root.KozGrid.page("captains", [root.KozUI.missing(root.KozI18n.t("captains.missing"))]); }

  // captures: the log. capture: the newest member list. plan: the rotation sheet, or the last schedule saved here.
  // membership: who has left (KozMembership.build).
  function schedule(captures, capture, plan, membership) {
    const t = root.KozI18n.t;
    const lang = root.KozI18n.lang();
    const make = root.KozUI.make;
    const G = root.KozGrid;
    const F = root.KozFields;
    const list = history(captures);
    if (!list.length) return missing();
    const listed = ((capture && capture.members) || []).map(function (m) { return m.name; });
    // Any name can be typed in the sheet, so only someone known to have left counts as gone.
    const gone = function (name) { return !!membership && membership.gone.includes(name) && !listed.includes(name); };
    const today = root.KozData.mountainDay(new Date());
    const rows = everyDay(timeline(plan, list, new Date()), today).map(function (p) { return Object.assign({}, p, { name: p.name || "", member: p.name || null, cls: p.date === today ? "now" : null }); });

    // What a name needs under it: a day the log doesn't have yet, or someone who isn't on the member list.
    function remark(p) {
      if (p.past && !p.unread) return null;
      const unknown = listed.length && !listed.includes(p.name) && !gone(p.name);
      const near = unknown ? root.KozRotation.closest(p.name, listed) : null;
      return [p.unread ? t("captains.entered") : null, near ? t("captains.meant", { name: near }) : unknown ? t("captains.notListed") : null].filter(Boolean).join(", ") || null;
    }
    function captain(p) {
      if (!p.name) return t(p.past ? "captains.unread" : "captains.open");
      const note = remark(p);
      return make("span", {}, [p.name + (gone(p.name) ? "*" : ""), note ? make("small", { class: "under" }, [note]) : null]);
    }
    const time = function (at) { return new Date(at).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" }); };
    const order = weeks(rows, today);
    const toggle = make("span");
    const bar = make("div", { class: "tbar" }, [toggle, make("span", { class: "pair" }, [
      make("a", { class: "lk", href: root.KozRotation.LINK, target: "_blank", rel: "noopener" }, [t("captains.update")]),
      G.info("rotation", t("captains.helpTitle"), [make("ul", {}, [t("captains.helpAccess"), t("captains.helpPick"), t("captains.helpNew"), t("captains.helpClear"), t("captains.helpShown")].map(function (x) { return make("li", {}, [x]); }))])
    ])]);
    const rules = [make("dl", { class: "when" }, RULES.map(function (r) { return make("div", {}, [make("dt", {}, [t(r[0])]), make("dd", {}, [t(r[1])])]); })), make("p", {}, [t("captains.howFrom")])];
    return G.page("captains", [
      plan && !plan.live ? root.KozUI.missing(t("captains.sheetDown", { date: root.KozData.formatStamp(plan.capturedAt, lang, true) })) : null,
      G.line(captures[0].capturedAt, [G.title(t("captains.rotation"))]),
      bar,
      G.table({
        key: "schedule", rows: rows, fixed: true, find: true, pager: false, toggle: toggle, follow: bar,
        // A search opens every week that has the name, without changing which ones were open before it.
        sections: function (found, searching) {
          const parts = order.map(function (w) {
            return { key: w.monday + (searching ? "-found" : ""), past: w.past, open: searching || w.near, rows: found.filter(function (r) { return monday(r.date) === w.monday; }),
              label: [make("b", {}, [t("captains.week", { n: w.number })]), make("span", {}, [F.range(w.monday, addDays(w.monday, 6))])] };
          }).filter(function (x) { return x.rows.length; });
          const first = parts.find(function (x) { return x.past; });
          if (first) first.lead = t("captains.pastWeeks");
          return parts;
        },
        notes: [rows.some(function (p) { return p.name && gone(p.name); }) ? t("members.notIn") : null, plan && plan.skipped ? t("captains.skipped", { n: plan.skipped }) : null],
        cols: [
          { key: "date", label: t("captains.date"), name: true, value: function (p) { return p.date; }, cell: function (p, v) { return root.KozData.formatDay(v, lang); } },
          { key: "captain", label: t("captains.captain"), info: { label: t("captains.how"), body: rules }, value: function (p) { return p.name || null; }, cell: captain }
        ].concat(F.columns(["rank"]).map(function (c) { return Object.assign(c, { filter: null, group: false }); }), [
          { key: "by", label: t("captains.by"), value: function (p) { return p.by || null; }, cell: function (p, v) { return v ? make("span", {}, [v, make("small", {}, [" " + time(p.at)])]) : "–"; } }
        ])
      })
    ]);
  }

  // low: a list the dashboard links to, "three-or-more" or "never-scheduled". membership: who has left (KozMembership.build).
  function byMember(captures, capture, plan, low, membership) {
    const t = root.KozI18n.t;
    const lang = root.KozI18n.lang();
    const G = root.KozGrid;
    const F = root.KozFields;
    const list = history(captures);
    if (!list.length) return missing();
    const ahead = upcoming(plan, list, new Date());
    const lists = gaps(list, capture, plan);
    const since = F.brief(list[list.length - 1].at);
    const only = { "three-or-more": { label: t("captains.often", { n: OFTEN, from: since }), names: turns(list).filter(function (x) { return x.count >= OFTEN; }).map(function (x) { return x.name; }) }, "never-scheduled": { label: t("captains.never"), names: lists.never } }[low];
    const day = function (r, v) { return v ? root.KozData.formatDay(v, lang) : "–"; };
    const rows = roster(list, capture).map(function (p) {
      const turn = ahead.find(function (x) { return x.name === p.name; });
      return { name: p.name, member: p.name, count: p.count, last: p.last ? root.KozData.mountainDay(new Date(p.last)) : null, next: turn ? turn.date : null };
    });
    return G.page("captains", [
      plan && !plan.live ? root.KozUI.missing(t("captains.sheetDown", { date: root.KozData.formatStamp(plan.capturedAt, lang, true) })) : null,
      G.line(captures[0].capturedAt, [G.title(t("captains.turnsSince", { from: since }))]),
      G.table({
        key: "by-member", rows: rows, sort: ["last", -1], find: true, gone: membership ? F.gone : null, home: "#/by-member", empty: t("grid.none"),
        only: only ? { label: only.label, test: function (r) { return only.names.includes(r.name); } } : null,
        notes: [function (st) { return st.past ? t("members.notIn") : null; }],
        cols: [F.nameColumn()].concat(F.columns(["rank"]), [
          { key: "count", label: t("captains.count"), num: true, value: function (r) { return r.count; }, filter: [
            { key: "0", label: t("captains.none"), test: function (r) { return r.count === 0; } }, { key: "1", label: t("captains.one"), test: function (r) { return r.count === 1; } }, { key: "2", label: t("captains.more"), test: function (r) { return r.count > 1; } }] },
          { key: "last", label: t("captains.last"), value: function (r) { return r.last; }, cell: day }
        ], plan ? [{ key: "next", label: t("captains.next"), asc: true, value: function (r) { return r.next; }, cell: day, filter: [
          { key: "1", label: t("captains.scheduled"), test: function (r) { return !!r.next; } }, { key: "0", label: t("captains.unscheduled"), test: function (r) { return !r.next; } }] }] : [])
      })
    ]);
  }

  return { schedule: schedule, byMember: byMember, everyDay: everyDay, weeks: weeks, history: history, roster: roster, turns: turns, upcoming: upcoming, calendar: calendar, timeline: timeline, gaps: gaps, OFTEN: OFTEN };
});
