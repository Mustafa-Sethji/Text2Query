import { randomBytes, createHmac } from "node:crypto";
import mysql from "mysql2/promise";
import { pool, connection, env, fail } from "./db.js";
import { quote, ddl, checkSchema, loadTables, persist } from "./schema.js";
const password = (db) =>
  createHmac("sha256", env.READER_SECRET).update(db).digest("hex");
export const full = (db, t) => quote(db) + "." + quote(t.name);
export async function locked(id, fn) {
  const c = await pool.getConnection(),
    label = env.DB_NAME + ":" + id;
  try {
    if (
      !(await c.execute("SELECT GET_LOCK(?, 8) AS acquired", [label]))[0][0]
        .acquired
    )
      fail("Database busy, please retry", 409);
    return await fn(c);
  } finally {
    await c.execute("DO RELEASE_LOCK(?)", [label]);
    c.release();
  }
}
export function storageError(e) {
  if (e.status || e.name === "ZodError" || e.name?.startsWith("Sequelize"))
    throw e;
  if (e.code?.startsWith("ER_"))
    fail(
      "MySQL rejected this change (" +
        e.code.slice(3).replaceAll("_", " ").toLowerCase() +
        "). Check constraints and values.",
    );
  throw e;
}
export async function drop(c, physical) {
  if (!physical) return;
  if (!/^tq[a-f0-9]{22}$/.test(physical)) throw Error("Invalid storage ID");
  await c.query("DROP USER IF EXISTS ?@'%' ", [physical]);
  await c.query("DROP DATABASE IF EXISTS ??", [physical]);
}
export function normalizeValue(t, key, value) {
  const column = t.columns.find((c) => c.name === key);
  if (value == null || !column) return value;
  if (column.type === "BOOLEAN") {
    if (["1", "true"].includes(String(value).toLowerCase())) return 1;
    if (["0", "false"].includes(String(value).toLowerCase())) return 0;
    fail("Expected true, false, 1 or 0 in " + key);
  }
  if (column.type === "JSON") {
    try {
      JSON.parse(value);
    } catch {
      fail("Invalid JSON in " + key);
    }
  }
  return value;
}
export async function insert(c, physical, t, rows) {
  for (const row of rows) {
    const keys = Object.keys(row);
    if (keys.some((k) => !t.columns.some((col) => col.name === k)))
      fail("Unknown column in " + t.name);
    const values = keys.map((k) => normalizeValue(t, k, row[k]));
    if (
      values.some(
        (v) =>
          v !== null && !["string", "number", "boolean"].includes(typeof v),
      )
    )
      fail("Use scalar fields or serialized JSON");
    await c.execute(
      "INSERT INTO " +
        full(physical, t) +
        " (" +
        keys.map(quote).join(",") +
        ") VALUES (" +
        keys.map(() => "?").join(",") +
        ")",
      values,
    );
  }
}
export async function replace(c, schema, input, seed = false) {
  const tables = checkSchema(input);
  const physical = "tq" + randomBytes(11).toString("hex"),
    old = schema.physical;
  const previous = await loadTables(schema.id);
  const { creates, refs } = ddl(tables, physical);
  try {
    await c.query("CREATE DATABASE ?? CHARACTER SET utf8mb4", [physical]);
    for (const sql of creates) await c.query(sql);
    for (const t of tables) {
      const src = previous.find((x) => x.keyId === t.keyId);
      if (seed)
        await insert(c, physical, t, input.find((x) => x.name === t.name).rows);
      else if (src) {
        const pairs = t.columns
          .map((col) => [col, src.columns.find((y) => y.keyId === col.keyId)])
          .filter((pair) => pair[1]);
        if (pairs.length)
          await c.query(
            "INSERT INTO " +
              full(physical, t) +
              " (" +
              pairs.map(([col]) => quote(col.name)) +
              ") SELECT " +
              pairs.map(([, col]) => quote(col.name)) +
              " FROM " +
              full(old, src),
          );
        else if (
          (await c.query("SELECT 1 FROM " + full(old, src) + " LIMIT 1"))[0]
            .length
        )
          fail("Keep at least one existing column to preserve records");
      }
    }
    for (const sql of refs) await c.query(sql);
    await c.query(
      "CREATE USER ?@'%' IDENTIFIED BY ? WITH MAX_USER_CONNECTIONS 4",
      [physical, password(physical)],
    );
    await c.query("GRANT SELECT ON ??.* TO ?@'%' ", [physical, physical]);
    await persist(schema, tables, physical);
  } catch (e) {
    await drop(c, physical);
    storageError(e);
  }
  if (old)
    await drop(c, old).catch((e) =>
      console.error("Retired database cleanup required", old, e.code),
    );
}
async function resultKeys(c, { tables, projections }, row) {
  const keys = [];
  for (const table of tables) {
    const pk = table.columns.filter((col) => col.pk);
    if (pk.length !== 1 || !/INT$/.test(pk[0].type)) continue;
    const tableColumns = projections.filter((p) => p.table === table.name);
    const ids = tableColumns.filter((p) => p.column === pk[0].name);
    if (ids.length > 1) continue;
    let value;
    if (ids.length) value = row[ids[0].index];
    else {
      const names = tableColumns.filter(
        (p) => p.column.toLowerCase() === "name",
      );
      if (names.length !== 1) continue;
      const name = row[names[0].index];
      if (typeof name !== "string" || name.length > 255) continue;
      // Resolve a displayed name only when unique in this same read-only snapshot.
      const [matches] = await c.execute(
        "SELECT " +
          quote(pk[0].name) +
          " FROM " +
          quote(table.name) +
          " WHERE " +
          quote(names[0].column) +
          " = ? LIMIT 2",
        [name],
      );
      if (matches.length === 1) value = matches[0][0];
    }
    if (/^\d{1,20}$/.test(String(value)))
      keys.push({
        table: table.name,
        column: pk[0].name,
        value: String(value),
      });
  }
  return keys;
}

export async function execute(physical, sql, context = null) {
  const ms = Math.max(100, Math.min(10000, +env.QUERY_TIMEOUT_MS || 3000));
  const max = Math.max(1, Math.min(2000, Math.floor(+env.MAX_ROWS || 500)));
  const c = await mysql.createConnection({
    ...connection,
    user: physical,
    password: password(physical),
    database: physical,
    multipleStatements: false,
    dateStrings: true,
    rowsAsArray: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
  });
  try {
    await c.query("SET SESSION max_execution_time=" + ms);
    await c.query("START TRANSACTION READ ONLY");
    const start = performance.now();
    const [rows, fields] = await c.query({
      sql: "SELECT * FROM (" + sql + ") AS tq_result LIMIT " + (max + 1),
      timeout: ms + 1000,
    });
    const keys =
      context && rows.length === 1 ? await resultKeys(c, context, rows[0]) : [];
    return {
      keys,
      columns: fields.map((f) => f.name),
      rows: rows.slice(0, max),
      truncated: rows.length > max,
      duration: Math.round(performance.now() - start),
    };
  } catch (e) {
    fail(
      e.errno === 3024
        ? "Query time limit exceeded"
        : "MySQL could not run this query. Check grouping, types, and unique output aliases.",
    );
  } finally {
    c.destroy();
  }
}
