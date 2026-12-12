(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozAuth = api;
})(typeof self !== "undefined" ? self : this, function () {
  const DEFAULT_PASSWORD = "Koz123$";
  const ROSTER_VERSION = "2026-12-12";
  const READING_DATE = "2026-12-12";
  const READING_AT = "2026-12-12T00:00:00.000Z";
  const ITERATIONS = 100000;
  const DEFAULT_HONOR = "A Glória Aguarda";
  const DEFAULT_POWER_TITLE = "Ainda Sem Provas";
  const UNNAMED = {
    "Ainda Não Nomeado": true,
    "Ainda Não Investido": true,
    "Ainda Sem Provas": true,
    "A Glória Aguarda": true
  };

  function slug(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function ally(role, name, power, castle, extra) {
    extra = extra || {};
    return {
      id: extra.id || (role.toLowerCase() + "-" + slug(name)),
      name: name,
      role: role,
      title: extra.title || "",
      power: power,
      castle: castle,
      kills: extra.kills == null ? null : extra.kills,
      hearts: extra.hearts == null ? null : extra.hearts,
      posto: extra.posto || "",
      cargo: extra.cargo || "",
      honra: extra.honra || DEFAULT_HONOR,
      powerTitle: extra.powerTitle || DEFAULT_POWER_TITLE
    };
  }

  function canLogin(role) {
    return role === "R4" || role === "R5";
  }

  function namedText(value) {
    if (!value || UNNAMED[value]) return "";
    return value;
  }

  // Council offices can sign in. Everyone else is a member only.
  // Lord profile numbers override the member-list power when both exist.
  const ROSTER = [
    ally("R5", "ThreeTrees", 65100000, 26, { id: "r5-threetrees", title: "Rei", kills: 526400, hearts: 1797, posto: "Grão-Duque Todos de Chama Sagrada", cargo: "Ainda Não Nomeado" }),
    ally("R4", "Night Lord", 29900000, 23, { id: "r4-night-lord", title: "Senhor da Guerra", kills: 522800, hearts: 1133, posto: "Marquês Castelo Bauínia", cargo: "Ainda Não Nomeado" }),
    ally("R4", "xaxabel", 35100000, 22, { id: "r4-xaxabel", title: "Recrutador", kills: 667900, hearts: 791, posto: "Conde Forte Águia", cargo: "Ainda Não Nomeado" }),
    ally("R4", "ilorla", 56000000, 22, { id: "r4-ilorla", title: "Deusa", kills: 609600, hearts: 1594, posto: "Conde Forte Rouxinol", cargo: "Ainda Não Nomeado" }),
    ally("R4", "leon1217", 26200000, 22, { id: "r4-leon1217", title: "Governador", kills: 756700, hearts: 728, posto: "Ainda Não Investido", cargo: "Cavaleiro Forte Rouxinol" }),
    ally("R4", "Iron Baron", 49600000, 23, { id: "r4-iron-baron", kills: 59900, hearts: 603, posto: "Ainda Não Investido", cargo: "Cavaleiro Castelo Bauínia" }),
    ally("R4", "ChicoBlack", 21000000, 21, { id: "r4-chicoblack", kills: 103400, hearts: 570, posto: "Marquês Castelo Sombra Veloz", cargo: "Ainda Não Nomeado" }),
    ally("R4", "Danimals", 38000000, 23, { id: "r4-danimals", kills: 315500, hearts: 940, posto: "Ainda Não Investido", cargo: "Cavaleiro Todos de Chama Sagrada" }),
    ally("R4", "dudeman", 35400000, 24, { id: "r4-dudeman", kills: 421800, hearts: 813, posto: "Ainda Não Investido", cargo: "Ainda Não Nomeado" }),
    ally("R4", "TechSean", 30000000, 22, { id: "r4-techsean", kills: 176000, hearts: 589, posto: "Ainda Não Investido", cargo: "Cavaleiro Forte Rouxinol" }),
    ally("R4", "ChicagoJit", 56000000, 24, { id: "r4-chicagojit", kills: 534000, hearts: 1287, posto: "Duque Condado de Ondas Azuis", cargo: "Comandante Militar", honra: "Mão de Ouro" }),
    ally("R3", "ColeP", 31400000, 22),
    ally("R3", "Madbone", 20200000, 21),
    ally("R3", "Queen Leila", 24300000, 20),
    ally("R3", "CMD JR", 16700000, 22),
    ally("R3", "Danyxd", 20900000, 20),
    ally("R3", "Just4fun", 47000000, 22),
    ally("R3", "KKenny", 79600000, 24),
    ally("R3", "Eveline1", 27900000, 20),
    ally("R3", "Widalijo", 30800000, 21),
    ally("R3", "hermetica", 41700000, 22),
    ally("R3", "Bellatrix96", 19200000, 21),
    ally("R3", "TakandTak", 33200000, 22),
    ally("R3", "Bullstar", 19700000, 22),
    ally("R3", "Mtn Ekul", 38800000, 22),
    ally("R3", "TheMoi", 37500000, 21),
    ally("R3", "Jaukibruix Altair", 17100000, 22),
    ally("R3", "Forpils", 44600000, 23),
    ally("R3", "Hadoolga", 11300000, 20),
    ally("R3", "XoloToxico", 15100000, 21),
    ally("R3", "Neshaa", 25600000, 20),
    ally("R3", "UrADeekhole", 19400000, 24),
    ally("R3", "LordManKingGuy", 22900000, 21),
    ally("R3", "Royal Heinous", 33700000, 19),
    ally("R3", "BrunoZoka", 23500000, 20),
    ally("R2", "Synetos", 48100000, 20),
    ally("R2", "DudefromKS", 17700000, 20),
    ally("R2", "RandomLord", 20400000, 22),
    ally("R2", "Winter Land", 24000000, 20),
    ally("R2", "NewG", 21000000, 21),
    ally("R2", "Executor 01", 21100000, 16),
    ally("R2", "Gabriel Paulo", 29300000, 20),
    ally("R2", "Stipid Udiot", 27500000, 22),
    ally("R2", "Jerry love", 19100000, 21),
    ally("R2", "The Big Dill", 12200000, 17),
    ally("R2", "Mtkillll", 19000000, 21),
    ally("R2", "Ready432", 16200000, 20),
    ally("R2", "Vilkas", 22000000, 22),
    ally("R2", "FearlessFalcon", 18200000, 20),
    ally("R2", "CoverGirl", 17000000, 20),
    ally("R2", "Strkr", 34300000, 21),
    ally("R2", "DloS", 10100000, 18),
    ally("R2", "MayDay", 18300000, 20),
    ally("R2", "Mommabun", 16100000, 21),
    ally("R2", "Kalabar", 13100000, 19),
    ally("R2", "Rezist", 11100000, 15),
    ally("R2", "Slammyy", 19300000, 22),
    ally("R2", "MysticSanchez", 28800000, 19),
    ally("R2", "graww", 27900000, 19),
    ally("R2", "Bloodrose", 11800000, 20),
    ally("R2", "Ace0501", 26700000, 20),
    ally("R2", "Resinfingerz", 17500000, 19),
    ally("R2", "Filetofish", 23500000, 20),
    ally("R2", "LoboOso", 16400000, 20),
    ally("R2", "Dovahrgon", 16100000, 21),
    ally("R2", "Jamesfli", 30900000, 20),
    ally("R2", "tripbzz", 13500000, 21),
    ally("R2", "punkintaytay", 41500000, 21),
    ally("R2", "Shutbomb", 26600000, 20),
    ally("R2", "Art03", 16300000, 21),
    ally("R2", "tommyshark", 15300000, 20),
    ally("R2", "Slaytina", 20200000, 21),
    ally("R2", "KingJuBandz", 28800000, 19),
    ally("R2", "SatanDaHora", 22300000, 20),
    ally("R1", "Famine", 24200000, 20),
    ally("R1", "No1Angel", 13900000, 20),
    ally("R1", "MjolnirHeim", 25100000, 21),
    ally("R1", "Lady Emille", 14900000, 20),
    ally("R1", "DemonTime69", 17400000, 19),
    ally("R1", "Lisboa86", 14400000, 20),
    ally("R1", "Big Daddy Bob", 24900000, 20),
    ally("R1", "Mulldog", 23400000, 19),
    ally("R1", "socramviolao", 14900000, 20),
    ally("R1", "Homie1956", 39800000, 19),
    ally("R1", "DJ Picklez", 12200000, 19),
    ally("R1", "igorfribeiroo", 13500000, 20),
    ally("R1", "nohav", 13000000, 20),
    ally("R1", "Tamicro", 15600000, 16),
    ally("R1", "Nicotim", 10700000, 20),
    ally("R1", "Bealthy Hitch", 28200000, 19),
    ally("R1", "thisguyry", 25000000, 17),
    ally("R1", "Crkeasling", 13100000, 20),
    ally("R1", "Neto barros", 12400000, 20),
    ally("R1", "Wizardsleeve90", 25600000, 19),
    ally("R1", "Ignxte", 21800000, 20)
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
      if (canLogin(row.role)) {
        const hashed = hashes[row.id];
        if (hashed && hashed.salt && hashed.hash) {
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
          notes: "",
          createdAt: READING_AT,
          updatedAt: READING_AT,
          snapshots: []
        };
        db.members.push(member);
      }
      member.rank = row.role;
      member.posto = row.posto || "";
      member.cargo = row.cargo || "";
      member.honra = row.honra || DEFAULT_HONOR;
      member.powerTitle = row.powerTitle || DEFAULT_POWER_TITLE;
      member.hearts = row.hearts == null ? null : row.hearts;
      if (row.title) {
        const note = "Cargo no conselho: " + row.title + ".";
        if (!member.notes || member.notes.indexOf("Cargo no conselho:") === 0) member.notes = note;
      }
      member.updatedAt = READING_AT;
      if (row.power == null && row.castle == null && row.kills == null) return;
      const snap = {
        id: row.id + "-lista-" + READING_DATE,
        date: READING_DATE,
        power: row.power,
        kills: row.kills,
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

  const WEEKLY = [
    [1, "ChicagoJit", 137176557, "Duque"],
    [2, "ThreeTrees", 105276720, "Grão-Duque"],
    [3, "ilorla", 86930520, "Conde"],
    [4, "Danimals", 72150483, ""],
    [5, "Iron Baron", 60418518, ""],
    [6, "leon1217", 54492194, ""],
    [7, "UrADeekhole", 53967081, ""],
    [8, "dudeman", 53840177, ""],
    [9, "Mtn Ekul", 49875512, ""],
    [10, "ColeP", 47255807, ""],
    [11, "Stipid Udiot", 46932910, ""],
    [12, "Night Lord", 46399564, "Marquês"],
    [13, "Ace0501", 43415944, ""],
    [14, "Synetos", 43408426, ""],
    [15, "Just4fun", 43241701, ""],
    [16, "CMD JR", 41848361, ""],
    [17, "TakandTak", 38415385, ""],
    [18, "Strkr", 38265226, ""],
    [19, "Vilkas", 36867203, ""],
    [20, "xaxabel", 35687505, "Conde"],
    [21, "ChicoBlack", 35488105, "Marquês"],
    [22, "Royal Heinous", 33007789, ""],
    [23, "Widalijo", 32882166, ""],
    [24, "Forpils", 31820600, ""],
    [40, "graww", 21047338, ""],
    [41, "RandomLord", 20932048, ""],
    [42, "DudefromKS", 20894704, ""],
    [43, "Jerry love", 20574590, ""],
    [44, "TheMoi", 20466800, ""],
    [45, "Homie1956", 19253252, ""],
    [46, "SatanDaHora", 18825539, ""],
    [47, "Winter Land", 18792907, ""],
    [48, "KingJuBandz", 18702143, ""],
    [49, "Gabriel Paulo", 18690518, ""],
    [50, "Resinfingerz", 16285518, ""],
    [51, "Bellatrix96", 15794314, ""],
    [52, "Filetofish", 15315796, ""],
    [53, "tommyshark", 15112753, ""],
    [54, "Queen Leila", 14063187, ""],
    [55, "Mommabun", 12673505, ""],
    [56, "Madbone", 12278952, ""],
    [57, "Crkeasling", 12012697, ""],
    [58, "DemonTime69", 11957495, ""],
    [59, "Slaytina", 11857654, ""],
    [60, "igorfribeiroo", 11480185, ""],
    [61, "Dovahrgon", 11433111, ""],
    [62, "Slammyy", 11390509, ""],
    [63, "XoloToxico", 11330029, ""],
    [64, "DloS", 10879217, ""],
    [65, "Jamesfli", 10585412, ""],
    [66, "nohav", 10051961, ""],
    [67, "Rezist", 9914819, ""],
    [68, "NewG", 9911103, ""],
    [69, "Mulldog", 9663145, ""],
    [70, "MysticSanchez", 9560220, ""],
    [71, "Ready432", 9497050, ""],
    [72, "Ignxte", 9380293, ""],
    [73, "thisguyry", 9279442, ""],
    [74, "Mtkillll", 9241765, ""],
    [75, "Wizardsleeve90", 8968779, ""],
    [76, "tripbzz", 8916344, ""],
    [77, "BrunoZoka", 8861291, ""],
    [78, "Art03", 8646789, ""],
    [79, "Big Daddy Bob", 8213820, ""],
    [80, "Lady Emille", 7993102, ""],
    [81, "DJ Picklez", 7799915, ""],
    [82, "hermetica", 7353870, ""],
    [83, "Tamicro", 7041112, ""],
    [84, "Executor 01", 6808352, ""],
    [85, "Hadoolga", 6603049, ""],
    [86, "LordManKingGuy", 6245753, ""],
    [87, "The Big Dill", 5859627, ""],
    [88, "Lisboa86", 5827994, ""],
    [89, "Nicotim", 5624671, ""],
    [90, "No1Angel", 4783712, ""],
    [91, "Famine", 4675279, ""],
    [92, "Bealthy Hitch", 3811807, ""],
    [93, "MjolnirHeim", 3737620, ""],
    [94, "socramviolao", 3016990, ""],
    [95, "Neto barros", 1892137, ""]
  ].map(function (row) {
    return { rank: row[0], name: row[1], points: row[2], nobility: row[3] };
  });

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
    applyRoster: applyRoster,
    canLogin: canLogin,
    namedText: namedText,
    WEEKLY: WEEKLY
  };
});
