const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const staff = path.join(root, "staff");
let failed = 0;

function assert(cond, message) {
  if (cond) return;
  failed += 1;
  console.error("FAIL " + message);
}

function load(filename, sandbox) {
  sandbox.module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(staff, filename), "utf8"), sandbox, { filename: filename });
  return sandbox.module.exports;
}

const sandbox = {
  console: console,
  crypto: globalThis.crypto,
  structuredClone: structuredClone,
  TextEncoder: TextEncoder,
  TextDecoder: TextDecoder,
  btoa: btoa,
  atob: atob
};
sandbox.self = sandbox;
const mem = {};
sandbox.localStorage = {
  getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
  setItem: function (k, v) { mem[k] = String(v); }
};
const csv = load("csv.js", sandbox);
sandbox.KozCsv = csv;
const store = load("store.js", sandbox);
const auth = load("auth.js", sandbox);

const EXPECTED = [
  ["ThreeTrees", "R5", "Rei", 65100000, 26, 526400, 1797],
  ["Night Lord", "R4", "Senhor da Guerra", 29900000, 23, 522800, 1133],
  ["xaxabel", "R4", "Recrutador", 35100000, 22, 667900, 791],
  ["ilorla", "R4", "Deusa", 56000000, 22, 609600, 1594],
  ["leon1217", "R4", "Governador", 26200000, 22, 756700, 728],
  ["Iron Baron", "R4", "", 49600000, 23, 59900, 603],
  ["ChicoBlack", "R4", "", 21000000, 21, 103400, 570],
  ["Danimals", "R4", "", 38000000, 23, 315500, 940],
  ["dudeman", "R4", "", 35400000, 24, 421800, 813],
  ["TechSean", "R4", "", 30000000, 22, 176000, 589],
  ["ChicagoJit", "R4", "", 56000000, 24, 534000, 1287]
];

