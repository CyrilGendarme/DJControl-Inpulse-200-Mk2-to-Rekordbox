// Copies the web build and the Popuri splash into the desktop app folder (what electron-builder packs).
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const webDist = path.join(root, "..", "web", "dist");
if (!fs.existsSync(path.join(webDist, "index.html"))) {
  console.error("apps/web/dist is missing: run `npm run build` at the repo root first.");
  process.exit(1);
}
fs.rmSync(path.join(root, "web"), { recursive: true, force: true });
fs.cpSync(webDist, path.join(root, "web"), { recursive: true });

// @popuri/kit splash keeps its relative font path (src/electron → ../../fonts)
const splash = require.resolve("@popuri/kit/electron/splash", { paths: [root] });
const kitRoot = path.join(path.dirname(splash), "..", "..");
const vendor = path.join(root, "vendor", "popuri-kit");
fs.rmSync(vendor, { recursive: true, force: true });
fs.mkdirSync(path.join(vendor, "src", "electron"), { recursive: true });
fs.mkdirSync(path.join(vendor, "fonts"), { recursive: true });
fs.copyFileSync(splash, path.join(vendor, "src", "electron", "splash.cjs"));
fs.copyFileSync(path.join(kitRoot, "fonts", "Staatliches-Regular.ttf"), path.join(vendor, "fonts", "Staatliches-Regular.ttf"));
console.log("web build + splash copied");

// the rekordbox MIDI mapping the bridge talks to
fs.copyFileSync(path.join(root, "..", "..", "midi_mappings", "Minilab3.csv"), path.join(root, "resources", "Minilab3.csv"));
