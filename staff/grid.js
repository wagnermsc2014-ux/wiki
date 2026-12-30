// The table on every page, and the pop-ups, search and title line that go with it. A column's filter sits behind the menu in its own header, choices for the whole table sit behind the button
// at the header's right end, and whatever is switched on shows above the table as a label that can be removed.
// Rules: docs/design/README.md.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozGrid = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  const WIDEST = 180; // What a column gets when there is room for it.
  const GEAR = 44; // The options button's share of the last column.
  const SIZES = [10, 25, 50];
  const states = {}; // What the reader chose in each table, kept while the council is open.
  let live = []; // The tables on the page now.
  let query = ""; // The page's search. It stays when the page changes.
  let arrived = false; // The reader just came to this address, rather than the page being drawn again.
  let open = null; // The pop-up that is showing: { key, box }.
  let listening = false;

  function t(key, vars) { return root.KozI18n.t(key, vars); }
  function make(tag, attrs, kids) { return root.KozUI.make(tag, attrs, kids); }
  function dash(v) { return v == null ? "–" : String(v); }

  // ---- Which rows show, and in what order. o: as for table(). st: its state. q: the search.
  function picked(st, c) { return (st.on && st.on[c.key]) || []; }
  // Several choices in one column widen it, and choices in different columns narrow it.
  function passes(st, r, cols) {
    return cols.every(function (c) {
      const on = picked(st, c);
      return !on.length || c.filter.some(function (x) { return on.includes(x.key) && x.test(r); });
    });
  }
  function current(o, st) { return o.rows.filter(function (r) { return !o.gone || st.past || !o.gone(r); }); }

  // Places count everyone in the scope columns' choices, so searching or filtering by rank never changes them. Ties share one.
  function setPlaces(o, st, rows, filters) {
    const by = o.cols.find(function (c) { return c.key === st.place; });
    const all = rows.filter(function (r) { return by.value(r) != null && passes(st, r, filters.filter(function (c) { return o.place.scope.includes(c.key); })); })
      .sort(function (a, b) { return by.value(b) - by.value(a); });
    rows.forEach(function (r) { r.place = null; });
    all.forEach(function (r, i) { r.place = i && by.value(all[i - 1]) === by.value(r) ? all[i - 1].place : i + 1; });
  }

  function pick(o, st, q, shown) {
    const filters = (shown || o.cols).filter(function (c) { return c.filter && picked(st, c).length; });
    const text = o.find ? String(q || "").trim().toLowerCase() : "";
    let rows = current(o, st);
    if (o.place) setPlaces(o, st, rows, filters);
    rows = rows.filter(function (r) { return passes(st, r, filters) && (!text || r.name.toLowerCase().includes(text)) && (!st.only || st.only.test(r)); });
    if (o.fixed) return rows;
    const c = o.cols.find(function (x) { return x.key === st.sort; }) || o.cols[0];
    return rows.sort(function (a, b) {
      const x = c.value(a);
      const y = c.value(b);
      // Missing values stay last both ways.
      if (x == null || y == null) return x == null ? (y == null ? a.name.localeCompare(b.name) : 1) : -1;
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * st.dir || a.name.localeCompare(b.name);
    });
  }

  // Column widths. need: what each column's text takes, the last one with the options button. Every column is as wide as
  // the others where there is room, up to WIDEST. A table that nearly fills the page fills it, so its edge meets the
  // line under the tabs. above: the widths of the table it lines up with.
  function widths(need, room, above, widest) {
    const total = function (list) { return list.reduce(function (a, b) { return a + b; }, 0); };
    const at = function (least) { return need.map(function (n) { return Math.max(n, least); }); };
    if (above && total(above) <= room) return need.map(function (n, i) { return Math.max(n, above[i] || 0); });
    let least = widest || WIDEST;
    while (least > 0 && total(at(least)) > room) least -= 1;
    const out = at(least);
    const spare = room - total(out);
    return spare > 0 && !above && !widest && spare < room * 0.15 ? out.map(function (w) { return w + spare / out.length; }) : out;
  }

  // ---- Pop-ups: one at a time, on top of everything
  function close(back) {
    if (!open) return;
    const button = document.querySelector('[data-pop="' + open.key + '"]');
    open.box.remove();
    open = null;
    if (!button) return;
    button.setAttribute("aria-expanded", "false");
    if (back) button.focus();
  }

  // A button that opens a box under itself. build() gives what is in the box.
  function popper(key, cls, label, face, build) {
    return make("button", { type: "button", class: cls, "data-pop": key, "aria-label": label, title: label, "aria-expanded": String(!!open && open.key === key), onclick: function () {
      if (open && open.key === key) { close(true); return; }
      close();
      const box = root.KozUI.hold(make("div", { class: "pop over", role: "group", "aria-label": label }, build()));
      document.body.append(box);
      open = { key: key, box: box };
      this.setAttribute("aria-expanded", "true");
      const at = this.getBoundingClientRect();
      const page = document.documentElement;
      box.style.left = Math.max(12, Math.min(at.left, page.clientWidth - box.offsetWidth - 12)) + root.scrollX + "px";
      box.style.top = at.bottom + 6 + root.scrollY + "px";
      box.style.maxHeight = Math.max(240, page.clientHeight - at.bottom - 20) + "px";
      // An explanation opens upward when it doesn't fit below and there is more room above.
      if (cls === "info" && box.offsetHeight > page.clientHeight - at.bottom - 18 && at.top > page.clientHeight - at.bottom) box.style.top = Math.max(0, at.top - 6 - box.offsetHeight + root.scrollY) + "px";
      const first = box.querySelector("input, button");
      if (first) first.focus({ preventScroll: true });
    } }, face);
  }
  // The small i beside a label. label is for screen readers: the box holds only the explanation.
  function info(key, label, kids) { listen(); return popper(key, "info", label, [make("i", { "aria-hidden": "true" }, ["i"])], function () { return kids; }); }

  function check(type, label, on, count, change, name) {
    const box = make("input", { type: type, name: name || null, onchange: function () { change(box.checked); } });
    box.checked = on;
    return make("label", { class: "check" }, [box, make("span", {}, [label]), count == null ? null : make("small", {}, [String(count)])]);
  }
  function choices(legend, kids) { return make("fieldset", {}, [make("legend", {}, [legend])].concat(kids)); }

  function listen() {
    if (listening) return;
    listening = true;
    const outside = function (e) { if (open && !open.box.contains(e.target) && !(e.target.closest && e.target.closest('[data-pop="' + open.key + '"]'))) close(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && open) close(true); });
    root.addEventListener("resize", function () { close(); });
    root.addEventListener("scroll", function () { live.forEach(function (n) { n.stick(); }); }, { passive: true });
    // Text measured before the site's font has loaded is wider, so the tables are measured again when it has.
    if (document.fonts) document.fonts.addEventListener("loadingdone", function () { live.forEach(function (n) { n.measure(); }); });
  }

  // Draws a page with build(). fresh: the reader just came to this address, so a list it names is applied and one from
  // before is dropped. Otherwise the page is the same one drawn again, and keeps what the reader chose.
  function draw(fresh, build) {
    close();
    live.forEach(function (n) { n.stop(); });
    live = [];
    arrived = fresh;
    try { return build(); } finally { arrived = false; }
  }
  function redraw() { live.forEach(function (n) { n.draw(); }); }

  // The page's search, on the tab line. It looks in every table on the page that lists members.
  function search() {
    const box = make("input", { id: "find", type: "search", autocomplete: "off", placeholder: t("members.search"), "aria-label": t("members.search"), oninput: function () { query = box.value; redraw(); } });
    box.value = query;
    return box;
  }
  function clearSearch() {
    query = "";
    const box = document.getElementById("find");
    if (box) box.value = "";
    redraw();
  }

  // ---- The line above a table: what it is, which data, and when that was captured
  function page(cls, kids) { return make("div", { class: "gridpage " + cls }, [root.KozUI.heading("")].concat(kids)); }
  // capturedAt: left out when the line above already gives the date, for a second table from the same capture.
  function line(capturedAt, kids) {
    if (!capturedAt) return make("div", { class: "tline" }, kids);
    const when = root.KozData.formatStamp(capturedAt, root.KozI18n.lang(), true);
    return make("div", { class: "tline" }, kids.concat(make("span", { class: "stampline", title: root.KozData.formatStamp(capturedAt, root.KozI18n.lang()) || null }, [t("grid.updated") + " ", make("span", {}, [when || t("data.noDate")])])));
  }
  function title(text, small) { return make("h2", {}, [text, small ? make("small", {}, [small]) : null]); }

  function sliders() {
    const face = make("span", { class: "sliders" });
    face.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>');
    return face;
  }

  // ---- The table
  // key: its name, for what the reader chose. rows: each has a name. cols: { key, label, value(row), cell(row, value), title(row, value),
  // on: false when it starts hidden, or a function of the state, name, num, asc, member (from fields.js), group, filter [{ key, label, test }], info { label, body }, band, divide, mark, sub }
  // sort: [column, 1 or -1]. fixed: keeps the rows' own order. gone(row): not in the alliance now, so left out until asked for.
  // find: the page's search applies. sections(rows, searching): always in sections, [{ key, label, rows, open, lead }].
  // place: { over [columns], scope [columns] }. pinned: rows of { column key: text or node } that stay on top. pager: false shows every row.
  // notes: [text or function(state)]. empty: what a dash means, when it needs saying. tabs: joined to the table's top.
  // under: the key of the table above it, to line its columns up with. toggle: where Collapse all goes, or it goes with the labels.
  // widest: a lower limit for the columns, for a table that should stay as narrow as its content and never fill the page.
  // begin: { column: [choices] } a table opens with, until the reader changes them.
  // follow: a node kept as wide as the table. only: { label, test }, preset: { column: [choices] }, home: the address without that list.
  function table(o) {
    listen();
    const st = states[o.key] = states[o.key] || { on: Object.assign({}, o.begin), cols: {}, shut: {}, group: "", past: false, size: 25, sort: o.sort ? o.sort[0] : "", dir: o.sort ? o.sort[1] : 1, place: o.sort ? o.sort[0] : "", only: null };
    if (arrived) {
      st.only = null;
      if (o.only || o.preset) { st.on = {}; query = ""; st.group = ""; }
      Object.keys(o.preset || {}).forEach(function (k) { st.on[k] = o.preset[k].slice(); st.cols[k] = true; });
    }
    if (o.only && (arrived || st.only)) st.only = o.only;

    const chips = make("div", { class: "chips" });
    const wrap = make("div", { class: "tbl" });
    const foot = make("div", { class: "foot" });
    const node = make("div", { class: "ptable" }, [chips, o.tabs, wrap, foot]);
    let measured = { key: "", need: [] };
    let wide = 0;

    function shown() { return o.cols.filter(function (c) { return c.name || (c.key in st.cols ? st.cols[c.key] : typeof c.on === "function" ? c.on(st) : c.on !== false); }); }
    function isOpen(x) { return x.key in st.shut ? !st.shut[x.key] : x.open; }
    // A hidden column takes its filter, grouping and sorting with it, so nothing keeps working out of sight.
    function show(c, yes) {
      st.cols[c.key] = yes;
      if (yes) return;
      delete st.on[c.key];
      if (st.group === c.key) st.group = "";
      if (st.sort === c.key) { st.sort = o.sort[0] === c.key ? "name" : o.sort[0]; st.dir = o.sort[0] === c.key ? 1 : o.sort[1]; }
    }
    function group(key) { st.group = key; st.shut = {}; if (key) st.cols[key] = true; }

    function sections(rows) {
      if (o.sections) return o.sections(rows, !!(o.find && query.trim()));
      const c = st.group && o.cols.find(function (x) { return x.key === st.group; });
      if (!c) return null;
      return c.filter.map(function (x) { return { key: x.key, name: x.label, rows: rows.filter(x.test) }; })
        .concat({ key: "none", name: o.other || t("grid.noFile"), rows: rows.filter(function (r) { return !c.filter.some(function (x) { return x.test(r); }); }) })
        .filter(function (x) { return x.rows.length; })
        .map(function (x) { return { key: x.key, rows: x.rows, open: true, label: [make("b", {}, [x.name]), make("small", {}, [String(x.rows.length)])] }; });
    }

    function menu(c) {
      return popper(o.key + "-" + c.key, "kebab" + (picked(st, c).length || st.group === c.key ? " on" : ""), t("grid.menu", { name: c.label }), [make("span", { "aria-hidden": "true" }, ["⋮"])], function () {
        const rows = current(o, st);
        return [
          choices(t("grid.showOnly"), c.filter.map(function (x) {
            return check("checkbox", x.label, picked(st, c).includes(x.key), rows.filter(x.test).length, function (yes) {
              st.on[c.key] = picked(st, c).filter(function (k) { return k !== x.key; }).concat(yes ? [x.key] : []);
              draw();
            });
          })),
          c.group && !o.sections ? check("checkbox", t("grid.groupBy", { name: c.label.toLowerCase() }), st.group === c.key, null, function (yes) { group(yes ? c.key : ""); draw(); }) : null,
          make("button", { type: "button", class: "ghost", onclick: function () { show(c, false); close(); draw(); } }, [t("grid.hide")])
        ];
      });
    }

    function options() {
      return popper(o.key + "-options", "gear", t("grid.options"), [sliders()], function () {
        const row = function (c) { return check("checkbox", c.label + (c.mark ? " " + c.mark : ""), shown().includes(c), null, function (yes) { show(c, yes); draw(); }); };
        const own = o.cols.filter(function (c) { return !c.name && !c.member; });
        const member = o.cols.filter(function (c) { return c.member; });
        const by = o.sections ? [] : o.cols.filter(function (c) { return c.group; });
        const radio = function (key, label) { return check("radio", label, st.group === key, null, function () { group(key); draw(); }, o.key + "-group"); };
        const left = o.gone ? new Set(o.rows.filter(o.gone).map(function (r) { return r.name; })).size : 0;
        return [
          by.length ? choices(t("grid.group"), [radio("", t("grid.nothing"))].concat(by.map(function (c) { return radio(c.key, c.label); }))) : null,
          o.gone ? choices(t("members.title"), [check("checkbox", t("grid.includePast"), st.past, left, function (yes) { st.past = yes; draw(); })]) : null,
          own.length ? choices(t("members.columns"), own.map(row)) : null,
          member.length ? choices(t(own.length ? "grid.memberColumns" : "members.columns"), member.map(row)) : null
        ];
      });
    }

    function chip(label, clear) {
      return make("button", { type: "button", class: "chip", "aria-label": t("grid.remove", { name: label }), onclick: function () {
        close();
        clear();
        // The address may still name a list that is no longer on.
        if (o.home && location.hash !== o.home) history.replaceState(null, "", o.home);
        draw();
      } }, [label, make("span", { "aria-hidden": "true" }, ["×"])]);
    }
    function drawChips(cols, parts) {
      const list = cols.filter(function (c) { return c.filter && picked(st, c).length; }).map(function (c) {
        return chip(c.label + ": " + c.filter.filter(function (x) { return picked(st, c).includes(x.key); }).map(function (x) { return x.label; }).join(", "), function () { delete st.on[c.key]; });
      });
      if (st.only) list.unshift(chip(st.only.label, function () { st.only = null; }));
      if (st.past && o.gone) list.push(chip(t("grid.pastOn"), function () { st.past = false; }));
      if (o.find && query.trim()) list.push(chip(t("grid.nameHas", { q: query.trim() }), clearSearch));
      if (st.group) list.push(chip(t("grid.grouped", { name: o.cols.find(function (c) { return c.key === st.group; }).label.toLowerCase() }), function () { st.group = ""; }));
      let all = null;
      if (parts && parts.length > 1) {
        const any = parts.some(isOpen);
        all = make("button", { type: "button", class: "allw", "aria-expanded": String(any), onclick: function () {
          const mine = o.toggle || chips;
          parts.forEach(function (x) { st.shut[x.key] = any; });
          close();
          draw();
          const again = mine.querySelector(".allw");
          if (again) again.focus();
        } }, [make("span", { class: "tri", "aria-hidden": "true" }), t(any ? "grid.collapse" : "grid.expand")]);
      }
      if (o.toggle) o.toggle.replaceChildren.apply(o.toggle, all ? [all] : []);
      else if (all) list.push(all);
      chips.replaceChildren.apply(chips, list);
    }

    function sortBy(c) {
      if (st.sort === c.key) st.dir *= -1;
      else { st.sort = c.key; st.dir = c.asc ? 1 : -1; }
      if (o.place && o.place.over.includes(c.key)) st.place = c.key;
      close();
      draw();
      const again = wrap.querySelector('[data-sort="' + c.key + '"]');
      if (again) again.focus();
    }
    function headRow(cols) {
      return make("tr", {}, cols.map(function (c) {
        const sorted = !o.fixed && st.sort === c.key;
        const label = [make("span", {}, [sorted ? make("i", { class: "arrow", "aria-hidden": "true" }, [st.dir > 0 ? "▲" : "▼"]) : null, c.label, c.mark ? make("small", {}, [" " + c.mark]) : null]), c.sub ? make("small", {}, [c.sub]) : null];
        return make("th", { scope: "col", class: [c.name ? "name" : "", c.divide ? "divide" : ""].join(" ").trim() || null, "aria-sort": o.fixed ? null : sorted ? (st.dir < 0 ? "descending" : "ascending") : "none" }, [make("div", { class: "hc" }, [
          o.fixed ? make("span", { class: "still" }, [c.label]) : make("button", { type: "button", "data-sort": c.key, onclick: function () { sortBy(c); } }, label),
          c.info ? info(o.key + "-about-" + c.key, c.info.label, c.info.body) : null,
          c.filter ? menu(c) : null,
          // Every heading keeps room for one icon, so a column is as wide with one as without.
          c.info || c.filter ? null : make("span", { class: "slot", "aria-hidden": "true" })
        ])]);
      }).concat(make("th", { class: "gearcell" }, [options()])));
    }
    function bodyRow(r, cols) {
      return make("tr", { class: r.cls || null }, cols.map(function (c) {
        const v = c.value(r);
        const cls = [c.name ? "name" : c.num ? "num" : "", c.divide ? "divide" : "", v == null ? "none" : ""].filter(Boolean).join(" ");
        return make(c.name ? "th" : "td", { scope: c.name ? "row" : null, class: cls || null, title: c.title ? c.title(r, v) : null }, [c.cell ? c.cell(r, v) : dash(v)]);
      }).concat(make("td", { class: "gearcell" })));
    }
    function pinRows(cols) {
      return (o.pinned || []).map(function (p) {
        return make("tr", { class: "pinned" }, cols.map(function (c) {
          const v = p[c.key] == null ? "" : p[c.key];
          return make(c.name ? "th" : "td", { scope: c.name ? "row" : null, class: c.name ? "name" : "num" }, [v.cloneNode ? v.cloneNode(true) : v]);
        }).concat(make("td", { class: "gearcell" })));
      });
    }
    // Headings over a group of columns that belong together.
    function bandRow(cols) {
      if (!cols.some(function (c) { return c.band; })) return null;
      const out = [];
      cols.forEach(function (c) {
        const last = out[out.length - 1];
        if (last && last.band === c.band) last.span += 1;
        else out.push({ band: c.band, span: 1 });
      });
      return make("tr", { class: "groups" }, out.map(function (x, i) { return make("th", { scope: "colgroup", colspan: x.span + (i === out.length - 1 ? 1 : 0), class: i && out[i - 1].band ? "divide" : null }, [x.band || ""]); }));
    }

    function draw() {
      const cols = shown();
      const rows = pick(o, st, query, cols);
      const parts = sections(rows);
      const across = cols.length + 1;
      const body = make("tbody", {}, pinRows(cols));
      const add = function (list, inside) {
        list.forEach(function (r, i) {
          const tr = bodyRow(r, cols);
          if (i % 2) tr.classList.add("alt");
          if (inside) tr.classList.add("in");
          body.append(tr);
        });
      };
      if (parts) parts.forEach(function (x) {
        const yes = isOpen(x);
        if (x.lead) body.append(make("tr", { class: "lead" }, [make("th", { colspan: across }, [make("span", {}, [x.lead])])]));
        body.append(make("tr", { class: "sect" + (yes ? " open" : "") }, [make("th", { colspan: across, scope: "colgroup" }, [make("button", { type: "button", "aria-expanded": String(yes), "data-sect": x.key, onclick: function () {
          st.shut[x.key] = yes;
          close();
          draw();
          wrap.querySelector('[data-sect="' + x.key + '"]').focus({ preventScroll: true });
        } }, [make("span", { class: "tri", "aria-hidden": "true" })].concat(x.label))])]));
        if (yes) add(x.rows, true);
      });
      else add(o.pager === false || !st.size ? rows : rows.slice(0, st.size));
      if (!rows.length) body.append(make("tr", {}, [make("td", { class: "none", colspan: across }, [o.find && query.trim() ? t("grid.noName", { q: query.trim() }) : t("grid.empty")])]));
      const at = wrap.scrollLeft;
      wrap.replaceChildren(make("table", {}, [make("thead", {}, [bandRow(cols), headRow(cols)]), body]));
      drawChips(cols, parts);
      drawFoot(rows.length, !!parts);
      fit();
      wrap.scrollLeft = at;
    }

    function drawFoot(count, whole) {
      const kids = [];
      if (o.pager !== false && !whole && count > SIZES[0]) {
        kids.push(make("div", { class: "size" }, [t("grid.showing"), root.KozUI.dropdown({ id: o.key + "-size", name: t("grid.rows"), value: st.size && st.size < count ? String(st.size) : "0",
          options: SIZES.filter(function (n) { return n < count; }).map(function (n) { return { key: String(n), label: String(n) }; }).concat({ key: "0", label: t("members.all") }), pick: function (k) { st.size = Number(k); draw(); } }), t("grid.of", { n: count })]));
      }
      const notes = (o.notes || []).concat(shown().map(function (c) { return c.note; })).map(function (n) { return typeof n === "function" ? n(st) : n; }).filter(Boolean);
      if (o.empty && Array.from(wrap.querySelectorAll("tbody td")).some(function (d) { return d.textContent === "–"; })) notes.push("– " + o.empty);
      if (notes.length) kids.push(make("div", {}, notes.map(function (n) { return make("p", {}, [n]); })));
      foot.replaceChildren.apply(foot, kids);
    }

    // Measured on a hidden copy with every row, so sorting, searching and paging never move a column.
    function fit() {
      if (!node.isConnected) return;
      const cols = shown();
      const room = node.clientWidth - 2;
      const inside = !!o.sections || !!st.group; // Rows in a section are indented.
      const key = cols.map(function (c) { return c.key; }).join() + getComputedStyle(node).fontSize + inside;
      if (measured.key !== key) {
        const copy = make("div", { class: "tbl probe" }, [make("table", {}, [make("thead", {}, [headRow(cols)]), make("tbody", {}, pinRows(cols).concat(o.rows.map(function (r) { const tr = bodyRow(r, cols); if (inside) tr.classList.add("in"); return tr; })))])]);
        node.append(copy);
        measured = { key: key, need: Array.from(copy.querySelectorAll("thead th")).slice(0, -1).map(function (th, i, all) { return Math.ceil(th.getBoundingClientRect().width) + (i === all.length - 1 ? GEAR : 0); }) };
        copy.remove();
      }
      const above = o.under ? live.find(function (n) { return n.key === o.under; }) : null;
      const out = widths(measured.need, room, above && above.widths, o.widest);
      const total = out.reduce(function (a, b) { return a + b; }, 0);
      node.widths = out.slice();
      out[out.length - 1] -= GEAR;
      const body = wrap.firstElementChild;
      const old = body.querySelector("colgroup");
      if (old) old.remove();
      body.prepend(make("colgroup", {}, out.concat(GEAR).map(function (w) { return make("col", { style: "width:" + w + "px" }); })));
      body.style.width = total + "px";
      wrap.style.maxWidth = foot.style.maxWidth = total + 2 + "px";
      if (o.follow) o.follow.style.width = Math.min(total, room) + 2 + "px";
      wrap.classList.toggle("scrolls", total > room);
      node.stick();
    }

    const watch = new ResizeObserver(function () {
      if (!node.isConnected || node.clientWidth === wide) return;
      wide = node.clientWidth;
      fit();
    });
    node.key = o.key;
    node.draw = draw;
    node.measure = function () { measured.key = ""; fit(); };
    node.stop = function () { watch.disconnect(); };
    // A table that scrolls sideways can't have a sticky header, so its header follows the page by hand.
    node.stick = function () {
      const head = wrap.querySelector("thead");
      const past = wrap.classList.contains("scrolls") ? Math.min(-wrap.getBoundingClientRect().top, wrap.offsetHeight - head.offsetHeight * 2) : 0;
      head.querySelectorAll("th").forEach(function (th) { th.style.transform = past > 0 ? "translateY(" + Math.round(past) + "px)" : ""; });
    };
    live.push(node);
    watch.observe(node);
    draw();
    return node;
  }

  // Swaps a table for another in the same place, such as another week's.
  function retire(node) { live = live.filter(function (n) { return n !== node; }); node.stop(); }

  return { table: table, retire: retire, draw: draw, arriving: function () { return arrived; }, close: close, search: search, page: page, line: line, title: title, info: info, pick: pick, widths: widths };
});
