// Builds the files of the "KOZ Council" Claude design system from this repo, so the two can't drift apart.
//   node tools/build-design-system.cjs <output folder> [address of the uploaded crest]
// It reads staff/tokens.css, staff/app.css, the shared components and docs/design/, and writes project/ in the
// output folder. It changes nothing in the repo. How to publish the result: docs/COUNCIL.md, "Design".
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(process.argv[2] || "", "project");
const crest = process.argv[3] || "../../assets/Logos/koz-chaos-logo.png";
if (!process.argv[2]) { console.error("Say where to write it."); process.exit(1); }
const read = function (f) { return fs.readFileSync(path.join(root, f), "utf8"); };
function write(f, text) {
  fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true });
  fs.writeFileSync(path.join(out, f), text);
}

// Every token is one line in tokens.css: its name, its value, and what it is for.
const base = read("staff/tokens.css").split("@media")[0];
const all = [...base.matchAll(/^  --([a-z0-9-]+): (.+?); \/\* (.+) \*\/$/gm)].map(function (m) {
  const pair = /^light-dark\((.+?), (.+)\)$/.exec(m[2]);
  return { name: m[1], value: pair ? { light: pair[1], dark: pair[2] } : m[2], usage: m[3] };
});
const family = function (start) { return { tokens: all.filter(function (t) { return t.name.startsWith(start); }) }; };
const color = all.filter(function (t) { return typeof t.value === "object" || /^#/.test(t.value); });
const get = function (name) { return all.find(function (t) { return t.name === name; }); };
const style = function (name, size, weight, line, usage, sample) { return { name: "type-" + name, fontSize: size, fontWeight: weight, lineHeight: line, usage: usage, sample: sample }; };
const sizes = family("text-");
const px = function (n) { return get("text-" + n).value; };
const banner = /^clamp\((.+?), .+, (.+)\)$/.exec(px("banner")); // Its smallest and largest size.

const tokens = {
  name: "KOZ Council", version: 1,
  meta: { source: "github", repo: "kozchaos/wiki", ref: "main", paths: { tokens: ["staff/tokens.css"], docs: ["docs/design"], fonts: ["docs/design/fonts"], assets: ["assets/koz-chaos-logo.png"] } },
  color: { themes: [{ id: "light", name: "Light" }, { id: "dark", name: "Dark" }], tokens: color },
  type: {
    fonts: [{ family: "Cinzel", file: "fonts/Cinzel-700.woff2", weight: "700", style: "normal" }].concat(["400", "600", "700"].map(function (w) { return { family: "Source Sans 3", file: "fonts/SourceSans3-" + w + ".woff2", weight: w, style: "normal" }; })),
    families: { title: get("font-title").value, text: get("font-text").value },
    groups: [
      { name: "Headings", family: "title", styles: [
        style("banner", banner[2], 700, 1.05, "The site name in the banner. It shrinks with the window, down to " + banner[1] + " on a computer.", "The [KOZ] Chaos Council"),
        style("title", px("title"), 700, 1.2, "A guide page's title, and the sign-in box. 26px on a phone.", "Sign in"),
        style("section", px("section"), 700, 1.2, "A heading inside a guide page.", "Who is KOZ"),
        style("menu", px("menu"), 700, 1.2, "The sidebar menu.", "Captain's Log")] },
      { name: "Text", family: "text", styles: [
        style("heading", px("heading"), 700, 1.2, "A table or section title on a council page.", "Event records"),
        style("card", px("card"), 700, 1.2, "A card title.", "Alliance Duel"),
        style("body", px("body"), 400, 1.5, "Body text, table cells and tabs.", "Group B, Dec 11"),
        style("name", px("body"), 600, 1.5, "The name column.", "Calloway"),
        style("header", px("body"), 700, 1.2, "Table headers, the current tab and values in a card.", "Daily average"),
        style("control", px("control"), 400, 1.5, "Table controls, inputs and name lists.", "Rank: All"),
        style("badge", px("small"), 700, 1.5, "Ranks and tiers.", "R4"),
        style("small", px("small"), 400, 1.35, "Dates and notes.", "Updated Dec 15, 11:16 PM")] }
    ]
  },
  spacing: family("space-"), radius: family("radius-"), shadow: family("shadow-"),
  textSizes: sizes, heights: family("height-"), layout: { tokens: family("gutter").tokens.concat(family("width-").tokens) }
};
const placed = [color, tokens.spacing.tokens, tokens.radius.tokens, tokens.shadow.tokens, sizes.tokens, tokens.heights.tokens, tokens.layout.tokens, family("font-").tokens].reduce(function (n, l) { return n + l.length; }, 0);
const lines = (base.match(/^  --/gm) || []).length;
if (placed !== lines) { console.error("tokens.css has " + lines + " values and " + placed + " were placed."); process.exit(1); }
write("tokens.json", JSON.stringify(tokens, null, 1) + "\n");

const list = function (tokens, theme) { return tokens.map(function (t) { return "  --" + t.name + ": " + (typeof t.value === "object" ? t.value[theme] : t.value) + ";"; }).join("\n"); };
const plain = [].concat(tokens.spacing.tokens, tokens.radius.tokens, sizes.tokens, tokens.heights.tokens, tokens.layout.tokens, family("font-").tokens);
write("tokens.css", "/* KOZ Council — generated from tokens.json */\n:root, [data-theme=\"light\"] {\n" + list(color.concat(tokens.shadow.tokens), "light") + "\n}\n[data-theme=\"dark\"] {\n" +
  list(color.filter(function (t) { return typeof t.value === "object"; }), "dark") + "\n}\n:root {\n" + list(plain) + "\n}\n" +
  tokens.type.groups.map(function (g) { return g.styles.map(function (s) { return "." + s.name + " { font-family: var(--font-" + g.family + "); font-size: " + s.fontSize + "; font-weight: " + s.fontWeight + "; line-height: " + s.lineHeight + "; }"; }).join("\n"); }).join("\n") + "\n" +
  tokens.type.fonts.map(function (f) { return '@font-face { font-family: "' + f.family + '"; src: url("' + f.file + '") format("woff2"); font-weight: ' + f.weight + "; font-style: normal; font-display: swap; }"; }).join("\n") + "\n");

// The site follows the device's light or dark setting. Here the theme is a switch on the page.
const phone = /@media[^]*$/.exec(read("staff/tokens.css"))[0];
// Examples sit in frames narrower than a computer's window, which would give them the tablet sizes. So here the
// computer sizes start above a phone's width, 600px, not at 861px.
const wide = function (css) { return css.replace(/max-width: 860px/g, "max-width: 600px").replace(/min-width: 861px/g, "min-width: 601px"); };
write("components/bundle.css", "/* From staff/app.css in kozchaos/wiki. Change it there. */\n:root { color-scheme: light; }\n[data-theme=\"dark\"] { color-scheme: dark; }\n" + wide(phone + read("staff/app.css")));

const script = "/* From staff/ in kozchaos/wiki: data.js, membership.js, i18n.js, ui.js, table.js and grid.js. Change them there. */\n" +
  // A table fits itself inside a ResizeObserver, and the browser reports that as a notice. The site can ignore it, but
  // the design system's page takes any notice for a failed example, so there the fitting waits for the next frame.
  "window.ResizeObserver = class extends window.ResizeObserver { constructor(done) { super((...x) => requestAnimationFrame(() => done(...x))); } };\n" +
  ["data.js", "membership.js", "i18n.js", "ui.js", "table.js", "grid.js"].map(function (f) { return read("staff/" + f); }).join("\n") + "\nwindow.KozCouncil = { ui: KozUI, table: KozTable, grid: KozGrid, data: KozData, membership: KozMembership, i18n: KozI18n };\n";
if (/<\/script|<!--/.test(script)) { console.error("The bundle holds text that would break a page."); process.exit(1); }
write("components/bundle.js", script);

const design = path.join(root, "docs", "design");
write("README.md", read("docs/design/README.md"));
fs.readdirSync(path.join(design, "components")).sort().forEach(function (name) {
  fs.readdirSync(path.join(design, "components", name)).forEach(function (f) {
    write("components/" + name + "/" + f, read("docs/design/components/" + name + "/" + f).replace("CREST_URL", crest));
  });
});
fs.mkdirSync(path.join(out, "fonts"), { recursive: true });
fs.readdirSync(path.join(design, "fonts")).filter(function (f) { return f.endsWith(".woff2"); }).forEach(function (f) { fs.copyFileSync(path.join(design, "fonts", f), path.join(out, "fonts", f)); });
write("assets/Logos/README.md", "The [KOZ] Chaos crest, in full color. Use it on the purple banner at 130px high, or 58px on a phone. Don't recolor, crop or redraw it.\n");
console.log(color.length + " colors, " + (lines - color.length) + " other values, " + (fs.readdirSync(path.join(design, "components")).length - 1) + " components");