assert(auth.ROSTER.length === 97, "roster has every member");
assert(auth.ROSTER.filter(function (r) { return r.role === "R5"; }).length === 1, "one R5");
assert(auth.ROSTER.filter(function (r) { return r.role === "R4"; }).length === 10, "ten R4");
assert(auth.ROSTER.filter(function (r) { return r.role === "R3"; }).length === 25, "twenty-five R3");
assert(auth.ROSTER.filter(function (r) { return r.role === "R2"; }).length === 38, "thirty-eight R2");
assert(auth.ROSTER.filter(function (r) { return r.role === "R1"; }).length === 23, "twenty-three R1");
EXPECTED.forEach(function (row) {
  const got = auth.ROSTER.find(function (r) { return r.name === row[0]; });
  assert(got && got.role === row[1] && got.title === row[2] && got.power === row[3] && got.castle === row[4] && got.kills === row[5] && got.hearts === row[6], "roster row " + row[0]);
});
assert(auth.namedText("Ainda Não Nomeado") === "" && auth.namedText("Ainda Não Investido") === "" && auth.namedText("A Glória Aguarda") === "" && auth.namedText("Ainda Sem Provas") === "", "placeholders are not highlighted titles");
assert(auth.namedText("Rei") === "Rei" && auth.namedText("Mão de Ouro") === "Mão de Ouro" && auth.namedText("Comandante Militar") === "Comandante Militar", "named offices stay visible");
assert(auth.WEEKLY.length === 80, "weekly ranking lists only the printed places");
assert(auth.WEEKLY[0].rank === 1 && auth.WEEKLY[0].name === "ChicagoJit" && auth.WEEKLY[0].points === 137176557 && auth.WEEKLY[0].nobility === "Duque", "ChicagoJit leads the weekly ranking");
assert(auth.WEEKLY[1].name === "ThreeTrees" && auth.WEEKLY[1].rank === 2 && auth.WEEKLY[1].nobility === "Grão-Duque", "ThreeTrees is second");
assert(auth.WEEKLY[2].name === "ilorla" && auth.WEEKLY[2].rank === 3 && auth.WEEKLY[2].nobility === "Conde", "ilorla is third");
assert(!auth.WEEKLY.some(function (row) { return row.rank >= 25 && row.rank <= 39; }), "ranks 25 to 39 are absent");
auth.WEEKLY.forEach(function (row) {
  assert(auth.ROSTER.some(function (member) { return member.name === row.name; }), "weekly name is a member: " + row.name);
});
const painel = fs.readFileSync(path.join(staff, "app.js"), "utf8");
const painelFn = painel.slice(painel.indexOf("function viewPainel"));
assert(painelFn.indexOf("weeklyBoard()") >= 0 && painelFn.indexOf("weeklyBoard()") < painelFn.indexOf('t("dash.title")'), "weekly ranking is the first dashboard block");
const chicago = auth.ROSTER.find(function (r) { return r.name === "ChicagoJit"; });
assert(chicago && chicago.posto === "Duque Condado de Ondas Azuis" && chicago.cargo === "Comandante Militar" && chicago.honra === "Mão de Ouro" && chicago.powerTitle === "Ainda Sem Provas", "ChicagoJit profile");
const cole = auth.ROSTER.find(function (r) { return r.name === "ColeP"; });
assert(cole && cole.role === "R3" && cole.power === 31400000 && cole.castle === 22 && cole.honra === "A Glória Aguarda" && !auth.canLogin(cole.role), "R3 is a member without login");
const trees = auth.ROSTER.find(function (r) { return r.name === "ThreeTrees"; });
assert(trees && trees.castle === 26 && trees.week && trees.week.helps === 10 && trees.week.rewards === 0 && trees.week.rewardsMax === 3, "ThreeTrees helps 10 and rewards 0");
const chico = auth.ROSTER.find(function (r) { return r.name === "ChicoBlack"; });
assert(chico && chico.week && chico.week.rewards === 3, "ChicoBlack rewards 3");
const manny = auth.ROSTER.find(function (r) { return r.name === "Mannyflowers"; });
assert(manny && manny.role === "R1" && manny.castle === 20 && !auth.canLogin(manny.role), "Mannyflowers exists and cannot log in");
const peterson = auth.ROSTER.find(function (r) { return r.name === "Lord Peterson"; });
assert(peterson && peterson.role === "R1" && peterson.week && peterson.week.soldierKills === 11 && !auth.canLogin(peterson.role), "Lord Peterson soldierKills 11");
const gabriel = auth.ROSTER.find(function (r) { return r.name === "Gabriel Paulo"; });
assert(gabriel && gabriel.role === "R3" && gabriel.castle === 20 && !auth.canLogin(gabriel.role), "Gabriel Paulo is R3 without login");
assert(auth.ROSTER.find(function (r) { return r.name === "KKenny"; }).castle === 25, "KKenny castle is 25");
assert(auth.ROSTER.find(function (r) { return r.name === "Lady Emille"; }).castle === 21, "Lady Emille castle is 21");
assert(auth.ROSTER.find(function (r) { return r.name === "Rezist"; }).castle === 16, "Rezist castle is 16");
assert(!auth.WEEKLY.some(function (row) { return row.name === "Mannyflowers" || row.name === "Lord Peterson"; }), "new members have no invented VS rank");
const withoutWeek = auth.ROSTER.filter(function (r) { return !r.week; }).map(function (r) { return r.name; }).sort();
assert(withoutWeek.length === 2 && withoutWeek[0] === "TakandTak" && withoutWeek[1] === "UrADeekhole", "only members missing from the reward screen have no week");

const seed = JSON.parse(fs.readFileSync(path.join(staff, "seed.json"), "utf8"));
assert(seed.version === auth.ROSTER_VERSION, "seed version");
assert(Object.keys(seed.officers).length === 11, "only R4 and R5 have login hashes");
assert(!seed.officers["r3-colep"] && !seed.officers["r1-famine"], "members below R4 have no password hash");
assert(!JSON.stringify(seed).includes(auth.DEFAULT_PASSWORD), "seed stores hashes, not the initial password");

