import { pool, db, env } from "../backend/src/db.js";
import { readdirSync, readFileSync } from "node:fs";
const folder = new URL("./migrations/", import.meta.url);
const conn = await pool.getConnection();
try {
  await conn.query("CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4", [
    env.DB_NAME,
  ]);
  await conn.query("USE ??", [env.DB_NAME]);
  await conn.query(
    "CREATE TABLE IF NOT EXISTS migrations (name VARCHAR(128) PRIMARY KEY, applied TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
  );
  for (const file of readdirSync(folder)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    if (
      (
        await conn.execute("SELECT name FROM migrations WHERE name=?", [file])
      )[0].length
    )
      continue;
    for (const sql of readFileSync(new URL(file, folder), "utf8")
      .split(";")
      .filter((s) => s.trim()))
      await conn.query(sql);
    await conn.execute("INSERT INTO migrations(name) VALUES(?)", [file]);
    console.log("Applied", file);
  }
} finally {
  conn.release();
  await pool.end();
  await db.close();
}
