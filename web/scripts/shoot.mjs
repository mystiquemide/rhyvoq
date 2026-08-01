import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.FRONT_URL ?? "http://127.0.0.1:3001";
const OUT = "/root/projects/rhyvoq/web/shots";
mkdirSync(OUT, { recursive: true });

const routes = [
  ["landing", "/"],
  ["queue", "/incidents"],
  ["detail", "/incidents/1"],
  ["review", "/incidents/1/review"],
  ["confirmation", "/incidents/1/confirmation"],
];

const viewports = [
  ["desktop", { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false }],
  ["mobile", { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome-stable",
  headless: "new",
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars", "--force-color-profile=srgb"],
});

for (const [vname, vp] of viewports) {
  const page = await browser.newPage();
  await page.setViewport(vp);
  for (const [rname, route] of routes) {
    try {
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle0", timeout: 30000 });
    } catch {
      await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
    }
    await sleep(900);
    const file = `${OUT}/${rname}-${vname}.png`;
    await page.screenshot({ path: file, fullPage: true });
    console.log("shot", file);
  }
  await page.close();
}

await browser.close();
console.log("DONE");
