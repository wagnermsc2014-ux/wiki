const fs = require("fs");
const path = require("path");
const vm = require("vm");

const staff = path.join(__dirname, "..", "staff");
const sandbox = {
  console: console,
  crypto: globalThis.crypto,
  TextEncoder: TextEncoder,
  TextDecoder: TextDecoder,
  btoa: btoa,
  atob: atob,
  module: { exports: {} }
};
sandbox.self = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(staff, "auth.js"), "utf8"), sandbox, { filename: "auth.js" });
const auth = sandbox.module.exports;

(async function () {
  const officers = {};
  for (const row of auth.ROSTER) {
    if (!auth.canLogin(row.role)) continue;
    const hashed = await auth.hashPassword(auth.DEFAULT_PASSWORD);
    officers[row.id] = { salt: hashed.salt, hash: hashed.hash };
  }
  const seed = { version: auth.ROSTER_VERSION, iterations: auth.ITERATIONS, officers: officers };
  fs.writeFileSync(path.join(staff, "seed.json"), JSON.stringify(seed, null, 2) + "\n");
  console.log("wrote " + Object.keys(officers).length + " officer hashes");
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
