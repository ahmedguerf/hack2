// Downloads every Figma-exported SVG listed in scripts/assets.json into public/assets.
// Run on your own machine: `npm run fetch-assets`
// Figma asset links expire after ~7 days; if they do, ask Claude to refresh assets.json.
import { mkdir, writeFile, readFile } from "node:fs/promises";

const assets = JSON.parse(await readFile(new URL("./assets.json", import.meta.url), "utf8"));
await mkdir("public/assets", { recursive: true });

let failed = 0;
for (const [file, url] of Object.entries(assets)) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(`public/assets/${file}`, Buffer.from(await res.arrayBuffer()));
    console.log("✓", file);
  } catch (e) {
    failed++;
    console.error("✗", file, e.message);
  }
}
if (failed) process.exitCode = 1;
