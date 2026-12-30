import { Router } from "express";
import { z } from "zod";
import { Op } from "sequelize";
import { readFile } from "node:fs/promises";
import { Demo, Schema, User, Metric, expose, fail } from "./db.js";
import { createLogin } from "./auth.js";
import { ml } from "./ml.js";
import { locked, replace } from "./storage.js";
import { demos } from "../../datasets/demos.js";
const router = Router();
const id = (req) => z.coerce.number().int().positive().parse(req.params.id);
router.get("/users", async (req, res) =>
  res.json((await User.findAll({ order: [["id", "DESC"]] })).map(expose)),
);
router.post("/users", async (req, res) => {
  const user = await createLogin(User, req.body);
  res.status(201).json(expose(user));
});
router.patch("/users/:id/status", async (req, res) => {
  const u = await User.findByPk(id(req));
  if (!u) fail("User not found", 404);
  await u.update({
    active: z.boolean().parse(req.body.active),
    version: u.version + 1,
  });
  res.json(expose(u));
});
router.get("/statistics", async (req, res) => {
  const [users, custom, total, valid, clarifications, datasets] =
    await Promise.all([
      User.count(),
      Schema.count({ where: { ownerId: { [Op.ne]: null } } }),
      Metric.count(),
      Metric.count({ where: { status: "valid" } }),
      Metric.count({ where: { status: "clarification" } }),
      Demo.findAll({ order: [["id", "ASC"]] }),
    ]);
  res.json({ users, custom, total, valid, clarifications, datasets });
});
router.patch("/demos/:id", async (req, res) => {
  const demo = await Demo.findByPk(id(req));
  if (!demo) fail("Unknown dataset", 404);
  if (req.body.refresh === true) {
    await locked(demo.schemaId, async (c) =>
      replace(
        c,
        await Schema.findByPk(demo.schemaId),
        demos.find((d) => d.slug === demo.slug).tables,
        true,
      ),
    );
  } else await demo.update({ enabled: z.boolean().parse(req.body.enabled) });
  res.json({ ok: true });
});
router.get("/model-metrics", async (req, res) => {
  const health = await ml("health").catch(() => ({ ready: false }));
  let evaluation = null;
  try {
    evaluation = JSON.parse(
      await readFile(
        new URL("../../evaluation/results.json", import.meta.url),
        "utf8",
      ),
    );
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  res.json({
    health,
    evaluation,
    latency: await Metric.aggregate("duration", "avg"),
  });
});
export default router;
