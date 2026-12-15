(function () {
  const KEY = "koz-council-v1";
  const SESSION = "koz-council-session";
  const STATUS = { ativo: 1, observacao: 1, inativo: 1 };
  const TEMPLATES = {
    infracoes: "data;membro;id;tipo;descricao;print\n10/12/2026;Exemplo;1001;NAP;Ataque dentro do reino;print-nap-01.png\n10/12/2026;Exemplo;1001;Sem doação;Sem doação na semana;print-doacao-01.png\n",
    desempenho: "data;membro;id;rank;poder;abates;castelo;contribuicao;doacoes;tropas;notas\n10/12/2026;Exemplo;1001;R3;1500000;20000;25;5000;120;800000;Leitura da semana\n"
  };

  function t(key, vars) { return KozI18n.t(key, vars); }
  function statLabel(key) { return t("stat." + key); }
  function statKeys() { return ["power", "kills", "castle", "contribution", "donations", "troops"]; }
  function statusLabel(code) {
    if (code === "observacao") return t("status.watch");
    if (code === "inativo") return t("status.inactive");
    if (code === "ativo") return t("status.active");
    return "";
  }
  function fieldsFor(kind) {
    const spec = kind === "infracoes"
      ? [["name", "col.member"], ["gameId", "col.id"], ["date", "col.date"], ["type", "col.type"], ["detail", "col.detail"], ["evidence", "col.evidence"]]
      : [["name", "col.member"], ["gameId", "col.id"], ["date", "col.date"], ["rank", "col.rank"], ["power", "stat.power"], ["kills", "stat.kills"], ["castle", "stat.castle"], ["contribution", "stat.contribution"], ["donations", "stat.donations"], ["troops", "stat.troops"], ["notes", "col.notes"]];
    return spec.map(function (pair) { return [pair[0], t(pair[1])]; });
  }
  function typeList() {
    return ["NAP", t("type.attack"), t("type.event"), t("type.donation"), t("type.idle"), t("type.conduct")];
  }
  function pwText(problems) {
    const list = problems || [];
    if (list.indexOf("mismatch") >= 0) return t("pw.mismatch");
    if (list.indexOf("short") >= 0) return t("pw.short");
    if (list.indexOf("default") >= 0) return t("pw.default");
    return "";
  }
  function langSwitch() {
    const wrap = el("span", { class: "tr" });
    wrap.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9s1.3-6.3 3.8-9z"/></svg>');
    KozI18n.choices().forEach(function (code) {
      wrap.append(el("a", {
        href: "#",
        lang: code,
        translate: "no",
        "data-tl": code,
        onclick: function (e) {
          e.preventDefault();
          KozI18n.setLang(code);
          render();
        }
      }, [KozI18n.NAMES[code]]));
    });
    return wrap;
  }

  let db = null;
  let session = null;
  const ui = {
    route: "",
    notice: null,
    pending: null,
    edit: false,
    stat: "power",
    memberQ: "",
    memberRank: "",
    onlyInfractions: false,
    memberSort: "name",
    memberDir: 1,
    infQ: "",
    infType: ""
  };

  function loadDb() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.officers)) return null;
      data.members = data.members || [];
      data.infractions = data.infractions || [];
      data.imports = data.imports || [];
      return data;
    } catch (e) {
      return null;
    }
  }

  function saveDb() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      return true;
    } catch (e) {
      ui.notice = { type: "err", text: t("err.save") };
      return false;
    }
  }

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION) || "null"); } catch (e) { return null; }
  }

  function writeSession(officer) {
    session = {
      id: officer.id,
      name: officer.name,
      role: officer.role,
      title: officer.title || "",
      mustChangePassword: !!officer.mustChangePassword
    };
    sessionStorage.setItem(SESSION, JSON.stringify(session));
  }

  function bytesToB64(bytes) {
    let s = "";
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s);
  }

  function b64ToBytes(b64) {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  async function hashPassword(password, saltB64) {
    const salt = saltB64 ? b64ToBytes(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" }, key, 256);
    return { salt: bytesToB64(salt), hash: bytesToB64(new Uint8Array(bits)) };
  }

  function sameHash(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }

  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      const v = attrs[k];
      if (v == null || v === false) return;
      if (k === "class") n.className = v;
      else if (k === "htmlFor") n.htmlFor = v;
      else if (k.indexOf("on") === 0 && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    });
    (kids || []).forEach(function (kid) {
      if (kid == null || kid === false) return;
      n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    });
    return n;
  }

  function field(label, control) {
    return el("label", { class: "field" }, [el("span", {}, [label]), control]);
  }

  function fmt(n) {
    if (n == null || !Number.isFinite(Number(n))) return "—";
    const num = Number(n);
    const digits = Math.abs(num - Math.round(num)) < 0.001 ? 0 : 1;
    const loc = KozI18n.lang() === "pt" ? "pt-BR" : KozI18n.lang() === "es" ? "es" : "en-US";
    return new Intl.NumberFormat(loc, { maximumFractionDigits: digits }).format(num);
  }

  function compactNum(n) {
    const loc = KozI18n.lang() === "pt" ? "pt-BR" : KozI18n.lang() === "es" ? "es" : "en-US";
    return new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }

  function deltaNode(n) {
    if (n == null || !Number.isFinite(n)) return document.createTextNode("—");
    const cls = n > 0 ? "up" : n < 0 ? "down" : "";
    return el("span", { class: cls }, [(n > 0 ? "+" : "") + fmt(n)]);
  }

  function fmtDate(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : (iso ? String(iso) : "—");
  }

  function isoDaysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function route() {
    const parts = (location.hash || "#/painel").replace(/^#/, "").split("/").filter(Boolean);
    return { name: parts[0] || "painel", id: decodeURIComponent(parts[1] || "") };
  }

  function rankBadge(rank) {
    if (!rank) return el("span", { class: "badge" }, [t("status.none")]);
    return el("span", { class: "badge " + String(rank).toLowerCase() }, [rank]);
  }

  function memberByName(name) {
    return db.members.find(function (m) { return KozStore.normName(m.name) === KozStore.normName(name); }) || null;
  }

  function honorBadge(value) {
    const named = KozAuth.namedText(value);
    if (!named) return null;
    return el("span", { class: "badge office" }, [KozI18n.titleName(named)]);
  }

  function honorBadges(person) {
    if (!person) return [];
    return [honorBadge(person.title), honorBadge(person.posto), honorBadge(person.cargo), honorBadge(person.honra)];
  }

  function statusBadge(status) {
    return el("span", { class: "badge " + (status || "") }, [statusLabel(status) || t("status.active")]);
  }

  function notice() {
    if (!ui.notice) return null;
    return el("div", { class: "alert " + (ui.notice.type === "err" ? "err" : "ok"), role: ui.notice.type === "err" ? "alert" : "status" }, [ui.notice.text]);
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  async function readTextFile(file) {
    const buf = await file.arrayBuffer();
    const utf = new TextDecoder("utf-8").decode(buf);
    if (!utf.includes("\uFFFD")) return utf;
    try {
      const latin = new TextDecoder("windows-1252").decode(buf);
      const utfBad = (utf.match(/\uFFFD/g) || []).length;
      const latinBad = (latin.match(/\uFFFD/g) || []).length;
      return latinBad < utfBad ? latin : utf;
    } catch (e) {
      return utf;
    }
  }

  function councilError(err) {
    if (err && err.message === "bad-json") return t("err.json");
    if (err && err.message === "no-r5") return t("err.noR5");
    return t("err.copy");
  }

  function reasonLabel(code) {
    return t("reason." + code) === "reason." + code ? code : t("reason." + code);
  }

  function go(hash, message, type) {
    if (location.hash !== hash) location.hash = hash;
    if (message) ui.notice = { type: type || "ok", text: message };
    render();
  }

  function logout() {
    session = null;
    sessionStorage.removeItem(SESSION);
    ui.notice = null;
    render();
  }

  function downloadCopy() {
    const payload = structuredClone(db);
    payload.exportedAt = new Date().toISOString();
    payload.exportedBy = session ? session.name : "";
    download("koz-conselho-" + KozStore.todayIso() + ".json", JSON.stringify(payload, null, 2), "application/json");
  }

  function pickFile(accept, cb) {
    const input = el("input", { type: "file", accept: accept });
    input.addEventListener("change", function () {
      const file = input.files && input.files[0];
      if (file) cb(file);
    });
    input.click();
  }

  async function onCouncilFile(file, mode) {
    try {
      const incoming = KozStore.parseCouncil(await readTextFile(file));
      if (mode === "load") {
        db = incoming;
        saveDb();
        ui.notice = { type: "ok", text: t("copy.loaded") };
        render();
        return;
      }
      if (mode === "replace") {
        const ok = confirm(t("copy.confirmReplace", { members: incoming.members.length, infractions: incoming.infractions.length }));
        if (!ok) return;
        const me = session;
        db = incoming;
        saveDb();
        const still = db.officers.find(function (o) { return KozStore.normName(o.name) === KozStore.normName(me.name); });
        if (still) {
          writeSession(still);
          ui.notice = { type: "ok", text: t("copy.replaced") };
        } else {
          session = null;
          sessionStorage.removeItem(SESSION);
          ui.notice = { type: "ok", text: t("copy.replacedOut") };
        }
        render();
        return;
      }
      const okMerge = confirm(t("copy.confirmMerge"));
      if (!okMerge) return;
      db = KozStore.mergeDb(db, incoming);
      const me = db.officers.find(function (o) { return o.id === session.id; }) || db.officers.find(function (o) { return KozStore.normName(o.name) === KozStore.normName(session.name); });
      if (me) writeSession(me);
      saveDb();
      ui.notice = { type: "ok", text: t("copy.merged", { members: db.members.length, infractions: db.infractions.length }) };
      render();
    } catch (err) {
      ui.notice = { type: "err", text: councilError(err) };
      render();
    }
  }

  function syncBar() {
    return el("div", { class: "sync" }, [
      el("p", {}, [t("sync.text")]),
      el("div", { class: "row" }, [
        el("button", { type: "button", class: "primary", onclick: downloadCopy }, [t("sync.download")]),
        el("button", { type: "button", class: "ghost", onclick: function () { pickFile("application/json,.json", function (f) { onCouncilFile(f, "merge"); }); } }, [t("sync.merge")])
      ])
    ]);
  }

  function banner(innerWho) {
    return el("header", { class: "banner" }, [
      el("img", { src: "../assets/koz-chaos-logo.png", alt: "" }),
      el("div", { class: "brand" }, [
        el("b", {}, [t("brand")]),
        el("span", {}, [t("brand.sub")]),
        langSwitch(),
        el("div", {}, [el("a", { class: "quiet", href: "../" }, [t("nav.back")])])
      ]),
      innerWho || null
    ]);
  }

  function shell(main) {
    const current = route().name === "aliado" ? "aliados" : route().name;
    const links = [["painel", t("nav.dashboard")], ["aliados", t("nav.allies")], ["infracoes", t("nav.infractions")]];
    if (session.role === "R5") links.push(["oficiais", t("nav.officers")]);
    const nav = el("nav", { class: "nav", "aria-label": t("nav.aria") }, links.map(function (pair) {
      const a = el("a", { href: "#/" + pair[0] }, [pair[1]]);
      if (pair[0] === current) a.setAttribute("aria-current", "page");
      return a;
    }));
    const who = el("div", { class: "who" }, [
      rankBadge(session.role)
    ].concat(honorBadges(session), honorBadges(memberByName(session.name)), [
      el("span", { class: "who-name" }, [session.name]),
      el("a", { href: "#/conta" }, [t("nav.password")]),
      el("button", { type: "button", class: "ghost", onclick: logout }, [t("nav.signOut")])
    ]));
    const frag = document.createDocumentFragment();
    frag.append(banner(who), nav, el("main", { class: "page", id: "conteudo" }, [notice(), syncBar(), main]));
    return frag;
  }

  function viewGate() {
    const create = el("form", { class: "card stack", onsubmit: onCreate }, [
      el("h2", {}, [t("gate.createTitle")]),
      el("p", { class: "lead" }, [t("gate.createLead")]),
      field(t("gate.r5name"), el("input", { name: "name", autocomplete: "username", required: true, maxlength: "80" })),
      field(t("gate.password"), el("input", { name: "password", type: "password", autocomplete: "new-password", required: true, minlength: "6" })),
      field(t("gate.confirm"), el("input", { name: "confirm", type: "password", autocomplete: "new-password", required: true, minlength: "6" })),
      el("button", { class: "primary", type: "submit" }, [t("gate.create")])
    ]);
    const load = el("div", { class: "card stack" }, [
      el("h2", {}, [t("gate.loadTitle")]),
      el("p", { class: "lead" }, [t("gate.loadLead")]),
      el("button", { type: "button", class: "primary", onclick: function () { pickFile("application/json,.json", function (f) { onCouncilFile(f, "load"); }); } }, [t("gate.load")])
    ]);
    return el("div", { class: "gate" }, [
      banner(),
      el("main", {}, [
        el("div", { class: "stack" }, [
          notice(),
          el("div", {}, [
            el("h1", {}, [t("gate.title")]),
            el("p", { class: "lead" }, [t("gate.lead")])
          ]),
          el("div", { class: "gate-grid" }, [create, load])
        ])
      ])
    ]);
  }

  async function onCreate(e) {
    e.preventDefault();
    if (loadDb()) {
      db = loadDb();
      ui.notice = { type: "err", text: t("gate.exists") };
      render();
      return;
    }
    const fd = new FormData(e.target);
    const name = String(fd.get("name") || "").trim();
    const password = String(fd.get("password") || "");
    if (!name || password.length < 6 || password !== fd.get("confirm")) {
      ui.notice = { type: "err", text: t("gate.badCreate") };
      render();
      return;
    }
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    const hashed = await hashPassword(password);
    db = KozStore.emptyDb();
    db.officers.push({ id: KozStore.newId(), name: name, role: "R5", salt: hashed.salt, hash: hashed.hash, passAt: new Date().toISOString() });
    saveDb();
    writeSession(db.officers[0]);
    go("#/painel", t("gate.created"));
  }

  function viewLogin() {
    return el("div", { class: "gate" }, [
      banner(),
      el("main", {}, [
        el("form", { class: "card stack", autocomplete: "off", style: "width:min(460px,100%)", onsubmit: onLogin }, [
          notice(),
          el("h1", {}, [t("login.title")]),
          el("p", { class: "lead" }, [t("login.lead")]),
          field(t("login.nick"), el("input", { name: "council-nick", type: "text", autocomplete: "off", autocapitalize: "none", spellcheck: "false", required: true, "aria-autocomplete": "none" })),
          field(t("login.password"), el("input", { name: "council-secret", type: "password", autocomplete: "off", required: true })),
          el("button", { class: "primary", type: "submit" }, [t("login.submit")])
        ])
      ])
    ]);
  }

  async function onLogin(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const officer = KozAuth.findOfficer(db, fd.get("council-nick"), KozStore);
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    const allowed = await KozAuth.credentialsMatch(officer, String(fd.get("council-secret") || ""));
    if (!allowed) {
      ui.notice = { type: "err", text: t("login.bad") };
      render();
      return;
    }
    writeSession(officer);
    if (officer.mustChangePassword) {
      ui.notice = null;
      if (location.hash !== "#/bem-vindo") location.hash = "#/bem-vindo";
      render();
      return;
    }
    go("#/painel", t("login.back", { name: officer.name }));
  }

  function viewWelcome() {
    const me = db.officers.find(function (o) { return o.id === session.id; }) || session;
    return el("div", { class: "gate" }, [
      banner(),
      el("main", {}, [
        el("form", { class: "card stack", style: "width:min(480px,100%)", onsubmit: onWelcome }, [
          notice(),
          el("div", { class: "row" }, [rankBadge(me.role)].concat(honorBadges(me), honorBadges(memberByName(me.name)))),
          el("h1", {}, [t("welcome.title", { name: me.name })]),
          el("p", { class: "lead" }, [me.title ? t("welcome.leadTitle", { role: me.role, title: KozI18n.titleName(me.title) }) : t("welcome.lead", { role: me.role })]),
          field(t("welcome.new"), el("input", { name: "next", type: "password", autocomplete: "new-password", required: true, minlength: "8" })),
          field(t("welcome.confirm"), el("input", { name: "confirm", type: "password", autocomplete: "new-password", required: true, minlength: "8" })),
          el("div", { class: "row" }, [
            el("button", { class: "primary", type: "submit" }, [t("welcome.submit")]),
            el("button", { type: "button", class: "ghost", onclick: logout }, [t("nav.signOut")])
          ])
        ])
      ])
    ]);
  }

  async function onWelcome(e) {
    e.preventDefault();
    const me = db.officers.find(function (o) { return o.id === session.id; });
    const fd = new FormData(e.target);
    const btn = e.target.querySelector("button.primary");
    if (btn) btn.disabled = true;
    const result = await KozAuth.setPassword(me, String(fd.get("next") || ""), String(fd.get("confirm") || ""));
    if (!result.ok) {
      ui.notice = { type: "err", text: pwText(result.problems) };
      render();
      return;
    }
    saveDb();
    writeSession(me);
    go("#/painel", t("welcome.ok", { name: me.name }));
  }

  function bars(items) {
    if (!items.length) return el("p", { class: "mute" }, [t("empty.none")]);
    const max = items.reduce(function (m, item) { return Math.max(m, item.count); }, 1);
    return el("div", {}, [
      el("p", { class: "scale" }, [t("dash.scaleTo", { max: fmt(max) })]),
      el("ul", { class: "bars" }, items.map(function (item) {
        const i = document.createElement("i");
        const width = item.count > 0 ? Math.max(4, Math.round(item.count / max * 100)) : 0;
        i.style.width = width + "%";
        const label = item.href ? el("a", { href: item.href, class: "name" }, [item.label]) : el("span", { class: "name" }, [item.label]);
        return el("li", {}, [label, el("b", {}, [String(item.count)]), el("span", { class: "bar" }, [i])]);
      }))
    ]);
  }

  function memberById(id) {
    return db.members.find(function (m) { return m.id === id; }) || null;
  }

  function viewPainel() {
    const since = isoDaysAgo(30);
    const recent = KozStore.tally(db, since);
    const all = KozStore.tally(db);
    const power = db.members.reduce(function (sum, m) {
      const stat = KozStore.currentStat(m, "power");
      return sum + (stat ? stat.value : 0);
    }, 0);
    const byMember = recent.byMember.slice(0, 8).map(function (row) {
      const m = memberById(row.memberId);
      return { label: m ? m.name : t("removed"), count: row.count, href: m ? "#/aliado/" + m.id : "" };
    });
    const stale = db.members.filter(function (m) {
      if (m.status === "inativo") return false;
      const snaps = (m.snapshots || []).slice().sort(KozStore.cmpSnap);
      return !snaps.length || snaps[snaps.length - 1].date < isoDaysAgo(7);
    });
    const readings = [];
    db.members.forEach(function (m) {
      (m.snapshots || []).forEach(function (s) { readings.push({ member: m, snap: s }); });
    });
    readings.sort(function (a, b) { return String(b.snap.at || "").localeCompare(String(a.snap.at || "")); });
    return el("div", {}, [
      weeklyBoard(),
      el("h1", {}, [t("dash.title")]),
      el("p", { class: "lead" }, [t("dash.lead")]),
      el("div", { class: "kpis" }, [
        kpi(t("dash.allies"), String(db.members.length), t("dash.active", { n: db.members.filter(function (m) { return m.status !== "inativo"; }).length })),
        kpi(t("dash.power"), fmt(power), t("dash.powerHint")),
        kpi(t("dash.infra30"), String(recent.total), t("dash.history", { n: all.total })),
        kpi(t("dash.stale"), String(stale.length), t("dash.staleHint"))
      ]),
      performanceBoard(),
      el("div", { class: "split", style: "margin-top:16px" }, [
        el("section", { class: "card" }, [
          el("h2", {}, [t("dash.byType")]),
          bars(recent.byType.map(function (t) { return { label: t.type, count: t.count }; }))
        ]),
        el("section", { class: "card" }, [
          el("h2", {}, [t("dash.byAlly")]),
          bars(byMember)
        ])
      ]),
      el("section", {}, [
        el("h2", {}, [t("dash.readings")]),
        readings.length ? miniReadings(readings.slice(0, 8)) : el("p", { class: "mute" }, [t("dash.noReadings")])
      ]),
      el("section", {}, [
        el("h2", {}, [t("dash.imports")]),
        importList(db.imports.slice(0, 6))
      ])
    ]);
  }

  function performanceBoard() {
    const keys = ["power", "kills", "contribution"];
    const key = keys.indexOf(ui.stat) >= 0 ? ui.stat : "power";
    const tabs = el("div", { class: "tabs", role: "tablist" }, keys.map(function (stat) {
      return el("button", {
        type: "button",
        class: "ghost",
        role: "tab",
        "aria-pressed": key === stat ? "true" : "false",
        onclick: function () { ui.stat = stat; render(); }
      }, [statLabel(stat)]);
    }));
    const rows = db.members.map(function (m) {
      const stat = KozStore.currentStat(m, key);
      if (!stat) return null;
      return { member: m, stat: stat, series: KozStore.statSeries(m, key) };
    }).filter(Boolean).sort(function (a, b) {
      return b.stat.value - a.stat.value || a.member.name.localeCompare(b.member.name);
    });
    const shown = rows.slice(0, 8);
    const peak = shown.reduce(function (m, row) { return Math.max(m, row.stat.value); }, 0);
    const anySpark = shown.some(function (row) { return row.series.length >= 2; });
    const avg = KozStore.allianceAverage(db, key);
    return el("section", { class: "card", style: "margin-top:16px" }, [
      el("h2", {}, [t("dash.compare")]),
      el("p", { class: "lead" }, [t("dash.compareLead")]),
      tabs,
      rows.length ? el("p", { class: "mute" }, [t("dash.showing", { n: shown.length, of: rows.length })]) : null,
      avg != null ? el("p", { class: "mute" }, [t("ally.avg", { n: fmt(avg) })]) : null,
      rows.length ? compareList(shown, peak, anySpark) : el("p", { class: "mute" }, [t("dash.noReadings")])
    ]);
  }

  function compareList(rows, peak, anySpark) {
    const scale = el("div", { class: "scale-row" }, [
      anySpark ? el("span", { class: "spark-gap", "aria-hidden": "true" }) : null,
      el("span", { class: "scale" }, [
        el("span", {}, ["0"]),
        el("span", {}, [compactNum(peak / 2)]),
        el("span", {}, [compactNum(peak)])
      ])
    ]);
    const list = el("ul", { class: "compare" }, rows.map(function (row, index) {
      const mine = session && KozStore.normName(session.name) === KozStore.normName(row.member.name);
      const cls = [index === 0 ? "lead" : "", mine ? "mine" : "", row.member.status === "inativo" ? "inativo" : ""].filter(Boolean).join(" ");
      const width = peak > 0 && row.stat.value > 0 ? Math.max(4, Math.round(row.stat.value / peak * 100)) : 0;
      const i = document.createElement("i");
      i.style.width = width + "%";
      return el("li", { class: cls }, [
        el("a", { href: "#/aliado/" + row.member.id }, [row.member.name]),
        el("b", { class: "value" }, [
          el("span", {}, [fmt(row.stat.value)]),
          row.stat.delta != null ? deltaNode(row.stat.delta) : null
        ]),
        el("div", { class: "lane" }, [
          anySpark ? (sparkSvg(row.series) || el("span", { class: "spark", "aria-hidden": "true" })) : null,
          el("span", { class: "track", title: row.member.name + ": " + fmt(row.stat.value) }, [i])
        ])
      ]);
    }));
    return el("div", { class: anySpark ? "compare-wrap" : "compare-wrap nospark" }, [scale, list]);
  }

  function sparkSvg(points) {
    if (!points || points.length < 2) return null;
    const ns = "http://www.w3.org/2000/svg";
    const w = 72, h = 28, pad = 3;
    const vals = points.map(function (p) { return p.value; });
    const min = Math.min.apply(null, vals);
    const max = Math.max.apply(null, vals);
    const span = max - min || 1;
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("class", "spark");
    svg.setAttribute("aria-hidden", "true");
    const coords = points.map(function (p, i) {
      const x = pad + (i / (points.length - 1)) * (w - pad * 2);
      const y = pad + (1 - (p.value - min) / span) * (h - pad * 2);
      return [x, y];
    });
    const poly = document.createElementNS(ns, "polyline");
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", "currentColor");
    poly.setAttribute("stroke-width", "2");
    poly.setAttribute("stroke-linejoin", "round");
    poly.setAttribute("stroke-linecap", "round");
    poly.setAttribute("points", coords.map(function (pair) { return pair[0].toFixed(1) + "," + pair[1].toFixed(1); }).join(" "));
    svg.appendChild(poly);
    const last = coords[coords.length - 1];
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", last[0].toFixed(1));
    dot.setAttribute("cy", last[1].toFixed(1));
    dot.setAttribute("r", "2.5");
    svg.appendChild(dot);
    return svg;
  }

  function weeklyBoard() {
    const rows = KozAuth.WEEKLY || [];
    ui.weeklyRows = rows.map(function (row) {
      const member = memberByName(row.name);
      const mine = session && KozStore.normName(session.name) === KozStore.normName(row.name);
      return {
        key: String(row.rank),
        rank: row.rank,
        name: row.name,
        href: member ? "#/aliado/" + member.id : "",
        nobility: row.nobility ? KozI18n.titleName(row.nobility) : "",
        pointsLabel: fmt(row.points),
        mine: mine
      };
    });
    const table = el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          colHead(t("dash.rank"), "rank"),
          colHead(t("allies.name"), "primary"),
          colHead(t("dash.nobility")),
          colHead(t("dash.points"), "num")
        ])]),
        el("tbody", {}, rows.map(function (row) {
          const member = memberByName(row.name);
          const mine = session && KozStore.normName(session.name) === KozStore.normName(row.name);
          return el("tr", { class: mine ? "mine" : "" }, [
            td(t("dash.rank"), el("span", { class: row.rank <= 3 ? "rank-mark podium" : "rank-mark" }, [String(row.rank)]), "rank"),
            td(t("allies.name"), member ? el("a", { href: "#/aliado/" + member.id }, [row.name]) : row.name, "primary"),
            td(t("dash.nobility"), row.nobility ? KozI18n.titleName(row.nobility) : "—", "wide"),
            td(t("dash.points"), fmt(row.points), "num")
          ]);
        }))
      ])
    ]);
    const list = window.KozUI ? el("div", { id: "weekly-virtual" }) : table;
    return el("section", { class: "card weekly", id: "ranking-semanal" }, [
      el("h2", {}, [t("dash.weekly")]),
      el("p", { class: "lead" }, [t("dash.weeklyLead")]),
      list,
      weeklyTopChart(rows)
    ]);
  }

  function weeklyTopChart(rows) {
    const top = (rows || []).filter(function (row) { return row.rank >= 1 && row.rank <= 20; })
      .sort(function (a, b) { return a.rank - b.rank; });
    ui.topRows = top.map(function (row) {
      return {
        rank: row.rank,
        name: row.name,
        label: row.rank + "  " + row.name,
        points: row.points,
        pointsLabel: fmt(row.points)
      };
    });
    return el("div", { class: "weekly-chart" }, [
      el("h3", {}, [t("dash.top20")]),
      el("p", { class: "lead" }, [t("dash.top20Lead")]),
      top.length ? el("div", { id: "vs-top-chart" }) : el("p", { class: "mute" }, [t("dash.noReadings")])
    ]);
  }

  function growBar(bar, width) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      bar.style.width = width;
      return;
    }
    bar.style.width = "0%";
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        bar.style.width = width;
      });
    });
  }

  function kpi(label, value, hint) {
    return el("article", { class: "kpi" }, [el("span", {}, [label]), el("b", {}, [value]), el("span", { class: "mute" }, [hint])]);
  }

  function miniReadings(rows) {
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          colHead(t("ally"), "primary"),
          colHead(t("when")),
          colHead(t("stat.power"), "num"),
          colHead(t("stat.kills"), "num"),
          colHead(t("stat.contribution"), "num"),
          colHead(t("officer"))
        ])]),
        el("tbody", {}, rows.map(function (row) {
          const s = row.snap;
          return el("tr", {}, [
            td(t("ally"), el("a", { href: "#/aliado/" + row.member.id }, [row.member.name]), "primary"),
            td(t("when"), fmtDate(s.date)),
            td(t("stat.power"), fmt(s.power), "num"),
            td(t("stat.kills"), fmt(s.kills), "num"),
            td(t("stat.contribution"), fmt(s.contribution), "num"),
            td(t("officer"), s.by || "—")
          ]);
        }))
      ])
    ]);
  }

  function colHead(label, kind) {
    return el("th", { scope: "col", class: kind || "" }, [label]);
  }

  function td(label, kid, kind) {
    const attrs = { "data-l": label || "" };
    if (kind) attrs.class = kind;
    return el("td", attrs, [kid]);
  }

  function importList(records) {
    if (!records.length) return el("p", { class: "mute" }, [t("empty.imports")]);
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          colHead(t("file"), "primary"),
          colHead(t("when")),
          colHead(t("kind")),
          colHead(t("added"), "num"),
          colHead("", "actions")
        ])]),
        el("tbody", {}, records.map(function (rec) {
          return el("tr", {}, [
            td(t("file"), rec.filename || "—", "primary"),
            td(t("when"), fmtDate(String(rec.at || "").slice(0, 10))),
            td(t("kind"), rec.kind === "infracoes" ? t("kind.infra") : t("kind.perf")),
            td(t("added"), String(rec.added || 0), "num"),
            td("", el("button", { type: "button", class: "ghost", onclick: function () { undo(rec.id); } }, [t("undo")]), "actions")
          ]);
        }))
      ])
    ]);
  }

  function undo(id) {
    const rec = db.imports.find(function (i) { return i.id === id; });
    if (!rec) return;
    if (!confirm(t("undo.confirm", { name: rec.filename || t("dash.imports") }))) return;
    const result = KozStore.undoImport(db, id);
    saveDb();
    ui.notice = { type: "ok", text: t("undo.done", { infra: result.removedInfractions, snaps: result.removedSnapshots }) };
    render();
  }

  function viewAliados() {
    let list = db.members.slice();
    if (ui.memberRank === "none") list = list.filter(function (m) { return !m.rank; });
    else if (ui.memberRank) list = list.filter(function (m) { return m.rank === ui.memberRank; });
    if (ui.onlyInfractions) list = list.filter(function (m) { return KozStore.countFor(db, m.id) > 0; });
    const q = KozStore.normName(ui.memberQ);
    if (q) list = list.filter(function (m) { return KozStore.normName(m.name).includes(q) || KozStore.normName(m.gameId).includes(q); });
    list.sort(compareMembers);
    const rank = el("select", { id: "member-rank", onchange: function (e) { ui.memberRank = e.target.value; render(); } }, [
      el("option", { value: "" }, [t("allies.allRanks")])
    ]);
    ["R5", "R4", "R3", "R2", "R1"].forEach(function (r) {
      const o = el("option", { value: r }, [r]);
      if (ui.memberRank === r) o.selected = true;
      rank.append(o);
    });
    const none = el("option", { value: "none" }, [t("status.none")]);
    if (ui.memberRank === "none") none.selected = true;
    rank.append(none);
    const only = el("input", { type: "checkbox", id: "only-inf", onchange: function (e) { ui.onlyInfractions = e.target.checked; render(); } });
    only.checked = ui.onlyInfractions;
    const sortKeys = ["name", "rank", "power", "kills", "contribution", "infractions"];
    const sortLabels = {
      name: t("allies.name"),
      rank: t("col.rank"),
      power: t("stat.power"),
      kills: t("stat.kills"),
      contribution: t("stat.contribution"),
      infractions: t("nav.infractions")
    };
    const sort = el("select", { id: "member-sort", "aria-label": t("list.sort"), onchange: function (e) {
      const key = e.target.value;
      if (ui.memberSort !== key) {
        ui.memberSort = key;
        ui.memberDir = key === "name" ? 1 : -1;
        render();
      }
    } }, sortKeys.map(function (key) {
      const o = el("option", { value: key }, [sortLabels[key]]);
      if (ui.memberSort === key) o.selected = true;
      return o;
    }));
    return el("div", {}, [
      el("h1", {}, [t("allies.title")]),
      el("p", { class: "lead" }, [t("allies.lead")]),
      importer("desempenho"),
      el("div", { class: "filters" }, [
        el("input", { id: "member-q", type: "search", placeholder: t("allies.search"), value: ui.memberQ, "aria-label": t("allies.searchLabel"), oninput: function (e) { ui.memberQ = e.target.value; render(); } }),
        rank,
        el("div", { class: "sort-tools" }, [
          sort,
          el("button", { type: "button", class: "ghost", "aria-label": t("list.flip"), onclick: function () { ui.memberDir *= -1; render(); } }, [ui.memberDir < 0 ? "↓" : "↑"])
        ]),
        el("label", { class: "row" }, [only, t("allies.withInfra")]),
        el("a", { class: "primary", href: "#/aliado/novo", style: "display:inline-flex;align-items:center;text-decoration:none;color:#fff7ef;padding:0 14px;border-radius:8px;min-height:44px" }, [t("allies.new")])
      ]),
      list.length ? memberTable(list) : el("p", { class: "mute" }, [t("allies.empty")])
    ]);
  }

  function memberValue(m, key) {
    if (key === "name") return KozStore.normName(m.name);
    if (key === "rank") return m.rank || "";
    if (key === "infractions") return KozStore.countFor(db, m.id);
    const stat = KozStore.currentStat(m, key);
    return stat ? stat.value : null;
  }

  function compareMembers(a, b) {
    const va = memberValue(a, ui.memberSort);
    const vb = memberValue(b, ui.memberSort);
    if (va == null && vb == null) return a.name.localeCompare(b.name, "pt");
    if (va == null) return 1;
    if (vb == null) return -1;
    const base = typeof va === "string" ? va.localeCompare(vb, "pt") : va - vb;
    return base * ui.memberDir;
  }

  function toggleSort(key) {
    if (ui.memberSort === key) ui.memberDir *= -1;
    else {
      ui.memberSort = key;
      ui.memberDir = key === "name" ? 1 : -1;
    }
    render();
  }

  function sortTh(label, key, kind) {
    const mark = ui.memberSort === key ? (ui.memberDir < 0 ? " ↓" : " ↑") : "";
    return el("th", { scope: "col", class: kind || "" }, [el("button", { type: "button", class: "sort", onclick: function () { toggleSort(key); } }, [label + mark])]);
  }

  function sortBtn(label, key) {
    const mark = ui.memberSort === key ? (ui.memberDir < 0 ? " ↓" : " ↑") : "";
    return el("button", { type: "button", class: "sort", "aria-pressed": String(ui.memberSort === key), onclick: function () { toggleSort(key); } }, [label + mark]);
  }

  function memberTable(list) {
    ui.allyRows = list.map(function (m) {
      const power = KozStore.currentStat(m, "power");
      return {
        key: m.id,
        name: m.name,
        href: "#/aliado/" + m.id,
        rank: m.rank || "",
        power: power ? fmt(power.value) : "—",
        infractions: String(KozStore.countFor(db, m.id)),
        week: weekText(m),
        inactive: m.status === "inativo"
      };
    });
    if (window.KozUI) return el("div", {}, [
      el("div", { class: "vrow ally vhead" }, [
        sortBtn(t("allies.name"), "name"),
        sortBtn(t("col.rank"), "rank"),
        sortBtn(t("stat.power"), "power"),
        sortBtn(t("nav.infractions"), "infractions")
      ]),
      el("div", { id: "allies-virtual" })
    ]);
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          sortTh(t("allies.name"), "name", "primary"),
          colHead(t("col.id")),
          sortTh(t("col.rank"), "rank"),
          sortTh(t("stat.power"), "power", "num"),
          sortTh(t("stat.kills"), "kills", "num"),
          sortTh(t("stat.contribution"), "contribution", "num"),
          sortTh(t("nav.infractions"), "infractions", "num"),
          colHead(t("allies.status"))
        ])]),
        el("tbody", {}, list.map(function (m) {
          const power = KozStore.currentStat(m, "power");
          const kills = KozStore.currentStat(m, "kills");
          const contrib = KozStore.currentStat(m, "contribution");
          return el("tr", { class: m.status === "inativo" ? "inativo" : "" }, [
            td(t("allies.name"), el("span", {}, [
              el("a", { href: "#/aliado/" + m.id }, [m.name]),
              weekText(m) ? el("span", { class: "week-line" }, [" " + weekText(m)]) : null
            ]), "primary"),
            td(t("col.id"), m.gameId || "—"),
            td(t("col.rank"), rankBadge(m.rank)),
            td(t("stat.power"), power ? el("span", {}, [fmt(power.value), " ", deltaNode(power.delta)]) : "—", "num"),
            td(t("stat.kills"), kills ? fmt(kills.value) : "—", "num"),
            td(t("stat.contribution"), contrib ? fmt(contrib.value) : "—", "num"),
            td(t("nav.infractions"), String(KozStore.countFor(db, m.id)), "num"),
            td(t("allies.status"), statusBadge(m.status))
          ]);
        }))
      ])
    ]);
  }

  function viewAliado() {
    const id = route().id;
    if (id === "novo") {
      return el("div", {}, [
        el("p", {}, [el("a", { href: "#/aliados" }, [t("nav.allies")])]),
        el("h1", {}, [t("allies.new")]),
        memberForm(null)
      ]);
    }
    const member = memberById(id);
    if (!member) {
      return el("div", {}, [el("h1", {}, [t("ally.missing")]), el("a", { href: "#/aliados" }, [t("ally.back")])]);
    }
    return el("div", {}, [
      el("p", {}, [el("a", { href: "#/aliados" }, [t("nav.allies")])]),
      ui.edit ? memberForm(member) : memberHead(member),
      weekBoard(member),
      statBoard(member),
      chartBlock(member),
      el("div", { class: "split" }, [
        el("section", {}, [el("h2", {}, [t("ally.history")]), historyTable(member), readingForm(member)]),
        el("section", {}, [el("h2", {}, [t("nav.infractions")]), memberInfractions(member)])
      ])
    ]);
  }

  function profileFacts(member) {
    const officer = db.officers.find(function (o) { return KozStore.normName(o.name) === KozStore.normName(member.name); });
    const rows = [
      [t("profile.office"), officer && officer.title ? KozI18n.titleName(officer.title) : ""],
      [t("profile.posto"), member.posto ? KozI18n.titleName(member.posto) : ""],
      [t("profile.cargo"), member.cargo ? KozI18n.titleName(member.cargo) : ""],
      [t("profile.honra"), member.honra ? KozI18n.titleName(member.honra) : ""],
      [t("profile.powerTitle"), member.powerTitle ? KozI18n.titleName(member.powerTitle) : ""]
    ].filter(function (pair) { return pair[1]; });
    if (member.hearts != null) rows.push([t("profile.hearts"), fmt(member.hearts)]);
    if (!rows.length) return null;
    return el("div", { class: "profile-facts" }, rows.map(function (pair) {
      return el("div", {}, [el("b", {}, [pair[0]]), el("span", {}, [pair[1]])]);
    }));
  }

  function memberHead(member) {
    return el("div", { class: "person" }, [
      el("div", {}, [
        el("h1", {}, [member.name]),
        el("div", { class: "row" }, [rankBadge(member.rank)].concat(
          honorBadges(db.officers.find(function (o) { return KozStore.normName(o.name) === KozStore.normName(member.name); })),
          honorBadges(member),
          [
            statusBadge(member.status),
            el("span", { class: "mute" }, [member.gameId ? "ID " + member.gameId : t("ally.noId")])
          ]
        )),
        profileFacts(member)
      ]),
      el("button", { type: "button", class: "ghost", onclick: function () { ui.edit = true; render(); } }, [t("ally.edit")])
    ]);
  }

  function memberForm(member) {
    const rank = el("select", { name: "rank" }, [el("option", { value: "" }, [t("status.none")])]);
    ["R1", "R2", "R3", "R4", "R5"].forEach(function (r) {
      const o = el("option", { value: r }, [r]);
      if (member && member.rank === r) o.selected = true;
      rank.append(o);
    });
    const status = el("select", { name: "status" });
    Object.keys(STATUS).forEach(function (key) {
      const o = el("option", { value: key }, [statusLabel(key)]);
      if ((member ? member.status : "ativo") === key) o.selected = true;
      status.append(o);
    });
    const form = el("form", { class: "card", onsubmit: function (e) { saveMember(e, member); } }, [
      el("div", { class: "fields" }, [
        field(t("ally.gameName"), el("input", { name: "name", required: true, maxlength: "80", value: member ? member.name : "" })),
        field(t("col.id"), el("input", { name: "gameId", maxlength: "40", value: member ? member.gameId : "" })),
        field(t("col.rank"), rank),
        field(t("allies.status"), status)
      ]),
      field(t("ally.notes"), el("textarea", { name: "notes", maxlength: "2000" }, [member ? member.notes : ""])),
      el("div", { class: "row" }, [
        el("button", { class: "primary", type: "submit" }, [member ? t("ally.save") : t("ally.create")]),
        member ? el("button", { type: "button", class: "ghost", onclick: function () { ui.edit = false; render(); } }, [t("ally.cancel")]) : null,
        member && session.role === "R5" ? el("button", { type: "button", class: "danger", onclick: function () { deleteMember(member); } }, [t("ally.delete")]) : null
      ])
    ]);
    if (member && member.notes && !ui.edit) return form;
    return form;
  }

  function saveMember(e, member) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get("name") || "").trim();
    const gameId = String(fd.get("gameId") || "").trim();
    const rank = KozStore.normRank(fd.get("rank"));
    const status = String(fd.get("status") || "ativo");
    const notes = String(fd.get("notes") || "").trim();
    if (!name) return fail(t("ally.needName"));
    if (rank === null) return fail(t("ally.badRank"));
    if (!STATUS[status]) return fail(t("ally.badStatus"));
    if (gameId && db.members.some(function (m) { return m.gameId === gameId && (!member || m.id !== member.id); })) return fail(t("ally.dupId"));
    const sameName = db.members.find(function (m) {
      return KozStore.normName(m.name) === KozStore.normName(name) && (!member || m.id !== member.id);
    });
    if (sameName && !gameId && !sameName.gameId) return fail(t("ally.dupName"));
    const at = new Date().toISOString();
    if (!member) {
      const created = { id: KozStore.newId(), name: name, gameId: gameId, rank: rank || "", status: status, notes: notes, createdAt: at, updatedAt: at, snapshots: [] };
      db.members.push(created);
      saveDb();
      ui.edit = false;
      go("#/aliado/" + created.id, t("ally.created", { name: name }));
      return;
    }
    member.name = name;
    member.gameId = gameId;
    member.rank = rank || "";
    member.status = status;
    member.notes = notes;
    member.updatedAt = at;
    ui.edit = false;
    saveDb();
    ui.notice = { type: "ok", text: t("ally.saved", { name: name }) };
    render();
  }

  function fail(text) {
    ui.notice = { type: "err", text: text };
    render();
  }

  function deleteMember(member) {
    if (session.role !== "R5") return;
    if (!confirm(t("ally.deleteConfirm", { name: member.name }))) return;
    db.infractions = db.infractions.filter(function (i) { return i.memberId !== member.id; });
    db.members = db.members.filter(function (m) { return m.id !== member.id; });
    saveDb();
    go("#/aliados", t("ally.deleted", { name: member.name }));
  }

  function weekText(member) {
    const w = member && member.week;
    if (!w || typeof w.helps !== "number") return "";
    const max = w.rewardsMax == null ? 3 : w.rewardsMax;
    return [
      t("week.helps") + " " + w.helps,
      t("week.donations") + " " + w.donations,
      t("week.soldierKills") + " " + w.soldierKills,
      t("week.cityAttacks") + " " + w.cityAttacks,
      t("week.rewards") + " " + w.rewards + "/" + max
    ].join(" · ");
  }

  function weekBoard(member) {
    const w = member && member.week;
    if (!w || typeof w.helps !== "number") return null;
    const max = w.rewardsMax == null ? 3 : w.rewardsMax;
    const cards = [
      [t("week.helps"), String(w.helps)],
      [t("week.donations"), String(w.donations)],
      [t("week.soldierKills"), String(w.soldierKills)],
      [t("week.cityAttacks"), String(w.cityAttacks)],
      [t("week.rewards"), w.rewards + "/" + max]
    ];
    return el("section", { class: "card", id: "alliance-week" }, [
      el("h2", {}, [t("week.title")]),
      el("div", { class: "statgrid week-grid" }, cards.map(function (card) {
        return el("article", { class: "kpi" }, [
          el("span", {}, [card[0]]),
          el("b", {}, [card[1]])
        ]);
      }))
    ]);
  }

  function statBoard(member) {
    const cards = ["power", "kills", "contribution"].map(function (key) { return statCard(member, key); });
    const count = KozStore.countFor(db, member.id);
    cards.push(el("article", { class: "kpi" }, [
      el("span", {}, [t("nav.infractions")]),
      el("b", {}, [String(count)]),
      el("span", { class: "mute" }, [count ? t("ally.infraHist") : t("ally.noInfra")])
    ]));
    const board = el("div", { class: "statgrid" }, cards);
    const castle = KozStore.currentStat(member, "castle");
    const extra = el("p", { class: "mute" }, [
      castle ? t("ally.castle", { n: fmt(castle.value) }) : "",
      member.notes ? member.notes : t("ally.noNotes")
    ]);
    return el("div", {}, [board, extra]);
  }

  function statCard(member, key) {
    const stat = KozStore.currentStat(member, key);
    const avg = KozStore.allianceAverage(db, key);
    const place = KozStore.placeFor(db, member, key);
    const hint = [];
    if (avg != null) hint.push(t("ally.avg", { n: fmt(avg) }));
    if (place) hint.push(t("ally.placeShort", { place: place.place, of: place.of }));
    if (stat && stat.date) hint.push(fmtDate(stat.date));
    return el("article", { class: "kpi" }, [
      el("span", {}, [statLabel(key)]),
      el("b", {}, [stat ? fmt(stat.value) : "—"]),
      stat && stat.delta != null ? deltaNode(stat.delta) : el("span", { class: "mute" }, [stat ? t("ally.first") : t("ally.noReading")]),
      el("span", { class: "mute" }, [hint.join(" · ") || "—"])
    ]);
  }

  function chartBlock(member) {
    const keys = statKeys();
    const tabs = el("div", { class: "tabs", role: "tablist" }, keys.map(function (key) {
      return el("button", {
        type: "button",
        class: "ghost",
        role: "tab",
        "aria-pressed": ui.stat === key ? "true" : "false",
        onclick: function () { ui.stat = key; render(); }
      }, [statLabel(key)]);
    }));
    const series = KozStore.statSeries(member, ui.stat);
    ui.seriesPoints = series.map(function (point) { return { date: fmtDate(point.date), value: point.value }; });
    ui.seriesLabel = statLabel(ui.stat);
    const place = KozStore.placeFor(db, member, ui.stat);
    const last = series.length ? series[series.length - 1] : null;
    return el("section", { class: "card" }, [
      el("h2", {}, [t("ally.series", { stat: statLabel(ui.stat) })]),
      tabs,
      series.length ? (window.KozUI ? el("div", { id: "ally-series" }) : chartSvg(series, t("ally.chart", { stat: statLabel(ui.stat), name: member.name }))) : el("p", { class: "mute" }, [t("ally.noSeries")]),
      last ? el("p", { class: "mute" }, [t("ally.latest", { name: member.name, value: fmt(last.value), date: fmtDate(last.date) })]) : null,
      place ? el("p", { class: "mute" }, [t("ally.place", { name: member.name, place: place.place, stat: statLabel(ui.stat), of: place.of })]) : null
    ]);
  }

  function chartSvg(points, label) {
    const ns = "http://www.w3.org/2000/svg";
    const w = 640, h = 180, pad = 4;
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("class", "chart");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    const vals = points.map(function (p) { return p.value; });
    const rawMin = Math.min.apply(null, vals);
    const rawMax = Math.max.apply(null, vals);
    const flat = rawMin === rawMax;
    let min = rawMin, max = rawMax;
    if (flat) { min -= 1; max += 1; }
    const span = max - min || 1;
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const x = function (i) { return pad + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW); };
    const y = function (v) { return pad + (1 - (v - min) / span) * innerH; };
    const grid = flat ? [(rawMin + rawMax) / 2] : [max, (min + max) / 2, min];
    grid.forEach(function (v) {
      const line = document.createElementNS(ns, "line");
      const yy = y(v).toFixed(1);
      line.setAttribute("x1", String(pad));
      line.setAttribute("x2", String(w - pad));
      line.setAttribute("y1", yy);
      line.setAttribute("y2", yy);
      line.setAttribute("stroke", "currentColor");
      line.setAttribute("stroke-opacity", "0.28");
      line.setAttribute("stroke-dasharray", "4 4");
      svg.appendChild(line);
    });
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", points.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + "," + y(p.value).toFixed(1); }).join(" "));
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.5");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    points.forEach(function (p, i) {
      const c = document.createElementNS(ns, "circle");
      const last = i === points.length - 1;
      c.setAttribute("cx", x(i).toFixed(1));
      c.setAttribute("cy", y(p.value).toFixed(1));
      c.setAttribute("r", last ? "5" : "3.5");
      if (last) c.setAttribute("class", "last");
      const title = document.createElementNS(ns, "title");
      title.textContent = fmtDate(p.date) + ": " + fmt(p.value);
      c.appendChild(title);
      svg.appendChild(c);
    });
    const scaleVals = flat ? [rawMax] : [rawMax, (rawMin + rawMax) / 2, rawMin];
    return el("div", { class: "chart-plot" }, [
      el("div", { class: flat ? "chart-scale flat" : "chart-scale", "aria-hidden": "true" }, scaleVals.map(function (v) {
        return el("span", {}, [compactNum(v)]);
      })),
      svg,
      el("div", { class: "scale" }, [
        el("span", {}, [fmtDate(points[0].date)]),
        points.length > 1 ? el("span", {}, [fmtDate(points[points.length - 1].date)]) : null
      ])
    ]);
  }

  function historyTable(member) {
    const snaps = (member.snapshots || []).slice().sort(KozStore.cmpSnap);
    if (!snaps.length) return el("p", { class: "mute" }, [t("ally.noSnaps")]);
    const deltas = {};
    statKeys().forEach(function (key) {
      deltas[key] = new Map();
      let prev = null;
      snaps.forEach(function (s) {
        if (typeof s[key] !== "number") return;
        deltas[key].set(s.id, prev == null ? null : s[key] - prev);
        prev = s[key];
      });
    });
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          colHead(t("col.date"), "primary"),
          colHead(t("stat.power"), "num"),
          colHead(t("read.delta"), "num"),
          colHead(t("stat.kills"), "num"),
          colHead(t("stat.contribution"), "num"),
          colHead(t("stat.castle"), "num"),
          colHead(t("officer")),
          colHead("", "actions")
        ])]),
        el("tbody", {}, snaps.slice().reverse().map(function (s) {
          return el("tr", {}, [
            td(t("col.date"), fmtDate(s.date), "primary"),
            td(t("stat.power"), fmt(s.power), "num"),
            td(t("read.delta") + " " + t("stat.power"), deltaNode(deltas.power.get(s.id)), "num"),
            td(t("stat.kills"), fmt(s.kills), "num"),
            td(t("stat.contribution"), fmt(s.contribution), "num"),
            td(t("stat.castle"), fmt(s.castle), "num"),
            td(t("officer"), s.by || "—"),
            td("", el("button", { type: "button", class: "ghost", onclick: function () { deleteSnap(member, s.id); } }, [t("action.delete")]), "actions")
          ]);
        }))
      ])
    ]);
  }

  function deleteSnap(member, id) {
    if (!confirm(t("ally.snapGone"))) return;
    member.snapshots = member.snapshots.filter(function (s) { return s.id !== id; });
    saveDb();
    ui.notice = { type: "ok", text: t("ally.snapDeleted") };
    render();
  }

  function readingForm(member) {
    return el("form", { class: "card", style: "margin-top:12px", onsubmit: function (e) { saveReading(e, member); } }, [
      el("h3", {}, [t("reading.new")]),
      el("div", { class: "fields" }, [
        field(t("col.date"), el("input", { type: "date", name: "date", required: true, value: KozStore.todayIso() })),
        numField("power", t("stat.power")),
        numField("kills", t("stat.kills")),
        numField("castle", t("stat.castle")),
        numField("contribution", t("stat.contribution")),
        numField("donations", t("stat.donations")),
        numField("troops", t("stat.troops"))
      ]),
      field(t("ally.note"), el("input", { name: "note", maxlength: "2000" })),
      el("button", { class: "primary", type: "submit" }, [t("ally.saveReading")])
    ]);
  }

  function numField(name, label) {
    return field(label, el("input", { name: name, inputmode: "decimal", autocomplete: "off" }));
  }

  function saveReading(e, member) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const date = KozCsv.parseDate(fd.get("date"));
    if (!date) return fail(t("ally.badDate"));
    const stats = {};
    let any = false;
    KozStore.STATS.forEach(function (key) {
      const raw = String(fd.get(key) || "").trim();
      if (!raw) { stats[key] = null; return; }
      const n = KozCsv.parseNumber(raw);
      if (n == null) { any = "bad"; return; }
      stats[key] = n;
      if (any !== "bad") any = true;
    });
    if (any === "bad") return fail(t("ally.badNumber"));
    if (!any) return fail(t("ally.needStat"));
    member.snapshots.push(Object.assign({
      id: KozStore.newId(),
      date: date,
      note: String(fd.get("note") || "").trim(),
      by: session.name,
      batchId: "",
      at: new Date().toISOString()
    }, stats));
    member.snapshots.sort(KozStore.cmpSnap);
    member.updatedAt = new Date().toISOString();
    saveDb();
    ui.notice = { type: "ok", text: t("ally.readingSaved", { name: member.name }) };
    render();
  }

  function memberInfractions(member) {
    const rows = db.infractions.filter(function (i) { return i.memberId === member.id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.at || "").localeCompare(String(a.at || "")); });
    if (!rows.length) return el("p", { class: "mute" }, [t("infra.noneFor", { name: member.name })]);
    const byType = {};
    rows.forEach(function (i) { byType[i.type] = (byType[i.type] || 0) + 1; });
    const summary = Object.keys(byType).sort(function (a, b) { return byType[b] - byType[a]; }).map(function (type) {
      return type + " " + byType[type];
    }).join(" · ");
    return el("div", { class: "stack" }, [
      el("p", {}, [t("infra.total", { n: rows.length }) + (summary ? " · " + summary : "")]),
      infractionTable(rows)
    ]);
  }

  function infractionTable(rows) {
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          colHead(t("ally"), "primary"),
          colHead(t("col.date")),
          colHead(t("col.type")),
          colHead(t("col.detail")),
          colHead(t("col.evidence")),
          colHead("", "actions")
        ])]),
        el("tbody", {}, rows.map(function (inf) {
          const m = memberById(inf.memberId);
          const evidence = inf.evidence || inf.sourceFile || "—";
          return el("tr", {}, [
            td(t("ally"), m ? el("a", { href: "#/aliado/" + m.id }, [m.name]) : "—", "primary"),
            td(t("col.date"), fmtDate(inf.date)),
            td(t("col.type"), inf.type || "—"),
            td(t("col.detail"), el("span", { class: "clip" }, [inf.detail || "—"]), "wide"),
            td(t("col.evidence"), el("span", { class: "clip", title: evidence }, [evidence]), "wide"),
            td("", el("button", { type: "button", class: "ghost", onclick: function () { deleteInfraction(inf.id); } }, [t("action.delete")]), "actions")
          ]);
        }))
      ])
    ]);
  }

  function deleteInfraction(id) {
    if (!confirm(t("infra.deleteConfirm"))) return;
    db.infractions = db.infractions.filter(function (i) { return i.id !== id; });
    saveDb();
    ui.notice = { type: "ok", text: t("infra.deleted") };
    render();
  }

  function viewInfracoes() {
    const tally = KozStore.tally(db);
    let rows = db.infractions.slice();
    if (ui.infType) rows = rows.filter(function (i) { return i.type === ui.infType; });
    const q = KozStore.normName(ui.infQ);
    if (q) {
      rows = rows.filter(function (i) {
        const m = memberById(i.memberId);
        return KozStore.normName(i.detail).includes(q) || KozStore.normName(i.evidence).includes(q) || KozStore.normName(i.type).includes(q) || (m && (KozStore.normName(m.name).includes(q) || KozStore.normName(m.gameId).includes(q)));
      });
    }
    rows.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.at || "").localeCompare(String(a.at || "")); });
    const type = el("select", { id: "inf-type", "aria-label": t("infra.searchLabel"), onchange: function (e) { ui.infType = e.target.value; render(); } }, [
      el("option", { value: "" }, [t("infra.allTypes")])
    ]);
    tally.byType.forEach(function (t) {
      const o = el("option", { value: t.type }, [t.type + " (" + t.count + ")"]);
      if (ui.infType === t.type) o.selected = true;
      type.append(o);
    });
    return el("div", {}, [
      el("h1", {}, [t("infra.title")]),
      el("p", { class: "lead" }, [t("infra.lead")]),
      importer("infracoes"),
      el("div", { class: "split", style: "margin:16px 0" }, [
        el("section", { class: "card" }, [el("h2", {}, [t("infra.byType")]), bars(tally.byType.map(function (t) { return { label: t.type, count: t.count }; }))]),
        el("section", { class: "card" }, [el("h2", {}, [t("infra.byAlly")]), bars(tally.byMember.slice(0, 10).map(function (row) {
          const m = memberById(row.memberId);
          return { label: m ? m.name : t("removed"), count: row.count, href: m ? "#/aliado/" + m.id : "" };
        }))])
      ]),
      el("div", { class: "filters" }, [
        el("input", { id: "inf-q", type: "search", placeholder: t("infra.search"), value: ui.infQ, "aria-label": t("infra.searchLabel"), oninput: function (e) { ui.infQ = e.target.value; render(); } }),
        type,
        el("button", { type: "button", class: "ghost", onclick: exportTally }, [t("infra.export")])
      ]),
      rows.length ? infractionTable(rows) : el("p", { class: "mute" }, [t("infra.empty")]),
      manualInfraction(),
      el("h2", {}, [t("infra.batches")]),
      importList(db.imports.filter(function (i) { return i.kind === "infracoes"; }).slice(0, 12))
    ]);
  }

  function exportTally() {
    const lines = ["membro;id;rank;situacao;infracoes;poder;abates;contribuicao;castelo"];
    db.members.slice().sort(function (a, b) { return KozStore.countFor(db, b.id) - KozStore.countFor(db, a.id); }).forEach(function (m) {
      const cell = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
      lines.push([
        m.name, m.gameId, m.rank, statusLabel(m.status),
        KozStore.countFor(db, m.id),
        statNum(m, "power"), statNum(m, "kills"), statNum(m, "contribution"), statNum(m, "castle")
      ].map(cell).join(";"));
    });
    download("koz-contagem-" + KozStore.todayIso() + ".csv", "\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8");
  }

  function statNum(m, key) {
    const s = KozStore.currentStat(m, key);
    return s ? s.value : "";
  }

  function manualInfraction() {
    const select = el("select", { name: "member", required: true }, [el("option", { value: "" }, [t("infra.pickAlly")])]);
    db.members.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "pt"); }).forEach(function (m) {
      select.append(el("option", { value: m.id }, [m.name]));
    });
    const listId = "inf-type-list";
    const known = typeList().concat(KozStore.tally(db).byType.map(function (t) { return t.type; }));
    const unique = known.filter(function (t, i) { return known.indexOf(t) === i; });
    return el("form", { class: "card", style: "margin-top:16px", onsubmit: saveManualInfraction }, [
      el("h2", {}, [t("infra.manual")]),
      el("div", { class: "fields" }, [
        field(t("ally"), select),
        field(t("col.date"), el("input", { type: "date", name: "date", required: true, value: KozStore.todayIso() })),
        field(t("col.type"), el("input", { name: "type", list: listId, required: true, maxlength: "80" })),
        field("Print", el("input", { name: "evidence", maxlength: "240", placeholder: t("infra.shotPh") }))
      ]),
      field(t("col.detail"), el("input", { name: "detail", maxlength: "2000" })),
      el("datalist", { id: listId }, unique.map(function (t) { return el("option", { value: t }); })),
      el("button", { class: "primary", type: "submit" }, [t("infra.count")])
    ]);
  }

  function saveManualInfraction(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const member = memberById(String(fd.get("member") || ""));
    const date = KozCsv.parseDate(fd.get("date"));
    const type = String(fd.get("type") || "").trim();
    if (!member) return fail(t("infra.pickAlly"));
    if (!date) return fail(t("ally.badDate"));
    if (!type) return fail(t("infra.needType"));
    db.infractions.push({
      id: KozStore.newId(),
      memberId: member.id,
      date: date,
      type: type.slice(0, 80),
      detail: String(fd.get("detail") || "").trim().slice(0, 2000),
      evidence: String(fd.get("evidence") || "").trim().slice(0, 240),
      sourceFile: "",
      by: session.name,
      batchId: "",
      at: new Date().toISOString()
    });
    saveDb();
    ui.notice = { type: "ok", text: t("infra.saved", { name: member.name }) };
    render();
  }

  function importer(kind) {
    const title = kind === "infracoes"
      ? t("import.infra")
      : t("import.perf");
    const box = el("div", {
      class: "drop",
      ondragover: function (e) { e.preventDefault(); e.currentTarget.classList.add("over"); },
      ondragleave: function (e) { e.currentTarget.classList.remove("over"); },
      ondrop: function (e) {
        e.preventDefault();
        e.currentTarget.classList.remove("over");
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) readImportFile(file, kind);
      }
    }, [
      el("p", {}, [title]),
      el("div", { class: "row" }, [
        el("button", { type: "button", class: "primary", onclick: function () { pickFile(".csv,text/csv,text/plain", function (f) { readImportFile(f, kind); }); } }, [t("import.choose")]),
        el("button", { type: "button", class: "ghost", onclick: function () { download(kind === "infracoes" ? "modelo-infracoes.csv" : "modelo-desempenho.csv", "\uFEFF" + TEMPLATES[kind], "text/csv;charset=utf-8"); } }, [t("import.template")])
      ]),
      field(t("import.paste"), el("textarea", { id: "csv-paste", placeholder: kind === "infracoes" ? "data;membro;tipo;descricao;print" : "data;membro;id;poder;abates" })),
      el("button", { type: "button", class: "ghost", onclick: function () { readImportText(document.getElementById("csv-paste").value, "colado.csv", kind); } }, [t("import.read")])
    ]);
    const kids = [box];
    if (ui.pending && ui.pending.kind === kind) kids.push(mapper(ui.pending));
    return el("section", { class: "stack" }, kids);
  }

  async function readImportFile(file, kind) {
    try { readImportText(await readTextFile(file), file.name || "import.csv", kind); }
    catch (e) { fail(t("err.file")); }
  }

  function readImportText(text, filename, kind) {
    const all = KozCsv.parseCsv(text || "");
    if (!all.length) return fail(t("import.empty"));
    if (all.length > KozStore.MAX_ROWS + 1) return fail(t("import.tooMany"));
    ui.pending = { kind: kind, filename: filename, all: all, header: true, mapping: null, mapSig: "", batchType: "" };
    ui.notice = null;
    render();
  }

  function pendingTable(p) {
    if (p.header) {
      return {
        headers: (p.all[0] || []).map(function (h, i) { return String(h || "").trim() || t("import.column", { n: i + 1 }); }),
        rows: p.all.slice(1)
      };
    }
    const n = p.all.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    return { headers: Array.from({ length: n }, function (_, i) { return t("import.column", { n: i + 1 }); }), rows: p.all };
  }

  function ensureMapping(p) {
    const table = pendingTable(p);
    const sig = (p.header ? "1" : "0") + "\n" + table.headers.join("\n");
    if (p.mapSig !== sig) {
      p.mapping = KozCsv.mapColumns(table.headers);
      p.mapSig = sig;
      p.batchType = p.batchType || "";
    }
    return table;
  }

  function mapper(p) {
    const table = ensureMapping(p);
    const fields = fieldsFor(p.kind);
    const opts = { rows: table.rows, header: p.header, mapping: p.mapping, batchType: p.batchType, today: KozStore.todayIso() };
    const plan = p.kind === "infracoes" ? KozStore.planInfractions(db, opts) : KozStore.planPerformance(db, opts);
    const can = Number(p.mapping.name) >= 0 || Number(p.mapping.gameId) >= 0;
    const head = el("input", { type: "checkbox", id: "csv-header", onchange: function (e) { p.header = e.target.checked; p.mapSig = ""; render(); } });
    head.checked = p.header !== false;
    const summary = p.kind === "infracoes"
      ? t("sum.infra", { items: plan.items.length, creates: plan.creates.length, dups: plan.skippedDuplicates, errors: plan.errors.length })
      : t("sum.perf", { items: plan.items.filter(function (item) { return item.hasStat; }).length, creates: plan.creates.length, dups: plan.skippedDuplicates, errors: plan.errors.length });
    return el("form", { class: "card stack", onsubmit: function (e) { e.preventDefault(); confirmImport(); } }, [
      el("h2", {}, [t("import.map", { name: p.filename })]),
      el("p", { class: "mute" }, [t("import.rows", { n: table.rows.length })]),
      el("label", { class: "row" }, [head, t("import.header")]),
      el("div", { class: "fields" }, fields.map(function (pair) { return field(pair[1], columnSelect(table.headers, p.mapping, pair[0])); })),
      p.kind === "infracoes" && !(Number(p.mapping.type) >= 0) ? field(t("import.batchType"), el("input", { id: "batch-type", value: p.batchType, maxlength: "80", placeholder: "NAP", oninput: function (e) { p.batchType = e.target.value; } })) : null,
      el("p", {}, [plan.fatal ? t("import.tooManyShort") : summary]),
      plan.assumedDates ? el("p", { class: "mute" }, [t("import.assumed", { n: plan.assumedDates })]) : null,
      plan.errors.length ? el("ul", {}, plan.errors.slice(0, 6).map(function (err) { return el("li", {}, [t("import.line", { line: err.line, reason: reasonLabel(err.reason) })]); })) : null,
      previewTable(table, p.mapping, fields),
      el("div", { class: "row" }, [
        el("button", { class: "primary", type: "submit", disabled: !can || !!plan.fatal }, [p.kind === "infracoes" ? t("import.countInfra") : t("import.savePerf")]),
        el("button", { type: "button", class: "ghost", onclick: function () { ui.pending = null; render(); } }, [t("ally.cancel")])
      ])
    ]);
  }

  function columnSelect(headers, mapping, key) {
    const sel = el("select", { id: "map-" + key, onchange: function (e) {
      ui.pending.mapping[key] = e.target.value === "" ? -1 : Number(e.target.value);
      render();
    }});
    const empty = el("option", { value: "" }, [t("import.skip")]);
    if (!(Number(mapping[key]) >= 0)) empty.selected = true;
    sel.append(empty);
    headers.forEach(function (h, i) {
      const o = el("option", { value: String(i) }, [h]);
      if (Number(mapping[key]) === i) o.selected = true;
      sel.append(o);
    });
    return sel;
  }

  function previewTable(table, mapping, fields) {
    const rows = table.rows.slice(0, 5);
    if (!rows.length) return el("p", { class: "mute" }, [t("import.noBody")]);
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, fields.map(function (f, index) { return colHead(f[1], index === 0 ? "primary" : ""); }))]),
        el("tbody", {}, rows.map(function (row) {
          return el("tr", {}, fields.map(function (f, index) {
            const i = Number(mapping[f[0]]);
            const text = i >= 0 ? String(row[i] == null ? "" : row[i]).trim() : "";
            return td(f[1], text || "—", index === 0 ? "primary" : "wide");
          }));
        }))
      ])
    ]);
  }

  function confirmImport() {
    const p = ui.pending;
    if (!p) return;
    const table = ensureMapping(p);
    if (!(Number(p.mapping.name) >= 0 || Number(p.mapping.gameId) >= 0)) return fail(t("import.needCol"));
    const opts = { rows: table.rows, header: p.header, mapping: p.mapping, batchType: p.batchType, today: KozStore.todayIso() };
    const plan = p.kind === "infracoes" ? KozStore.planInfractions(db, opts) : KozStore.planPerformance(db, opts);
    if (plan.fatal) return fail(t("import.tooMany"));
    const useful = p.kind === "infracoes" ? plan.items.length : plan.items.filter(function (item) { return item.hasStat || !item.duplicate; }).length;
    if (!useful) {
      return fail(plan.errors.length ? t("import.nothingErr", { detail: plan.errors.slice(0, 4).map(function (e) { return t("import.line", { line: e.line, reason: reasonLabel(e.reason) }); }).join(". ") }) : t("import.nothing"));
    }
    const record = p.kind === "infracoes"
      ? KozStore.commitInfractions(db, plan, { by: session.name, filename: p.filename })
      : KozStore.commitPerformance(db, plan, { by: session.name, filename: p.filename });
    ui.pending = null;
    const bits = [p.kind === "infracoes"
      ? t("import.addedInfra", { n: record.added })
      : (record.added ? t("import.addedReads", { n: record.added }) : t("import.updated"))];
    if (record.createdMemberIds.length) bits.push(t("import.newAllies", { n: record.createdMemberIds.length }));
    if (plan.skippedDuplicates) bits.push(t("import.dup", { n: plan.skippedDuplicates }));
    if (plan.errors.length) bits.push(t("import.badRows", { n: plan.errors.length }));
    ui.notice = { type: "ok", text: bits.join(". ") + "." };
    saveDb();
    render();
  }

  function viewOficiais() {
    const form = el("form", { class: "card", onsubmit: onAddOfficer }, [
      el("h2", {}, [t("off.new")]),
      el("p", { class: "lead" }, [t("off.newLead")]),
      el("div", { class: "fields" }, [
        field(t("off.name"), el("input", { name: "name", required: true, maxlength: "80" })),
        field(t("off.initial"), el("input", { name: "password", type: "password", required: true, minlength: "8", autocomplete: "new-password" })),
        field(t("off.role"), el("select", { name: "role" }, [el("option", { value: "R4" }, ["R4"]), el("option", { value: "R5" }, ["R5"])]))
      ]),
      el("button", { class: "primary", type: "submit" }, [t("off.add")])
    ]);
    return el("div", {}, [
      el("h1", {}, [t("off.title")]),
      el("p", { class: "lead" }, [t("off.lead")]),
      el("div", { class: "table-wrap" }, [
        el("table", { class: "stack-table" }, [
          el("thead", {}, [el("tr", {}, [
            colHead(t("off.name"), "primary"),
            colHead(t("off.role")),
            colHead("", "actions")
          ])]),
          el("tbody", {}, db.officers.slice().sort(function (a, b) { return a.role < b.role ? 1 : -1; }).map(function (o) {
            return el("tr", {}, [
              td(t("off.name"), el("span", { class: "name-office" }, [o.name + (o.id === session.id ? " " + t("nav.you") : "")].concat(honorBadges(o), honorBadges(memberByName(o.name)))), "primary"),
              td(t("off.role"), rankBadge(o.role)),
              td("", el("button", { type: "button", class: "danger", onclick: function () { removeOfficer(o); } }, [t("off.remove")]), "actions")
            ]);
          }))
        ])
      ]),
      form,
      el("section", { class: "card", style: "margin-top:16px" }, [
        el("h2", {}, [t("off.replaceTitle")]),
        el("p", { class: "lead" }, [t("off.replaceLead")]),
        el("div", { class: "row" }, [
          el("button", { type: "button", class: "danger", onclick: function () { pickFile("application/json,.json", function (f) { onCouncilFile(f, "replace"); }); } }, [t("off.replace")]),
          el("button", { type: "button", class: "danger", onclick: wipeLocal }, [t("off.wipe")])
        ])
      ])
    ]);
  }

  async function onAddOfficer(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get("name") || "").trim();
    const password = String(fd.get("password") || "");
    const role = String(fd.get("role") || "");
    const problems = KozAuth.passwordProblems(password, password);
    if (!name || problems.length) return fail(name ? pwText(problems) : t("pw.needName"));
    if (role !== "R4" && role !== "R5") return fail(t("off.roleBad"));
    if (db.officers.some(function (o) { return KozStore.normName(o.name) === KozStore.normName(name); })) return fail(t("off.dup"));
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    const hashed = await hashPassword(password);
    db.officers.push({ id: KozStore.newId(), name: name, role: role, title: "", salt: hashed.salt, hash: hashed.hash, mustChangePassword: true, passAt: new Date().toISOString() });
    saveDb();
    ui.notice = { type: "ok", text: t("off.added", { name: name, role: role }) };
    render();
  }

  function removeOfficer(o) {
    const r5 = db.officers.filter(function (x) { return x.role === "R5"; }).length;
    if (o.role === "R5" && r5 <= 1) return fail(t("off.needR5"));
    if (!confirm(t("off.removeConfirm", { name: o.name }))) return;
    db.officers = db.officers.filter(function (x) { return x.id !== o.id; });
    saveDb();
    if (o.id === session.id) {
      logout();
      return;
    }
    ui.notice = { type: "ok", text: t("off.removed", { name: o.name }) };
    render();
  }

  function wipeLocal() {
    if (!confirm(t("off.wipeConfirm"))) return;
    localStorage.removeItem(KEY);
    session = null;
    sessionStorage.removeItem(SESSION);
    db = KozStore.emptyDb();
    if (rosterSeed) KozAuth.applyRoster(db, rosterSeed, KozStore);
    saveDb();
    ui.notice = { type: "ok", text: t("off.wiped") };
    render();
  }

  function viewConta() {
    return el("div", {}, [
      el("h1", {}, [t("pw.title")]),
      el("p", { class: "lead" }, [t("pw.lead")]),
      el("form", { class: "card", style: "max-width:460px", onsubmit: onPassword }, [
        field(t("pw.currentLabel"), el("input", { type: "password", name: "current", autocomplete: "current-password", required: true })),
        field(t("welcome.new"), el("input", { type: "password", name: "next", autocomplete: "new-password", required: true, minlength: "8" })),
        field(t("welcome.confirm"), el("input", { type: "password", name: "confirm", autocomplete: "new-password", required: true, minlength: "8" })),
        el("button", { class: "primary", type: "submit" }, [t("pw.save")])
      ])
    ]);
  }

  async function onPassword(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const me = db.officers.find(function (o) { return o.id === session.id; });
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    if (!(await KozAuth.passwordMatches(me, String(fd.get("current") || "")))) return fail(t("pw.current"));
    const result = await KozAuth.setPassword(me, String(fd.get("next") || ""), String(fd.get("confirm") || ""));
    if (!result.ok) return fail(pwText(result.problems));
    saveDb();
    writeSession(me);
    ui.notice = { type: "ok", text: t("pw.saved") };
    render();
  }

  function render() {
    const hash = location.hash || "#/painel";
    if (ui.route !== hash) {
      if (ui.route) {
        ui.pending = null;
        ui.edit = false;
        ui.notice = null;
      }
      ui.route = hash;
    }
    document.documentElement.lang = KozI18n.lang();
    document.title = t("brand") + " · KOZ Chaos";
    const app = document.getElementById("app");
    const focusId = document.activeElement && document.activeElement.id;
    const caret = document.activeElement && document.activeElement.selectionStart;
    let node;
    try {
      if (!db || !db.officers.length) node = viewGate();
      else if (!session || !db.officers.some(function (o) { return o.id === session.id; })) node = viewLogin();
      else if (session.mustChangePassword) node = viewWelcome();
      else if (route().name === "oficiais" && session.role !== "R5") {
        node = shell(el("div", {}, [
          el("h1", {}, [t("off.onlyR5")]),
          el("p", { class: "lead" }, [t("off.r4open")]),
          el("a", { href: "#/painel" }, [t("off.toDash")])
        ]));
      } else node = shell(view());
    } catch (err) {
      console.error(err);
      node = el("p", { class: "err", role: "alert" }, [t("screen.fail")]);
    }
    app.replaceChildren(node);
    if (focusId) {
      const next = document.getElementById(focusId);
      if (next) {
        next.focus();
        if (typeof caret === "number" && next.setSelectionRange) {
          try { next.setSelectionRange(caret, caret); } catch (e) { /* input types without caret */ }
        }
      }
    }
    mountCouncilUi();
  }

  function mountCouncilUi() {
    if (!window.KozUI) return;
    const weekly = document.getElementById("weekly-virtual");
    if (weekly) KozUI.mountWeekly(weekly, ui.weeklyRows || []);
    const top = document.getElementById("vs-top-chart");
    if (top) KozUI.mountTop20(top, ui.topRows || []);
    const allies = document.getElementById("allies-virtual");
    if (allies) KozUI.mountAllies(allies, ui.allyRows || []);
    const series = document.getElementById("ally-series");
    if (series) KozUI.mountSeries(series, ui.seriesPoints || [], ui.seriesLabel || "", fmt);
  }

  function view() {
    const name = route().name;
    if (name === "aliados") return viewAliados();
    if (name === "aliado") return viewAliado();
    if (name === "infracoes") return viewInfracoes();
    if (name === "oficiais") return viewOficiais();
    if (name === "conta") return viewConta();
    return viewPainel();
  }

  let rosterSeed = null;

  async function ensureRoster() {
    db = loadDb() || KozStore.emptyDb();
    try {
      const res = await fetch("seed.json", { cache: "no-store" });
      if (res.ok) rosterSeed = await res.json();
    } catch (err) {
      rosterSeed = null;
    }
    if (rosterSeed) {
      KozAuth.applyRoster(db, rosterSeed, KozStore);
      saveDb();
    }
    session = readSession();
    if (session && !db.officers.some(function (o) { return o.id === session.id; })) {
      session = null;
      sessionStorage.removeItem(SESSION);
    }
    if (session) {
      const live = db.officers.find(function (o) { return o.id === session.id; });
      if (live) writeSession(live);
    }
    if (!location.hash) history.replaceState(null, "", "#/painel");
    render();
  }

  window.addEventListener("hashchange", render);
  window.addEventListener("storage", function (e) {
    if (e.key && e.key !== KEY) return;
    const next = loadDb();
    if (next) db = next;
    render();
  });
  ensureRoster();
})();
