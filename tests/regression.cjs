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
  ["ThreeTrees", "R5", "Líder", null, null],
  ["Night Lord", "R4", "Senhor da Guerra", 39000000, 23],
  ["xaxabel", "R4", "Recrutador", 38000000, 22],
  ["ilorla", "R4", "Deusa", 61900000, 22],
  ["leon1217", "R4", "Governador", 42400000, 22],
  ["Iron Baron", "R4", "", 41800000, 23],
  ["ChicoBlack", "R4", "", 46100000, 21],
  ["Danimals", "R4", "", 44800000, 23],
  ["dudeman", "R4", "", 58700000, 23],
  ["TechSean", "R4", "", 33800000, 22],
  ["ChicagoJit", "R4", "", 38400000, 24]
];

assert(auth.ROSTER.length === 11, "roster has 11 officers");
assert(auth.ROSTER.filter(function (r) { return r.role === "R5"; }).length === 1, "one R5");
assert(auth.ROSTER.filter(function (r) { return r.role === "R4"; }).length === 10, "ten R4");
EXPECTED.forEach(function (row, i) {
  const got = auth.ROSTER[i];
  assert(got && got.name === row[0] && got.role === row[1] && got.title === row[2] && got.power === row[3] && got.castle === row[4], "roster row " + row[0]);
});

const seed = JSON.parse(fs.readFileSync(path.join(staff, "seed.json"), "utf8"));
assert(seed.version === auth.ROSTER_VERSION, "seed version");
assert(!JSON.stringify(seed).includes(auth.DEFAULT_PASSWORD), "seed stores hashes, not the initial password");

(async function () {
  for (const row of auth.ROSTER) {
    const hashed = seed.officers[row.id];
    assert(hashed && hashed.salt && hashed.hash, "seed hash for " + row.name);
    const officer = { salt: hashed.salt, hash: hashed.hash };
    assert(await auth.passwordMatches(officer, auth.DEFAULT_PASSWORD), "initial password opens " + row.name);
    assert(!(await auth.passwordMatches(officer, "outra-senha")), "wrong password rejected for " + row.name);
  }

  const db = store.emptyDb();
  auth.applyRoster(db, seed, store);
  assert(db.officers.length === 11, "apply roster officers");
  assert(db.officers.every(function (o) { return o.mustChangePassword === true; }), "first login must change password");
  const leader = auth.findOfficer(db, "threetrees", store);
  assert(leader && leader.role === "R5" && leader.id === "r5-threetrees", "nickname login is case insensitive");
  const spaces = auth.findOfficer(db, "  night   lord ", store);
  assert(spaces && spaces.role === "R4" && spaces.title === "Senhor da Guerra", "nickname ignores extra spaces");
  assert(auth.findOfficer(db, "Kael", store) === null, "unknown nickname");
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
  const castle = store.currentStat(ilorla, "castle");
  assert(ilorla && power && power.value === 61900000 && castle && castle.value === 22, "Deusa reading from the member list");
  assert(store.findMember(db, { name: "ThreeTrees" }) && store.currentStat(store.findMember(db, { name: "ThreeTrees" }), "power") == null, "R5 has no invented power");

  auth.applyRoster(db, seed, store);
  assert(db.officers.length === 11 && db.members.length === 11, "roster apply is idempotent");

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
