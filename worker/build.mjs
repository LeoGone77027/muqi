import assert from "node:assert/strict";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const project = fileURLToPath(new URL("../", import.meta.url));
const dist = resolve(project, "dist");
const manifest = resolve(project, ".openai/hosting.json");
const output = resolve(dist, "server/index.js");
const generatedManifest = resolve(dist, ".openai/hosting.json");
const types = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"],
  [".jpg", "image/jpeg"],
  [".png", "image/png"],
  [".woff2", "font/woff2"],
]);

async function collectAssets(directory, prefix, assets) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith(".") || (!prefix && entry.name === "server")) continue;
    const pathname = `${prefix}/${encodeURIComponent(entry.name)}`;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await collectAssets(path, pathname, assets);
      continue;
    }
    const type = types.get(extname(entry.name).toLowerCase());
    if (!type || !entry.isFile()) continue;
    const bytes = await readFile(path);
    assets[pathname] = type.startsWith("text/")
      ? { type, text: bytes.toString("utf8") }
      : { type, base64: bytes.toString("base64") };
  }
}

const config = JSON.parse(await readFile(manifest, "utf8"));
assert(config.project_id && !config.static, "The Site must use a Worker hosting manifest.");
const assets = Object.create(null);
await collectAssets(dist, "", assets);
assert(assets["/index.html"], "The site entry page is missing.");
const [workerSource, rankingFeed] = await Promise.all([
  readFile(new URL("./index.mjs", import.meta.url), "utf8"),
  readFile(new URL("./ranking-feed.mjs", import.meta.url), "utf8"),
]);
const bundledImport = 'import { serveRankingFeed } from "./ranking-feed.mjs";';
assert(workerSource.includes(bundledImport), "Ranking feed import must be embedded in the Worker.");
const worker = workerSource.replace(bundledImport, () => rankingFeed);
const bundle = `${worker}\nexport default makeWorker(${JSON.stringify(assets)});\n`;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle).toString("base64")}`;
const { default: build } = await import(moduleUrl);
const home = await build.fetch(new Request("https://example.test/"));
assert.equal(home.status, 200, "Built Worker must serve the site at its home URL.");
assert.equal(await home.text(), await readFile(resolve(dist, "index.html"), "utf8"));
await Promise.all([
  mkdir(dirname(output), { recursive: true }),
  mkdir(dirname(generatedManifest), { recursive: true }),
]);
await Promise.all([writeFile(output, bundle, "utf8"), copyFile(manifest, generatedManifest)]);
console.log(`Built Sites Worker with ${Object.keys(assets).length} static files.`);
