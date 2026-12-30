// The one table every page uses: search, filters, sorting, last-updated dates and the same panel look.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozTable = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  // The two choices in the Filters box: past members are left out until asked for, and Joined keeps recent members.
  function belongs(o) {
    const on = o.state.on || {};
    const n = Number(on.joined || 0);
    const now = Date.now();
    return function (r) {
      const name = o.nameOf(r);
      return (on.past || !o.people.past(name)) && (!n || root.KozMembership.within(o.people.joined(name), n, now));
    };
  }

  // Rows that match the search, every chosen filter and the one-off filter from a link, in order.
  function pick(rows, o) {
    const s = o.state;
    const q = (s.q || "").trim().toLowerCase();
    const tests = (o.filters || []).map(function (f) { return chosen(f, s).test; }).concat(o.only ? o.only.test : [], o.people ? belongs(o) : []).filter(Boolean);
    if (o.number && s.number) tests.push(function (r) { return o.number.value(r) === Number(s.number); });
    const col = o.cols.find(function (c) { return c.key === s.sort; }) || o.cols[0];
    return rows.filter(function (r) {
      return tests.every(function (test) { return test(r); }) && (!q || String(o.nameOf(r)).toLowerCase().includes(q));
    }).sort(function (a, b) {
      const x = col.value(a);
      const y = col.value(b);
      // Values that were not captured stay at the bottom in both directions.
      if (x == null && y != null) return 1;
      if (y == null && x != null) return -1;
      if (x != null && x !== y) return (typeof x === "string" ? x.localeCompare(y) : x - y) * s.dir;
      return o.tie ? o.tie(a, b) : 0;
    });
  }

  function chosen(filter, s) {
    const key = (s.on && s.on[filter.key]) || "";
    return filter.options.find(function (x) { return x.key === key; }) || filter.options[0];
  }

  // o.cols: { key, label, value(row), cell(row, value), title(row, value), sub(rows), num, asc, name, info,
  //    mark (small text after the label), divide (a line at its left, where a new group starts),
  //    only(state) (leaves the column out while it has nothing to show) },
  //    info { label, body [elements] } puts an "i" beside the heading that opens a short explanation
  // o: rows, state { q, on { filter: option }, number, size, sort, dir }, nameOf(row), search,
  //    groups [{ label, span }] (titles over groups of columns), number { id, label, value(row) } (a box that keeps one exact number),
  //    people (KozMembership.build: adds the Filters box, with Joined and Past members, for tables with a row per member),
  //    sizes [10, 25] (how many rows to open with, and the other choices; everyone is always one), notes [text or function(state) returning text or null] (under the table, for marks used in it),
  //    filters [{ key, label, options [{ key, label, test }] }], the first option being everyone; only { label, test, clear },
  //    updated [[label, capturedAt]], tools (before the filters), aside (a quiet control beside the date), columns { panel, open, toggled(open) } (a "+ Columns" button at the right end of the header), heading (a title on the same line), pinned() rows of cells shown first, tie(a, b)
  function create(o) {
    const t = root.KozI18n.t;
    const make = root.KozUI.make;
    const s = o.state;
    const filters = make("div", { class: "filters", role: "group", "aria-label": t("table.filters") });
    const add = o.columns ? make("button", { type: "button", class: "add", id: "add-columns", "aria-expanded": "false", "aria-label": t("members.columns"), onclick: function () { open(o.columns.panel.hidden); } }, ["+", make("span", {}, [t("members.columns")])]) : null;
    const head = make("tr");
    const over = o.groups ? make("tr", { class: "groups" }, o.groups.map(function (g, i) { return make("th", { scope: "colgroup", colspan: g.span, class: i ? "divide" : null }, [g.label]); })) : null;
    const size = make("div", { class: "size" });
    const notes = make("div");
    const foot = o.notes || o.sizes ? make("div", { class: "foot" }, [notes, o.sizes ? size : null]) : null;
    const body = make("tbody");
    const wrap = make("div", { class: "tbl" }, [make("table", {}, [make("thead", {}, [over, head]), body])]);
    const bar = make("div", { class: "bar" });
    const infos = {};
    o.cols.forEach(function (c) { if (c.info) infos[c.key] = info(c.info); });
    const more = o.people ? moreFilters() : null;
    const node = make("div", { class: "block" }, [bar, wrap, foot, more ? more.panel : null, o.columns ? o.columns.panel : null].concat(Object.keys(infos).map(function (k) { return infos[k].panel; })));

    // The Filters box: choices few people need often, so one quiet button holds them. It stays open while choosing,
    // and the button says how many are in use.
    function moreFilters() {
      const count = make("b");
      const button = make("button", { type: "button", id: "more-filters", "aria-expanded": "false", onclick: function () { show(panel.hidden); } }, [t("table.filters"), count]);
      const holder = make("div", { class: "dd more" }, [button]);
      holder.close = function () { /* the table closes the box itself */ };
      const set = function (key, value) {
        s.on = Object.assign({}, s.on);
        s.on[key] = value;
        draw();
      };
      const radios = [""].concat(root.KozMembership.RECENT.map(String)).map(function (n) {
        const box = make("input", { type: "radio", name: "joined", id: "joined-" + (n || "all"), onchange: function () { set("joined", n); } });
        return { n: n, box: box, label: make("label", { class: "check" }, [box, n ? t("members.lastDays", { n: n }) : t("members.all")]) };
      });
      // Always listed, so the box looks the same on every table. With nobody to show it is greyed out, at 0.
      const gone = new Set(o.rows.map(o.nameOf).filter(o.people.past)).size;
      const past = make("input", { type: "checkbox", id: "show-past", disabled: gone ? null : "", onchange: function () { set("past", past.checked ? "1" : ""); } });
      const panel = make("div", { class: "pop filterbox", role: "group", "aria-label": t("table.filters"), hidden: "", onkeydown: function (e) { if (e.key === "Escape") { show(false); button.focus(); } } }, [
        make("fieldset", {}, [make("legend", {}, [t("members.joined")])].concat(radios.map(function (r) { return r.label; }))),
        make("label", { class: "check" + (gone ? "" : " none") }, [past, t("members.past"), make("small", {}, [String(gone)])])
      ]);
      function show(yes) {
        panel.hidden = !yes;
        button.setAttribute("aria-expanded", String(yes));
        if (!yes) return;
        if (o.columns) open(false);
        root.KozUI.float(panel, button);
        const at = button.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        panel.style.left = Math.max(0, Math.min(at.left - box.left, node.parentNode.clientWidth - panel.offsetWidth)) + "px";
      }
      function mark() {
        const on = s.on || {};
        const n = (on.joined ? 1 : 0) + (on.past && gone ? 1 : 0);
        count.textContent = n ? String(n) : "";
        holder.classList.toggle("on", n > 0);
        radios.forEach(function (r) { r.box.checked = r.n === (on.joined || ""); });
        past.checked = !!on.past && gone > 0;
      }
      root.KozUI.hold(panel);
      return { panel: panel, holder: holder, show: show, mark: mark };
    }

    function info(x) {
      const title = make("strong", {}, [x.label]);
      const panel = make("div", { class: "pop tip", role: "note", "aria-label": x.label, hidden: "" }, [title].concat(x.body));
      const button = make("button", { type: "button", class: "info", "aria-label": x.label, "aria-expanded": "false", onclick: function () { show(panel.hidden); },
        onkeydown: function (e) { if (e.key === "Escape") show(false); } }, [make("i", { "aria-hidden": "true" }, ["i"])]);
      function show(yes) {
        panel.hidden = !yes;
        button.setAttribute("aria-expanded", String(yes));
        if (!yes) return;
        root.KozUI.float(panel, button);
        const at = button.getBoundingClientRect();
        const box = node.getBoundingClientRect();
        panel.style.left = Math.max(0, Math.min(at.left - box.left, box.width - panel.offsetWidth)) + "px";
      }
      root.KozUI.hold(panel);
      return { panel: panel, button: button, show: show };
    }

    // The panel hangs from the button, wherever the header is on screen.
    function open(yes) {
      const panel = o.columns.panel;
      if (yes && more) more.show(false);
      panel.hidden = !yes;
      add.setAttribute("aria-expanded", String(yes));
      o.columns.toggled(yes);
      if (yes) root.KozUI.float(panel, add);
    }

    function cls(c) { return [c.name ? "name" : c.num ? "num" : "", c.divide ? "divide" : ""].join(" ").trim() || null; }

    // "Showing 10 of 101" beside the choice, so a short table is never taken for the whole list.
    function sizing(shown, all) {
      size.replaceChildren(make("span", {}, [t("table.showing", { n: shown, all: all })]), root.KozUI.dropdown({
        id: "rows", label: t("table.rows"), value: s.size || String(o.sizes[0]),
        options: o.sizes.map(function (n) { return { key: String(n), label: String(n) }; }).concat({ key: "all", label: t("members.all") }),
        pick: function (key) { s.size = key; draw("#rows"); }
      }));
    }

    function draw(focus) {
      const cols = o.cols.filter(function (c) { return !c.only || c.only(s); });
      if (!cols.some(function (c) { return c.key === s.sort; })) { s.sort = cols[0].key; s.dir = cols[0].asc ? 1 : -1; }
      const found = pick(o.rows, o);
      const base = o.people ? o.rows.filter(belongs(o)) : o.rows;
      if (more) more.mark();
      notes.replaceChildren.apply(notes, (o.notes || []).map(function (n) { return typeof n === "function" ? n(s) : n; }).filter(Boolean).map(function (n) { return make("p", {}, [n]); }));
      const shown = o.sizes && s.size !== "all" ? found.slice(0, Number(s.size || o.sizes[0])) : found;
      if (o.sizes) sizing(shown.length, found.length);
      filters.replaceChildren.apply(filters, (o.filters || []).map(function (f) {
        return root.KozUI.dropdown({
          id: "filter-" + f.key, label: f.label, filter: true, value: chosen(f, s).key,
          options: f.options.map(function (x) { return { key: x.key, label: x.label, count: x.test ? base.filter(x.test).length : base.length }; }),
          pick: function (key) { s.on = Object.assign({}, s.on); s.on[f.key] = key; draw("#filter-" + f.key); }
        });
      }).concat(o.only ? [make("button", { type: "button", class: "only", title: t("table.clear"), onclick: o.only.clear }, [o.only.label, make("small", {}, [String(found.length)]), "×"])] : []));
      head.replaceChildren.apply(head, cols.map(function (c) {
        const on = s.sort === c.key;
        const sub = c.sub && c.sub(found);
        return make("th", { scope: "col", class: ((cls(c) || "") + (c.info ? " has-info" : "")).trim() || null, "aria-sort": on ? (s.dir < 0 ? "descending" : "ascending") : "none" }, [
          make("button", { type: "button", "data-sort": c.key, onclick: function () {
            if (on) s.dir *= -1;
            else { s.sort = c.key; s.dir = c.asc ? 1 : -1; }
            draw('[data-sort="' + c.key + '"]');
          } }, [make("span", {}, [c.label, c.mark ? make("small", {}, [" " + c.mark]) : null, make("i", { class: "arrow" + (on ? "" : " off"), "aria-hidden": "true" }, [on && s.dir > 0 ? "▲" : "▼"])]), sub ? make("small", {}, [sub]) : null]),
          infos[c.key] ? infos[c.key].button : null
        ]);
      }).concat(add ? [make("th", { class: "adder" }, [add])] : []));
      const pinned = pins(cols);
      const rows = shown.map(function (r) { return line(r, cols); });
      body.replaceChildren.apply(body, pinned.concat(rows.length ? rows : [make("tr", {}, [make("td", { class: "none", colspan: cols.length + (add ? 1 : 0) }, [t("table.empty")])])]));
      fit(cols);
      if (focus && node.querySelector(focus)) node.querySelector(focus).focus();
    }

    function blank() { return add ? [make("td", { class: "adder" })] : []; }
    function pins(cols) {
      return (o.pinned ? o.pinned() : []).map(function (cells) {
        return make("tr", { class: "pinned" }, cells.map(function (v, i) { return make(i ? "td" : "th", { scope: i ? null : "row", class: cls(cols[i]) }, [v]); }).concat(blank()));
      });
    }
    function line(r, cols) {
      return make("tr", {}, cols.map(function (c) {
        const v = c.value(r);
        const inner = c.cell ? c.cell(r, v) : v == null ? "–" : String(v);
        return make(c.name ? "th" : "td", { scope: c.name ? "row" : null, class: ((cls(c) || "") + (v == null ? " none" : "")).trim() || null, title: c.title ? c.title(r, v) : null }, [inner]);
      }).concat(blank()));
    }

    // How wide each column has to be to keep its heading (with the sort arrow) and every value on one line. Read from
    // a hidden copy holding every row, not only the ones shown, so searching, sorting or paging never moves a column.
    let known = { key: "", need: [], line: 0 };
    function needs(cols) {
      const key = cols.map(function (c) { return c.key; }).join() + "|" + getComputedStyle(wrap).fontSize;
      if (known.key === key) return known.need;
      const top = head.cloneNode(true);
      const copy = make("div", { class: "tbl probe", "aria-hidden": "true" }, [make("table", {}, [make("thead", {}, [top]), make("tbody", {}, pins(cols).concat(o.rows.map(function (r) { return line(r, cols); })))])]);
      node.append(copy);
      const need = Array.from(top.children).map(function (th) { return Math.ceil(th.getBoundingClientRect().width); });
      copy.remove();
      // The search box, filters and date above the table, on one line.
      bar.classList.add("measure");
      const across = Math.ceil(bar.getBoundingClientRect().width);
      bar.classList.remove("measure");
      known = { key: key, need: need, line: across };
      return need;
    }

    // Column widths. The name column takes what its longest name needs. Every other column is as wide as the widest of
    // them needs, and the table is only as wide as its columns, or as the line of controls above it if that is longer.
    // When that is wider than the page, the widest columns keep what they need and the others stay equal, as wide as
    // the room allows. If nothing fits, the table scrolls sideways with the name pinned, each column at the middle
    // one's width unless it needs more. "+ Columns" takes only its own label, and only
    // its "+" when the label would push the table past the page.
    let last = null;
    function fit(cols) {
      last = cols;
      if (!node.isConnected) return;
      const need = needs(cols);
      const room = node.parentNode.clientWidth - 2;
      let own = add ? need[need.length - 1] : 0;
      const list = need.slice(0, cols.length);
      const down = list.slice(cols[0].name && list.length > 1 ? 1 : 0).sort(function (a, b) { return b - a; });
      const sum = function (floor) { return own + list.reduce(function (a, n) { return a + Math.max(n, floor); }, 0); };
      const short = !!add && sum(down[down.length - 1]) > room;
      if (short) own = 34;
      let floor = down[0];
      while (sum(floor) > room && floor > down[down.length - 1]) floor -= 1;
      const scrolls = sum(floor) > room;
      if (scrolls) floor = down[Math.floor(down.length / 2)];
      else while (sum(floor + 1) <= Math.min(known.line, room)) floor += 1;
      const widths = list.map(function (n) { return Math.max(n, floor); }).concat(add ? own : []);
      const total = widths.reduce(function (a, b) { return a + b; }, 0);
      const table = wrap.firstElementChild;
      const group = table.querySelector("colgroup");
      if (group) group.remove();
      table.prepend(make("colgroup", {}, widths.map(function (w) { return make("col", { style: "width:" + w + "px" }); })));
      table.style.width = total + "px";
      wrap.classList.toggle("short", short);
      wrap.classList.toggle("scrolls", scrolls);
      wrap.style.maxWidth = total + 2 + "px";
      // The controls and the date line up with the table's edges.
      node.style.maxWidth = total + 2 + "px";
      stick();
    }

    // A table that scrolls sideways can't use a sticky header, so its header follows the page by hand.
    function stick() {
      const top = head.parentNode;
      const past = wrap.classList.contains("scrolls") ? Math.min(-wrap.getBoundingClientRect().top, wrap.offsetHeight - top.offsetHeight * 2) : 0;
      Array.from(top.querySelectorAll("th")).forEach(function (th) { th.style.transform = past > 0 ? "translateY(" + Math.round(past) + "px)" : ""; });
    }
    function follow() {
      if (node.isConnected) stick();
      else root.removeEventListener("scroll", follow);
    }

    if (o.heading) bar.append(o.heading);
    if (o.search) {
      const input = make("input", { id: o.search, type: "search", autocomplete: "off", placeholder: t("members.search"), "aria-label": t("members.search"), oninput: function (e) { s.q = e.target.value; draw(); } });
      input.value = s.q || "";
      bar.append(input);
    }
    if (o.number) {
      const box = make("input", { id: o.number.id, type: "number", min: "0", step: "1", inputmode: "numeric", placeholder: t("members.all"), oninput: function () {
        s.number = box.value;
        label.classList.toggle("on", box.value !== "");
        draw();
      } });
      const label = make("label", { class: "number" + (s.number ? " on" : "") }, [o.number.label + ":", box]);
      box.value = s.number || "";
      bar.append(label);
    }
    if (o.tools) bar.append(o.tools);
    if ((o.filters && o.filters.length) || o.only) bar.append(filters);
    if (more) bar.append(more.holder);
    const end = make("div", { class: "end" }, [o.aside || null, root.KozUI.updated(o.updated)]);
    bar.append(end);
    draw();
    // Fits once the table is on the page, again when the page changes size, and again when the fonts arrive.
    let page = null;
    const sizes = new ResizeObserver(function () {
      if (!node.isConnected) return;
      if (page !== node.parentNode) { page = node.parentNode; sizes.observe(page); root.addEventListener("scroll", follow, { passive: true }); }
      fit(last);
    });
    sizes.observe(node);
    if (document.fonts) {
      const lettered = function () {
        if (!node.isConnected) return document.fonts.removeEventListener("loadingdone", lettered);
        known.key = "";
        fit(last);
      };
      document.fonts.addEventListener("loadingdone", lettered);
    }
    node.redraw = draw;
    // Closes any open box, for a click anywhere else.
    node.close = function () {
      if (o.columns && !o.columns.panel.hidden) open(false);
      if (more) more.show(false);
      Object.keys(infos).forEach(function (k) { infos[k].show(false); });
    };
    if (o.columns) {
      root.KozUI.hold(o.columns.panel);
      o.columns.panel.addEventListener("keydown", function (e) { if (e.key === "Escape") { open(false); add.focus(); } });
      requestAnimationFrame(function () { if (o.columns.open && node.isConnected) open(true); });
    }
    return node;
  }

  return { create: create, pick: pick };
});
