/**
 * Workstream A — Transport v2 visual + behavior verification.
 *
 * Per docs/NEXT_AGENT_PRD.md §1.1:
 *  - spawn `next start` as a child process inside one foreground command
 *  - fuser -k 3001/tcp first; fail if child stderr contains EADDRINUSE
 *  - Playwright: headless chromium, serviceWorkers blocked, no proxy
 *  - Auth via page.request.post("/api/auth/signup", ...) sets context cookies
 *  - Client-side nav via <Link> clicks (page.goto unmounts React / kills player)
 *
 * Verifies:
 *  1. Player page renders on desktop (1280px) — screenshot
 *  2. Player page renders on mobile (390px) — five controls fit on one row — screenshot
 *  3. "Next episode" → URL/title change to ep 3 (start on ep 2)
 *  4. "Previous episode" → back to ep 2
 *  5. On ep 1, Previous is disabled; on last episode, Next is disabled
 */
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://127.0.0.1:3001";
const EMAIL = `transport-verify-${Date.now()}@strata.local`;
const PASSWORD = "TransportVerify123!";
const BOOK_ID = 1;
const PORT = 3001;

const SCREENSHOTS_DIR = "/tmp/strata-transport-shots";
mkdirSync(SCREENSHOTS_DIR, { recursive: true });

let passed = 0;
let failed = 0;
const failures = [];
function ok(label) { console.log(`  \u2713 ${label}`); passed++; }
function fail(label, err) {
  const msg = err?.message ?? String(err);
  console.error(`  \u2717 ${label}: ${msg}`);
  failed++; failures.push(`${label}: ${msg}`);
}

async function check(label, fn) {
  try { await fn(); ok(label); }
  catch (e) { fail(label, e); }
}

// Kill anything on the port first (stale-server trap).
function killPort() {
  try {
    spawn("fuser", ["-k", `${PORT}/tcp`], { stdio: "ignore" });
  } catch {}
}

