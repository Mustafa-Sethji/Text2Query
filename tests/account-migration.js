import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { pool, db } from "../backend/src/db.js";
import bcrypt from "bcrypt";

const schema = "tq_migration_test_" + randomBytes(8).toString("hex");
const c = await pool.getConnection();
async function apply(file) {
  const sql = readFileSync(
    new URL("../database/migrations/" + file, import.meta.url),
    "utf8",
  );
  for (const statement of sql.split(";").filter((s) => s.trim()))
    await c.query(statement);
}
try {
  await c.query("CREATE DATABASE ?? CHARACTER SET utf8mb4", [schema]);
  try {
    await c.query("USE ??", [schema]);
    await apply("001_init.sql");
    await apply("002_saved.sql");
    const hash = await bcrypt.hash(randomBytes(20).toString("hex"), 4);
    for (const [id, role] of [
      [1, "admin"],
      [2, "user"],
    ]) {
      await c.execute(
        "INSERT INTO users (id,name,email,passwordHash,role,version,createdAt,updatedAt) VALUES (?, 'Taylor', ?, ?, ?, 4, NOW(), NOW())",
        [id, role + "@example.test", hash, role],
      );
      await c.execute(
        "INSERT INTO database_schemas(id, ownerId,name,createdAt,updatedAt) VALUES (?, ?, 'Books', NOW(), NOW())",
        [id, id],
      );
      await c.execute(
        "INSERT INTO recent_databases(userId,schemaId,createdAt,updatedAt) VALUES(?,?,NOW(),NOW())",
        [id, id],
      );
      for (const table of ["saved_queries", "query_history"]) {
        await c.query(
          "INSERT INTO ?? (userId,schemaId,question,`sql`,createdAt,updatedAt) VALUES(?,?,'List books','SELECT * FROM Books',NOW(),NOW())",
          [table, id, id],
        );
      }
    }
    await apply("003_separate_logins.sql");
    await apply("004_conversation_memory.sql");
    for (const [id, table] of [
      [1, "admins"],
      [2, "users"],
    ]) {
      const [rows] = await c.query(
        "SELECT a.id,a.version,a.passwordHash=? AS preserved,r.conversationId,h.memoryKey FROM ?? a JOIN database_schemas d ON a.id=d.ownerId JOIN recent_databases r ON r.userId=a.id JOIN saved_queries s ON s.userId=a.id JOIN query_history h ON h.userId=a.id",
        [hash, table],
      );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].id, id);
      assert.equal(rows[0].version, 4);
      assert.equal(Number(rows[0].preserved), 1);
      assert.equal(rows[0].conversationId, null);
      assert.equal(rows[0].memoryKey, null);
    }
    const [refs] = await c.query(
      "SELECT TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME='accounts'",
      [schema],
    );
    assert.equal(refs.length, 6);
    console.log(
      "Migration preserved both identities, credentials and workspace references.",
    );
  } finally {
    await c.query("DROP DATABASE ??", [schema]);
  }
} finally {
  c.release();
  await pool.end();
  await db.close();
}
