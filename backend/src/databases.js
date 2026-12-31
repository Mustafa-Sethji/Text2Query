import { Router } from "express";
import { z } from "zod";
import { Schema, Demo, Recent, Table, fail } from "./db.js";
import {
  catalog,
  access,
  metadata,
  loadTables,
  ddl,
  quote,
  position,
} from "./schema.js";
import {
  locked,
  drop,
  replace,
  full,
  insert,
  storageError,
  normalizeValue,
} from "./storage.js";
import { randomInt } from "node:crypto";
import { conversation, memorySummary, transcript } from "./memory.js";
const router = Router();
router.get("/", async (req, res) => res.json(await catalog(req.user)));
router.get("/demo", async (req, res) => res.json(await catalog()));
router.post("/", async (req, res) => {
  const d = await Schema.create({
    ...metadata.parse(req.body),
    ownerId: req.user.id,
  });
  res.status(201).json({ id: d.id });
});
router.get("/:id", async (req, res) => {
  const { id, name, domain, description, revision } = await access(
    req.params.id,
    req.user,
  );
  const demo = await Demo.findOne({ where: { schemaId: id } });
  const tables = await loadTables(id);
  await Recent.upsert({
    userId: req.user.id,
    schemaId: id,
    updatedAt: new Date(),
  });
  const { turns, memoryKey } = await conversation(req.user.id, id, revision);
  res.json({
    messages: await transcript(req.user.id, id, memoryKey),
    memory: memorySummary(turns),
    id,
    name,
    domain,
    description,
    revision,
    tables,
    slug: demo?.slug,
    examples:
      demo?.examples ||
      tables
        .slice(0, 5)
        .map((t) => "Show the first 10 rows from " + t.name + "."),
    ddl: ddl(tables).sql,
  });
});
router.put("/:id", async (req, res) => {
  const d = await access(req.params.id, req.user, true);
  await d.update(metadata.parse(req.body));
  res.json({ ok: true });
});
function exclusive(write, fn) {
  return async (req, res) => {
    const { id } = await access(req.params.id, req.user, write);
    const result = await locked(id, async (c) => {
      const d = await access(id, req.user, write);
      if (write && d.revision !== req.body?.revision)
        fail("Database changed. Refresh before editing.", 409);
      return fn(c, d, req);
    });
    res.json(result || { ok: true });
  };
}
router.delete(
  "/:id",
  exclusive(true, async (c, d) => {
    await d.destroy();
    await drop(c, d.physical);
  }),
);
router.put(
  "/:id/schema",
  exclusive(true, async (c, d, req) => {
    await replace(c, d, req.body.tables);
  }),
);
router.patch(
  "/:id/layout",
  exclusive(true, async (c, d, req) => {
    for (const p of z
      .array(z.object({ keyId: z.string(), position }))
      .max(500)
      .parse(req.body.positions))
      await Table.update(
        { position: p.position },
        { where: { keyId: p.keyId, schemaId: d.id } },
      );
  }),
);
async function table(d, req) {
  const t = (await loadTables(d.id)).find((t) => t.name === req.params.table);
  if (!t) fail("Table not found", 404);
  return t;
}
const path = "/:id/records/:table";
router.get(
  path,
  exclusive(false, async (c, d, req) => {
    const t = await table(d, req);
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(10000000)
      .parse(req.query.offset || 0);
    const [rows] = await c.query(
      "SELECT * FROM " + full(d.physical, t) + " LIMIT 51 OFFSET " + offset,
    );
    return { rows: rows.slice(0, 50), more: rows.length > 50 };
  }),
);
async function synthetic(c, d, t, count) {
  const base = randomInt(10000, 9999999);
  const rows = Array.from({ length: count }, () => ({}));
  for (const col of t.columns) {
    if (col.auto || (col.defaultValue != null && !col.uniqueKey && !col.pk))
      continue;
    let targets;
    if (col.ref) {
      targets = (
        await c.query(
          "SELECT DISTINCT " +
            quote(col.ref.column) +
            " AS val FROM " +
            full(d.physical, { name: col.ref.table }) +
            " WHERE " +
            quote(col.ref.column) +
            " IS NOT NULL LIMIT 100",
        )
      )[0];
      if (!targets.length) fail("Populate " + col.ref.table + " first");
    }
    rows.forEach((r, i) => {
      const v = base + i;
      r[col.name] = targets
        ? targets[i % targets.length].val
        : ["VARCHAR", "CHAR", "TEXT"].includes(col.type)
          ? (col.name + " " + v).slice(-(+col.size || 100))
          : ["DATE", "DATETIME", "TIMESTAMP"].includes(col.type)
            ? new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)
            : col.type === "JSON"
              ? JSON.stringify({ sample: v })
              : col.type === "BOOLEAN"
                ? i % 2
                : col.type === "DECIMAL"
                  ? v % 100
                  : v;
    });
  }
  return rows;
}
const record = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);
router.post(
  path,
  exclusive(true, async (c, d, req) => {
    const t = await table(d, req);
    await c.beginTransaction();
    try {
      const { action, original } = req.body;
      if (action === "update" || action === "delete") {
        const row = record.parse(original);
        const keys = t.columns.map((col) => col.name);
        if (!keys.every((k) => Object.hasOwn(row, k)))
          fail("Incomplete original row");
        const values = keys.map((k) => row[k]);
        const where =
          " WHERE " +
          keys.map((k) => quote(k) + " <=> ?").join(" AND ") +
          " LIMIT 1";
        let sql = "DELETE FROM " + full(d.physical, t);
        if (action === "update") {
          const changes = record.parse(req.body.row),
            names = Object.keys(changes);
          if (!names.length || names.some((k) => !keys.includes(k)))
            fail("Invalid columns");
          sql =
            "UPDATE " +
            full(d.physical, t) +
            " SET " +
            names.map((k) => quote(k) + " = ?").join(", ");
          values.unshift(...names.map((k) => normalizeValue(t, k, changes[k])));
        }
        const [result] = await c.execute(sql + where, values);
        if (!result.affectedRows)
          fail("Record changed. Reload and try again.", 409);
      } else {
        const rows =
          action === "synthetic"
            ? await synthetic(
                c,
                d,
                t,
                z.number().int().min(1).max(100).parse(req.body.count),
              )
            : z.array(record).min(1).max(1000).parse(req.body.rows);
        await insert(c, d.physical, t, rows);
      }
      await c.commit();
    } catch (e) {
      await c.rollback();
      storageError(e);
    }
  }),
);
export default router;
