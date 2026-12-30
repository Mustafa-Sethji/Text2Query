import { db, pool, Demo, Schema } from "../backend/src/db.js";
import { loadTables } from "../backend/src/schema.js";
import { execute } from "../backend/src/storage.js";
import { ml } from "../backend/src/ml.js";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const cases = JSON.parse(readFileSync(root + "evaluation/benchmark.json"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function normalize(data, ordered) {
  const rows = data.rows.map((r) =>
    JSON.stringify(r.map((v) => (v == null ? null : String(v)))),
  );
  return ordered ? rows : rows.sort();
}
const scores = [];
try {
  if (!(await ml("health")).ready) throw Error("Ollama model is unavailable");
  for (const test of cases) {
    const demo = await Demo.findOne({
      where: { slug: test.slug, enabled: true },
    });
    if (!demo) throw Error("Enable demo " + test.slug);
    const d = await Schema.findByPk(demo.schemaId);
    const input = { schemaId: d.id, tables: await loadTables(d.id) };
    const ref = await ml("validate-sql", { ...input, sql: test.sql });
    if (ref.status !== "valid") throw Error(ref.message);
    const expected = await execute(d.physical, ref.sql);
    if (expected.truncated) throw Error("Reference too large");
    for (const mode of ["none", "full", "retrieval", "corrected"]) {
      const r = await ml("generate-sql", {
        ...input,
        question: test.question,
        mode,
      });
      const syntax =
        spawnSync(
          root + ".venv/bin/python",
          [
            "-c",
            'import sys,sqlglot; from sqlglot import exp; t=sqlglot.parse(sys.stdin.read(),read="mysql"); assert len(t)==1 and isinstance(t[0],exp.Select)',
          ],
          { input: r.candidate || "" },
        ).status === 0;
      let equivalent = false;
      if (r.status === "valid") {
        try {
          const actual = await execute(d.physical, r.sql);
          equivalent =
            !actual.truncated &&
            same(
              normalize(expected, test.ordered),
              normalize(actual, test.ordered),
            );
        } catch {}
      }
      const result = {
        slug: test.slug,
        mode,
        model: r.model,
        syntax,
        valid: r.status === "valid",
        tables: same(ref.tables, r.tables),
        columns: same(ref.columns, r.columns),
        equivalent,
        duration: r.duration,
        attempts: r.attempts,
        message: r.message,
      };
      console.log(result);
      scores.push(result);
    }
  }
  const file = root + "evaluation/results.json";
  writeFileSync(
    file + ".tmp",
    JSON.stringify({ measuredAt: new Date(), scores }, null, 2),
  );
  renameSync(file + ".tmp", file);
} finally {
  await pool.end();
  await db.close();
}