(async function () {
  for (const row of auth.ROSTER.filter(function (r) { return auth.canLogin(r.role); })) {
    const hashed = seed.officers[row.id];
    assert(hashed && hashed.salt && hashed.hash, "seed hash for " + row.name);
    const officer = { salt: hashed.salt, hash: hashed.hash };
    assert(await auth.passwordMatches(officer, auth.DEFAULT_PASSWORD), "initial password opens " + row.name);
    assert(!(await auth.passwordMatches(officer, "outra-senha")), "wrong password rejected for " + row.name);
  }

  const db = store.emptyDb();
  auth.applyRoster(db, seed, store);
  assert(db.officers.length === 11, "apply roster officers");
  assert(db.members.length === 97, "apply roster members");
  assert(db.officers.every(function (o) { return o.mustChangePassword === true; }), "first login must change password");
  const leader = auth.findOfficer(db, "threetrees", store);
  assert(leader && leader.role === "R5" && leader.id === "r5-threetrees", "nickname login is case insensitive");
  const spaces = auth.findOfficer(db, "  night   lord ", store);
  assert(spaces && spaces.role === "R4" && spaces.title === "Senhor da Guerra", "nickname ignores extra spaces");
  assert(auth.findOfficer(db, "ColeP", store) === null, "R3 nickname cannot sign in");
  assert(await auth.credentialsMatch(null, auth.DEFAULT_PASSWORD) === false, "unknown nickname is rejected");
  assert(await auth.credentialsMatch(leader, "senha-errada") === false, "wrong password is rejected without a different signal");
  assert(await auth.credentialsMatch(leader, auth.DEFAULT_PASSWORD) === true, "right nickname and password match");
  const loginSource = fs.readFileSync(path.join(staff, "app.js"), "utf8");
  assert(!loginSource.includes("officer-names") && !loginSource.includes('list: "officer-names"'), "login nickname is typed, not picked from a list");
  assert(loginSource.includes('autocomplete: "off"'), "login fields do not ask the browser for a saved identity");
  const i18n = load("i18n.js", sandbox);
  assert(i18n.lang() === "en", "default language is English");
  const labels = ["nav.dashboard", "nav.allies", "nav.infractions", "nav.officers", "nav.password"];
  const seen = {};
  ["en", "es", "pt"].forEach(function (code) {
    i18n.setLang(code);
    labels.forEach(function (key) {
      const value = i18n.t(key);
      assert(value && value !== key, code + " has " + key);
      seen[key] = seen[key] || {};
      seen[key][code] = value;
    });
  });
  ["nav.dashboard", "nav.infractions", "nav.officers", "nav.password"].forEach(function (key) {
    assert(seen[key].en !== seen[key].es && seen[key].en !== seen[key].pt && seen[key].es !== seen[key].pt, key + " changes with the language");
  });
  assert(seen["nav.allies"].en !== seen["nav.allies"].pt, "nav.allies changes from English");
  i18n.setLang("pt");
  assert(i18n.choices().indexOf("en") >= 0, "English stays available from Português");
  i18n.setLang("en");
  assert(i18n.choices().indexOf("es") >= 0 && i18n.choices().indexOf("pt") >= 0 && i18n.choices().indexOf("en") < 0, "English offers Español and Português");
  const used = {};
  const keyRe = /\bt\("([a-z0-9.]+)"(?=\s*[,)])/g;
  let found;
  while ((found = keyRe.exec(loginSource))) used[found[1]] = true;
  Object.keys(used).forEach(function (key) {
    ["en", "es", "pt"].forEach(function (code) {
      assert(i18n.STR[code][key], code + " missing " + key);
    });
  });
  i18n.setLang("en");
  const ilorla = store.findMember(db, { name: "ilorla" });
  const power = store.currentStat(ilorla, "power");
  const kills = store.currentStat(ilorla, "kills");
  const castle = store.currentStat(ilorla, "castle");
  assert(ilorla && power && power.value === 56000000 && kills && kills.value === 609600 && castle && castle.value === 22 && ilorla.hearts === 1594 && ilorla.posto === "Conde Forte Rouxinol", "Deusa reading from the lord profile");
  const leaderMember = store.findMember(db, { name: "ThreeTrees" });
  const leaderPower = store.currentStat(leaderMember, "power");
  assert(leader && leader.title === "Rei" && leaderMember && leaderPower && leaderPower.value === 65100000 && leaderMember.hearts === 1797 && leaderMember.posto === "Grão-Duque Todos de Chama Sagrada" && leaderMember.cargo === "Ainda Não Nomeado", "R5 is King with the lord profile");
  const below = store.findMember(db, { name: "Famine" });
  assert(below && below.rank === "R1" && below.powerTitle === "Ainda Sem Provas" && below.honra === "A Glória Aguarda" && !seed.officers[below.id], "R1 stays out of the login seed");

  auth.applyRoster(db, seed, store);
  assert(db.officers.length === 11 && db.members.length === 97, "roster apply is idempotent");
  const mannyMember = store.findMember(db, { name: "Mannyflowers" });
  assert(mannyMember && mannyMember.rank === "R1" && mannyMember.week && mannyMember.week.helps === 96 && mannyMember.week.rewards === 0 && auth.findOfficer(db, "Mannyflowers", store) === null, "Mannyflowers is stored without a login");
  const petersonMember = store.findMember(db, { name: "Lord Peterson" });
  assert(petersonMember && petersonMember.week && petersonMember.week.soldierKills === 11 && petersonMember.week.rewardsMax === 3, "Lord Peterson week is on the member");
  const treesMember = store.findMember(db, { name: "ThreeTrees" });
  assert(treesMember && treesMember.week && treesMember.week.helps === 10 && treesMember.week.rewards === 0 && treesMember.week.cityAttacks === 2 && treesMember.week.soldierKills === 0 && treesMember.week.donations === 4, "ThreeTrees week is on the member");
  assert(store.findMember(db, { name: "ChicoBlack" }).week.rewards === 3, "ChicoBlack week rewards are 3");
  const kenny = store.findMember(db, { name: "KKenny" });
  kenny.snapshots.push({
    id: "old-kkenny",
    date: "2026-12-12",
    power: 79600000,
    kills: null,
    castle: 24,
    contribution: null,
    donations: null,
    troops: null,
    at: "2026-12-12T00:00:00.000Z"
  });
  auth.applyRoster(db, seed, store);
  assert(kenny.snapshots.some(function (s) { return s.date === "2026-12-12" && s.castle === 24; }), "older castle reading stays");
  assert(store.currentStat(kenny, "castle").value === 25, "KKenny current castle is 25");
  assert(kenny.snapshots.filter(function (s) { return s.date === "2026-12-13"; }).length === 1, "new roster date adds one snapshot");
  assert(store.currentStat(store.findMember(db, { name: "Lady Emille" }), "castle").value === 21, "Lady Emille current castle is 21");
  assert(store.currentStat(store.findMember(db, { name: "Rezist" }), "castle").value === 16, "Rezist current castle is 16");
  assert(store.findMember(db, { name: "Gabriel Paulo" }).rank === "R3", "Gabriel Paulo rank is stored as R3");

  const problems = auth.passwordProblems("Koz123$", "Koz123$");
  assert(problems.indexOf("default") >= 0, "cannot keep the initial password");
  assert(auth.passwordProblems("curta", "curta").indexOf("short") >= 0, "new password minimum");
  assert(auth.passwordProblems("conselho127", "outra").indexOf("mismatch") >= 0, "confirmation must match");
  assert(auth.passwordMessage(["default"]).length > 0, "password message");

  const changed = await auth.setPassword(leader, "conselho127", "conselho127");
  assert(changed.ok && leader.mustChangePassword === false, "first login sets a personal password");
  assert(await auth.passwordMatches(leader, "conselho127"), "personal password works");
  assert(!(await auth.passwordMatches(leader, auth.DEFAULT_PASSWORD)), "initial password stops working");
  auth.applyRoster(db, seed, store);
  assert(leader.mustChangePassword === false && (await auth.passwordMatches(leader, "conselho127")), "a later roster load keeps the personal password");

  const incoming = store.emptyDb();
  auth.applyRoster(incoming, seed, store);
  const remote = auth.findOfficer(incoming, "xaxabel", store);
  await auth.setPassword(remote, "recruta999", "recruta999");
  remote.passAt = "2099-01-01T00:00:00.000Z";
  const merged = store.mergeDb(db, incoming);
  const kept = auth.findOfficer(merged, "xaxabel", store);
  assert(kept.mustChangePassword === false && (await auth.passwordMatches(kept, "recruta999")), "merge keeps the newer password and the changed flag");

  const text = [
    "nome;data;tipo;descricao;print",
    "ilorla;10/12/2026;NAP;Ataque na janela;print-a",
    "ilorla;10/12/2026;NAP;Ataque na janela;print-a",
    "Danimals;10/12/2026;Sem doação;;print-b"
  ].join("\n");
  const rows = csv.parseCsv(text);
  const plan = store.planInfractions(db, { rows: rows, mapping: csv.mapColumns(rows[0]), header: true });
  assert(plan.items.length === 2 && plan.skippedDuplicates === 1 && plan.creates.length === 0, "infraction import uses the roster and skips a repeated print");
  const committed = store.commitInfractions(db, plan, { by: "ThreeTrees" });
  assert(store.countFor(db, ilorla.id) === 1 && committed.id, "one NAP stays on the account");
  const undone = store.undoImport(db, committed.id);
  assert(undone.removedInfractions === 2 && store.countFor(db, ilorla.id) === 0, "undo removes the imported infractions");

  const deploy = fs.readFileSync(path.join(root, ".github", "workflows", "deploy.yml"), "utf8");
  assert(deploy.includes("node tests/regression.cjs"), "workflow runs regression tests");
  assert(deploy.includes("cp -r staff _site/staff"), "published site includes the council");
  const template = fs.readFileSync(path.join(root, "template.html"), "utf8");
  assert(template.includes('href="staff/"'), "wiki banner links to the council");
  const uiEntry = fs.readFileSync(path.join(staff, "ui-entry.jsx"), "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert(pkg.dependencies.recharts === "2.15.4", "charts use Recharts 2.15.4");
  assert(pkg.dependencies["@tanstack/react-virtual"] === "3.13.19", "lists use TanStack Virtual 3.13.19");
  assert(uiEntry.includes("ANIMATION_MS = 1200") && uiEntry.includes("animationDuration: ANIMATION_MS") && uiEntry.includes('animationEasing: "ease-out"'), "charts animate on load");
  assert(uiEntry.includes("useVirtualizer") && uiEntry.includes("THRESHOLD = 24"), "long lists virtualize from 24 rows");
  assert(uiEntry.includes("row.week") && loginSource.includes("weekBoard") && loginSource.includes('t("week.helps")') && loginSource.includes('t("week.soldierKills")'), "ally screens show the weekly reward figures");
  assert(fs.existsSync(path.join(staff, "vendor", "koz-ui.js")), "UI bundle is built");
  assert(fs.readFileSync(path.join(staff, "index.html"), "utf8").includes("vendor/koz-ui.js"), "council page loads the UI bundle");
  const branching = fs.readFileSync(path.join(root, "docs", "BRANCHING.md"), "utf8");
  assert(branching.includes("pull request into `main`"), "branch standard targets main");

  if (failed) {
    console.error(failed + " failed");
    process.exit(1);
  }
  console.log("regression ok");
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
