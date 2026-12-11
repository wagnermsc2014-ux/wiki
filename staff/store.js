(function (root, factory) {
  const csv = root && root.KozCsv ? root.KozCsv : require("./csv.js");
  const api = factory(csv);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozStore = api;
})(typeof self !== "undefined" ? self : this, function (csv) {
  const STATS = ["power", "kills", "castle", "contribution", "donations", "troops"];
  const MAX_ROWS = 5000;

  function newId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function todayIso() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function normName(value) {
    return csv.normKey(value);
  }

  function normRank(value) {
    const t = String(value || "").toUpperCase().replace(/[\s._-]+/g, "");
    if (!t) return "";
    const exact = t.match(/^(?:RANK|CARGO)?R?([1-5])$/);
    if (exact) return "R" + exact[1];
    const loose = t.match(/^R([1-5])([^0-9]|$)/);
    if (loose) return "R" + loose[1];
    return null;
  }

  function emptyDb() {
    return { version: 1, officers: [], members: [], infractions: [], imports: [] };
  }

  function clip(value, max) {
    const s = String(value || "").trim();
    return s.length > max ? s.slice(0, max) : s;
  }

  function findMember(db, hint) {
    const gameId = hint && hint.gameId ? String(hint.gameId).trim() : "";
    if (gameId) {
      const byId = db.members.find(function (m) { return m.gameId === gameId; });
      if (byId) return byId;
    }
    const name = normName(hint && hint.name);
    if (!name) return null;
    return db.members.find(function (m) { return normName(m.name) === name; }) || null;
  }

  function cmpSnap(a, b) {
    const d = String(a.date || "").localeCompare(String(b.date || ""));
    if (d) return d;
    return String(a.at || "").localeCompare(String(b.at || ""));
  }

  function snapKey(s) {
    return [s.date || ""].concat(STATS.map(function (k) {
      return s[k] == null ? "" : String(s[k]);
    })).join("|");
  }

  function infKey(inf) {
    return [inf.memberId, inf.date || "", normName(inf.type), normName(inf.detail), normName(inf.evidence)].join("|");
  }

  function statSeries(member, key) {
    return (member.snapshots || []).slice().sort(cmpSnap).filter(function (s) {
      return typeof s[key] === "number" && Number.isFinite(s[key]);
    }).map(function (s) {
      return { date: s.date, value: s[key], at: s.at };
    });
  }

  function currentStat(member, key) {
    const series = statSeries(member, key);
    if (!series.length) return null;
    const last = series[series.length - 1];
    const previous = series.length > 1 ? series[series.length - 2] : null;
    return {
      value: last.value,
      date: last.date,
      delta: previous ? last.value - previous.value : null
    };
  }

  function idx(mapping, key) {
    if (!mapping) return -1;
    const n = Number(mapping[key]);
    return Number.isInteger(n) && n >= 0 ? n : -1;
  }

  function cell(row, mapping, key) {
    const i = idx(mapping, key);
    if (i < 0) return "";
    return String(row[i] == null ? "" : row[i]).trim();
  }

  function lineNo(index, hasHeader) {
    return index + (hasHeader ? 2 : 1);
  }

  function memberKey(name, gameId) {
    const id = String(gameId || "").trim();
    if (id) return "id:" + id;
    return "name:" + normName(name);
  }

  function remember(known, ref, name, gameId) {
    if (gameId) known.set("id:" + gameId, ref);
    const nameKey = normName(name);
    if (!nameKey) return;
    const current = known.get("name:" + nameKey);
    if (!current || current === ref) known.set("name:" + nameKey, ref);
  }

  function resolveRef(db, known, name, gameId) {
    if (gameId && known.get("id:" + gameId)) return known.get("id:" + gameId);
    if (!normName(name)) return null;
    const byName = known.get("name:" + normName(name));
    if (!byName) return null;
    if (!gameId) return byName;
    if (String(byName).indexOf("new:") === 0) return byName;
    const member = db.members.find(function (m) { return m.id === byName; });
    if (!member || !member.gameId || member.gameId === gameId) return byName;
    return null;
  }

  function takeRef(db, known, creates, name, gameId) {
    let ref = resolveRef(db, known, name, gameId);
    let key = memberKey(name, gameId);
    if (!ref) {
      ref = "new:" + key;
      creates.push({ key: key, name: name, gameId: gameId });
    } else if (String(ref).indexOf("new:") === 0) {
      key = ref.slice(4);
      const created = creates.find(function (c) { return c.key === key; });
      if (created) {
        if (!created.gameId && gameId) created.gameId = gameId;
        if (!created.name && name) created.name = name;
      }
    }
    remember(known, ref, name, gameId);
    return { ref: ref, key: key };
  }

  function blankMember(name, gameId) {
    const at = nowIso();
    return {
      id: newId(),
      name: clip(name, 80) || (gameId ? "ID " + gameId : "Sem nome"),
      gameId: clip(gameId, 40),
      rank: "",
      status: "ativo",
      notes: "",
      createdAt: at,
      updatedAt: at,
      snapshots: []
    };
  }

  function planInfractions(db, opts) {
    const rows = opts.rows || [];
    if (rows.length > MAX_ROWS) return { fatal: "too-many", errors: [], items: [], creates: [], skippedDuplicates: 0, assumedDates: 0 };
    const hasHeader = opts.header !== false;
    const batchType = clip(opts.batchType || "", 80);
    const today = opts.today || todayIso();
    const errors = [];
    const items = [];
    const creates = [];
    const seen = new Set(db.infractions.map(infKey));
    const known = new Map();
    db.members.forEach(function (m) {
      if (m.gameId) known.set("id:" + m.gameId, m.id);
      if (normName(m.name)) known.set("name:" + normName(m.name), m.id);
    });
    let skippedDuplicates = 0;
    let assumedDates = 0;

    rows.forEach(function (row, index) {
      const line = lineNo(index, hasHeader);
      const name = clip(cell(row, opts.mapping, "name"), 80);
      const gameId = clip(cell(row, opts.mapping, "gameId"), 40);
      if (!name && !gameId) {
        errors.push({ line: line, reason: "no-member" });
        return;
      }
      const rawDate = cell(row, opts.mapping, "date");
      let date = today;
      if (rawDate) {
        date = csv.parseDate(rawDate);
        if (!date) {
          errors.push({ line: line, reason: "bad-date" });
          return;
        }
      } else assumedDates++;
      let type = clip(cell(row, opts.mapping, "type"), 80) || batchType || "Não classificada";
      const detail = clip(cell(row, opts.mapping, "detail"), 2000);
      const evidence = clip(cell(row, opts.mapping, "evidence"), 240);
      const taken = takeRef(db, known, creates, name, gameId);
      const memberId = taken.ref;
      const key = taken.key;
      const probe = { memberId: memberId, date: date, type: type, detail: detail, evidence: evidence };
      const fp = infKey(probe);
      if (seen.has(fp)) {
        skippedDuplicates++;
        return;
      }
      seen.add(fp);
      items.push({
        memberId: memberId,
        key: key,
        name: name,
        gameId: gameId,
        date: date,
        type: type,
        detail: detail,
        evidence: evidence
      });
    });

    return {
      fatal: "",
      errors: errors,
      items: items,
      creates: creates,
      skippedDuplicates: skippedDuplicates,
      assumedDates: assumedDates
    };
  }

  function commitInfractions(db, plan, meta) {
    const at = nowIso();
    const batchId = meta.batchId || newId();
    const createdMemberIds = [];
    const keyToId = new Map();
    plan.creates.forEach(function (c) {
      const member = blankMember(c.name, c.gameId);
      db.members.push(member);
      keyToId.set(c.key, member.id);
      createdMemberIds.push(member.id);
    });
    plan.items.forEach(function (item) {
      const memberId = String(item.memberId).indexOf("new:") === 0 ? keyToId.get(item.key) : item.memberId;
      const member = db.members.find(function (m) { return m.id === memberId; });
      if (member && item.gameId && !member.gameId) member.gameId = item.gameId;
      if (member && item.name && item.gameId && member.gameId === item.gameId && normName(member.name).indexOf("id ") === 0) {
        member.name = item.name;
      }
      db.infractions.push({
        id: newId(),
        memberId: memberId,
        date: item.date,
        type: item.type,
        detail: item.detail,
        evidence: item.evidence,
        sourceFile: clip(meta.filename || "", 180),
        by: clip(meta.by || "", 80),
        batchId: batchId,
        at: at
      });
    });
    const record = {
      id: batchId,
      at: at,
      by: clip(meta.by || "", 80),
      filename: clip(meta.filename || "", 180),
      kind: "infracoes",
      added: plan.items.length,
      skipped: plan.skippedDuplicates,
      createdMemberIds: createdMemberIds
    };
    db.imports.unshift(record);
    return record;
  }

  function planPerformance(db, opts) {
    const rows = opts.rows || [];
    if (rows.length > MAX_ROWS) return { fatal: "too-many", errors: [], items: [], creates: [], skippedDuplicates: 0, assumedDates: 0 };
    const hasHeader = opts.header !== false;
    const today = opts.today || todayIso();
    const errors = [];
    const items = [];
    const creates = [];
    const known = new Map();
    db.members.forEach(function (m) {
      if (m.gameId) known.set("id:" + m.gameId, m.id);
      if (normName(m.name)) known.set("name:" + normName(m.name), m.id);
    });
    const snapSeen = new Set();
    db.members.forEach(function (m) {
      (m.snapshots || []).forEach(function (s) { snapSeen.add(m.id + "|" + snapKey(s)); });
    });
    let skippedDuplicates = 0;
    let assumedDates = 0;

    rows.forEach(function (row, index) {
      const line = lineNo(index, hasHeader);
      const name = clip(cell(row, opts.mapping, "name"), 80);
      const gameId = clip(cell(row, opts.mapping, "gameId"), 40);
      if (!name && !gameId) {
        if (row.some(function (c) { return String(c || "").trim(); })) errors.push({ line: line, reason: "no-member" });
        return;
      }
      const rankRaw = cell(row, opts.mapping, "rank");
      const rank = normRank(rankRaw);
      if (rank === null) {
        errors.push({ line: line, reason: "bad-rank" });
        return;
      }
      const notes = clip(cell(row, opts.mapping, "notes"), 2000);
      const stats = {};
      let hasStat = false;
      let badNumber = false;
      STATS.forEach(function (key) {
        const raw = cell(row, opts.mapping, key);
        if (!raw) {
          stats[key] = null;
          return;
        }
        const n = csv.parseNumber(raw);
        if (n == null) badNumber = true;
        else {
          stats[key] = n;
          hasStat = true;
        }
      });
      if (badNumber) {
        errors.push({ line: line, reason: "bad-number" });
        return;
      }
      const rawDate = cell(row, opts.mapping, "date");
      let date = "";
      if (rawDate) {
        date = csv.parseDate(rawDate);
        if (!date) {
          errors.push({ line: line, reason: "bad-date" });
          return;
        }
      } else if (hasStat) {
        date = today;
        assumedDates++;
      }
      const taken = takeRef(db, known, creates, name, gameId);
      const key = taken.key;
      const existingId = String(taken.ref).indexOf("new:") === 0 ? null : taken.ref;
      let duplicate = false;
      if (hasStat) {
        const owner = taken.ref;
        const fp = owner + "|" + snapKey(Object.assign({ date: date }, stats));
        if (snapSeen.has(fp)) {
          duplicate = true;
          skippedDuplicates++;
        } else snapSeen.add(fp);
      } else if (existingId && !notes && !rank) {
        skippedDuplicates++;
        duplicate = true;
      }
      items.push({
        existingId: existingId,
        key: key,
        name: name,
        gameId: gameId,
        rank: rank,
        notes: notes,
        date: date,
        stats: stats,
        hasStat: hasStat && !duplicate,
        duplicate: duplicate
      });
    });

    return {
      fatal: "",
      errors: errors,
      items: items,
      creates: creates,
      skippedDuplicates: skippedDuplicates,
      assumedDates: assumedDates
    };
  }

  function commitPerformance(db, plan, meta) {
    const at = nowIso();
    const batchId = meta.batchId || newId();
    const createdMemberIds = [];
    const keyToId = new Map();
    plan.creates.forEach(function (c) {
      const member = blankMember(c.name, c.gameId);
      db.members.push(member);
      keyToId.set(c.key, member.id);
      createdMemberIds.push(member.id);
    });
    let snapshots = 0;
    plan.items.forEach(function (item) {
      const member = item.existingId
        ? db.members.find(function (m) { return m.id === item.existingId; })
        : db.members.find(function (m) { return m.id === keyToId.get(item.key); });
      if (!member) return;
      if (item.gameId && !member.gameId) member.gameId = item.gameId;
      if (item.name && item.existingId && item.gameId && member.gameId === item.gameId) member.name = item.name;
      if (item.name && !item.existingId) member.name = item.name || member.name;
      if (item.rank) member.rank = item.rank;
      if (item.notes) member.notes = item.notes;
      member.updatedAt = at;
      if (!item.hasStat) return;
      member.snapshots.push(Object.assign({
        id: newId(),
        date: item.date,
        note: item.notes,
        by: clip(meta.by || "", 80),
        batchId: batchId,
        at: at
      }, item.stats));
      member.snapshots.sort(cmpSnap);
      snapshots++;
    });
    const record = {
      id: batchId,
      at: at,
      by: clip(meta.by || "", 80),
      filename: clip(meta.filename || "colado.csv", 180),
      kind: "desempenho",
      added: snapshots,
      skipped: plan.skippedDuplicates,
      createdMemberIds: createdMemberIds
    };
    db.imports.unshift(record);
    return record;
  }

  function undoImport(db, importId) {
    const record = db.imports.find(function (i) { return i.id === importId; });
    if (!record) return { removedInfractions: 0, removedSnapshots: 0, removedMembers: 0 };
    const beforeInf = db.infractions.length;
    db.infractions = db.infractions.filter(function (i) { return i.batchId !== importId; });
    let removedSnapshots = 0;
    db.members.forEach(function (m) {
      const next = (m.snapshots || []).filter(function (s) { return s.batchId !== importId; });
      removedSnapshots += (m.snapshots || []).length - next.length;
      m.snapshots = next;
    });
    const created = new Set(record.createdMemberIds || []);
    const beforeMembers = db.members.length;
    db.members = db.members.filter(function (m) {
      if (!created.has(m.id)) return true;
      const hasInf = db.infractions.some(function (i) { return i.memberId === m.id; });
      return (m.snapshots || []).length > 0 || hasInf;
    });
    db.imports = db.imports.filter(function (i) { return i.id !== importId; });
    return {
      removedInfractions: beforeInf - db.infractions.length,
      removedSnapshots: removedSnapshots,
      removedMembers: beforeMembers - db.members.length
    };
  }

  function mergeDb(base, incoming) {
    if (!incoming || incoming.version !== 1 || !Array.isArray(incoming.members) || !Array.isArray(incoming.officers)) {
      throw new Error("bad-shape");
    }
    const out = structuredClone(base);
    const inc = structuredClone(incoming);
    (inc.officers || []).forEach(function (o) {
      if (!o || !o.name || !o.hash || !o.salt) return;
      if (o.role !== "R4" && o.role !== "R5") return;
      const exists = out.officers.find(function (x) { return normName(x.name) === normName(o.name); });
      if (!exists) out.officers.push(o);
      else if ((o.passAt || "") > (exists.passAt || "")) {
        exists.salt = o.salt;
        exists.hash = o.hash;
        exists.role = o.role;
        exists.passAt = o.passAt;
        exists.name = o.name;
        exists.title = o.title || exists.title || "";
        exists.mustChangePassword = !!o.mustChangePassword;
      }
    });
    const memberMap = new Map();
    (inc.members || []).forEach(function (m) {
      if (!m) return;
      let local = m.id && out.members.find(function (x) { return x.id === m.id; });
      if (!local) local = findMember(out, m);
      if (!local) {
        const copy = structuredClone(m);
        copy.id = copy.id || newId();
        copy.snapshots = Array.isArray(copy.snapshots) ? copy.snapshots : [];
        copy.name = clip(copy.name, 80) || "Sem nome";
        copy.gameId = clip(copy.gameId, 40);
        copy.notes = clip(copy.notes, 2000);
        if (!copy.status) copy.status = "ativo";
        out.members.push(copy);
        memberMap.set(m.id, copy.id);
        return;
      }
      memberMap.set(m.id, local.id);
      if (m.gameId && !local.gameId) local.gameId = clip(m.gameId, 40);
      if (m.name && normName(local.name).indexOf("id ") === 0) local.name = clip(m.name, 80);
      if (m.rank && normRank(m.rank)) local.rank = normRank(m.rank);
      if (m.status === "ativo" || m.status === "observacao" || m.status === "inativo") {
        if ((m.updatedAt || "") >= (local.updatedAt || "")) local.status = m.status;
      }
      if (m.notes && (!local.notes || (m.updatedAt || "") >= (local.updatedAt || ""))) local.notes = clip(m.notes, 2000);
      const seen = new Set((local.snapshots || []).map(snapKey));
      (m.snapshots || []).forEach(function (s) {
        if (!s) return;
        const k = snapKey(s);
        if (seen.has(k)) return;
        local.snapshots.push(structuredClone(s));
        seen.add(k);
      });
      local.snapshots.sort(cmpSnap);
      if ((m.updatedAt || "") > (local.updatedAt || "")) local.updatedAt = m.updatedAt;
    });
    const seenInf = new Set(out.infractions.map(infKey));
    (inc.infractions || []).forEach(function (inf) {
      if (!inf) return;
      const copy = structuredClone(inf);
      copy.memberId = memberMap.get(inf.memberId) || inf.memberId;
      if (!out.members.some(function (m) { return m.id === copy.memberId; })) return;
      copy.id = copy.id || newId();
      const k = infKey(copy);
      if (seenInf.has(k)) return;
      out.infractions.push(copy);
      seenInf.add(k);
    });
    const seenImp = new Set(out.imports.map(function (i) { return i.id; }));
    (inc.imports || []).forEach(function (imp) {
      if (imp && !seenImp.has(imp.id)) out.imports.push(structuredClone(imp));
    });
    return out;
  }

  function parseCouncil(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error("bad-json"); }
    if (!data || data.version !== 1 || !Array.isArray(data.members) || !Array.isArray(data.officers)) throw new Error("bad-shape");
    data.infractions = Array.isArray(data.infractions) ? data.infractions : [];
    data.imports = Array.isArray(data.imports) ? data.imports : [];
    delete data.exportedAt;
    delete data.exportedBy;
    if (!data.officers.some(function (o) { return o && o.role === "R5" && o.hash && o.salt && o.name; })) throw new Error("no-r5");
    return data;
  }

  function tally(db, since) {
    const list = since ? db.infractions.filter(function (i) { return (i.date || "") >= since; }) : db.infractions;
    const byType = new Map();
    const byMember = new Map();
    list.forEach(function (inf) {
      byType.set(inf.type || "Não classificada", (byType.get(inf.type || "Não classificada") || 0) + 1);
      byMember.set(inf.memberId, (byMember.get(inf.memberId) || 0) + 1);
    });
    return {
      total: list.length,
      byType: Array.from(byType.entries()).map(function (e) { return { type: e[0], count: e[1] }; })
        .sort(function (a, b) { return b.count - a.count || a.type.localeCompare(b.type, "pt"); }),
      byMember: Array.from(byMember.entries()).map(function (e) { return { memberId: e[0], count: e[1] }; })
        .sort(function (a, b) { return b.count - a.count; })
    };
  }

  function countFor(db, memberId) {
    return db.infractions.reduce(function (n, i) { return n + (i.memberId === memberId ? 1 : 0); }, 0);
  }

  function allianceAverage(db, key) {
    const vals = db.members.map(function (m) { return currentStat(m, key); }).filter(Boolean).map(function (s) { return s.value; });
    if (!vals.length) return null;
    return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  }

  function placeFor(db, member, key) {
    const rows = db.members.map(function (m) {
      const stat = currentStat(m, key);
      return stat ? { id: m.id, value: stat.value } : null;
    }).filter(Boolean).sort(function (a, b) { return b.value - a.value; });
    const i = rows.findIndex(function (r) { return r.id === member.id; });
    if (i < 0) return null;
    return { place: i + 1, of: rows.length };
  }

  return {
    STATS: STATS,
    MAX_ROWS: MAX_ROWS,
    newId: newId,
    todayIso: todayIso,
    normName: normName,
    normRank: normRank,
    emptyDb: emptyDb,
    findMember: findMember,
    cmpSnap: cmpSnap,
    currentStat: currentStat,
    statSeries: statSeries,
    planInfractions: planInfractions,
    commitInfractions: commitInfractions,
    planPerformance: planPerformance,
    commitPerformance: commitPerformance,
    undoImport: undoImport,
    mergeDb: mergeDb,
    parseCouncil: parseCouncil,
    tally: tally,
    countFor: countFor,
    allianceAverage: allianceAverage,
    placeFor: placeFor,
    snapKey: snapKey
  };
});
