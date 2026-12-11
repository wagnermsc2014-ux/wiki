(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozAuth = api;
})(typeof self !== "undefined" ? self : this, function () {
  const DEFAULT_PASSWORD = "Koz123$";
  const ROSTER_VERSION = "2026-12-11";
  const READING_DATE = "2026-12-11";
  const READING_AT = "2026-12-11T00:00:00.000Z";
  const ITERATIONS = 100000;

  // Nicknames, ranks and the member-list reading from the alliance screenshots.
  const ROSTER = [
    { id: "r5-threetrees", name: "ThreeTrees", role: "R5", title: "Líder", power: null, castle: null },
    { id: "r4-night-lord", name: "Night Lord", role: "R4", title: "Senhor da Guerra", power: 39000000, castle: 23 },
    { id: "r4-xaxabel", name: "xaxabel", role: "R4", title: "Recrutador", power: 38000000, castle: 22 },
    { id: "r4-ilorla", name: "ilorla", role: "R4", title: "Deusa", power: 61900000, castle: 22 },
    { id: "r4-leon1217", name: "leon1217", role: "R4", title: "Governador", power: 42400000, castle: 22 },
    { id: "r4-iron-baron", name: "Iron Baron", role: "R4", title: "", power: 41800000, castle: 23 },
    { id: "r4-chicoblack", name: "ChicoBlack", role: "R4", title: "", power: 46100000, castle: 21 },
    { id: "r4-danimals", name: "Danimals", role: "R4", title: "", power: 44800000, castle: 23 },
    { id: "r4-dudeman", name: "dudeman", role: "R4", title: "", power: 58700000, castle: 23 },
    { id: "r4-techsean", name: "TechSean", role: "R4", title: "", power: 33800000, castle: 22 },
    { id: "r4-chicagojit", name: "ChicagoJit", role: "R4", title: "", power: 38400000, castle: 24 }
  ];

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
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt, iterations: ITERATIONS, hash: "SHA-256" }, key, 256);
    return { salt: bytesToB64(salt), hash: bytesToB64(new Uint8Array(bits)) };
  }

  function sameHash(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }

  const DUMMY_SALT = "AAAAAAAAAAAAAAAAAAAAAA==";
  const DUMMY_HASH = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

  async function passwordMatches(officer, password) {
    if (!officer || !officer.salt || !officer.hash) return false;
    const hashed = await hashPassword(String(password || ""), officer.salt);
    return sameHash(hashed.hash, officer.hash);
  }

  async function credentialsMatch(officer, password) {
    const eligible = officer && officer.salt && officer.hash && (officer.role === "R4" || officer.role === "R5");
    const matches = await passwordMatches(eligible ? officer : { salt: DUMMY_SALT, hash: DUMMY_HASH }, password);
    return !!(eligible && matches);
  }

  function passwordProblems(password, confirm) {
    const problems = [];
    const next = String(password || "");
    if (next !== String(confirm || "")) problems.push("mismatch");
    if (next.length < 8) problems.push("short");
    if (next === DEFAULT_PASSWORD) problems.push("default");
    return problems;
  }

  function passwordMessage(problems) {
    const list = problems || [];
    if (list.indexOf("mismatch") >= 0) return "A nova senha precisa ser igual nos dois campos.";
    if (list.indexOf("short") >= 0) return "A nova senha precisa ter pelo menos 8 caracteres.";
    if (list.indexOf("default") >= 0) return "Escolha uma senha diferente da senha inicial.";
    return "";
  }

  async function setPassword(officer, password, confirm) {
    const problems = passwordProblems(password, confirm);
    if (problems.length) return { ok: false, problems: problems };
    const hashed = await hashPassword(password);
    officer.salt = hashed.salt;
    officer.hash = hashed.hash;
    officer.mustChangePassword = false;
    officer.passAt = new Date().toISOString();
    return { ok: true, problems: [] };
  }

  function findOfficer(db, nickname, store) {
    const key = store.normName(nickname);
    if (!key) return null;
    return (db.officers || []).find(function (o) { return store.normName(o.name) === key; }) || null;
  }

  function applyRoster(db, seed, store) {
    const hashes = seed && seed.officers ? seed.officers : {};
    if (!db.officers) db.officers = [];
    if (!db.members) db.members = [];
    ROSTER.forEach(function (row) {
      const hashed = hashes[row.id];
      if (!hashed || !hashed.salt || !hashed.hash) return;
      let officer = db.officers.find(function (o) { return store.normName(o.name) === store.normName(row.name); });
      if (!officer) {
        officer = {
          id: row.id,
          name: row.name,
          role: row.role,
          title: row.title,
          salt: hashed.salt,
          hash: hashed.hash,
          mustChangePassword: true,
          passAt: READING_AT
        };
        db.officers.push(officer);
      } else {
        officer.role = row.role;
        officer.title = row.title;
        if (!officer.salt || !officer.hash) {
          officer.salt = hashed.salt;
          officer.hash = hashed.hash;
          officer.mustChangePassword = true;
          officer.passAt = officer.passAt || READING_AT;
        }
      }
      let member = store.findMember(db, { name: row.name });
      if (!member) {
        member = {
          id: "member-" + row.id,
          name: row.name,
          gameId: "",
          rank: row.role,
          status: "ativo",
          notes: row.title ? "Cargo no conselho: " + row.title + "." : "",
          createdAt: READING_AT,
          updatedAt: READING_AT,
          snapshots: []
        };
        db.members.push(member);
      } else if (!member.rank) {
        member.rank = row.role;
      }
      if (row.power == null && row.castle == null) return;
      const snap = {
        id: row.id + "-lista",
        date: READING_DATE,
        power: row.power,
        kills: null,
        castle: row.castle,
        contribution: null,
        donations: null,
        troops: null,
        note: "Lista de membros",
        by: "Lista de membros",
        batchId: "roster-" + ROSTER_VERSION,
        at: READING_AT
      };
      member.snapshots = member.snapshots || [];
      const key = store.snapKey(snap);
      if (!member.snapshots.some(function (s) { return store.snapKey(s) === key; })) member.snapshots.push(snap);
    });
    db.rosterVersion = ROSTER_VERSION;
    return db;
  }

  return {
    DEFAULT_PASSWORD: DEFAULT_PASSWORD,
    ROSTER_VERSION: ROSTER_VERSION,
    ROSTER: ROSTER,
    ITERATIONS: ITERATIONS,
    hashPassword: hashPassword,
    sameHash: sameHash,
    passwordMatches: passwordMatches,
    credentialsMatch: credentialsMatch,
    passwordProblems: passwordProblems,
    passwordMessage: passwordMessage,
    setPassword: setPassword,
    findOfficer: findOfficer,
    applyRoster: applyRoster
  };
});
