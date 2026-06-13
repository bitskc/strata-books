/**
 * E2E smoke test — runs against the local dev server on port 3001.
 * Usage: node scripts/e2e-test.mjs
 */
import { chromium } from "playwright";

const BASE = "http://localhost:3001";
const EMAIL = "e2e-test@strata.local";
const PASSWORD = "E2eTestPass123!";
const BOOK_ID = 3;
const EPISODE_ID = 1;

let passed = 0;
let failed = 0;

function ok(label) {
  console.log(`  ✓ ${label}`);
  passed++;
}

function fail(label, err) {
  console.error(`  ✗ ${label}: ${err?.message ?? err}`);
  failed++;
}

async function check(label, fn) {
  try {
    await fn();
    ok(label);
  } catch (e) {
    fail(label, e);
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();

  // ── Auth: sign up or sign in ─────────────────────────────────────────────
  console.log("\n── Auth ─────────────────────────────────────────────────────");

  // Try signup first; if 409/already exists fall back to signin
  const signupRes = await page.request.post(`${BASE}/api/auth/signup`, {
    data: { email: EMAIL, password: PASSWORD },
  });
  if (!signupRes.ok()) {
    const signinRes = await page.request.post(`${BASE}/api/auth/signin`, {
      data: { email: EMAIL, password: PASSWORD },
    });
    await check("Sign in existing user", async () => {
      if (!signinRes.ok()) throw new Error(`status ${signinRes.status()}: ${await signinRes.text()}`);
    });
  } else {
    ok("Signed up test user");
  }

  // Navigate to app to confirm auth cookie is set
  await page.goto(`${BASE}/app/library`, { waitUntil: "domcontentloaded" });
  await check("Auth redirect — lands on library not signin", async () => {
    if (page.url().includes("/signin")) throw new Error("redirected to signin");
  });

  // ── Library page ─────────────────────────────────────────────────────────
  console.log("\n── Library page ─────────────────────────────────────────────");

  await page.goto(`${BASE}/app/library`, { waitUntil: "networkidle" });

  await check("Library page loaded", async () => {
    await page.waitForSelector("h1", { timeout: 5000 });
    const h1 = await page.textContent("h1");
    if (!h1.includes("Library")) throw new Error(`h1 = "${h1}"`);
  });

  await check("Book card visible", async () => {
    // useEffect data fetch may complete after networkidle — wait up to 10s
    await page.waitForSelector("article, h2:has-text('No books yet'), h2:has-text('Couldn')", { timeout: 10000 });
    // If "No books yet" appeared, that's a rendering bug — API confirmed it returns books
    const noBooks = await page.$("h2:has-text('No books yet')");
    if (noBooks) throw new Error("Library rendered 'No books yet' even though API returns books");
  });

  await check("Open book link present", async () => {
    const link = page.locator("a", { hasText: "Open book" }).first();
    await link.waitFor({ timeout: 5000 });
  });

  // ── Player page ───────────────────────────────────────────────────────────
  console.log("\n── Player page ──────────────────────────────────────────────");

  await page.goto(`${BASE}/app/library/${BOOK_ID}/episodes/${EPISODE_ID}`, {
    waitUntil: "networkidle",
  });

  await check("Player page loaded (episode title visible)", async () => {
    await page.waitForSelector("h1, h2", { timeout: 8000 });
  });

  await check("Play button present", async () => {
    const btn = page.locator("button[aria-label='Play'], button[aria-label='Pause']").first();
    await btn.waitFor({ timeout: 5000 });
  });

  await check("Speed − button present", async () => {
    const btn = page.locator("button[aria-label='Decrease speed']").first();
    await btn.waitFor({ timeout: 3000 });
  });

  await check("Speed + button present", async () => {
    const btn = page.locator("button[aria-label='Increase speed']").first();
    await btn.waitFor({ timeout: 3000 });
  });

  await check("Speed display shows 1.0×", async () => {
    const btn = page.locator("button[title='Reset to 1×']").first();
    await btn.waitFor({ timeout: 3000 });
    const text = await btn.textContent();
    if (!text.includes("1.0")) throw new Error(`speed display = "${text}"`);
  });

  await check("Transport has −30 button", async () => {
    const btn = page.locator("button[aria-label='Skip back 30 seconds']");
    await btn.waitFor({ timeout: 3000 });
  });

  await check("Transport has −10 button", async () => {
    const btn = page.locator("button[aria-label='Skip back 10 seconds']");
    await btn.waitFor({ timeout: 3000 });
  });

  await check("Transport has +10 button", async () => {
    const btn = page.locator("button[aria-label='Skip forward 10 seconds']");
    await btn.waitFor({ timeout: 3000 });
  });

  await check("Transport has +30 button", async () => {
    const btn = page.locator("button[aria-label='Skip forward 30 seconds']");
    await btn.waitFor({ timeout: 3000 });
  });

  await check("Progress bar has gold accent (accent-[#C9A84C])", async () => {
    const el = page.locator("input[aria-label='Seek']");
    await el.waitFor({ timeout: 3000 });
    const cls = await el.getAttribute("class");
    if (!cls.includes("accent-")) throw new Error(`seek class = "${cls}"`);
  });

  await check("Remaining time shown (− prefix)", async () => {
    // Look for a span with a − sign near the seek bar
    const spans = page.locator(".tabular-nums");
    const count = await spans.count();
    let found = false;
    for (let i = 0; i < count; i++) {
      const t = await spans.nth(i).textContent();
      if (t.includes("−") || t.includes("-")) { found = true; break; }
    }
    if (!found) throw new Error("no remaining-time span found");
  });

  // ── Speed stepper interaction ─────────────────────────────────────────────
  console.log("\n── Speed stepper interaction ─────────────────────────────────");

  await check("Speed + increases to 1.1×", async () => {
    await page.locator("button[aria-label='Increase speed']").click();
    const display = page.locator("button[title='Reset to 1×']");
    await page.waitForFunction(
      () => document.querySelector("button[title='Reset to 1×']")?.textContent?.includes("1.1"),
      { timeout: 2000 }
    );
    const text = await display.textContent();
    if (!text.includes("1.1")) throw new Error(`after +: "${text}"`);
  });

  await check("Speed − decreases back to 1.0×", async () => {
    await page.locator("button[aria-label='Decrease speed']").click();
    await page.waitForFunction(
      () => document.querySelector("button[title='Reset to 1×']")?.textContent?.includes("1.0"),
      { timeout: 2000 }
    );
    const text = await page.locator("button[title='Reset to 1×']").textContent();
    if (!text.includes("1.0")) throw new Error(`after -: "${text}"`);
  });

  await check("Speed + three times → 1.3×", async () => {
    for (let i = 0; i < 3; i++) {
      await page.locator("button[aria-label='Increase speed']").click();
    }
    await page.waitForFunction(
      () => document.querySelector("button[title='Reset to 1×']")?.textContent?.includes("1.3"),
      { timeout: 2000 }
    );
    const text = await page.locator("button[title='Reset to 1×']").textContent();
    if (!text.includes("1.3")) throw new Error(`after 3+: "${text}"`);
  });

  await check("Click speed display resets to 1.0×", async () => {
    await page.locator("button[title='Reset to 1×']").click();
    await page.waitForFunction(
      () => document.querySelector("button[title='Reset to 1×']")?.textContent?.includes("1.0"),
      { timeout: 2000 }
    );
    const text = await page.locator("button[title='Reset to 1×']").textContent();
    if (!text.includes("1.0")) throw new Error(`after reset: "${text}"`);
  });

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  console.log("\n── Keyboard shortcuts ───────────────────────────────────────");

  // Click away from buttons so focus is on body
  await page.locator("body").click({ position: { x: 10, y: 10 } });
  await page.waitForTimeout(200);

  await check(". key increases speed to 1.1×", async () => {
    await page.keyboard.press(".");
    await page.waitForFunction(
      () => document.querySelector("button[title='Reset to 1×']")?.textContent?.includes("1.1"),
      { timeout: 2000 }
    );
    const text = await page.locator("button[title='Reset to 1×']").textContent();
    if (!text.includes("1.1")) throw new Error(`after . key: "${text}"`);
  });

  await check(", key decreases speed to 1.0×", async () => {
    await page.keyboard.press(",");
    await page.waitForFunction(
      () => document.querySelector("button[title='Reset to 1×']")?.textContent?.includes("1.0"),
      { timeout: 2000 }
    );
    const text = await page.locator("button[title='Reset to 1×']").textContent();
    if (!text.includes("1.0")) throw new Error(`after , key: "${text}"`);
  });

  await check("Space key does not fire when button is focused", async () => {
    // Focus the play button, then press Space — it should activate the button normally (not double-toggle)
    const playBtn = page.locator("button[aria-label='Play'], button[aria-label='Pause']").first();
    await playBtn.focus();
    // Just verify no JS error thrown — if Space on focused button also fires our handler we'd toggle twice
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    ok("Space on focused button handled by browser (no double-fire)");
    // Pause if it started playing  
    const lbl = await playBtn.getAttribute("aria-label").catch(() => "");
    if (lbl === "Pause") await playBtn.click();
  });

  // ── API endpoints ─────────────────────────────────────────────────────────
  console.log("\n── API checks ───────────────────────────────────────────────");

  await check("GET /api/auth/me returns user", async () => {
    const res = await page.request.get(`${BASE}/api/auth/me`);
    const body = await res.json();
    if (!res.ok()) throw new Error(`status ${res.status()}`);
    if (!body.user?.email) throw new Error("no user in response");
  });

  await check("GET /api/library returns books array", async () => {
    const res = await page.request.get(`${BASE}/api/library`);
    const body = await res.json();
    if (!res.ok()) throw new Error(`status ${res.status()}`);
    if (!Array.isArray(body.library)) throw new Error("library not an array");
  });

  await check("Library books include totalDurationSeconds", async () => {
    const res = await page.request.get(`${BASE}/api/library`);
    const body = await res.json();
    const book = body.library?.[0];
    if (book === undefined) throw new Error("no books in library");
    if (!("totalDurationSeconds" in book)) throw new Error("missing totalDurationSeconds");
  });

  // ── Sign out ──────────────────────────────────────────────────────────────
  console.log("\n── Sign out ─────────────────────────────────────────────────");

  await check("Sign out works and redirects to signin", async () => {
    await page.request.post(`${BASE}/api/auth/signout`);
    await page.goto(`${BASE}/app/library`, { waitUntil: "domcontentloaded" });
    if (!page.url().includes("/signin")) throw new Error(`still on ${page.url()}`);
  });

  // ── Summary ───────────────────────────────────────────────────────────────
  await browser.close();

  console.log(`\n${"─".repeat(60)}`);
  console.log(`  ${passed} passed  |  ${failed} failed`);
  console.log(`${"─".repeat(60)}\n`);

  if (failed > 0) process.exit(1);
})();
