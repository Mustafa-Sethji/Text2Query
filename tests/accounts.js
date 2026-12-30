import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import {
  db,
  env,
  pool,
  Admin,
  User,
  Account,
  Schema,
} from "../backend/src/db.js";
import { createLogin } from "../backend/src/auth.js";
import { mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const email = randomUUID() + "@example.test";
const password = randomUUID();
const name = "Taylor";
const secondEmail = randomUUID() + "@example.test";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const admin = await browser.newPage();
const user = await browser.newPage();
const url = env.WEB_ORIGIN;
async function submit(page, email, password, name) {
  if (name) await page.fill("input[name=name]", name);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", password);
  await page.locator("form button.primary").click();
}
const getRole = async (page) =>
  (await (await page.request.get(url + "/api/auth/me")).json()).role;
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
let adminId;
try {
  const record = await createLogin(Admin, { name, email, password });
  adminId = record.id;
  await admin.goto(url + "/login");
  await admin.getByRole("button", { name: "Admin", exact: true }).waitFor();
  await admin.screenshot({ path: ".local/account-login.png" });
  await click(admin, "Admin");
  await submit(admin, email, password);
  await admin.waitForURL("**/admin");
  await admin.getByText("Model evaluation").waitFor();
  await user.goto(url + "/register");
  await submit(user, email, password, name);
  await user.waitForURL("**/home");
  assert.equal(await getRole(user), "user");
  assert.equal(await getRole(admin), "admin");
  const normal = await User.findOne({ where: { email } });
  assert.notEqual(normal.id, adminId);
  assert.equal(normal.name, record.name);
  assert.equal(
    (await user.request.get(url + "/api/admin/users")).status(),
    403,
  );
  const dbResponse = await user.request.post(url + "/api/databases", {
    data: { name: "Private to Taylor" },
  });
  assert.equal(dbResponse.status(), 201);
  const { id } = await dbResponse.json();
  assert.equal(
    (await admin.request.get(url + "/api/databases/" + id)).status(),
    404,
  );
  await click(admin, "Add user");
  await submit(admin, email.toUpperCase(), password, name);
  const duplicate = await admin.getByRole("alert").innerText();
  assert.match(duplicate, /email/i);
  assert.doesNotMatch(duplicate, /name/i);
  await submit(admin, secondEmail, password, name);
  await admin.getByRole("status").filter({ hasText: secondEmail }).waitFor();
  assert.equal(await getRole(admin), "admin");
  const entries = await (
    await admin.request.get(url + "/api/admin/users")
  ).json();
  assert.equal(entries.filter((u) => u.email === email).length, 1);
  assert(entries.every((u) => u.role === "user"));
  const statusUrl = url + "/api/admin/users/" + normal.id + "/status";
  const status = await admin.request.patch(statusUrl, {
    data: { active: false },
  });
  assert(status.ok());
  assert.equal((await user.request.get(url + "/api/auth/me")).status(), 401);
  assert.equal(await getRole(admin), "admin");
  await admin.request.patch(statusUrl, { data: { active: true } });
  await user.goto(url + "/login");
  await submit(user, email, password);
  await user.waitForURL("**/home");
  assert.equal(await getRole(user), "user");
  const replacement = randomUUID();
  const update = await user.request.put(url + "/api/auth/me", {
    data: { email, name, password: replacement, currentPassword: password },
  });
  assert.equal(update.status(), 200);
  assert.equal(
    (
      await user.request.post(url + "/api/auth/login", {
        data: { email, password, role: "user" },
      })
    ).status(),
    401,
  );
  assert.equal(
    (
      await admin.request.post(url + "/api/auth/login", {
        data: { email, password, role: "admin" },
      })
    ).status(),
    200,
  );
  assert.equal(await getRole(admin), "admin");
  assert.equal(
    (
      await user.request.post(url + "/api/auth/login", {
        data: { email, password: replacement },
      })
    ).status(),
    200,
  );
  assert.equal(await getRole(user), "user");
  console.log(
    "Separate logins, shared credentials, duplicate names, ownership, activation and password isolation passed.",
  );
} finally {
  await browser.close();
  const users = await User.findAll({ where: { email: [email, secondEmail] } });
  const ids = users.map((u) => u.id);
  await Schema.destroy({ where: { ownerId: ids, physical: null } });
  if (adminId) ids.push(adminId);
  await Account.destroy({ where: { id: ids } });
  await pool.end();
  await db.close();
}
