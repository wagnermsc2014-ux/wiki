(function () {
  const KEY = "koz-council-v1";
  const SESSION = "koz-council-session";
  const STAT_LABEL = {
    power: "Poder",
    kills: "Abates",
    castle: "Castelo",
    contribution: "Contribuição",
    donations: "Doações",
    troops: "Tropas"
  };
  const STATUS = { ativo: "Ativo", observacao: "Em observação", inativo: "Inativo" };
  const TYPES = ["NAP", "Ataque a aliado", "Ausência em evento", "Sem doação", "Inatividade", "Conduta"];
  const FIELDS = {
    infracoes: [["name", "Membro"], ["gameId", "ID do jogador"], ["date", "Data"], ["type", "Tipo"], ["detail", "Descrição"], ["evidence", "Print"]],
    desempenho: [["name", "Membro"], ["gameId", "ID"], ["date", "Data"], ["rank", "Rank"], ["power", "Poder"], ["kills", "Abates"], ["castle", "Castelo"], ["contribution", "Contribuição"], ["donations", "Doações"], ["troops", "Tropas"], ["notes", "Notas"]]
  };
  const TEMPLATES = {
    infracoes: "data;membro;id;tipo;descricao;print\n10/12/2026;Exemplo;1001;NAP;Ataque dentro do reino;print-nap-01.png\n10/12/2026;Exemplo;1001;Sem doação;Sem doação na semana;print-doacao-01.png\n",
    desempenho: "data;membro;id;rank;poder;abates;castelo;contribuicao;doacoes;tropas;notas\n10/12/2026;Exemplo;1001;R3;1500000;20000;25;5000;120;800000;Leitura da semana\n"
  };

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
      ui.notice = { type: "err", text: "O navegador recusou gravar o conselho. Baixe uma cópia agora para não perder os dados." };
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
    return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: digits }).format(num);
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
    if (!rank) return el("span", { class: "badge" }, ["Sem rank"]);
    return el("span", { class: "badge " + String(rank).toLowerCase() }, [rank]);
  }

  function statusBadge(status) {
    return el("span", { class: "badge " + (status || "") }, [STATUS[status] || "Ativo"]);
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
    if (err && err.message === "bad-json") return "Esse arquivo não é um JSON do conselho.";
    if (err && err.message === "no-r5") return "A cópia não tem um R5. Use um arquivo exportado pelo conselho.";
    return "A cópia não é um arquivo do conselho KOZ.";
  }

  function reasonLabel(code) {
    return { "no-member": "sem membro", "bad-date": "data inválida", "bad-number": "número inválido", "bad-rank": "rank inválido" }[code] || code;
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
        ui.notice = { type: "ok", text: "Cópia carregada. Entre com o nome e a senha de oficial." };
        render();
        return;
      }
      if (mode === "replace") {
        const ok = confirm("Substituir o conselho deste navegador? A cópia tem " + incoming.members.length + " aliados e " + incoming.infractions.length + " infrações. O que existir só aqui será apagado.");
        if (!ok) return;
        const me = session;
        db = incoming;
        saveDb();
        const still = db.officers.find(function (o) { return KozStore.normName(o.name) === KozStore.normName(me.name); });
        if (still) {
          writeSession(still);
          ui.notice = { type: "ok", text: "Conselho substituído pela cópia." };
        } else {
          session = null;
          sessionStorage.removeItem(SESSION);
          ui.notice = { type: "ok", text: "Conselho substituído. Entre com um oficial dessa cópia." };
        }
        render();
        return;
      }
      const okMerge = confirm("Juntar esta cópia ao conselho deste navegador? Aliados, leituras e infrações dos dois lados permanecem.");
      if (!okMerge) return;
      db = KozStore.mergeDb(db, incoming);
      const me = db.officers.find(function (o) { return o.id === session.id; }) || db.officers.find(function (o) { return KozStore.normName(o.name) === KozStore.normName(session.name); });
      if (me) writeSession(me);
      saveDb();
      ui.notice = { type: "ok", text: "Cópia juntada. O conselho tem " + db.members.length + " aliados e " + db.infractions.length + " infrações." };
      render();
    } catch (err) {
      ui.notice = { type: "err", text: councilError(err) };
      render();
    }
  }

  function syncBar() {
    return el("div", { class: "sync" }, [
      el("p", {}, ["O conselho fica neste navegador. Baixe a cópia e envie aos outros R4 e R5. Carregue somente arquivos vindos de um oficial."]),
      el("div", { class: "row" }, [
        el("button", { type: "button", class: "primary", onclick: downloadCopy }, ["Baixar cópia"]),
        el("button", { type: "button", class: "ghost", onclick: function () { pickFile("application/json,.json", function (f) { onCouncilFile(f, "merge"); }); } }, ["Juntar cópia"])
      ])
    ]);
  }

  function banner(innerWho) {
    return el("header", { class: "banner" }, [
      el("img", { src: "../assets/koz-chaos-logo.png", alt: "" }),
      el("div", { class: "brand" }, [
        el("b", {}, ["Conselho KOZ"]),
        el("span", {}, ["Top Lords · Reino 127 · R4 e R5"]),
        el("div", {}, [el("a", { class: "quiet", href: "../" }, ["Voltar à wiki"])])
      ]),
      innerWho || null
    ]);
  }

  function shell(main) {
    const current = route().name === "aliado" ? "aliados" : route().name;
    const links = [["painel", "Painel"], ["aliados", "Aliados"], ["infracoes", "Infrações"]];
    if (session.role === "R5") links.push(["oficiais", "Oficiais"]);
    const nav = el("nav", { class: "nav", "aria-label": "Seções do conselho" }, links.map(function (pair) {
      const a = el("a", { href: "#/" + pair[0] }, [pair[1]]);
      if (pair[0] === current) a.setAttribute("aria-current", "page");
      return a;
    }));
    const who = el("div", { class: "who" }, [
      rankBadge(session.role),
      el("span", {}, [session.name]),
      el("a", { href: "#/conta" }, ["Senha"]),
      el("button", { type: "button", class: "ghost", onclick: logout }, ["Sair"])
    ]);
    const frag = document.createDocumentFragment();
    frag.append(banner(who), nav, el("main", { class: "page", id: "conteudo" }, [notice(), syncBar(), main]));
    return frag;
  }

  function viewGate() {
    const create = el("form", { class: "card stack", onsubmit: onCreate }, [
      el("h2", {}, ["Criar o conselho"]),
      el("p", { class: "lead" }, ["O primeiro R5 define a senha. Depois cria os R4 e envia a cópia do conselho."]),
      field("Nome do R5", el("input", { name: "name", autocomplete: "username", required: true, maxlength: "80" })),
      field("Senha", el("input", { name: "password", type: "password", autocomplete: "new-password", required: true, minlength: "6" })),
      field("Confirmar senha", el("input", { name: "confirm", type: "password", autocomplete: "new-password", required: true, minlength: "6" })),
      el("button", { class: "primary", type: "submit" }, ["Criar conselho"])
    ]);
    const load = el("div", { class: "card stack" }, [
      el("h2", {}, ["Já tenho uma cópia"]),
      el("p", { class: "lead" }, ["Recebeu o arquivo do conselho? Carregue aqui e entre com a senha que o R5 criou para você."]),
      el("button", { type: "button", class: "primary", onclick: function () { pickFile("application/json,.json", function (f) { onCouncilFile(f, "load"); }); } }, ["Carregar cópia"])
    ]);
    return el("div", { class: "gate" }, [
      banner(),
      el("main", {}, [
        el("div", { class: "stack" }, [
          notice(),
          el("div", {}, [
            el("h1", {}, ["Conselho da aliança"]),
            el("p", { class: "lead" }, ["Área dos R4 e R5 para registrar aliados, acompanhar o desempenho de cada um e contabilizar infrações a partir do CSV dos prints."])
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
      ui.notice = { type: "err", text: "Este navegador já tem um conselho. Entre ou carregue a cópia." };
      render();
      return;
    }
    const fd = new FormData(e.target);
    const name = String(fd.get("name") || "").trim();
    const password = String(fd.get("password") || "");
    if (!name || password.length < 6 || password !== fd.get("confirm")) {
      ui.notice = { type: "err", text: "Informe o nome do R5 e uma senha de 6 caracteres, igual nos dois campos." };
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
    go("#/painel", "Conselho criado. Cadastre os aliados ou importe o CSV de desempenho e o CSV dos prints.");
  }

  function viewLogin() {
    const officers = db.officers.slice().sort(function (a, b) { return a.role < b.role ? 1 : a.role > b.role ? -1 : a.name.localeCompare(b.name, "pt"); });
    const list = el("datalist", { id: "officer-names" });
    officers.forEach(function (o) {
      list.append(el("option", { value: o.name }, [o.role + (o.title ? " · " + o.title : "")]));
    });
    return el("div", { class: "gate" }, [
      banner(),
      el("main", {}, [
        el("form", { class: "card stack", style: "width:min(460px,100%)", onsubmit: onLogin }, [
          notice(),
          el("h1", {}, ["Entrar"]),
          el("p", { class: "lead" }, ["Use o nickname do jogo. No primeiro acesso a senha é Koz123$. Antes de abrir o conselho, você escolhe a sua senha."]),
          field("Nickname", el("input", { name: "nickname", autocomplete: "username", required: true, list: "officer-names", autocapitalize: "none", spellcheck: "false" })),
          list,
          field("Senha", el("input", { name: "password", type: "password", autocomplete: "current-password", required: true })),
          el("button", { class: "primary", type: "submit" }, ["Entrar"])
        ])
      ])
    ]);
  }

  async function onLogin(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const officer = KozAuth.findOfficer(db, fd.get("nickname"), KozStore);
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    if (!officer || (officer.role !== "R4" && officer.role !== "R5")) {
      ui.notice = { type: "err", text: "Nickname não encontrado entre os R4 e R5." };
      render();
      return;
    }
    if (!(await KozAuth.passwordMatches(officer, String(fd.get("password") || "")))) {
      ui.notice = { type: "err", text: "Senha incorreta." };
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
    go("#/painel", "Bem-vindo de volta, " + officer.name + ".");
  }

  function viewWelcome() {
    const me = db.officers.find(function (o) { return o.id === session.id; }) || session;
    const role = me.title ? me.role + ", " + me.title : me.role;
    return el("div", { class: "gate" }, [
      banner(),
      el("main", {}, [
        el("form", { class: "card stack", style: "width:min(480px,100%)", onsubmit: onWelcome }, [
          notice(),
          el("h1", {}, ["Bem-vindo, " + me.name]),
          el("p", { class: "lead" }, ["Você entra como " + role + ". Esta é a sua primeira entrada no conselho. A senha inicial vale só até aqui. Escolha a sua senha para ver o desempenho e as infrações."]),
          field("Nova senha", el("input", { name: "next", type: "password", autocomplete: "new-password", required: true, minlength: "8" })),
          field("Confirmar nova senha", el("input", { name: "confirm", type: "password", autocomplete: "new-password", required: true, minlength: "8" })),
          el("div", { class: "row" }, [
            el("button", { class: "primary", type: "submit" }, ["Entrar no conselho"]),
            el("button", { type: "button", class: "ghost", onclick: logout }, ["Sair"])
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
      ui.notice = { type: "err", text: KozAuth.passwordMessage(result.problems) };
      render();
      return;
    }
    saveDb();
    writeSession(me);
    go("#/painel", "Senha definida. Bem-vindo ao conselho, " + me.name + ".");
  }

  function bars(items) {
    if (!items.length) return el("p", { class: "mute" }, ["Nada contabilizado ainda."]);
    const max = items.reduce(function (m, item) { return Math.max(m, item.count); }, 1);
    return el("ul", { class: "bars" }, items.map(function (item) {
      const i = document.createElement("i");
      i.style.width = Math.max(6, Math.round(item.count / max * 100)) + "%";
      const label = item.href ? el("a", { href: item.href }, [item.label]) : el("span", {}, [item.label]);
      return el("li", {}, [label, el("span", { class: "bar" }, [i]), el("b", {}, [String(item.count)])]);
    }));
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
      return { label: m ? m.name : "Aliado removido", count: row.count, href: m ? "#/aliado/" + m.id : "" };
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
      el("h1", {}, ["Painel"]),
      el("p", { class: "lead" }, ["Desempenho mais recente de cada aliado e a conta de infrações dos últimos 30 dias."]),
      el("div", { class: "kpis" }, [
        kpi("Aliados", String(db.members.length), db.members.filter(function (m) { return m.status !== "inativo"; }).length + " fora de inativo"),
        kpi("Poder somado", fmt(power), "Última leitura de cada um"),
        kpi("Infrações em 30 dias", String(recent.total), all.total + " no histórico"),
        kpi("Sem leitura há 7 dias", String(stale.length), "Ativos sem número novo")
      ]),
      el("div", { class: "split", style: "margin-top:16px" }, [
        el("section", { class: "card" }, [
          el("h2", {}, ["Infrações por tipo"]),
          bars(recent.byType.map(function (t) { return { label: t.type, count: t.count }; }))
        ]),
        el("section", { class: "card" }, [
          el("h2", {}, ["Infrações por aliado"]),
          bars(byMember)
        ])
      ]),
      el("section", {}, [
        el("h2", {}, ["Leituras recentes"]),
        readings.length ? miniReadings(readings.slice(0, 8)) : el("p", { class: "mute" }, ["Nenhuma leitura de desempenho ainda."])
      ]),
      el("section", {}, [
        el("h2", {}, ["Importações"]),
        importList(db.imports.slice(0, 6))
      ])
    ]);
  }

  function kpi(label, value, hint) {
    return el("article", { class: "kpi" }, [el("span", {}, [label]), el("b", {}, [value]), el("span", { class: "mute" }, [hint])]);
  }

  function miniReadings(rows) {
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, ["Quando", "Aliado", "Poder", "Abates", "Contribuição", "Oficial"].map(function (h) { return el("th", { scope: "col" }, [h]); }))]),
        el("tbody", {}, rows.map(function (row) {
          const s = row.snap;
          return el("tr", {}, [
            td("Quando", fmtDate(s.date)),
            td("Aliado", el("a", { href: "#/aliado/" + row.member.id }, [row.member.name])),
            td("Poder", fmt(s.power)),
            td("Abates", fmt(s.kills)),
            td("Contribuição", fmt(s.contribution)),
            td("Oficial", s.by || "—")
          ]);
        }))
      ])
    ]);
  }

  function td(label, kid) {
    return el("td", { "data-l": label }, [kid]);
  }

  function importList(records) {
    if (!records.length) return el("p", { class: "mute" }, ["Nenhuma leva importada."]);
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, ["Quando", "Arquivo", "Tipo", "Entraram", ""].map(function (h) { return el("th", { scope: "col" }, [h]); }))]),
        el("tbody", {}, records.map(function (rec) {
          return el("tr", {}, [
            td("Quando", fmtDate(String(rec.at || "").slice(0, 10))),
            td("Arquivo", rec.filename || "—"),
            td("Tipo", rec.kind === "infracoes" ? "Infrações" : "Desempenho"),
            td("Entraram", String(rec.added || 0)),
            td("", el("button", { type: "button", class: "ghost", onclick: function () { undo(rec.id); } }, ["Desfazer"]))
          ]);
        }))
      ])
    ]);
  }

  function undo(id) {
    const rec = db.imports.find(function (i) { return i.id === id; });
    if (!rec) return;
    if (!confirm("Desfazer a leva " + (rec.filename || "importada") + "? As linhas dela saem da conta.")) return;
    const result = KozStore.undoImport(db, id);
    saveDb();
    ui.notice = { type: "ok", text: "Leva desfeita: " + result.removedInfractions + " infrações e " + result.removedSnapshots + " leituras removidas." };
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
      el("option", { value: "" }, ["Todos os ranks"])
    ]);
    ["R5", "R4", "R3", "R2", "R1"].forEach(function (r) {
      const o = el("option", { value: r }, [r]);
      if (ui.memberRank === r) o.selected = true;
      rank.append(o);
    });
    const none = el("option", { value: "none" }, ["Sem rank"]);
    if (ui.memberRank === "none") none.selected = true;
    rank.append(none);
    const only = el("input", { type: "checkbox", id: "only-inf", onchange: function (e) { ui.onlyInfractions = e.target.checked; render(); } });
    only.checked = ui.onlyInfractions;
    return el("div", {}, [
      el("h1", {}, ["Aliados"]),
      el("p", { class: "lead" }, ["Cada aliado guarda o histórico de poder, abates, contribuição e o restante do desempenho. A ficha abre o detalhe."]),
      importer("desempenho"),
      el("div", { class: "filters" }, [
        el("input", { id: "member-q", type: "search", placeholder: "Buscar nome ou ID", value: ui.memberQ, "aria-label": "Buscar aliado", oninput: function (e) { ui.memberQ = e.target.value; render(); } }),
        rank,
        el("label", { class: "row" }, [only, "Com infrações"]),
        el("a", { class: "primary", href: "#/aliado/novo", style: "display:inline-flex;align-items:center;text-decoration:none;color:#fff7ef;padding:0 14px;border-radius:8px;min-height:44px" }, ["Novo aliado"])
      ]),
      list.length ? memberTable(list) : el("p", { class: "mute" }, ["Nenhum aliado com esse filtro."])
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

  function sortTh(label, key) {
    const mark = ui.memberSort === key ? (ui.memberDir < 0 ? " ↓" : " ↑") : "";
    return el("th", { scope: "col" }, [el("button", { type: "button", class: "sort", onclick: function () { toggleSort(key); } }, [label + mark])]);
  }

  function memberTable(list) {
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, [
          sortTh("Nome", "name"),
          el("th", { scope: "col" }, ["ID"]),
          sortTh("Rank", "rank"),
          sortTh("Poder", "power"),
          sortTh("Abates", "kills"),
          sortTh("Contribuição", "contribution"),
          sortTh("Infrações", "infractions"),
          el("th", { scope: "col" }, ["Situação"])
        ])]),
        el("tbody", {}, list.map(function (m) {
          const power = KozStore.currentStat(m, "power");
          const kills = KozStore.currentStat(m, "kills");
          const contrib = KozStore.currentStat(m, "contribution");
          return el("tr", { class: m.status === "inativo" ? "inativo" : "" }, [
            td("Nome", el("a", { href: "#/aliado/" + m.id }, [m.name])),
            td("ID", m.gameId || "—"),
            td("Rank", rankBadge(m.rank)),
            td("Poder", power ? el("span", {}, [fmt(power.value), " ", deltaNode(power.delta)]) : "—"),
            td("Abates", kills ? fmt(kills.value) : "—"),
            td("Contribuição", contrib ? fmt(contrib.value) : "—"),
            td("Infrações", String(KozStore.countFor(db, m.id))),
            td("Situação", statusBadge(m.status))
          ]);
        }))
      ])
    ]);
  }

  function viewAliado() {
    const id = route().id;
    if (id === "novo") {
      return el("div", {}, [
        el("p", {}, [el("a", { href: "#/aliados" }, ["Aliados"])]),
        el("h1", {}, ["Novo aliado"]),
        memberForm(null)
      ]);
    }
    const member = memberById(id);
    if (!member) {
      return el("div", {}, [el("h1", {}, ["Aliado não encontrado"]), el("a", { href: "#/aliados" }, ["Voltar aos aliados"])]);
    }
    return el("div", {}, [
      el("p", {}, [el("a", { href: "#/aliados" }, ["Aliados"])]),
      ui.edit ? memberForm(member) : memberHead(member),
      statBoard(member),
      chartBlock(member),
      el("div", { class: "split" }, [
        el("section", {}, [el("h2", {}, ["Histórico"]), historyTable(member), readingForm(member)]),
        el("section", {}, [el("h2", {}, ["Infrações"]), memberInfractions(member)])
      ])
    ]);
  }

  function memberHead(member) {
    return el("div", { class: "person" }, [
      el("div", {}, [
        el("h1", {}, [member.name]),
        el("div", { class: "row" }, [rankBadge(member.rank), statusBadge(member.status), el("span", { class: "mute" }, [member.gameId ? "ID " + member.gameId : "Sem ID"])])
      ]),
      el("button", { type: "button", class: "ghost", onclick: function () { ui.edit = true; render(); } }, ["Editar ficha"])
    ]);
  }

  function memberForm(member) {
    const rank = el("select", { name: "rank" }, [el("option", { value: "" }, ["Sem rank"])]);
    ["R1", "R2", "R3", "R4", "R5"].forEach(function (r) {
      const o = el("option", { value: r }, [r]);
      if (member && member.rank === r) o.selected = true;
      rank.append(o);
    });
    const status = el("select", { name: "status" });
    Object.keys(STATUS).forEach(function (key) {
      const o = el("option", { value: key }, [STATUS[key]]);
      if ((member ? member.status : "ativo") === key) o.selected = true;
      status.append(o);
    });
    const form = el("form", { class: "card", onsubmit: function (e) { saveMember(e, member); } }, [
      el("div", { class: "fields" }, [
        field("Nome no jogo", el("input", { name: "name", required: true, maxlength: "80", value: member ? member.name : "" })),
        field("ID do jogador", el("input", { name: "gameId", maxlength: "40", value: member ? member.gameId : "" })),
        field("Rank", rank),
        field("Situação", status)
      ]),
      field("Notas do oficial", el("textarea", { name: "notes", maxlength: "2000" }, [member ? member.notes : ""])),
      el("div", { class: "row" }, [
        el("button", { class: "primary", type: "submit" }, [member ? "Guardar ficha" : "Criar aliado"]),
        member ? el("button", { type: "button", class: "ghost", onclick: function () { ui.edit = false; render(); } }, ["Cancelar"]) : null,
        member && session.role === "R5" ? el("button", { type: "button", class: "danger", onclick: function () { deleteMember(member); } }, ["Apagar aliado"]) : null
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
    if (!name) return fail("Dê um nome ao aliado.");
    if (rank === null) return fail("O rank fica entre R1 e R5.");
    if (!STATUS[status]) return fail("Situação inválida.");
    if (gameId && db.members.some(function (m) { return m.gameId === gameId && (!member || m.id !== member.id); })) return fail("Já existe um aliado com esse ID.");
    const sameName = db.members.find(function (m) {
      return KozStore.normName(m.name) === KozStore.normName(name) && (!member || m.id !== member.id);
    });
    if (sameName && !gameId && !sameName.gameId) return fail("Já existe um aliado com esse nome. Informe o ID para distinguir.");
    const at = new Date().toISOString();
    if (!member) {
      const created = { id: KozStore.newId(), name: name, gameId: gameId, rank: rank || "", status: status, notes: notes, createdAt: at, updatedAt: at, snapshots: [] };
      db.members.push(created);
      saveDb();
      ui.edit = false;
      go("#/aliado/" + created.id, name + " entrou no conselho.");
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
    ui.notice = { type: "ok", text: "Ficha de " + name + " atualizada." };
    render();
  }

  function fail(text) {
    ui.notice = { type: "err", text: text };
    render();
  }

  function deleteMember(member) {
    if (session.role !== "R5") return;
    if (!confirm("Apagar " + member.name + " e as infrações desse aliado?")) return;
    db.infractions = db.infractions.filter(function (i) { return i.memberId !== member.id; });
    db.members = db.members.filter(function (m) { return m.id !== member.id; });
    saveDb();
    go("#/aliados", member.name + " saiu do conselho, com as infrações dele.");
  }

  function statBoard(member) {
    const cards = ["power", "kills", "contribution"].map(function (key) { return statCard(member, key); });
    const count = KozStore.countFor(db, member.id);
    cards.push(el("article", { class: "kpi" }, [
      el("span", {}, ["Infrações"]),
      el("b", {}, [String(count)]),
      el("span", { class: "mute" }, [count ? "No histórico deste aliado" : "Nenhuma infração contabilizada"])
    ]));
    const board = el("div", { class: "statgrid" }, cards);
    const castle = KozStore.currentStat(member, "castle");
    const extra = el("p", { class: "mute" }, [
      castle ? "Castelo " + fmt(castle.value) + ". " : "",
      member.notes ? member.notes : "Sem notas de oficial."
    ]);
    return el("div", {}, [board, extra]);
  }

  function statCard(member, key) {
    const stat = KozStore.currentStat(member, key);
    const avg = KozStore.allianceAverage(db, key);
    const place = KozStore.placeFor(db, member, key);
    const hint = [];
    if (avg != null) hint.push("Média " + fmt(avg));
    if (place) hint.push(place.place + "º de " + place.of);
    if (stat && stat.date) hint.push(fmtDate(stat.date));
    return el("article", { class: "kpi" }, [
      el("span", {}, [STAT_LABEL[key]]),
      el("b", {}, [stat ? fmt(stat.value) : "—"]),
      stat && stat.delta != null ? deltaNode(stat.delta) : el("span", { class: "mute" }, [stat ? "Primeira leitura" : "Sem leitura"]),
      el("span", { class: "mute" }, [hint.join(" · ") || "—"])
    ]);
  }

  function chartBlock(member) {
    const keys = Object.keys(STAT_LABEL);
    const tabs = el("div", { class: "tabs", role: "tablist" }, keys.map(function (key) {
      return el("button", {
        type: "button",
        class: "ghost",
        role: "tab",
        "aria-pressed": ui.stat === key ? "true" : "false",
        onclick: function () { ui.stat = key; render(); }
      }, [STAT_LABEL[key]]);
    }));
    const series = KozStore.statSeries(member, ui.stat);
    const place = KozStore.placeFor(db, member, ui.stat);
    return el("section", { class: "card" }, [
      el("h2", {}, ["Série de " + STAT_LABEL[ui.stat].toLowerCase()]),
      tabs,
      series.length ? chartSvg(series, STAT_LABEL[ui.stat] + " de " + member.name) : el("p", { class: "mute" }, ["Ainda não há leituras deste número."]),
      place ? el("p", { class: "mute" }, [member.name + " está em " + place.place + "º lugar em " + STAT_LABEL[ui.stat].toLowerCase() + ", entre " + place.of + " aliados com esse número."]) : null
    ]);
  }

  function chartSvg(points, label) {
    const ns = "http://www.w3.org/2000/svg";
    const w = 640, h = 220, pad = { l: 72, r: 16, t: 18, b: 28 };
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("class", "chart");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    const vals = points.map(function (p) { return p.value; });
    const rawMin = Math.min.apply(null, vals);
    const rawMax = Math.max.apply(null, vals);
    let min = rawMin, max = rawMax;
    if (min === max) { min -= 1; max += 1; }
    const span = max - min || 1;
    const innerW = w - pad.l - pad.r;
    const innerH = h - pad.t - pad.b;
    const x = function (i) { return pad.l + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW); };
    const y = function (v) { return pad.t + (1 - (v - min) / span) * innerH; };
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", points.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + "," + y(p.value).toFixed(1); }).join(" "));
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.5");
    svg.appendChild(path);
    const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
    points.forEach(function (p, i) {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", x(i).toFixed(1));
      c.setAttribute("cy", y(p.value).toFixed(1));
      c.setAttribute("r", "4");
      c.setAttribute("fill", "#d4a63a");
      const title = document.createElementNS(ns, "title");
      title.textContent = fmtDate(p.date) + ": " + fmt(p.value);
      c.appendChild(title);
      svg.appendChild(c);
    });
    [[rawMax, pad.t + 10], [rawMin, h - 8]].forEach(function (pair) {
      const t = document.createElementNS(ns, "text");
      t.setAttribute("x", "4");
      t.setAttribute("y", String(pair[1]));
      t.textContent = compact.format(pair[0]);
      svg.appendChild(t);
    });
    return svg;
  }

  function historyTable(member) {
    const snaps = (member.snapshots || []).slice().sort(KozStore.cmpSnap);
    if (!snaps.length) return el("p", { class: "mute" }, ["Sem leituras. Registre uma abaixo ou importe o CSV de desempenho."]);
    const deltas = {};
    Object.keys(STAT_LABEL).forEach(function (key) {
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
        el("thead", {}, [el("tr", {}, ["Data", "Poder", "Δ", "Abates", "Contribuição", "Castelo", "Oficial", ""].map(function (h) { return el("th", { scope: "col" }, [h]); }))]),
        el("tbody", {}, snaps.slice().reverse().map(function (s) {
          return el("tr", {}, [
            td("Data", fmtDate(s.date)),
            td("Poder", fmt(s.power)),
            td("Δ poder", deltaNode(deltas.power.get(s.id))),
            td("Abates", fmt(s.kills)),
            td("Contribuição", fmt(s.contribution)),
            td("Castelo", fmt(s.castle)),
            td("Oficial", s.by || "—"),
            td("", el("button", { type: "button", class: "ghost", onclick: function () { deleteSnap(member, s.id); } }, ["Apagar"]))
          ]);
        }))
      ])
    ]);
  }

  function deleteSnap(member, id) {
    if (!confirm("Apagar esta leitura do histórico?")) return;
    member.snapshots = member.snapshots.filter(function (s) { return s.id !== id; });
    saveDb();
    ui.notice = { type: "ok", text: "Leitura apagada." };
    render();
  }

  function readingForm(member) {
    return el("form", { class: "card", style: "margin-top:12px", onsubmit: function (e) { saveReading(e, member); } }, [
      el("h3", {}, ["Nova leitura"]),
      el("div", { class: "fields" }, [
        field("Data", el("input", { type: "date", name: "date", required: true, value: KozStore.todayIso() })),
        numField("power", "Poder"),
        numField("kills", "Abates"),
        numField("castle", "Castelo"),
        numField("contribution", "Contribuição"),
        numField("donations", "Doações"),
        numField("troops", "Tropas")
      ]),
      field("Nota", el("input", { name: "note", maxlength: "2000" })),
      el("button", { class: "primary", type: "submit" }, ["Guardar leitura"])
    ]);
  }

  function numField(name, label) {
    return field(label, el("input", { name: name, inputmode: "decimal", autocomplete: "off" }));
  }

  function saveReading(e, member) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const date = KozCsv.parseDate(fd.get("date"));
    if (!date) return fail("Data inválida.");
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
    if (any === "bad") return fail("Há um número que não deu para ler. Use 1500000 ou 1.500.000.");
    if (!any) return fail("Informe pelo menos um número de desempenho.");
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
    ui.notice = { type: "ok", text: "Leitura de " + member.name + " guardada." };
    render();
  }

  function memberInfractions(member) {
    const rows = db.infractions.filter(function (i) { return i.memberId === member.id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.at || "").localeCompare(String(a.at || "")); });
    if (!rows.length) return el("p", { class: "mute" }, ["Nenhuma infração contabilizada para " + member.name + "."]);
    const byType = {};
    rows.forEach(function (i) { byType[i.type] = (byType[i.type] || 0) + 1; });
    const summary = Object.keys(byType).sort(function (a, b) { return byType[b] - byType[a]; }).map(function (type) {
      return type + " " + byType[type];
    }).join(" · ");
    return el("div", { class: "stack" }, [
      el("p", {}, [rows.length + " no total. " + summary]),
      infractionTable(rows)
    ]);
  }

  function infractionTable(rows) {
    return el("div", { class: "table-wrap" }, [
      el("table", { class: "stack-table" }, [
        el("thead", {}, [el("tr", {}, ["Data", "Aliado", "Tipo", "Descrição", "Print", ""].map(function (h) { return el("th", { scope: "col" }, [h]); }))]),
        el("tbody", {}, rows.map(function (inf) {
          const m = memberById(inf.memberId);
          const evidence = inf.evidence || inf.sourceFile || "—";
          return el("tr", {}, [
            td("Data", fmtDate(inf.date)),
            td("Aliado", m ? el("a", { href: "#/aliado/" + m.id }, [m.name]) : "—"),
            td("Tipo", inf.type || "—"),
            td("Descrição", el("span", { class: "clip" }, [inf.detail || "—"])),
            td("Print", el("span", { class: "clip", title: evidence }, [evidence])),
            td("", el("button", { type: "button", class: "ghost", onclick: function () { deleteInfraction(inf.id); } }, ["Apagar"]))
          ]);
        }))
      ])
    ]);
  }

  function deleteInfraction(id) {
    if (!confirm("Apagar esta infração da conta?")) return;
    db.infractions = db.infractions.filter(function (i) { return i.id !== id; });
    saveDb();
    ui.notice = { type: "ok", text: "Infração apagada da conta." };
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
    const type = el("select", { id: "inf-type", "aria-label": "Filtrar por tipo", onchange: function (e) { ui.infType = e.target.value; render(); } }, [
      el("option", { value: "" }, ["Todos os tipos"])
    ]);
    tally.byType.forEach(function (t) {
      const o = el("option", { value: t.type }, [t.type + " (" + t.count + ")"]);
      if (ui.infType === t.type) o.selected = true;
      type.append(o);
    });
    return el("div", {}, [
      el("h1", {}, ["Infrações"]),
      el("p", { class: "lead" }, ["Cada linha do CSV gerado dos prints vira uma infração na conta do membro. O nome ou o ID liga a linha ao aliado."]),
      importer("infracoes"),
      el("div", { class: "split", style: "margin:16px 0" }, [
        el("section", { class: "card" }, [el("h2", {}, ["Por tipo"]), bars(tally.byType.map(function (t) { return { label: t.type, count: t.count }; }))]),
        el("section", { class: "card" }, [el("h2", {}, ["Por aliado"]), bars(tally.byMember.slice(0, 10).map(function (row) {
          const m = memberById(row.memberId);
          return { label: m ? m.name : "Aliado removido", count: row.count, href: m ? "#/aliado/" + m.id : "" };
        }))])
      ]),
      el("div", { class: "filters" }, [
        el("input", { id: "inf-q", type: "search", placeholder: "Buscar aliado, tipo ou print", value: ui.infQ, "aria-label": "Buscar infração", oninput: function (e) { ui.infQ = e.target.value; render(); } }),
        type,
        el("button", { type: "button", class: "ghost", onclick: exportTally }, ["Baixar contagem"])
      ]),
      rows.length ? infractionTable(rows) : el("p", { class: "mute" }, ["Nenhuma infração com esse filtro."]),
      manualInfraction(),
      el("h2", {}, ["Levas importadas"]),
      importList(db.imports.filter(function (i) { return i.kind === "infracoes"; }).slice(0, 12))
    ]);
  }

  function exportTally() {
    const lines = ["membro;id;rank;situacao;infracoes;poder;abates;contribuicao;castelo"];
    db.members.slice().sort(function (a, b) { return KozStore.countFor(db, b.id) - KozStore.countFor(db, a.id); }).forEach(function (m) {
      const cell = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
      lines.push([
        m.name, m.gameId, m.rank, STATUS[m.status] || "",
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
    const select = el("select", { name: "member", required: true }, [el("option", { value: "" }, ["Escolha o aliado"])]);
    db.members.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "pt"); }).forEach(function (m) {
      select.append(el("option", { value: m.id }, [m.name]));
    });
    const listId = "inf-type-list";
    const known = TYPES.concat(KozStore.tally(db).byType.map(function (t) { return t.type; }));
    const unique = known.filter(function (t, i) { return known.indexOf(t) === i; });
    return el("form", { class: "card", style: "margin-top:16px", onsubmit: saveManualInfraction }, [
      el("h2", {}, ["Lançar uma infração"]),
      el("div", { class: "fields" }, [
        field("Aliado", select),
        field("Data", el("input", { type: "date", name: "date", required: true, value: KozStore.todayIso() })),
        field("Tipo", el("input", { name: "type", list: listId, required: true, maxlength: "80" })),
        field("Print", el("input", { name: "evidence", maxlength: "240", placeholder: "nome do arquivo do print" }))
      ]),
      field("Descrição", el("input", { name: "detail", maxlength: "2000" })),
      el("datalist", { id: listId }, unique.map(function (t) { return el("option", { value: t }); })),
      el("button", { class: "primary", type: "submit" }, ["Contabilizar"])
    ]);
  }

  function saveManualInfraction(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const member = memberById(String(fd.get("member") || ""));
    const date = KozCsv.parseDate(fd.get("date"));
    const type = String(fd.get("type") || "").trim();
    if (!member) return fail("Escolha o aliado.");
    if (!date) return fail("Data inválida.");
    if (!type) return fail("Informe o tipo da infração.");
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
    ui.notice = { type: "ok", text: "Infração de " + member.name + " contabilizada." };
    render();
  }

  function importer(kind) {
    const title = kind === "infracoes"
      ? "Solte o CSV gerado a partir dos prints. Cada linha entra na conta do membro."
      : "Solte o CSV de desempenho. Cada linha vira uma leitura no histórico do aliado.";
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
        el("button", { type: "button", class: "primary", onclick: function () { pickFile(".csv,text/csv,text/plain", function (f) { readImportFile(f, kind); }); } }, ["Escolher CSV"]),
        el("button", { type: "button", class: "ghost", onclick: function () { download(kind === "infracoes" ? "modelo-infracoes.csv" : "modelo-desempenho.csv", "\uFEFF" + TEMPLATES[kind], "text/csv;charset=utf-8"); } }, ["Baixar modelo"])
      ]),
      field("Ou cole o CSV", el("textarea", { id: "csv-paste", placeholder: kind === "infracoes" ? "data;membro;tipo;descricao;print" : "data;membro;id;poder;abates" })),
      el("button", { type: "button", class: "ghost", onclick: function () { readImportText(document.getElementById("csv-paste").value, "colado.csv", kind); } }, ["Ler texto"])
    ]);
    const kids = [box];
    if (ui.pending && ui.pending.kind === kind) kids.push(mapper(ui.pending));
    return el("section", { class: "stack" }, kids);
  }

  async function readImportFile(file, kind) {
    try { readImportText(await readTextFile(file), file.name || "import.csv", kind); }
    catch (e) { fail("Não consegui ler o arquivo."); }
  }

  function readImportText(text, filename, kind) {
    const all = KozCsv.parseCsv(text || "");
    if (!all.length) return fail("Não encontrei linhas nesse CSV.");
    if (all.length > KozStore.MAX_ROWS + 1) return fail("O CSV passa de 5000 linhas. Divida o arquivo.");
    ui.pending = { kind: kind, filename: filename, all: all, header: true, mapping: null, mapSig: "", batchType: "" };
    ui.notice = null;
    render();
  }

  function pendingTable(p) {
    if (p.header) {
      return {
        headers: (p.all[0] || []).map(function (h, i) { return String(h || "").trim() || ("Coluna " + (i + 1)); }),
        rows: p.all.slice(1)
      };
    }
    const n = p.all.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    return { headers: Array.from({ length: n }, function (_, i) { return "Coluna " + (i + 1); }), rows: p.all };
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
    const fields = FIELDS[p.kind];
    const opts = { rows: table.rows, header: p.header, mapping: p.mapping, batchType: p.batchType, today: KozStore.todayIso() };
    const plan = p.kind === "infracoes" ? KozStore.planInfractions(db, opts) : KozStore.planPerformance(db, opts);
    const can = Number(p.mapping.name) >= 0 || Number(p.mapping.gameId) >= 0;
    const head = el("input", { type: "checkbox", id: "csv-header", onchange: function (e) { p.header = e.target.checked; p.mapSig = ""; render(); } });
    head.checked = p.header !== false;
    const summary = p.kind === "infracoes"
      ? plan.items.length + " infrações entram na conta. " + plan.creates.length + " aliados novos. " + plan.skippedDuplicates + " repetidas. " + plan.errors.length + " com erro."
      : plan.items.filter(function (item) { return item.hasStat; }).length + " leituras entram no histórico. " + plan.creates.length + " aliados novos. " + plan.skippedDuplicates + " repetidas. " + plan.errors.length + " com erro.";
    return el("form", { class: "card stack", onsubmit: function (e) { e.preventDefault(); confirmImport(); } }, [
      el("h2", {}, ["Mapa de " + p.filename]),
      el("p", { class: "mute" }, [table.rows.length + " linhas de dados. A primeira linha é cabeçalho se os nomes das colunas estiverem nela."]),
      el("label", { class: "row" }, [head, "Primeira linha é cabeçalho"]),
      el("div", { class: "fields" }, fields.map(function (pair) { return field(pair[1], columnSelect(table.headers, p.mapping, pair[0])); })),
      p.kind === "infracoes" && !(Number(p.mapping.type) >= 0) ? field("Tipo desta leva, se a coluna não existir", el("input", { id: "batch-type", value: p.batchType, maxlength: "80", placeholder: "NAP", oninput: function (e) { p.batchType = e.target.value; } })) : null,
      el("p", {}, [plan.fatal ? "O CSV passa de 5000 linhas." : summary]),
      plan.assumedDates ? el("p", { class: "mute" }, [plan.assumedDates + " linhas sem data ficam com a data de hoje."]) : null,
      plan.errors.length ? el("ul", {}, plan.errors.slice(0, 6).map(function (err) { return el("li", {}, ["Linha " + err.line + ": " + reasonLabel(err.reason)]); })) : null,
      previewTable(table, p.mapping, fields),
      el("div", { class: "row" }, [
        el("button", { class: "primary", type: "submit", disabled: !can || !!plan.fatal }, [p.kind === "infracoes" ? "Contabilizar infrações" : "Guardar desempenho"]),
        el("button", { type: "button", class: "ghost", onclick: function () { ui.pending = null; render(); } }, ["Cancelar"])
      ])
    ]);
  }

  function columnSelect(headers, mapping, key) {
    const sel = el("select", { id: "map-" + key, onchange: function (e) {
      ui.pending.mapping[key] = e.target.value === "" ? -1 : Number(e.target.value);
      render();
    }});
    const empty = el("option", { value: "" }, ["— não usar —"]);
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
    if (!rows.length) return el("p", { class: "mute" }, ["Sem linhas além do cabeçalho."]);
    return el("div", { class: "table-wrap" }, [
      el("table", {}, [
        el("thead", {}, [el("tr", {}, fields.map(function (f) { return el("th", { scope: "col" }, [f[1]]); }))]),
        el("tbody", {}, rows.map(function (row) {
          return el("tr", {}, fields.map(function (f) {
            const i = Number(mapping[f[0]]);
            const text = i >= 0 ? String(row[i] == null ? "" : row[i]).trim() : "";
            return el("td", {}, [text || "—"]);
          }));
        }))
      ])
    ]);
  }

  function confirmImport() {
    const p = ui.pending;
    if (!p) return;
    const table = ensureMapping(p);
    if (!(Number(p.mapping.name) >= 0 || Number(p.mapping.gameId) >= 0)) return fail("Indique a coluna do membro ou do ID.");
    const opts = { rows: table.rows, header: p.header, mapping: p.mapping, batchType: p.batchType, today: KozStore.todayIso() };
    const plan = p.kind === "infracoes" ? KozStore.planInfractions(db, opts) : KozStore.planPerformance(db, opts);
    if (plan.fatal) return fail("O CSV passa de 5000 linhas. Divida o arquivo.");
    const useful = p.kind === "infracoes" ? plan.items.length : plan.items.filter(function (item) { return item.hasStat || !item.duplicate; }).length;
    if (!useful) {
      return fail(plan.errors.length ? "Nada foi contabilizado. " + plan.errors.slice(0, 4).map(function (e) { return "Linha " + e.line + ": " + reasonLabel(e.reason); }).join(". ") : "Nada novo: essas linhas já estavam no conselho.");
    }
    const record = p.kind === "infracoes"
      ? KozStore.commitInfractions(db, plan, { by: session.name, filename: p.filename })
      : KozStore.commitPerformance(db, plan, { by: session.name, filename: p.filename });
    ui.pending = null;
    const bits = [p.kind === "infracoes"
      ? record.added + " infrações contabilizadas"
      : (record.added ? record.added + " leituras guardadas" : "Fichas atualizadas")];
    if (record.createdMemberIds.length) bits.push(record.createdMemberIds.length + " aliados novos");
    if (plan.skippedDuplicates) bits.push(plan.skippedDuplicates + " linhas repetidas ignoradas");
    if (plan.errors.length) bits.push(plan.errors.length + " linhas com erro");
    ui.notice = { type: "ok", text: bits.join(". ") + "." };
    saveDb();
    render();
  }

  function viewOficiais() {
    const form = el("form", { class: "card", onsubmit: onAddOfficer }, [
      el("h2", {}, ["Novo oficial"]),
      el("p", { class: "lead" }, ["Depois de criar o R4, baixe a cópia e envie a ele. A senha é a que você definir aqui."]),
      el("div", { class: "fields" }, [
        field("Nome", el("input", { name: "name", required: true, maxlength: "80" })),
        field("Senha inicial", el("input", { name: "password", type: "password", required: true, minlength: "8", autocomplete: "new-password" })),
        field("Cargo", el("select", { name: "role" }, [el("option", { value: "R4" }, ["R4"]), el("option", { value: "R5" }, ["R5"])]))
      ]),
      el("button", { class: "primary", type: "submit" }, ["Adicionar oficial"])
    ]);
    return el("div", {}, [
      el("h1", {}, ["Oficiais"]),
      el("p", { class: "lead" }, ["R4 e R5 entram no conselho, lançam desempenho e contabilizam infrações. Só o R5 adiciona ou remove oficiais."]),
      el("div", { class: "table-wrap" }, [
        el("table", { class: "stack-table" }, [
          el("thead", {}, [el("tr", {}, ["Nome", "Cargo", ""].map(function (h) { return el("th", { scope: "col" }, [h]); }))]),
          el("tbody", {}, db.officers.slice().sort(function (a, b) { return a.role < b.role ? 1 : -1; }).map(function (o) {
            return el("tr", {}, [
              td("Nome", o.name + (o.id === session.id ? " (você)" : "")),
              td("Cargo", rankBadge(o.role)),
              td("", el("button", { type: "button", class: "danger", onclick: function () { removeOfficer(o); } }, ["Remover"]))
            ]);
          }))
        ])
      ]),
      form,
      el("section", { class: "card", style: "margin-top:16px" }, [
        el("h2", {}, ["Substituir este navegador"]),
        el("p", { class: "lead" }, ["A cópia passa a ser o conselho daqui. Use isso quando a versão de outro oficial for a que deve valer."]),
        el("div", { class: "row" }, [
          el("button", { type: "button", class: "danger", onclick: function () { pickFile("application/json,.json", function (f) { onCouncilFile(f, "replace"); }); } }, ["Substituir pela cópia"]),
          el("button", { type: "button", class: "danger", onclick: wipeLocal }, ["Apagar conselho deste navegador"])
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
    if (!name || problems.length) return fail(name ? KozAuth.passwordMessage(problems) : "Informe o nome do oficial.");
    if (role !== "R4" && role !== "R5") return fail("O cargo é R4 ou R5.");
    if (db.officers.some(function (o) { return KozStore.normName(o.name) === KozStore.normName(name); })) return fail("Já existe um oficial com esse nome.");
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    const hashed = await hashPassword(password);
    db.officers.push({ id: KozStore.newId(), name: name, role: role, title: "", salt: hashed.salt, hash: hashed.hash, mustChangePassword: true, passAt: new Date().toISOString() });
    saveDb();
    ui.notice = { type: "ok", text: name + " entrou como " + role + ". No primeiro acesso essa senha é trocada." };
    render();
  }

  function removeOfficer(o) {
    const r5 = db.officers.filter(function (x) { return x.role === "R5"; }).length;
    if (o.role === "R5" && r5 <= 1) return fail("O conselho precisa de pelo menos um R5.");
    if (!confirm("Remover " + o.name + " do conselho?")) return;
    db.officers = db.officers.filter(function (x) { return x.id !== o.id; });
    saveDb();
    if (o.id === session.id) {
      logout();
      return;
    }
    ui.notice = { type: "ok", text: o.name + " não entra mais neste conselho." };
    render();
  }

  function wipeLocal() {
    if (!confirm("Apagar o conselho deste navegador? Baixe uma cópia antes se os dados ainda importam.")) return;
    localStorage.removeItem(KEY);
    session = null;
    sessionStorage.removeItem(SESSION);
    db = KozStore.emptyDb();
    if (rosterSeed) KozAuth.applyRoster(db, rosterSeed, KozStore);
    saveDb();
    ui.notice = { type: "ok", text: "Conselho deste navegador apagado. Os oficiais voltam ao primeiro acesso." };
    render();
  }

  function viewConta() {
    return el("div", {}, [
      el("h1", {}, ["Senha"]),
      el("p", { class: "lead" }, ["A nova senha vale neste navegador. Para os outros oficiais receberem a senha nova, eles precisam juntar uma cópia baixada depois da troca."]),
      el("form", { class: "card", style: "max-width:460px", onsubmit: onPassword }, [
        field("Senha atual", el("input", { type: "password", name: "current", autocomplete: "current-password", required: true })),
        field("Nova senha", el("input", { type: "password", name: "next", autocomplete: "new-password", required: true, minlength: "8" })),
        field("Confirmar nova senha", el("input", { type: "password", name: "confirm", autocomplete: "new-password", required: true, minlength: "8" })),
        el("button", { class: "primary", type: "submit" }, ["Guardar senha"])
      ])
    ]);
  }

  async function onPassword(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const me = db.officers.find(function (o) { return o.id === session.id; });
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    if (!(await KozAuth.passwordMatches(me, String(fd.get("current") || "")))) return fail("A senha atual não confere.");
    const result = await KozAuth.setPassword(me, String(fd.get("next") || ""), String(fd.get("confirm") || ""));
    if (!result.ok) return fail(KozAuth.passwordMessage(result.problems));
    saveDb();
    writeSession(me);
    ui.notice = { type: "ok", text: "Senha atualizada." };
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
          el("h1", {}, ["Só o R5 gere oficiais"]),
          el("p", { class: "lead" }, ["A leitura dos aliados e a conta de infrações continuam abertas para o seu R4."]),
          el("a", { href: "#/painel" }, ["Ir ao painel"])
        ]));
      } else node = shell(view());
    } catch (err) {
      console.error(err);
      node = el("p", { class: "err", role: "alert" }, ["Não foi possível abrir esta tela. Recarregue a página."]);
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
