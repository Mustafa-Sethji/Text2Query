import { createTestAdmin } from "./fixtures.js";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { env, db, Account, User, pool, Schema } from "../backend/src/db.js";
import { drop, locked } from "../backend/src/storage.js";
mkdirSync(".local", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 970 } });
page.setDefaultTimeout(18000);
const problems = [];
page.on("pageerror", (e) => {
  problems.push(e.message);
  console.error(e);
});
page.on("response", async (r) => {
  if (r.status() >= 400 && !r.url().includes("/auth/me"))
    console.error(r.url(), r.status(), await r.text().catch(() => ""));
});
const url = env.WEB_ORIGIN;
const email = randomUUID() + "@example.test",
  password = randomUUID();
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
const shot = async (name) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: ".local/" + name + ".png" });
};
let fixture;
try {
  await page.goto(url);
  await page.locator(".lines").waitFor({ timeout: 135000 });
  await shot("landing");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1440, height: 970 });
  await page.getByText("Get started").click();
  await page.fill("input[name=name]", "Studio Test");
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", password);
  await click("Create account");
  await page.getByText("Welcome, Studio").waitFor();
  await page.getByText("7 tables").first().waitFor();
  await shot("dashboard");
  await page.locator(".dbcard").first().click();
  await page.locator(".explorer details").nth(6).waitFor();
  await page.locator(".explorer .table-group button").first().click();
  await page.locator(".modal tbody tr").first().waitFor();
  await click("Close");
  await page.locator('[title="Toggle color mode"]').click();
  await page.locator("html.dark").waitFor();
  await shot("dark");
  await page.locator('[title="Toggle color mode"]').click();
  await page.locator('[title="Overview"]').click();
  await click("New database");
  await page.fill("input[name=name]", "Reading Room");
  await click("Create database");
  await click("Add table");
  await page.getByLabel("Table name").fill("Authors");
  await click("Add column");
  await page.getByPlaceholder("Column name").last().fill("name");
  await page.locator(".colform select").last().selectOption("VARCHAR");
  await click("Save table");
  await page.locator(".node").first().waitFor();
  await click("Add table");
  await page.getByLabel("Table name").fill("Books");
  await click("Add column");
  await page.getByPlaceholder("Column name").last().fill("author_id");
  await click("Save table");
  await page.locator(".node").nth(1).waitFor();
  await click("Relationship");
  const selects = page.locator(".modal select");
  await selects.nth(1).selectOption("Books");
  await selects.nth(2).selectOption("author_id");
  await selects.nth(3).selectOption("Authors");
  await selects.nth(4).selectOption("id");
  await click("Add relationship");
  await page
    .locator(".react-flow__edge")
    .first()
    .waitFor({ state: "attached" });
  await page.reload();
  await page
    .locator(".react-flow__edge")
    .first()
    .waitFor({ state: "attached" });
  await shot("builder");
  await page.locator('.node [title="Records"]').first().click();
  await click("Generate 5 rows");
  await page.locator(".modal tbody tr").nth(4).waitFor();
  await click("Close");
  await page.locator('.node [title="Records"]').nth(1).click();
  await click("Add record");
  await page.getByLabel("author_id · INT").fill("1");
  await click("Save record");
  await page.locator(".modal tbody tr").first().waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator('.modal input[type="file"]').setInputFiles({
    name: "books.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("id,author_id\n10,2\n11,3\n"),
  });
  await page.locator(".modal tbody tr").nth(2).waitFor();
  await click("Close");
  await click("Export SQL");
  await page
    .locator(".modal pre")
    .getByText(/FOREIGN KEY/)
    .or(page.locator(".modal pre").filter({ hasText: "FOREIGN KEY" }))
    .first()
    .waitFor();
  await click("Close");
  await click("Generated SQL");
  await page.locator(".monaco-editor").first().waitFor();
  await page
    .getByLabel("Your question", { exact: true })
    .fill("List all author names from Authors.");
  await click("Generate SQL");
  await page.getByText("Schema validated").first().waitFor({ timeout: 130000 });
  await shot("playground");
  await click("Save");
  await page.getByText("Saved", { exact: true }).first().waitFor();
  await click("Run query");
  await page.locator(".results tbody tr").nth(4).waitFor();
  await shot("results");
  await page.locator('[title="Saved Queries"]').click();
  await page.getByText("List all author names from Authors.").click();
  await page.getByLabel("Your question", { exact: true }).waitFor();
  await page.locator('[title="Log out"]').click();
  await page.waitForURL("**/login");
  fixture = await createTestAdmin();
  {
    await click("Admin");
    await page.fill("input[name=email]", fixture.credentials.email);
    await page.fill("input[name=password]", fixture.credentials.password);
    await click("Log in");
    await page.locator('[title="Administration"]').click();
    await page.getByText("Model evaluation").waitFor();
    await page.getByText("Reseed").first().waitFor();
    await page.getByPlaceholder("Search name or email").fill(email);
    await page.getByText(email, { exact: true }).waitFor();
    await page.locator('[title="Log out"]').click();
    await page.waitForURL("**/login");
  }
  assert.deepEqual(problems, []);
  console.log("Browser acceptance passed");
} catch (e) {
  await shot("failure");
  console.log((await page.locator("body").innerText()).slice(-950));
  throw e;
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
  await fixture?.remove();
  await db.close();
  await pool.end();
}
