#!/usr/bin/env node
// Compiles src/game.jsx into assets/app/game.js, so that the browser does not have to.
//   node tools/build.js          build, and stamp the new version into index.html and sw.js
//   node tools/build.js --check  fail if the built file is older than the source
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.join(__dirname, "..");
const file = name => path.join(root, name);
const Babel = require(file("assets/vendor/babel.min.js"));

// Same settings that Babel used when it compiled this code in the browser.
const {code} = Babel.transform(fs.readFileSync(file("src/game.jsx"), "utf8").replace(/\r\n/g, "\n"), {
  presets: ["react", "env"],
  plugins: ["transform-class-properties", "transform-object-rest-spread", "transform-flow-strip-types"]
});
const output = "// Generated from src/game.jsx by tools/build.js. Do not edit.\n" + code + "\n";
const version = crypto.createHash("sha256").update(output).digest("hex").slice(0, 10);

const targets = {"assets/app/game.js": output};
for (const name of ["index.html", "sw.js"]) {
  const text = fs.readFileSync(file(name), "utf8");
  const pattern = /(assets\/app\/game\.js\?v=)[0-9a-z]+/g;
  if ((text.match(pattern) || []).length !== 1) throw new Error(name + " must name assets/app/game.js?v=... exactly once");
  targets[name] = text.replace(pattern, "$1" + version);
}

const stale = Object.keys(targets).filter(name =>
  !fs.existsSync(file(name)) || fs.readFileSync(file(name), "utf8") !== targets[name]);
if (process.argv.includes("--check")) {
  if (stale.length) {
    console.error("Out of date: " + stale.join(", ") + ". Run: node tools/build.js");
    process.exit(1);
  }
  console.log("Up to date, version " + version);
} else {
  stale.forEach(name => fs.writeFileSync(file(name), targets[name]));
  console.log("Built version " + version + (stale.length ? ": " + stale.join(", ") : ", nothing changed"));
}
