import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
const serviceWorker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const rootRoute = await readFile(new URL("../src/routes/__root.tsx", import.meta.url), "utf8");
const app = await readFile(new URL("../src/components/zhina/app.tsx", import.meta.url), "utf8");

test("PWA manifest identifies Zhina Math and uses a local icon", () => {
  assert.equal(manifest.name, "Zhina Math");
  assert.equal(manifest.start_url, "/");
  assert.ok(manifest.icons.some((icon) => icon.src.startsWith("/")));
});

test("service worker caches the shell and excludes private API paths", () => {
  assert.match(serviceWorker, /addEventListener\("install"/);
  assert.match(serviceWorker, /caches\.open\(CACHE_NAME\)/);
  assert.match(serviceWorker, /NEVER_CACHE/);
  assert.match(serviceWorker, /\/api\//);
  assert.match(serviceWorker, /APP_SHELL/);
});

test("application registers its service worker without external font dependencies", () => {
  assert.match(app, /serviceWorker\s*\n?\s*\.register\("\/sw\.js"/);
  assert.match(rootRoute, /\/manifest\.webmanifest/);
  assert.doesNotMatch(rootRoute, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
});