async function waitForServer(child, timeoutMs = 60000) {
  const start = Date.now();
  let stderrBuf = "";
  child.stderr?.on("data", (d) => { stderrBuf += d.toString(); });
  child.stdout?.on("data", (d) => { stderrBuf += d.toString(); });
  while (Date.now() - start < timeoutMs) {
    if (stderrBuf.includes("EADDRINUSE")) {
      throw new Error("EADDRINUSE — stale server on port " + PORT);
    }
    try {
      const res = await fetch(`${BASE}/api/auth/me`, { signal: AbortSignal.timeout(10000) });
      // 401 is fine — means server is up and responding
      if (res.status === 401 || res.ok) return;
      console.log(`  [poll] status ${res.status}, continuing...`);
    } catch (e) {
      console.log(`  [poll] fetch error: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`server did not respond within ${timeoutMs}ms`);
}

async function authContext(browser) {
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1280, height: 900 },
  });
  const page = await ctx.newPage();
  // Sign up (or sign in if exists)
  let res = await page.request.post(`${BASE}/api/auth/signup`, {
    data: { email: EMAIL, password: PASSWORD },
  });
  if (!res.ok()) {
    res = await page.request.post(`${BASE}/api/auth/signin`, {
      data: { email: EMAIL, password: PASSWORD },
    });
    if (!res.ok()) throw new Error(`signin failed: ${res.status()} ${await res.text()}`);
  }
  return { ctx, page };
}

async function loadEpisode(page, episodeId) {
  // Hard nav is OK for the player page itself (we're not testing persistence here).
  await page.goto(`${BASE}/app/library/${BOOK_ID}/episodes/${episodeId}`, {
    waitUntil: "networkidle",
  });
  // Wait for the transport to render
  try {
    await page.waitForSelector("button[aria-label='Play'], button[aria-label='Pause']", { timeout: 15000 });
  } catch (e) {
    // Debug: dump page state
    const url = page.url();
    const bodyText = await page.textContent("body").catch(() => "<no body>");
    await page.screenshot({ path: `${SCREENSHOTS_DIR}/debug-load-ep${episodeId}.png`, fullPage: true }).catch(() => {});
    throw new Error(`Play button not found on ep ${episodeId}. url=${url}. body="${String(bodyText).slice(0, 300)}"`);
  }
}

async function getControlBoxes(page) {
  const labels = ["Previous episode", "Skip back 15 seconds", "Play", "Skip forward 30 seconds", "Next episode"];
  const boxes = [];
  for (const label of labels) {
    const sel = label === "Play"
      ? "button[aria-label='Play'], button[aria-label='Pause']"
      : `button[aria-label='${label}']`;
    const btn = page.locator(sel).first();
    const box = await btn.boundingBox();
    if (!box) throw new Error(`no box for ${label}`);
    // Compute vertical center (buttons have different heights but are flex-centered)
    boxes.push({ label, ...box, centerY: box.y + box.height / 2 });
  }
  return boxes;
}

(async () => {
  killPort();
  await new Promise((r) => setTimeout(r, 1500));

  console.log("\n-- Booting next start " + "-".repeat(40));
  const child = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env },
  });
  child.stdout?.on("data", (d) => process.stdout.write(`[next] ${d}`));
  child.stderr?.on("data", (d) => process.stderr.write(`[next-err] ${d}`));

  let browser;
  try {
    await waitForServer(child);
    console.log("  server up");

    browser = await chromium.launch({
      headless: true,
      executablePath: "/root/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome",
      args: ["--no-proxy-server", "--autoplay-policy=no-user-gesture-required"],
    });

    const { ctx, page } = await authContext(browser);
    console.log(`  authed as ${EMAIL}`);

    // ── Desktop (1280px) screenshot on ep 2 ──────────────────────────────
    console.log("\n-- Desktop 1280px (ep 2) " + "-".repeat(40));
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadEpisode(page, 2);

    await check("Transport has Previous episode button", async () => {
      await page.locator("button[aria-label='Previous episode']").waitFor({ timeout: 5000 });
    });
    await check("Transport has Next episode button", async () => {
      await page.locator("button[aria-label='Next episode']").waitFor({ timeout: 5000 });
    });
    await check("Transport has Skip back 15 seconds", async () => {
      await page.locator("button[aria-label='Skip back 15 seconds']").waitFor({ timeout: 5000 });
    });
    await check("Transport has Skip forward 30 seconds", async () => {
      await page.locator("button[aria-label='Skip forward 30 seconds']").waitFor({ timeout: 5000 });
    });
    await check("Transport has Play/Pause", async () => {
      await page.locator("button[aria-label='Play'], button[aria-label='Pause']").first().waitFor({ timeout: 5000 });
    });

    const desktopShot = `${SCREENSHOTS_DIR}/transport-desktop-1280.png`;
    await page.screenshot({ path: desktopShot, fullPage: true });
    console.log(`  screenshot: ${desktopShot}`);

    // Measure: are all 5 transport controls on one row? (use vertical centers — buttons have different heights)
    await check("Desktop: all 5 transport controls on one row", async () => {
      const boxes = await getControlBoxes(page);
      const centers = boxes.map((b) => Math.round(b.centerY));
      const allSameRow = centers.every((c) => Math.abs(c - centers[0]) < 5);
      if (!allSameRow) throw new Error(`controls not on one row, centers=${centers.join(",")}`);
    });

    // ── Mobile (390px) screenshot ────────────────────────────────────────
    console.log("\n-- Mobile 390px (ep 2) " + "-".repeat(40));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector("button[aria-label='Play'], button[aria-label='Pause']", { timeout: 10000 });

    const mobileShot = `${SCREENSHOTS_DIR}/transport-mobile-390.png`;
    await page.screenshot({ path: mobileShot, fullPage: true });
    console.log(`  screenshot: ${mobileShot}`);

    await check("Mobile 390px: all 5 transport controls on one row", async () => {
      const boxes = await getControlBoxes(page);
      const centers = boxes.map((b) => Math.round(b.centerY));
      const allSameRow = centers.every((c) => Math.abs(c - centers[0]) < 5);
      if (!allSameRow) throw new Error(`controls not on one row at 390px, centers=${centers.join(",")}`);
      // Also check nothing overflows the viewport
      const last = boxes[boxes.length - 1];
      if (last.x + last.width > 390) throw new Error(`Next button overflows viewport (right edge ${last.x + last.width})`);
    });

    // ── Behavior: Next / Previous navigation ──────────────────────────────
    console.log("\n-- Behavior: prev/next navigation " + "-".repeat(40));

    // Start on ep 2 (desktop viewport), click Next → ep 3
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadEpisode(page, 2);

    await check("Next episode → URL changes to ep 3", async () => {
      await page.locator("button[aria-label='Next episode']").click();
      await page.waitForURL(`**/episodes/3`, { timeout: 5000 });
      // Wait for the episode data to load and the track to update
      await page.waitForTimeout(2000);
    });

    await check("On ep 3 (last): Next episode is disabled", async () => {
      // Wait for the Next button to become disabled (track data needs to load)
      const btn = page.locator("button[aria-label='Next episode']").first();
      await page.waitForFunction(
        () => {
          const el = document.querySelector("button[aria-label='Next episode']");
          return el && el.disabled;
        },
        { timeout: 10000 }
      );
    });

    await check("Previous episode → URL changes back to ep 2", async () => {
      await page.locator("button[aria-label='Previous episode']").click();
      await page.waitForURL(`**/episodes/2`, { timeout: 5000 });
      await page.waitForTimeout(2000);
    });

    // Go to ep 1 and verify Previous is disabled
    await loadEpisode(page, 1);
    await check("On ep 1: Previous episode is disabled", async () => {
      const btn = page.locator("button[aria-label='Previous episode']").first();
      const disabled = await btn.isDisabled();
      if (!disabled) throw new Error("Previous not disabled on first episode");
    });

  } catch (err) {
    console.error("\nFATAL:", err);
    failed++;
    failures.push(`FATAL: ${err.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    child.kill("SIGTERM");
    try { child.kill("SIGKILL"); } catch {}
    killPort();
  }

  console.log(`\n========================================`);
  console.log(`  ${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log(`\nFailures:`);
    for (const f of failures) console.log(`  - ${f}`);
  }
  process.exit(failed > 0 ? 1 : 0);
})();
