(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KozCsv = api;
})(typeof self !== "undefined" ? self : this, function () {
  const ALIASES = {
    name: ["nome", "name", "membro", "jogador", "player", "aliado", "nick", "nickname"],
    gameId: ["id do jogador", "player id", "game id", "gameid", "uid", "id"],
    date: ["data", "date", "dia", "quando"],
    type: ["tipo", "type", "infracao", "violacao", "motivo", "categoria"],
    detail: ["descricao", "description", "detalhe", "detalhes", "observacao", "obs", "notas da infracao"],
    evidence: ["print", "prints", "evidencia", "arquivo", "file", "imagem", "screenshot", "fonte"],
    power: ["poder", "power"],
    kills: ["abates", "kills", "kill"],
    castle: ["castelo", "castle", "nivel do castelo", "hq"],
    contribution: ["contribuicao", "contribution", "contrib"],
    donations: ["doacoes", "donations", "doacao"],
    troops: ["tropas", "troops"],
    rank: ["rank", "cargo"],
    notes: ["notas", "notes", "nota"]
  };

  function normKey(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ");
  }

  function parseCsv(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    const sample = text.slice(0, 4000);
    const semi = (sample.match(/;/g) || []).length;
    const comma = (sample.match(/,/g) || []).length;
    const tab = (sample.match(/\t/g) || []).length;
    let delim = ",";
    if (tab >= semi && tab > comma) delim = "\t";
    else if (semi > comma) delim = ";";

    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else inQuotes = false;
        } else cell += ch;
      } else if (ch === '"') inQuotes = true;
      else if (ch === delim) {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (ch !== "\r") cell += ch;
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ""; });
    });
  }

  function findCol(headers, aliases) {
    const norm = headers.map(normKey);
    for (let a = 0; a < aliases.length; a++) {
      const i = norm.indexOf(normKey(aliases[a]));
      if (i >= 0) return i;
    }
    for (let a = 0; a < aliases.length; a++) {
      const alias = normKey(aliases[a]);
      if (alias.length < 4) continue;
      const i = norm.findIndex(function (h) { return h.includes(alias); });
      if (i >= 0) return i;
    }
    return -1;
  }

  function mapColumns(headers) {
    const out = {};
    Object.keys(ALIASES).forEach(function (key) {
      out[key] = findCol(headers, ALIASES[key]);
    });
    return out;
  }

  function parseNumber(value) {
    if (value == null) return null;
    let s = String(value).trim().replace(/\s/g, "");
    if (!s || s === "-" || s === "—") return null;
    const hasDot = s.indexOf(".") >= 0;
    const hasComma = s.indexOf(",") >= 0;
    if (hasDot && hasComma) {
      if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (hasComma) {
      const parts = s.split(",");
      if (parts.length > 2 || (parts[1] && parts[1].length === 3)) s = s.replace(/,/g, "");
      else s = s.replace(",", ".");
    } else if (hasDot) {
      const parts = s.split(".");
      if (parts.length > 2 || (parts[1] && parts[1].length === 3)) s = s.replace(/\./g, "");
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function isRealDate(y, m, d) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function parseDate(value) {
    const s = String(value || "").trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const y = +m[1], mo = +m[2], d = +m[3];
      return isRealDate(y, mo, d) ? m[1] + "-" + m[2] + "-" + m[3] : null;
    }
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (!m) return null;
    let d = +m[1], mo = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    if (mo > 12 && d <= 12) {
      const swap = d;
      d = mo;
      mo = swap;
    }
    if (!isRealDate(y, mo, d)) return null;
    return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }

  return {
    ALIASES: ALIASES,
    normKey: normKey,
    parseCsv: parseCsv,
    mapColumns: mapColumns,
    parseNumber: parseNumber,
    parseDate: parseDate
  };
});
