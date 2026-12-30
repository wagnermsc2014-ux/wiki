// Insights: a summary of who is low in several areas, then one list for each question officers ask. Everything is worked
// out from the captures on file, so a new capture changes it without a change here. The marks below are starting values.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozInsights = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const CAP = 5; // Names a list shows before Expand.
  const US = "KOZ";
  const MINIMUM = 2500000; // The leaders' daily minimum in the Duel.
  const LEVELS = [40000, 150000, 540000, 660000, 1000000, 2300000, MINIMUM]; // The game's own Duel levels below it, then the minimum.
  const OFTEN = 3; // Days under the mark in a week before someone is listed.
  const RUNS = 10; // Vanguard Marshals looked back on.
  const NEAR = 10; // Members closest in power that someone is compared with.
  const EARLIER = 4; // Weeks before the last one that make someone's usual.
  const DAY = 864e5;

  const known = function (a) { return a.filter(function (x) { return x != null; }); };
  const sum = function (a) { return a.reduce(function (s, x) { return s + x; }, 0); };
  const mean = function (a) { return a.length ? sum(a) / a.length : null; };
  function median(a) {
    const s = a.slice().sort(function (x, y) { return x - y; });
    const i = s.length >> 1;
    return !s.length ? null : s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
  }
  function addDays(date, n) { return new Date(Date.parse(date + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10); }
  function monday(date) { return addDays(date, -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7)); }
  const byName = function (a, b) { return a.m.name.localeCompare(b.m.name); };

  // ---- The data, member by member
  // d: what app.js loads. Leaves out anyone who has left.
  function build(d) {
    const D = root.KozDuel, V = root.KozVanguard, Ship = root.KozMembership;
    const people = d.people;
    const members = root.KozMembers.joined(d.members, d.rankings).filter(function (m) { return !people || !people.past(m.name); })
      .map(function (m) { return Object.assign({}, m, { joined: people ? people.joined(m.name) : null }); });

    // Duel weeks, newest first. on: the finished days on file. days(m): a member's points on those days, null before they joined.
    const weeks = (d.duelWeeks || []).map(function (c) {
      const own = {};
      c.players.forEach(function (p) { if (p.alliance === US) own[p.name] = p.days; });
      const on = [0, 1, 2, 3, 4, 5].filter(function (i) { return c.days[i] === "final" && D.covered(c, US, i); });
      return { week: c.week, on: on, days: function (m, list) { return (list || on).map(function (i) { const x = own[m.name] && own[m.name][i]; return x == null ? null : x; }); } };
    }).filter(function (w) { return w.on.length; });
    // The newest week with Monday to Friday finished: a day or two says too little to compare.
    const base = weeks.findIndex(function (w) { return [0, 1, 2, 3, 4].every(function (i) { return w.on.includes(i); }); });

    // The last Vanguard Marshals, oldest first. ran(m): damage, 0 for a miss, null when they weren't a member.
    const all = V.events(d.vanguard);
    const events = all.slice(0, RUNS).reverse();
    const marks = {};
    V.roster(all, d.members).forEach(function (r) { marks[r.name] = r; });
    const ran = function (m) { return events.map(function (e) { return marks[m.name] ? V.score(marks[m.name], e, all, people) : null; }); };

    // Donations count from the server's Monday. The newest reading from the end of a week, or the newest there is.
    const reads = ((d.older && d.older.rankings) || []).map(function (r) {
      const on = Ship.serverDay(r.capturedAt);
      return { capturedAt: r.capturedAt, day: r.capturedAt.slice(0, 10), opened: monday(on), age: (Date.parse(on) - Date.parse(monday(on))) / DAY, members: r.members };
    });
    const gave = reads.find(function (r) { return r.age >= 5; }) || reads[0] || null;
    const gifts = {};
    if (gave) gave.members.forEach(function (m) { gifts[m.name] = m.donations; });

    // Power before a week's Saturday, when soldiers are lost: the middle of the last three readings from Monday to Friday.
    const power = function (week) {
      const three = reads.filter(function (r) { return r.day >= week && r.day <= addDays(week, 4); }).slice(0, 3);
      return function (m) {
        const list = three.map(function (r) { const x = r.members.find(function (y) { return y.name === m.name; }); return x ? x.power : null; });
        return list.length && list[0] != null ? median(known(list)) : null;
      };
    };
    return { members: members, weeks: weeks, base: base, events: events, ran: ran, gave: gave, gifts: gifts, power: power, raw: d };
  }

  // ---- The lists. Each gives rows of { m, group, ... }, the most severe group first.
  // Members under a mark on several finished days of one Duel week. need: how many days, never more than are finished.
  function lowDuel(x, at, mark, often) {
    const w = x.weeks[at];
    if (!w) return { rows: [], need: 0 };
    const need = Math.min(often, w.on.length);
    const rows = x.members.map(function (m) {
      const days = known(w.days(m));
      return { m: m, n: days.filter(function (v) { return v < mark; }).length, of: days.length, avg: mean(days) };
    }).filter(function (r) { return r.of && r.n >= need; }).sort(function (a, b) { return b.n - a.n || a.avg - b.avg; });
    return { rows: rows, need: need };
  }

  // Who misses Vanguard Marshal. Someone who joined after the first of the last ten has a group of their own.
  function missed(x) {
    if (x.events.length < RUNS) return [];
    return x.members.map(function (m) {
      const all = x.ran(m), here = known(all), n = here.filter(function (v) { return v === 0; }).length;
      const group = here.length < RUNS ? (here.length && n * 2 >= here.length ? 3 : null) : n === here.length ? 0 : n >= 7 ? 1 : n >= 5 ? 2 : null;
      return { m: m, n: n, of: here.length, group: group, last: lastRun(x, m) };
    }).filter(function (r) { return r.group !== null; })
      .sort(function (a, b) { return a.group - b.group || b.n / b.of - a.n / a.of || b.n - a.n || (a.last || "").localeCompare(b.last || "") || byName(a, b); });
  }
  // The newest event someone was in, over everything on file, or null.
  function lastRun(x, m) {
    const e = root.KozVanguard.events(x.raw.vanguard).find(function (y) { return y.members.some(function (p) { return p.name === m.name; }); });
    return e ? e.run : null;
  }

  // Donations against the middle member. Anyone who joined after the week opened had fewer days to give.
  function donations(x) {
    if (!x.gave) return { rows: [], middle: null };
    const all = x.members.filter(function (m) { return x.gifts[m.name] != null && (!m.joined || m.joined < x.gave.opened); }).map(function (m) { return { m: m, own: x.gifts[m.name] }; });
    const middle = median(all.map(function (r) { return r.own; }));
    const top = Math.max.apply(null, all.map(function (r) { return r.own; }));
    const rows = !middle ? [] : all.map(function (r) { const n = r.own / middle; return Object.assign(r, { other: middle, n: n, group: n < 0.6 ? 0 : n >= 1.5 ? 1 : null, top: n < 1 ? middle * 1.06 : top }); });
    return { rows: rows.filter(function (r) { return r.group !== null; }).sort(function (a, b) { return a.group - b.group || (a.group ? b.n - a.n : a.n - b.n); }), middle: middle, judged: new Set(all.map(function (r) { return r.m.name; })) };
  }

  // Duel points a day against the middle of the members closest in power.
  function weight(x, at) {
    const w = x.weeks[at];
    if (!w) return { rows: [], judged: new Set() };
    const power = x.power(w.week);
    const all = x.members.map(function (m) { const days = w.days(m); return { m: m, power: power(m), own: days.includes(null) ? null : mean(days) }; })
      .filter(function (r) { return r.power != null && r.own != null; }).sort(function (a, b) { return b.power - a.power; });
    const rows = all.length <= NEAR ? [] : all.map(function (r, i) {
      const from = Math.max(0, Math.min(i - NEAR / 2, all.length - NEAR - 1));
      const other = median(all.slice(from, from + NEAR + 1).filter(function (y) { return y !== r; }).map(function (y) { return y.own; }));
      const n = other ? r.own / other : 1;
      return Object.assign({ other: other, n: n, group: n <= 0.5 ? 0 : n >= 2 ? 1 : null }, r);
    }).filter(function (r) { return r.group !== null; }).sort(function (a, b) { return a.group - b.group || (a.group ? b.n - a.n : a.n - b.n); });
    return { rows: rows, judged: new Set(all.map(function (r) { return r.m.name; })) };
  }

  // The newest week's points a day, Monday to Friday, against the member's own weeks before it.
  function usual(x) {
    const w = x.weeks[x.base];
    if (!w) return [];
    const five = [0, 1, 2, 3, 4];
    const full = x.weeks.slice(x.base + 1).filter(function (y) { return five.every(function (i) { return y.on.includes(i); }); }).slice(0, EARLIER);
    const a = function (y, m) { const days = y.days(m, five); return days.includes(null) ? null : mean(days); };
    return x.members.map(function (m) {
      const before = known(full.map(function (y) { return a(y, m); })), own = a(w, m), other = mean(before);
      if (own == null || before.length < 2 || !other) return null;
      const n = own / other;
      return { m: m, own: own, other: other, n: n, group: n <= 0.75 ? 0 : n < 1.5 ? 1 : 2 };
    }).filter(Boolean).sort(function (p, q) { return p.group - q.group || (p.group === 0 ? p.n - q.n : p.group === 1 ? p.other - q.other : q.n - p.n); });
  }

  // R2s and R3s at castle 20 or higher who do well and have no captain turn, past or planned.
  function never(x) {
    const w = x.weeks[x.base], d = x.raw;
    if (!w || !d.plan || !d.captains.length) return [];
    const names = new Set(root.KozCaptains.gaps(root.KozCaptains.history(d.captains), d.members, d.plan).never);
    const out = new Set(missed(x).map(function (r) { return r.m.name; }));
    const all = x.members.map(function (m) { return { m: m, avg: mean(known(w.days(m))) }; }).filter(function (r) { return r.avg != null; }).sort(function (a, b) { return b.avg - a.avg; });
    return all.map(function (r, i) {
      const here = known(x.ran(r.m));
      return Object.assign(r, { place: i + 1, went: here.filter(function (v) { return v > 0; }).length, of: here.length, group: i + 1 <= Math.round(all.length / 3) ? 0 : i + 1 <= Math.round(all.length / 2) ? 1 : null });
    }).filter(function (r) { return r.group !== null && names.has(r.m.name) && !out.has(r.m.name); });
  }

  // Low in the Duel, Vanguard Marshal and donations, each counted once: [low in all three, low in two], the worst first.
  function lookInto(x) {
    const names = function (rows) { return new Set(rows.map(function (r) { return r.m.name; })); };
    const w = x.weeks[x.base];
    const duel = names(lowDuel(x, x.base, MINIMUM, OFTEN).rows), vm = names(missed(x)), give = donations(x), few = names(give.rows.filter(function (r) { return r.group === 0; }));
    const rows = x.members.map(function (m) {
      const days = w ? known(w.days(m)) : [], here = known(x.ran(m));
      const under = days.filter(function (v) { return v < MINIMUM; }).length, away = here.filter(function (v) { return v === 0; }).length, gift = x.gifts[m.name];
      const low = { duel: duel.has(m.name), vm: vm.has(m.name), gifts: few.has(m.name) };
      const bad = under / 6 + away / Math.max(6, here.length) + (give.middle && give.judged.has(m.name) ? Math.max(0, 1 - gift / give.middle) : 0);
      return { m: m, days: [under, days.length], away: [away, here.length], gift: gift == null ? null : gift, low: low, n: Number(low.duel) + Number(low.vm) + Number(low.gifts), bad: bad };
    }).sort(function (a, b) { return b.bad - a.bad || byName(a, b); });
    return [rows.filter(function (r) { return r.n === 3; }), rows.filter(function (r) { return r.n === 2; })];
  }

  // Rows that weren't in the same group's list a week earlier. had: who could have been.
  function fresh(rows, before, had) {
    const key = function (r) { return r.m.name + "/" + (r.group == null ? "" : r.group); };
    const was = new Set(before.map(key));
    return new Set(rows.filter(function (r) { return had.has(r.m.name) && !was.has(key(r)); }).map(function (r) { return r.m.name; }));
  }

  // ---- The page
  const start = function () { return { week: null, mark: MINIMUM, often: OFTEN }; };
  const S = { open: null, who: null, show: null, all: {}, duel: start() };

  // For the dashboard: how many members each insight lists, by the marks the page opens with. Of two or more groups
  // only the one to look into counts. An insight without its data is left out.
  function counts(d) {
    if (!d.members) return [];
    const t = root.KozI18n.t, x = build(d), w = x.weeks[0], give = donations(x);
    const size = function (rows, g) { return rows.filter(function (r) { return r.group === g; }).length; };
    const out = [], add = function (id, n, what) { out.push({ id: id, title: t("ins." + id), n: n, what: what }); };
    if (w) {
      const low = lowDuel(x, 0, MINIMUM, OFTEN), mark = MINIMUM / 1e6 + "M";
      add("duel", low.rows.length, low.need === w.on.length ? t("dash.duelEvery", { mark: mark, n: low.need }) : t("dash.duelWhat", { mark: mark, a: low.need, b: w.on.length }));
    }
    if (x.events.length === RUNS) add("vm", missed(x).filter(function (r) { return r.group < 3; }).length, t("dash.vmWhat", { n: RUNS }));
    if (give.middle) add("gifts", size(give.rows, 0), t("ins.giftsLess"));
    const heavy = weight(x, x.base), own = usual(x);
    if (heavy.rows.length) add("size", size(heavy.rows, 0), t("ins.sizeBelow"));
    if (own.length) add("week", size(own, 0), t("ins.weekBelow"));
    if (x.base >= 0 && d.plan && d.captains.length) add("captain", never(x).length, t("dash.captainWhat"));
    return out;
  }
  // The summary's sentence, here and on the dashboard. Null without its data.
  function sentence(d) {
    if (!d.members) return null;
    const x = build(d);
    return complete(x, donations(x)) ? says(lookInto(x)) : null;
  }
  function says(look) { return rich(root.KozI18n.t(look[0].length === 1 ? "ins.lookSaysOne" : "ins.lookSays", { members: count(look[0].length), two: look[1].length })); }
  function count(n) { return root.KozI18n.t(n === 1 ? "ins.oneMember" : "ins.nMembers", { n: n }); }
  // A text with *bold* parts.
  function rich(text) { return text.split("*").map(function (s, i) { return i % 2 ? root.KozUI.make("b", {}, [s]) : s; }); }
  // The summary needs all three: a Duel week, ten Vanguard Marshals and donations.
  function complete(x, give) { return x.base >= 0 && x.events.length === RUNS && !!give.middle; }

  // open: the insight a link asks for, such as "vm". It opens as the dashboard counted it.
  function view(d, open) {
    const UI = root.KozUI, t = root.KozI18n.t;
    const page = UI.make("div", { class: "ins" }, [UI.heading(t("ins.title"))]);
    if (!d.members) { page.append(UI.missing(t("members.missing"))); return page; }
    const box = UI.make("div", { class: "insbody gridpage" });
    page.append(box);
    if (open) { S.open = open; S.who = S.show = null; S.duel = start(); }
    paint(box, d, build(d));
    if (open) root.requestAnimationFrame(function () { const row = box.querySelector("#ins-" + open); if (row) row.scrollIntoView(); });
    return page;
  }

  // Fills the page, and fills it again after a choice.
  function paint(box, d, x) {
    const t = root.KozI18n.t, lang = root.KozI18n.lang();
    const UI = root.KozUI, make = UI.make, G = root.KozGrid, F = root.KozFields, Data = root.KozData;
    const phone = root.matchMedia("(max-width: 480px)").matches;
    const short = function (n) { return n == null ? "–" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "K" : String(Math.round(n)); };
    const whole = function (n) { return n == null ? "–" : Math.round(n).toLocaleString("en-US"); };
    const level = function (v) { return v < 1e6 ? v / 1e3 + "K" : v / 1e6 + "M"; };
    const day = function (v) { return Data.formatStamp(v, lang, true, true); };
    const nth = function (n) { const y = n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"; return t("dash.nth", { n: n }) + (lang === "en" ? y : ""); };
    const of = function (a) { return t("ins.of", { a: a[0], b: a[1] }); };
    const base = x.weeks[x.base];
    const range = function (w, to) { return F.range(w.week, addDays(w.week, to == null ? 5 : to)); };
    const size = function (rows, g) { return rows.filter(function (r) { return r.group === g; }).length; };
    const split = function (rows, titles) { return titles.map(function (title, g) { return [title, rows.filter(function (r) { return r.group === g; })]; }).filter(function (y) { return y[1].length; }); };

    const against = function (r) {
      const top = r.top || Math.max(r.own, r.other) * 1.02;
      return make("span", { class: "against", "aria-hidden": "true" }, [make("i", { style: "width:" + r.own / top * 100 + "%" }), make("b", { style: "left:" + r.other / top * 100 + "%" })]);
    };
    // Up is double or more, right is the same, down is half or less.
    const arrow = function (n) {
      const turn = -90 * Math.max(-1, Math.min(1, Math.log2(Math.max(n, 0.01))));
      const el = make("span", { class: "arrow" + (n <= 0.75 ? " down" : n >= 1.5 ? " up" : ""), "aria-hidden": "true" });
      el.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" style="transform:rotate(' + turn.toFixed(0) + 'deg)"><path d="M3 12h17M13.5 5.5 20 12l-6.5 6.5"/></svg>');
      return el;
    };
    const pair = function (el, text) { return make("span", {}, [el, text]); };
    const barKey = function (own, other) { return [pair(make("i"), own), pair(make("b"), other)]; };

    // Each insight: title, ask (the question), rows, fresh (names that are new, or null when that can't be told), and how it shows.
    const at = Math.max(0, x.weeks.findIndex(function (w) { return w.week === S.duel.week; }));
    const low = lowDuel(x, at, S.duel.mark, S.duel.often);
    const older = x.weeks[at + 1];
    const had = function (w) { return new Set(x.members.filter(function (m) { return known(w.days(m)).length; }).map(function (m) { return m.name; })); };
    const vm = missed(x), give = donations(x), heavy = base ? weight(x, x.base) : { rows: [] }, own = usual(x), turns = never(x);
    const past = base ? x.weeks.findIndex(function (w, i) { return i > x.base && w.on.length >= 5; }) : -1;
    const were = past > 0 ? weight(x, past) : null;
    const first = x.events.length ? day(x.events[0].run) : "";
    const list = [];

    if (x.weeks.length) list.push({
      id: "duel", title: t("ins.duel"), ask: t("ins.duelAsk"), rows: low.rows, card: true,
      fresh: older ? fresh(low.rows.map(function (r) { return { m: r.m }; }), lowDuel(x, at + 1, S.duel.mark, S.duel.often).rows.map(function (r) { return { m: r.m }; }), had(older)) : null,
      says: rich(t(low.need === x.weeks[at].on.length ? "ins.duelSaysAll" : "ins.duelSays", { members: count(low.rows.length), mark: level(S.duel.mark), n: low.need, of: x.weeks[at].on.length })),
      info: [t("ins.duelInfo"), t("ins.duelNote")], heads: [t("ins.avg")], values: function (r) { return [short(r.avg)]; }, width: 190, most: 6, least: 4,
      groups: Array.from(new Set(low.rows.map(function (r) { return r.n; }))).map(function (n) { return [n > 1 && n === x.weeks[at].on.length ? t("ins.allDays", { n: n }) : t(n === 1 ? "ins.oneDay" : "ins.nDays", { n: n }), low.rows.filter(function (r) { return r.n === n; })]; })
    });
    if (x.events.length === RUNS) list.push({
      id: "vm", title: t("ins.vm"), ask: t("ins.vmAsk"), rows: vm, worst: true,
      says: rich(t("ins.vmSays", { members: count(vm.length - size(vm, 3)), n: RUNS, late: size(vm, 3), date: first })),
      info: [t("ins.vmInfo", { n: RUNS, from: first, to: day(x.events[RUNS - 1].run) }), t("ins.vmNote")], heads: [t("ins.last")], width: 195, most: 4,
      values: function (r) { return [r.last ? day(r.last) : t("ins.none")]; },
      groups: split(vm, [t("ins.vmAll", { n: RUNS }), t("ins.vmMost"), t("ins.vmHalf"), t("ins.vmLate", { date: first })])
    });
    if (x.gave) list.push({
      id: "gifts", title: t("ins.gifts"), ask: t("ins.giftsAsk"), rows: give.rows, worst: true, draw: against, key: barKey(t("ins.given"), t("ins.middle", { n: whole(give.middle) })),
      says: rich(t("ins.giftsSays", { members: count(size(give.rows, 0)), more: size(give.rows, 1), date: day(x.gave.opened) })),
      info: [t("ins.giftsInfo"), t("ins.giftsNote", { read: day(x.gave.capturedAt), opened: day(x.gave.opened) })], heads: [t("ins.given")], values: function (r) { return [whole(r.own)]; }, width: 380, most: 2,
      groups: split(give.rows, [t("ins.giftsLess"), t("ins.giftsMore")])
    });
    if (heavy.rows.length) list.push({
      id: "size", title: t("ins.size"), ask: t("ins.sizeAsk"), rows: heavy.rows, worst: true, draw: against, key: barKey(t("ins.theirDay"), t("ins.similarLong")),
      fresh: were ? fresh(heavy.rows, were.rows, were.judged) : null,
      says: rich(t("ins.sizeSays", { members: count(size(heavy.rows, 0)), more: size(heavy.rows, 1) })),
      info: [t("ins.sizeInfo", { week: range(base), n: NEAR }), t("ins.sizeNote")], heads: [t("ins.theirs"), t("ins.similar")], values: function (r) { return [short(r.own), short(r.other)]; }, width: 380, most: 2,
      groups: split(heavy.rows, [t("ins.sizeBelow"), t("ins.sizeAbove")])
    });
    if (own.length) list.push({
      id: "week", title: t("ins.week"), ask: t("ins.weekAsk"), rows: own, worst: true, draw: function (r) { return arrow(r.n); }, key: [pair(arrow(2), t("ins.double")), pair(arrow(1), t("ins.same")), pair(arrow(0.5), t("ins.half"))],
      listed: function (r) { return r.group !== 1; }, // Close to their usual says nothing about someone elsewhere.
      says: rich(t("ins.weekSays", { members: count(size(own, 0)), more: size(own, 2), week: range(base, 4) })),
      info: [t("ins.weekInfo", { week: range(base, 4), n: EARLIER }), t("ins.weekNote")], heads: [t("ins.usual"), range(base, 4)], values: function (r) { return [short(r.other), short(r.own)]; }, width: 320, most: 3,
      groups: split(own, [t("ins.weekBelow"), t("ins.weekClose"), t("ins.weekAbove")])
    });
    if (base && d.plan && d.captains.length) list.push({
      id: "captain", title: t("ins.captain"), ask: t("ins.captainAsk"), rows: turns,
      says: rich(t("ins.captainSays", { members: count(turns.length) })),
      info: [t("ins.captainInfo", { week: range(base), n: RUNS }), t("ins.captainNote", { from: day(root.KozCaptains.history(d.captains).pop().at) })], heads: [t("ins.duelPlace"), t("ins.went"), t("ins.gifts")],
      values: function (r) { return [nth(r.place), of([r.went, r.of]), whole(x.gifts[r.m.name])]; }, width: 380, most: 2,
      groups: split(turns, [t("ins.topThird"), t("ins.topHalf")])
    });

    const act = function (fn) { return function () { fn(); draw(); }; };
    const go = function (id, name) { S.who = name; S.show = name; S.open = id; draw(); const el = box.querySelector("#ins-" + id); el.focus({ preventScroll: true }); el.scrollIntoView({ block: "nearest" }); };

    function names(rows, i, key, line) {
      if (S.show && rows.findIndex(function (r) { return r.m.name === S.show; }) >= CAP) S.all[key] = true;
      const all = !!S.all[key];
      return make("div", {}, [make("ul", {}, (all ? rows : rows.slice(0, CAP)).map(line)),
        rows.length > CAP ? make("button", { type: "button", class: "lk more", id: "ins-more-" + key, "aria-expanded": String(all), onclick: act(function () { S.all[key] = !all; S.show = null; }) }, [t(all ? "ins.less" : "ins.more")]) : null]);
    }
    // As many columns as fit, up to most, and never narrower than least.
    const columns = function (least, most) { return "grid-template-columns:repeat(auto-fill,minmax(min(100%,max(" + least + "px,calc((100% - " + (most - 1) * 12 + "px)/" + most + "))),1fr))"; };
    const cells = function (a) { return a.map(function (y) { return make("span", { class: "cell" }, [y]); }); };

    // Low Duel days only: who this is, their week, and how often they are under the minimum.
    function card(r) {
      const m = r.m, w = x.weeks[at], H = 64;
      const all = known([].concat.apply([], x.weeks.map(function (y) { return y.days(m); })));
      const since = x.weeks[x.weeks.length - 1].week;
      const also = list.filter(function (i) { return i.id !== "duel" && i.rows.some(function (y) { return y.m.name === m.name && (!i.listed || i.listed(y)); }); });
      const shown = function (v) { return v == null ? "–" : v < MINIMUM && short(v) === short(MINIMUM) ? Math.floor(v / 1e4) / 100 + "M" : short(v); };
      const tall = function (v) { return !v ? 0 : v >= MINIMUM ? H : Math.min(H - 3, Math.max(2, Math.round(v / MINIMUM * H))); };
      const days = [0, 1, 2, 3, 4, 5].map(function (i) { return w.on.includes(i) ? w.days(m, [i])[0] : null; });
      const under = function (a, when) { return make("p", {}, [make("b", {}, [of([a.filter(function (v) { return v < MINIMUM; }).length, a.length])]), make("small", {}, [" " + when])]); };
      const age = m.joined ? Math.round((Date.parse(d.members.capturedAt.slice(0, 10)) - Date.parse(m.joined)) / DAY) : null;
      return make("aside", { class: "member" }, [
        make("div", {}, [make("h3", {}, [m.name + " ", make("small", {}, [m.rank])]), age == null ? null : make("p", {}, [make("small", {}, [t(age === 1 ? "ins.oneDayIn" : "ins.daysIn", { n: age })])]),
          make("h4", {}, [t("ins.also")]), make("p", { class: "also" }, !also.length ? [make("small", {}, [t("ins.nothing")])] : also.map(function (i, n) { return make("span", {}, [make("button", { type: "button", class: "lk", id: "ins-go-" + i.id, onclick: function () { go(i.id, m.name); } }, [i.title]), n < also.length - 1 ? ", " : null]); }))]),
        make("div", {}, [make("h4", {}, [t("ins.byDay", { week: range(w) })]), make("div", { class: "graph" }, [
          make("div", { class: "columns" }, [0, 1e6, MINIMUM].map(function (v) { return make("em", { style: "bottom:" + Math.round(v / MINIMUM * H) + "px" }, [make("span", {}, [v ? level(v) : "0"])]); })
            .concat(days.map(function (v) { return make("div", {}, [make("span", { style: "bottom:" + (tall(v) + 2) + "px" }, [shown(v)]), make("i", { style: "height:" + tall(v) + "px" })]); }))),
          make("div", { class: "letters" }, root.KozDuel.DAYS.map(function (k) { return make("span", {}, [t("duel." + k)]); }))])]),
        make("div", {}, [make("h4", {}, [t("ins.under", { mark: level(MINIMUM) })]), under(known(w.days(m)), range(w)), under(all, m.joined && m.joined > since ? t("ins.sinceJoining") : t("ins.since", { date: day(since) }))])
      ]);
    }

    function choices() {
      const pick = function (id, label, value, options, set) { return UI.dropdown({ id: "ins-" + id, label: label, value: String(value), options: options, pick: function (k) { set(k); draw(); } }); };
      const c = S.duel, n = x.weeks[at].on.length, mark = function (v) { return t("ins.below", { mark: level(v) }) + (v === MINIMUM ? " " + t("ins.default") : ""); };
      const changed = at !== 0 || c.mark !== MINIMUM || c.often !== OFTEN;
      return make("div", { class: "picks" }, [
        pick("week", t("duel.week"), x.weeks[at].week, x.weeks.map(function (w) { return { key: w.week, label: range(w) }; }), function (k) { c.week = k; }),
        pick("mark", t("ins.daily"), c.mark, LEVELS.map(function (v) { return { key: String(v), label: mark(v) }; }), function (k) { c.mark = Number(k); }),
        pick("often", t("ins.howOften"), low.need, x.weeks[at].on.map(function (y, i) { return { key: String(i + 1), label: n === 1 ? t("ins.oneDay", { n: 1 }) : i + 1 === n ? t("ins.allDays", { n: n }) : t("ins.orMore", { a: i + 1, b: n }) + (i + 1 === OFTEN ? " " + t("ins.default") : "") }; }), function (k) { c.often = Number(k); }),
        changed ? make("button", { type: "button", class: "lk", id: "ins-reset", onclick: act(function () { S.duel = start(); }) }, [t("ins.reset")]) : null
      ]);
    }

    function detail(i) {
      const chosen = !i.card ? null : i.rows.find(function (r) { return r.m.name === S.who; }) || (phone || !i.groups.length ? null : i.groups[0][1][0]);
      const line = function (r) {
        const on = i.card ? chosen === r : S.who === r.m.name;
        const kids = [make("span", { class: "nm", title: r.m.name }, [r.m.name]), i.fresh && i.fresh.has(r.m.name) ? make("span", { class: "new" }, [t("ins.new")]) : null, i.draw ? i.draw(r) : null, make("span", { class: "vals" }, cells(i.values(r)))];
        return make("li", {}, [i.card ? make("button", { type: "button", class: "who", id: "ins-who-" + r.m.name, "aria-pressed": String(on), onclick: act(function () { S.who = phone && on ? null : r.m.name; }) }, kids) : make("div", { class: "who" + (on ? " here" : "") }, kids), phone && i.card && on ? card(r) : null]);
      };
      return make("div", { class: "detail" }, [
        make("div", { class: "says" }, [make("p", {}, i.says.concat(" ", G.info("ins-" + i.id, i.title, i.info.map(function (y) { return make("p", {}, [y]); })))), i.card ? choices() : i.key ? make("p", { class: "key" }, i.key) : null]),
        chosen && !phone ? make("div", { class: "pin" }, [card(chosen)]) : null,
        i.groups.length ? make("div", { class: "groups " + i.id, style: columns(i.width, i.least ? Math.max(i.least, Math.min(i.most, i.groups.length)) : i.most) }, i.groups.map(function (g, k) {
          return make("section", {}, [make("h3", { class: i.worst && !k && !i.rows.every(function (r) { return r.group; }) ? "worst" : null }, [make("span", {}, [g[0]]), make("span", { class: "lab" }, [make("span", {}, [count(g[1].length)])].concat(cells(i.heads)))]), names(g[1], i, i.id + "-" + k, line)]);
        })) : make("p", { class: "dnone" }, [t("dash.nobody")])
      ]);
    }

    function summary() {
      const both = lookInto(x);
      const cell = function (on, text) { return make("td", { class: on ? "low" : null }, [text]); };
      const body = function (rows, title, key, cls) {
        const all = !!S.all[key];
        return !rows.length ? null : make("tbody", {}, [make("tr", { class: "band" }, [make("th", { colspan: "5", scope: "rowgroup", class: cls }, [title + " ", make("small", {}, [count(rows.length)])])])].concat((all ? rows : rows.slice(0, CAP)).map(function (r) {
          return make("tr", {}, [make("th", { scope: "row" }, [r.m.name]), cell(r.low.duel, of(r.days)), cell(r.low.vm, of(r.away)), cell(r.low.gifts, whole(r.gift)), cell(false, r.m.lastLogin || "–")]);
        }), rows.length > CAP ? make("tr", { class: "tail" }, [make("td", { colspan: "5" }, [make("button", { type: "button", class: "lk more", id: "ins-more-" + key, "aria-expanded": String(all), onclick: act(function () { S.all[key] = !all; }) }, [t(all ? "ins.less" : "ins.more")])])]) : []));
      };
      return make("section", { class: "look" }, [make("h2", {}, [t("ins.look")]), make("p", {}, says(both)),
        make("table", {}, [make("thead", {}, [make("tr", {}, [t("dash.name"), t("ins.under", { mark: level(MINIMUM) }), t("ins.vmMissed"), t("ins.gifts"), t("members.lastLogin")].map(function (h) { return make("th", { scope: "col" }, [h]); }))]), body(both[0], t("ins.lookThree"), "look3", "worst"), body(both[1], t("ins.lookTwo"), "look2")])]);
    }

    function draw() {
      const focus = document.activeElement && document.activeElement.id;
      paint(box, d, x);
      const el = focus && document.getElementById(focus);
      if (el) el.focus({ preventScroll: true });
    }

    G.close();
    const newest = [d.members.capturedAt, d.duelWeeks[0] && d.duelWeeks[0].capturedAt, x.gave && x.gave.capturedAt].concat(d.vanguard.map(function (e) { return e.capturedAt; })).filter(Boolean)
      .sort(function (a, b) { return Date.parse(a) - Date.parse(b); }).pop();
    box.replaceChildren(make("p", { class: "stampline" }, [t("ins.through", { date: day(newest) })]), complete(x, give) ? summary() : "", make("div", { class: "sums" }, list.map(function (i) {
      const on = S.open === i.id;
      return make("div", {}, [make("button", { type: "button", class: "sum", id: "ins-" + i.id, "aria-expanded": String(on), onclick: function () {
        // The row that was clicked stays where it is, though the one above it may have closed.
        const top = this.getBoundingClientRect().top;
        S.open = on ? null : i.id;
        S.show = null;
        draw();
        root.scrollBy(0, box.querySelector("#ins-" + i.id).getBoundingClientRect().top - top);
      } }, [make("b", {}, [i.title]), make("span", { class: "ask" }, [i.ask]), make("span", { class: "moves" }, [i.fresh && i.fresh.size ? make("span", { class: "new" }, [t("ins.nNew", { n: i.fresh.size })]) : null])]), on ? detail(i) : null]);
    })));
  }

  return { view: view, counts: counts, sentence: sentence, build: build, lowDuel: lowDuel, missed: missed, donations: donations, weight: weight, usual: usual, never: never, lookInto: lookInto, fresh: fresh, median: median, MINIMUM: MINIMUM, OFTEN: OFTEN };
});
