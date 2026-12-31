import { createTestAdmin } from "./fixtures.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { env, Account, User, Schema, db, pool } from "../backend/src/db.js";
import { drop, locked } from "../backend/src/storage.js";
const base = env.WEB_ORIGIN + "/api";
const emails = [];
function client() {
  let cookie = "";
  return async (method, path, body, status = 200) => {
    const response = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(
      response.status,
      status,
      method + " " + path + " " + (data.error || ""),
    );
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    assert(!JSON.stringify(data).includes("passwordHash"));
    return data;
  };
}
const a = client(),
  b = client(),
  admin = client();
async function register(call) {
  const email = randomUUID() + "@example.test";
  emails.push(email);
  const account = { email, name: "Test", password: randomUUID() };
  const user = await call(
    "POST",
    "/auth/register",
    { ...account, role: "admin" },
    201,
  );
  assert.equal(user.role, "user");
  return { ...account, id: user.id };
}
let fixture;
try {
  const first = await register(a),
    second = await register(b);
  await b("GET", "/admin/users", undefined, 403);
  const demos = await a("GET", "/databases/demo");
  assert.equal(demos.length, 6);
  for (const demo of demos) {
    assert(demo.count >= 6, demo.name + " table count " + demo.count);
    const d = await a("GET", "/databases/" + demo.id);
    const records = await a(
      "GET",
      "/databases/" + demo.id + "/records/" + d.tables[0].name,
    );
    assert(records.rows.length);
    await a(
      "PUT",
      "/databases/" + demo.id + "/schema",
      { tables: [], revision: d.revision },
      404,
    );
  }
  const { id } = await a("POST", "/databases", { name: randomUUID() }, 201);
  const path = "/databases/" + id;
  await b("GET", path, undefined, 404);
  await b("POST", "/query/new-conversation", { schemaId: id }, 404);
  await b("PUT", path + "/schema", { tables: [], revision: 0 }, 404);
  await b(
    "POST",
    "/query/execute",
    { schemaId: id, sql: "SELECT * FROM Catalog" },
    404,
  );
  const tables = [
    {
      name: "Catalog",
      columns: [
        { name: "id", type: "INT", pk: true, auto: true },
        {
          name: "title",
          type: "VARCHAR",
          size: "90",
          uniqueKey: true,
          required: true,
        },
      ],
    },
  ];
  await a("PUT", path + "/schema", { tables, revision: 0 });
  const current = await a("GET", path);
  assert(current.ddl.includes("PRIMARY KEY"));
  const records = path + "/records/Catalog";
  await a("POST", records, {
    revision: 1,
    rows: [{ title: "Alpha" }, { title: "Beta" }],
  });
  await a(
    "POST",
    records,
    { revision: 1, rows: [{ title: "Gamma" }, { title: "Beta" }] },
    400,
  );
  let rows = (await a("GET", records)).rows;
  assert.equal(rows.length, 2);
  await a("POST", records, {
    revision: 1,
    action: "update",
    original: rows[0],
    row: { title: "New title" },
  });
  await a("POST", records, {
    revision: 1,
    action: "delete",
    original: rows[1],
  });
  current.tables[0].columns[1].size = "2";
  await a(
    "PUT",
    path + "/schema",
    { tables: current.tables, revision: 1 },
    400,
  );
  assert.equal((await a("GET", records)).rows[0].title, "New title");
  current.tables[0].columns[1].size = "100";
  current.tables[0].columns[1].name = "label";
  await a("PUT", path + "/schema", { tables: current.tables, revision: 1 });
  await a(
    "PUT",
    path + "/schema",
    { tables: current.tables, revision: 1 },
    409,
  );
  assert.equal((await a("GET", records)).rows[0].label, "New title");
  const q = { schemaId: id, sql: "SELECT label FROM Catalog" };
  assert.deepEqual((await a("POST", "/query/execute", q)).rows, [
    ["New title"],
  ]);
  for (const sql of [
    "DROP TABLE Catalog",
    "SELECT * FROM users",
    "SELECT * FROM Catalog; SELECT 2",
    "SELECT title FROM Catalog",
  ])
    await a("POST", "/query/execute", { ...q, sql }, 400);
  const saved = await a("POST", "/query/save", q, 201);
  assert.equal((await b("GET", "/query/saved")).length, 0);
  await b("DELETE", "/query/saved/" + saved.id, undefined, 404);
  await a("DELETE", "/query/saved/" + saved.id);
  const r = await a("POST", "/query/generate", {
    schemaId: demos[0].id,
    question: "List all product names and prices.",
  });
  assert.equal(r.status, "valid", r.message);
  const shop = { schemaId: demos[0].id };
  const shopPath = "/databases/" + shop.schemaId;
  assert.deepEqual(r.memory, [
    { question: "List all product names and prices." },
  ]);
  assert.deepEqual((await a("GET", shopPath)).memory, r.memory);
  assert.deepEqual((await b("GET", shopPath)).memory, []);
  assert.deepEqual((await a("GET", "/databases/" + demos[1].id)).memory, []);
  assert(
    (await a("POST", "/query/execute", { schemaId: demos[0].id, sql: r.sql }))
      .rows.length,
  );
  const followUp = await a("POST", "/query/generate", {
    ...shop,
    question: "Now show just the two most expensive ones, highest price first.",
  });
  assert.equal(followUp.status, "valid", followUp.message);
  assert.equal(followUp.memory.length, 2);
  const run = async (sql) =>
    (await a("POST", "/query/execute", { ...shop, sql })).rows;
  assert.deepEqual(
    await run(followUp.sql),
    await run("SELECT name, price FROM Products ORDER BY price DESC LIMIT 2"),
  );
  await a("POST", "/query/new-conversation", shop);
  assert.deepEqual((await a("GET", shopPath)).memory, []);
  const history = await a("GET", "/query/history");
  assert.equal(history.length, 2);
  assert.equal(history[0].model, r.model);
  await a("DELETE", "/query/history/" + history[0].id);
  // A sort or limit must keep the filter from the preceding exchange.
  const questions = [
    "List all customer names and their cities.",
    "Only those in Mumbai.",
    "Sort them alphabetically by name.",
    "Now only show the first two.",
  ];
  let last;
  for (const [i, question] of questions.entries()) {
    last = await a("POST", "/query/generate", { ...shop, question });
    assert.equal(last.status, "valid", last.message);
    assert.deepEqual(
      last.memory.map((turn) => turn.question),
      questions.slice(0, i + 1).slice(-3),
    );
  }
  assert.deepEqual(
    await run(last.sql),
    await run(
      "SELECT name, city FROM Customers WHERE city = 'Mumbai' ORDER BY name LIMIT 2",
    ),
  );
  const [latest] = await a("GET", "/query/history");
  await a("DELETE", "/query/history/" + latest.id);
  assert.deepEqual(
    (await a("GET", shopPath)).memory.map((turn) => turn.question),
    questions.slice(0, 3),
  );
  fixture = await createTestAdmin();
  {
    await admin("POST", "/auth/login", {
      role: "admin",
      email: fixture.credentials.email,
      password: fixture.credentials.password,
    });
    assert(
      (await admin("GET", "/admin/users")).some((u) => u.id === second.id),
    );
    assert((await admin("GET", "/admin/statistics")).total > 0);
    assert((await admin("GET", "/admin/model-metrics")).health.ready);
    await admin("PATCH", "/admin/users/" + second.id + "/status", {
      active: false,
    });
    await b("GET", "/auth/me", undefined, 401);
    await admin("PATCH", "/admin/users/" + second.id + "/status", {
      active: true,
    });
    await b("GET", "/auth/me", undefined, 401);
    await b("POST", "/auth/login", second);
    await admin("POST", "/auth/logout");
  }
  await a("DELETE", path, { revision: 2 });
  await a("POST", "/auth/logout");
  await a("GET", "/databases", undefined, 401);
  console.log("Live API integration passed");
} finally {
  for (const user of await User.findAll({ where: { email: emails } })) {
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
