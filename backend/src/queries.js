import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { History, Saved, Metric, env, fail } from "./db.js";
import { access, catalog, loadTables } from "./schema.js";
import { ml } from "./ml.js";
import { execute, locked } from "./storage.js";
const question = z.string().trim().min(2).max(2000);
const statement = z.string().trim().min(1).max(16000);
const limit = rateLimit({
  limit: 20,
  windowMs: 60000,
  message: { error: "Generation limit reached. Try again shortly." },
});
async function context(id, user) {
  const d = await access(id, user);
  const tables = await loadTables(d.id);
  if (!tables.length) fail("Create a table before asking a question.");
  return { schemaId: d.id, tables };
}
async function generate(input, text, user) {
  const start = Date.now();
  let r;
  try {
    r = await ml("generate-sql", { ...input, question: text });
  } catch (e) {
    r = {
      sql: "",
      model: env.OLLAMA_MODEL || "unavailable",
      status: "failed",
      message: e.message,
      duration: Date.now() - start,
      attempts: 0,
    };
  }
  const { model, status, sql, duration, attempts, ...details } = r;
  await Metric.create({ model, status, duration, attempts });
  if (user)
    await History.create({
      schemaId: input.schemaId,
      userId: user.id,
      question: text,
      model,
      status,
      sql,
      duration,
      details,
    });
  return r;
}
export const preview = Router();
preview.get("/", async (req, res) => res.json(await catalog()));
const cache = new Map();
preview.post("/", limit, async (req, res) => {
  const text = question.max(400).parse(req.body.question);
  const demo = (await catalog()).find((d) => d.id === req.body.schemaId);
  if (!demo) fail("Demo unavailable", 404);
  const input = await context(demo.id);
  const key = demo.id + ":" + demo.revision + ":" + text;
  if (demo.examples.includes(text)) {
    if (!cache.has(key))
      cache.set(
        key,
        generate(input, text).catch((e) => {
          cache.delete(key);
          throw e;
        }),
      );
    const r = await cache.get(key);
    if (r.status !== "valid") cache.delete(key);
    return res.json(r);
  }
  res.json(await generate(input, text));
});
const router = Router();
router.post("/generate", limit, async (req, res) => {
  const input = await context(req.body.schemaId, req.user);
  res.json(await generate(input, question.parse(req.body.question), req.user));
});
async function validate(req) {
  const input = await context(req.body.schemaId, req.user);
  return ml("validate-sql", { ...input, sql: statement.parse(req.body.sql) });
}
router.post("/validate", async (req, res) => res.json(await validate(req)));
router.post("/execute", async (req, res) => {
  const d = await access(req.body.schemaId, req.user);
  const result = await locked(d.id, async () => {
    const current = await access(d.id, req.user);
    const r = await validate(req);
    if (r.status !== "valid") fail(r.message);
    return { ...(await execute(current.physical, r.sql)), validation: r };
  });
  res.json(result);
});
router.post("/save", async (req, res) => {
  const { status, sql, ...details } = await validate(req);
  if (status !== "valid") fail(details.message);
  const { schemaId, question: text } = z
    .object({
      schemaId: z.number().int(),
      question: z.string().max(2000).default(""),
    })
    .parse(req.body);
  const saved = await Saved.create({
    userId: req.user.id,
    schemaId,
    sql,
    question: text,
    status,
    details,
  });
  res.status(201).json({ id: saved.id });
});
for (const [name, model] of [
  ["history", History],
  ["saved", Saved],
]) {
  router.get("/" + name, async (req, res) => {
    const ids = (await catalog(req.user)).map((d) => d.id);
    res.json(
      await model.findAll({
        where: { userId: req.user.id, schemaId: ids },
        order: [["id", "DESC"]],
      }),
    );
  });
  router.delete("/" + name + "/:id", async (req, res) => {
    if (
      !(await model.destroy({
        where: {
          userId: req.user.id,
          id: z.coerce.number().int().parse(req.params.id),
        },
      }))
    )
      fail("Entry not found", 404);
    res.json({ ok: true });
  });
}
export default router;
