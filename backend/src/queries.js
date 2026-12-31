import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { History, Saved, Metric, Recent, env, fail } from "./db.js";
import {
  activeKey,
  chatMessage,
  conversation,
  memorySummary,
  resultPreview,
} from "./memory.js";
import { access, catalog, loadTables } from "./schema.js";
import { ml } from "./ml.js";
import { execute, locked } from "./storage.js";
const question = z.string().trim().min(1).max(2000);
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
  return { schemaId: d.id, tables, revision: d.revision };
}
async function generate({ schemaId, tables, revision }, text, user) {
  const { memoryKey, turns } = user
    ? await conversation(user.id, schemaId, revision)
    : { turns: [] };
  const start = Date.now();
  let r;
  try {
    r = await ml("generate-sql", {
      schemaId,
      tables,
      question: text,
      history: turns,
    });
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
  if (user) {
    const row = await History.create({
      schemaId,
      memoryKey,
      userId: user.id,
      question: text,
      model,
      status,
      sql,
      duration,
      details,
    });
    r.turn = chatMessage(row);
    const current = await conversation(user.id, schemaId, revision);
    r.memory = memorySummary(current.turns);
  }
  return r;
}
export const preview = Router();
preview.get("/", async (req, res) => res.json(await catalog()));
const cache = new Map();
preview.post("/", limit, async (req, res) => {
  const text = question.min(2).max(400).parse(req.body.question);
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
router.post("/new-conversation", async (req, res) => {
  const { id } = await access(req.body.schemaId, req.user);
  await Recent.upsert({
    userId: req.user.id,
    schemaId: id,
    conversationId: randomUUID(),
  });
  res.json({ memory: [], messages: [] });
});
router.post("/generate", limit, async (req, res) => {
  const input = await context(req.body.schemaId, req.user);
  const text = question.parse(req.body.question);
  res.json(await generate(input, text, req.user));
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
    const tables = await loadTables(current.id);
    const r = await ml("validate-sql", {
      schemaId: current.id,
      tables,
      sql: statement.parse(req.body.sql),
    });
    if (r.status !== "valid") fail(r.message);
    const userId = req.user.id,
      schemaId = current.id;
    const memoryKey = await activeKey(userId, schemaId, current.revision);
    const turn = await History.findOne({
      where: {
        userId,
        schemaId,
        memoryKey,
        status: "valid",
        ...(req.body.turnId != null && {
          id: z.number().int().positive().parse(req.body.turnId),
        }),
      },
      order: [["id", "DESC"]],
    });
    const matches = turn && turn.sql === r.sql;
    const { keys, ...data } = await execute(
      current.physical,
      r.sql,
      matches ? { tables, projections: r.projections } : null,
    );
    if (matches) {
      await turn.update({
        details: { ...turn.details, preview: resultPreview(data), keys },
      });
    }
    return {
      ...data,
      validation: r,
      turn: matches ? chatMessage(turn) : undefined,
    };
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
        attributes: { exclude: ["memoryKey"] },
        where: {
          userId: req.user.id,
          schemaId: req.query.schemaId
            ? ids.filter((id) => id === Number(req.query.schemaId))
            : ids,
        },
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
