import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { env, db, pool, Account, User, Schema } from "../backend/src/db.js";
import { drop, locked } from "../backend/src/storage.js";
import { createTestAdmin } from "./fixtures.js";

const origin = env.WEB_ORIGIN;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  permissions: ["clipboard-read", "clipboard-write"],
});
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const email = randomUUID() + "@example.test",
  password = randomUUID();
const folder = ".impeccable/review";
mkdirSync(folder, { recursive: true });
const errors = [],
  issues = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.setDefaultTimeout(12000);
const el = (sel) => page.locator(sel);
const button = (name) => page.getByRole("button", { name, exact: true });
const click = (name) => button(name).first().click();
const label = (name) => page.getByLabel(name, { exact: true }).first();
const nav = (name) => el(`.menu [title="${name}"]`).click();
const size = async (width, height = 900) => {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(240);
};
const waitForSQL = async () =>
  page
    .getByText("Schema validated", { exact: true })
    .first()
    .waitFor({ timeout: 130000 });
async function review(name, { capture = true, audit = true } = {}) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    return document.fonts.ready;
  });
  await page.waitForTimeout(420);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  if (overflow) issues.push([name, "page overflow", overflow]);
  if (capture)
    await page.screenshot({
      path: folder + "/" + name + ".png",
      fullPage: true,
    });
  if (audit) {
    if (!(await page.evaluate(() => !!window.axe)))
      await page.addScriptTag({ path: axe });
    const result = await page.evaluate(async () => {
      const report = await window.axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
        },
      });
      return report.violations.map((v) => [
        v.id,
        v.nodes.map((n) => n.target.join(" ")).slice(0, 4),
        v.nodes[0].failureSummary?.slice(0, 180),
      ]);
    });
    for (const violation of result) issues.push([name, ...violation]);
    console.log(name, JSON.stringify(result));
  }
}
async function replaceSQL(sql) {
  await el(".monaco-editor .view-lines")
    .first()
    .click({ position: { x: 8, y: 8 } });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(sql);
  await page.waitForTimeout(200);
}
let admin;
try {
  await page.goto(origin);
  await waitForSQL();
  await page.waitForTimeout(1200);
  await review("desktop");
  assert.equal(
    await el("#creator").textContent(),
    "Designed and developed by Mustafa Sethjiwala",
  );
  assert.equal(
    await el(".signature-credit p").textContent(),
    "MCA '28 | NIT Tiruchirappalli",
  );
  const machine = el(".signature-machine");
  await machine.scrollIntoViewIfNeeded();
  const portrait = machine.locator(".portrait-screen canvas[data-ready]");
  await portrait.waitFor();
  assert.ok(
    await portrait.evaluate((canvas) => {
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height);
      return data.some((value, i) => i % 4 === 0 && value > 200);
    }),
    "The computer screen should contain lit portrait dots",
  );
  await el(".signature-art").hover();
  await page.waitForTimeout(700);
  await el(".signature").screenshot({ path: folder + "/creator.png" });
  await click("Expand SQL");
  await el("dialog .lines").waitFor();
  await click("Close");
  await click("Copy SQL");
  assert.match(
    await page.evaluate(() => navigator.clipboard.readText()),
    /select/i,
  );
  await page.getByText("Copied", { exact: true }).waitFor({ state: "hidden" });
  await click("Switch to dark mode");
  await size(820, 1100);
  await review("tablet");
  await click("Switch to light mode");
  await size(390, 844);
  await review("mobile");
  await click("Open navigation");
  await el("dialog a[href='#databases']").click();
  await page.waitForURL("**/#databases");
  await el("dialog").waitFor({ state: "detached" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await size(375, 812);
  await el(".machine canvas").waitFor({ state: "detached" });
  await page.waitForFunction(
    () => document.querySelector(".machine img")?.naturalWidth > 0,
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  const stillTransform = await machine.evaluate(
    (element) => getComputedStyle(element).transform,
  );
  await el(".signature-art").hover();
  assert.equal(
    await machine.evaluate((element) => getComputedStyle(element).transform),
    stillTransform,
  );
  await review("reduced-motion", { capture: false });
  await size(812, 375);
  await review("landscape", { capture: false });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await size(320, 740);
  await review("small", { capture: false, audit: false });
  await size(1440, 960);
  for (const href of ["#playground", "#how", "#databases"])
    await el('a[href="' + href + '"]')
      .first()
      .click();
  await el("footer a[href*=main]").click();
  await el(".hero-actions a").first().click();
  await click("Clear question");
  assert.equal(await el("#preview-question").inputValue(), "");
  await el("#preview-question").fill("How many customers are there?");
  await click("Generate SQL");
  await waitForSQL();
  await click("Try another");
  await waitForSQL();
  await el(".directory .dbcard").nth(1).click();
  assert.equal(await label("Demo database").inputValue(), "1");
  await label("Demo database").selectOption("0");
  await waitForSQL();
  await el(".login-link").click();
  await click("Admin");
  await click("User");
  await click("Show password");
  assert.equal(await el("[name=password]").getAttribute("type"), "text");
  await click("Hide password");
  await review("login");
  await page.getByText("New here? Create an account").click();
  await size(390, 844);
  await review("signup", { capture: false });
  await el("[name=name]").fill("Riley James");
  await el("[name=email]").fill(email);
  await el("[name=password]").fill(password);
  await click("Create account");
  await el("#draft").waitFor();
  await review("home-mobile");
  await click("Quick jump");
  await el("dialog input:focus").waitFor();
  await label("Search pages and databases").fill("healthcare");
  assert.equal(await el(".jump-results a").count(), 1);
  await page.keyboard.press("ArrowDown");
  await el(".jump-results a:focus").waitFor();
  await page.keyboard.press("Escape");
  await el("dialog").waitFor({ state: "detached" });
  await click("Toggle sidebar");
  await el("dialog").waitFor();
  await page.keyboard.press("Escape");
  await el("dialog").waitFor({ state: "detached" });
  await click("Toggle sidebar");
  await nav("Demo Databases");
  await el(".dbcard").first().waitFor();
  await review("demos-mobile", { capture: false });
  await label("Search databases").fill("healthcare");
  assert.equal(await el(".dbcard").count(), 1);
  await label("Search databases").fill("missing-data-source");
  await click("Clear search");
  await el(".dbcard").nth(1).waitFor();
  await size(1440, 960);
  await nav("Overview");
  await el("#draft").waitFor();
  await review("home");
  await page.keyboard.press("ControlOrMeta+k");
  await el("dialog input:focus").waitFor();
  await review("quick-jump");
  await label("Search pages and databases").fill("Saved Queries");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/saved");
  await nav("Overview");
  await el("#draft").waitFor();
  await click("Toggle sidebar");
  await el(".mini").waitFor();
  await click("Toggle sidebar");
  await click("New database");
  await el("dialog").waitFor();
  await review("new-database", { capture: false });
  await click("Close");
  await label("Database").selectOption({ label: "Healthcare Management" });
  const question =
    "List the names and cities of the first 5 patients ordered by patient id.";
  await el("#draft").fill(question);
  await click("Open playground");
  await el(".workbench").waitFor();
  const separator = page.getByRole("separator", { name: "Chat width" });
  await separator.press("ArrowRight");
  assert.equal(await separator.getAttribute("aria-valuenow"), "43");
  await separator.press("Enter");
  assert.equal(await separator.getAttribute("aria-valuenow"), "40");
  const handle = page.getByRole("separator", { name: "Editor height" });
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + 15, box.y + 4);
  await page.mouse.down();
  await page.mouse.move(box.x + 15, box.y + 42, { steps: 4 });
  await page.mouse.up();
  assert(Number(await handle.getAttribute("aria-valuenow")) > 53);
  await handle.dblclick();
  assert.equal(await handle.getAttribute("aria-valuenow"), "53");
  await click("Database schema");
  await click("Back to workspace");
  await el(".monaco-editor").first().waitFor();
  assert.equal(await el("#question").inputValue(), question);
  await click("Clear question");
  assert(await button("Send").isDisabled());
  await review("workspace");
  for (const width of [320, 375, 768, 960, 1090, 1220, 1440]) {
    await size(width, 960);
    if (width > 820) await click("Toggle sidebar");
    await page.waitForTimeout(120);
    const overflow = await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll(
          ".pane-tabs,.editor-tools,.chat,.workbench,.query-area,.panel-head",
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.className, el.scrollWidth - el.clientWidth]),
    );
    if (overflow.length) issues.push([width, "workspace overflow", overflow]);
    if (width > 820) await click("Toggle sidebar");
  }
  await label("Your question").fill("First line");
  await label("Your question").press("End");
  await label("Your question").press("Shift+Enter");
  await page.keyboard.insertText("Second line");
  assert.equal(await el("#question").inputValue(), "First line\nSecond line");
  await click("Clear question");
  await el(".chat-starters button").first().click();
  assert.equal(
    await el("#question").inputValue(),
    await el(".chat-starters button").first().innerText(),
  );
  await click("Clear question");
  await label("Example questions").selectOption({ index: 1 });
  assert((await el("#question").inputValue()).length > 5);
  await el("#question").fill(question);
  const qrequest = page.waitForRequest("**/api/query/generate");
  await el("#question").press("Control+Enter");
  assert.equal((await qrequest).postDataJSON().question, question);
  await button("Validated").waitFor({ timeout: 130000 });
  await review("generated");
  await el("#question").fill("Count all patients");
  assert(await button("Run query").isDisabled());
  assert(await button("Save").isDisabled());
  await click("Clear draft");
  assert.equal(await el("#question").inputValue(), "");
  assert.equal(await el(".chat-question").count(), 1);
  await el(".chat-sql summary").first().click();
  await el(".chat-sql pre").first().waitFor();
  await el(".chat-sql summary").first().click();
  await click("Save");
  await button("Saved").waitFor();
  await click("Run query");
  await el(".results tbody tr").first().waitFor();
  await review("patient-results", { capture: false });
  await click("Expand output");
  assert(await el(".code-panel").isHidden());
  await click("Restore editor");
  await click("Tables");
  await el(".explorer").waitFor();
  await label("Search tables").fill("doctor");
  assert.equal(await el(".table-group").count(), 1);
  await label("Search tables").clear();
  await el("details summary").nth(2).click();
  await click("Explanation");
  await el(".output-panel .explain").waitFor();
  await click("Results");
  await click("Chat");
  await size(390, 844);
  await review("workspace-mobile");
  await click("SQL");
  await el(".monaco-editor").first().waitFor();
  await click("Tables");
  await el(".explorer").waitFor();
  await el(".explorer .table-group button").first().click();
  await el("dialog table tbody tr").first().waitFor();
  await review("records-mobile", { capture: false });
  if (await button("Next").isVisible()) {
    await click("Next");
    await click("Previous");
  }
  await page.keyboard.press("Escape");
  await click("Results");
  await click("Explanation");
  await el(".explain").waitFor();
  await click("Rows");
  await click("Switch to dark mode");
  await size(820, 1100);
  await review("workspace-tablet");
  await click("Tables");
  await click("Database schema");
  await el(".node").last().waitFor();
  for (const name of [
    "zoomout",
    "zoomin",
    "interactive",
    "interactive",
    "fitview",
  ]) {
    await el(".react-flow__controls-" + name).click();
    await page.waitForTimeout(260);
  }
  await click("Auto layout");
  await review("schema");
  await click("Export SQL");
  await el("dialog").getByRole("button", { name: "Copy SQL" }).click();
  assert.match(
    await page.evaluate(() => navigator.clipboard.readText()),
    /create table/i,
  );
  const download = page.waitForEvent("download");
  await click("Download .sql");
  assert.match((await download).suggestedFilename(), /\.sql$/);
  await click("Close");
  await click("Back to workspace");
  await click("Chat");
  await click("Switch to light mode");
  await size(1440, 960);
  await replaceSQL(
    "SELECT id, id * 2 AS points FROM Patients ORDER BY id LIMIT 6",
  );
  await click("Validate");
  await button("Validated").waitFor();
  await click("Run query");
  await el(".results tbody tr").nth(5).waitFor();
  await el(".results th button").last().click();
  await el(".results th button").last().click();
  assert.equal(
    await el(".results th").last().getAttribute("aria-sort"),
    "descending",
  );
  await label("Search results").fill("never matches");
  await page.getByText("No matching rows").waitFor();
  await label("Search results").clear();
  const csv = page.waitForEvent("download");
  await click("CSV");
  assert.equal((await csv).suggestedFilename(), "results.csv");
  for (const mode of ["Bar", "Line", "Pie", "Table"]) {
    await label("Visualization").selectOption(mode);
    if (mode !== "Table") await el(".recharts-surface").first().waitFor();
    if (mode === "Bar") await review("chart", { capture: false });
  }
  await replaceSQL("SELECT * FROM Patients LIMIT 26");
  await page.keyboard.press("ControlOrMeta+Enter");
  await click("Next");
  await click("Previous");
  await replaceSQL("SELECT unknown_column FROM Patients");
  await click("Validate");
  await el('.workbench .error[role="alert"]').waitFor();
  await el(".chat-sql summary").first().click();
  await click("Open in editor");
  await click("Save");
  await button("Saved").waitFor();
  await nav("Saved Queries");
  await el(".entry").first().waitFor();
  await review("saved", { capture: false });
  page.once("dialog", (d) => d.accept());
  await click("Delete");
  await el(".entry").first().waitFor();
  await nav("Query Playground");
  await el(".dbcard").first().waitFor();
  await nav("Settings");
  await el("input[name=name]").fill("Riley");
  await el("input[name=currentPassword]").fill(password);
  await click("Save changes");
  await page.getByText("Profile updated").waitFor();
  await nav("My Databases");
  await click("New database");
  await el("dialog [name=name]").fill("Temporary study");
  await click("Create database");
  await click("Add table");
  await el('dialog [aria-label="Column name"]').first().waitFor();
  await review("table-editor", { capture: false });
  await label("Column description").fill("Unique note number");
  await label("Unique").check();
  await label("Unique").uncheck();
  await label("Auto increment").uncheck();
  await label("Auto increment").check();

  await page.getByLabel("Table name").fill("Notes");
  await click("Add column");
  await button("Remove column").last().click();
  await click("Save table");
  await el(".node").first().waitFor();
  await page.waitForTimeout(400);
  const node = await el(".node strong").first().boundingBox();
  const moved = page.waitForResponse(
    (r) => r.url().endsWith("/layout") && r.request().method() === "PATCH",
  );
  await page.mouse.move(node.x + 11, node.y + 10);
  await page.mouse.down();
  await page.mouse.move(node.x + 78, node.y + 50, { steps: 12 });
  await page.mouse.up();
  assert((await moved).ok());
  await click("Edit table");
  await el("dialog").waitFor();
  await label("Table name").fill("Comments");
  await click("Save table");
  await el(".node").filter({ hasText: "Comments" }).waitFor();
  await click("Records");
  await click("Add record");
  await el("dialog .pair input").first().fill("3");
  await click("Save record");
  await click("Edit record");
  await el("dialog .pair input").first().fill("4");
  await click("Save record");
  await el("dialog tbody").getByText("4", { exact: true }).waitFor();
  page.once("dialog", (d) => d.accept());
  await click("Delete record");
  await page.getByText("No records here").waitFor();
  await click("Close");
  page.once("dialog", (d) => d.accept());
  await click("Delete table");
  await el(".node").waitFor({ state: "detached" });
  await click("Database settings");
  await el("dialog [name=name]").fill("Temporary library");
  await click("Save changes");
  await page.getByRole("heading", { name: "Temporary library" }).waitFor();
  await click("Database settings");
  page.once("dialog", (d) => d.accept());
  await click("Delete database");
  await page.waitForURL("**/mine");
  await nav("Log out");
  await page.waitForURL("**/login");
  admin = await createTestAdmin();
  await click("Admin");
  await el("[name=email]").fill(admin.credentials.email);
  await el("[name=password]").fill(admin.credentials.password);
  await click("Log in");
  await page.waitForURL("**/admin");
  await click("Refresh");
  await label("Search name or email").fill(email);
  await el("tr")
    .filter({ hasText: email })
    .getByRole("button", { name: "Deactivate" })
    .click();
  await label("Filter by status").selectOption("Inactive");
  await el("tr")
    .filter({ hasText: email })
    .getByRole("button", { name: "Activate" })
    .click();
  await label("Filter by status").selectOption("Active");
  await el("tr").filter({ hasText: email }).waitFor();
  await size(390, 844);
  await review("admin-mobile", { capture: false });
  // Isolate destructive shared demo actions. Only assert the intended client requests.
  const patches = [];
  await page.route("**/api/admin/demos/*", (route) => {
    patches.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await Promise.all([
    page.waitForResponse("**/api/admin/demos/*"),
    click("Disable"),
  ]);
  await el(".stats").waitFor();
  page.once("dialog", (d) => d.accept());
  await Promise.all([
    page.waitForResponse("**/api/admin/demos/*"),
    click("Reseed"),
  ]);
  assert.deepEqual(patches, [{ enabled: false }, { refresh: true }]);
  await click("Toggle sidebar");
  await nav("Log out");
  await page.waitForURL("**/login");
  await page.route(
    "**/api/preview",
    (route) =>
      route.fulfill({ status: 503, json: { error: "Test unavailable" } }),
    { times: 1 },
  );
  await el(".brand").click();
  await page.getByText("Test unavailable").waitFor();
  await el("#databases a[href='/register']").waitFor();
  await click("Try again");
  await waitForSQL();
  console.log("Browser flow complete");
  assert.deepEqual(errors, []);
  assert.deepEqual(issues, []);
} catch (error) {
  console.error("Failed on", page.url(), JSON.stringify(issues));
  await page.screenshot({ path: ".local/ui-failure.png" });
  throw error;
} finally {
  await browser.close();
  const user = await User.findOne({ where: { email } });
  if (user) {
    for (const d of await Schema.findAll({ where: { ownerId: user.id } }))
      await locked(d.id, async (c) => {
        await d.destroy();
        await drop(c, d.physical);
      });
    await Account.destroy({ where: { id: user.id } });
  }
  await admin?.remove();
  await db.close();
  await pool.end();
}
