import { createTestAdmin } from "./fixtures.js";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { env, db, Account, User, pool, Schema } from "../backend/src/db.js";
import { drop, locked } from "../backend/src/storage.js";
import { demos } from "../datasets/demos.js";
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
  await click("Back");
  await page.waitForURL("**/home");
  await page.locator(".dbcard").first().click();
  await click("Tables");
  await page.locator(".explorer details").nth(6).waitFor();
  await page.locator(".explorer .table-group button").first().click();
  await page.locator(".modal tbody tr").first().waitFor();
  await click("Close");
  await page.locator('[title="Toggle color mode"]').click();
  await page.locator("html.dark").waitFor();
  await shot("dark");
  await page.locator('[title="Toggle color mode"]').click();
  await page.locator('[title="Demo Databases"]').click();
  await page
    .locator(".dbcard")
    .filter({ hasText: "E-Commerce" })
    .first()
    .click();
  async function askAndRun(question, index) {
    await page.locator("#question").fill(question);
    await page.locator("#question").press("Enter");
    const reply = page.locator(".exchange").nth(index);
    const run = reply.getByRole("button", { name: "Run in chat" });
    await run.waitFor({ timeout: 130000 });
    await run.click();
    await reply.locator(".chat-preview td").first().waitFor();
    return reply.locator(".chat-preview td").allTextContents();
  }
  const first = await askAndRun(
    "which customer have highest number of orders",
    0,
  );
  await page.reload();
  await page.locator(".chat-preview td").first().waitFor();
  const second = await askAndRun("how much does that customer paid to us?", 1);
  const customer = first.find((value) => /[a-z]/i.test(value));
  assert(
    customer && second.includes(customer),
    JSON.stringify({ first, second }),
  );
  const shop = Object.fromEntries(
    demos.find((d) => d.slug === "shop").tables.map((t) => [t.name, t.rows]),
  );
  const id = shop.Customers.find((c) => c.name === customer).id;
  const orders = shop.Orders.filter((o) => o.customer_id === id);
  assert.equal(orders.length, 5);
  assert(first.includes(String(orders.length)));
  const paid = shop.Payments.filter((p) =>
    orders.some((o) => o.id === p.order_id),
  ).reduce((sum, p) => sum + p.amount, 0);
  assert(second.includes(paid.toFixed(2)));
  await shot("customer-chat");
  await click("Back");
  await page.waitForURL("**/play");
  await page.locator('[title="Demo Databases"]').click();
  await page
    .locator(".dbcard")
    .filter({ hasText: "Healthcare Management" })
    .first()
    .click();
  await page.locator("#question").fill("Who is the better doctor?");
  await click("Send");
  await page
    .locator(".chat-answer")
    .getByText(/Which measure/)
    .waitFor();
  assert.equal(await page.locator(".chat-sql").count(), 0);
  await askAndRun("By the number of appointments.", 1);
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
  await click("Back to workspace");
  await page.locator(".monaco-editor").first().waitFor();
  await page
    .getByLabel("Your question", { exact: true })
    .fill("List all author names from Authors.");
  await click("Send");
  await page
    .getByRole("button", { name: "Validated", exact: true })
    .waitFor({ timeout: 130000 });
  await shot("playground");
  await click("Save");
  await page.getByText("Saved", { exact: true }).first().waitFor();
  await click("Run query");
  await page.locator(".results tbody tr").nth(4).waitFor();
  await shot("results");
  await page.reload();
  await page.locator(".chat-preview tbody tr").nth(2).waitFor();
  await page
    .locator(".chat-log")
    .getByText("List all author names from Authors.")
    .waitFor();
  await page
    .locator("#question")
    .fill("Now show only the first two alphabetically.");
  await click("Send");
  await page
    .locator(".exchange")
    .nth(1)
    .getByText("View SQL")
    .waitFor({ timeout: 130000 });
  assert.equal(await page.locator("#question").inputValue(), "");
  await click("Run query");
  await page.locator(".results tbody tr").nth(1).waitFor();
  assert.equal(await page.locator(".results tbody tr").count(), 2);
  await click("New conversation");
  await page.locator(".exchange").first().waitFor({ state: "detached" });
  await page.reload();
  await page.locator("#question").waitFor();
  assert.equal(await page.locator(".exchange").count(), 0);
  await click("Earlier chats");
  await page.locator(".exchange").nth(1).waitFor();
  await click("Back to chat");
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
