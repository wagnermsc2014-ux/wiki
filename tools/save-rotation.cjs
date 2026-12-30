// Saves a copy of the captain rotation sheet in data/captain-schedule/sheet.json, which the council shows when the
// sheet can't be read. Usage: node tools/save-rotation.cjs <the staff folder>. A sheet that can't be read leaves the
// copy already there, and never fails the build.
const fs = require("fs");
const path = require("path");

const staff = path.resolve(process.argv[2] || "staff");
const rotation = require(path.join(staff, "rotation.js"));
const data = function (file) { return path.join(staff, "data", file); };
const json = function (file) { return JSON.parse(fs.readFileSync(data(file), "utf8")); };

(async function () {
  const newest = json("members/index.json").captures.slice().sort(function (a, b) { return Date.parse(b.capturedAt) - Date.parse(a.capturedAt); })[0];
  const names = json("members/" + newest.file).members.map(function (m) { return m.name; });
  const plan = rotation.parse(await rotation.read(), new Date().toISOString().slice(0, 19) + "Z", names);
  if (!plan || !plan.turns.length) return console.log("Rotation sheet not read. The copy already saved stays.");
  const copy = { capturedAt: plan.capturedAt, source: "The officers' rotation sheet, saved by tools/save-rotation.cjs.", turns: plan.turns };
  const others = json("captain-schedule/index.json").captures.filter(function (c) { return c.file !== "sheet.json"; });
  fs.writeFileSync(data("captain-schedule/sheet.json"), JSON.stringify(copy, null, 2) + "\n");
  fs.writeFileSync(data("captain-schedule/index.json"), JSON.stringify({ captures: [{ file: "sheet.json", capturedAt: plan.capturedAt }].concat(others) }, null, 2) + "\n");
  console.log("Rotation sheet saved: " + plan.turns.length + " turns.");
})().catch(function (err) { console.log("Rotation sheet not saved: " + err.message); });
