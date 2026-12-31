import { Sequelize, DataTypes as T } from "sequelize";
import mysql from "mysql2/promise";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
dotenv.config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
});
export const env = process.env;
for (const key of [
  "JWT_SECRET",
  "READER_SECRET",
  "SERVICE_TOKEN",
  "DB_PASSWORD",
  "DB_NAME",
  "DB_USER",
])
  if (
    !env[key] ||
    ((key.endsWith("SECRET") || key === "SERVICE_TOKEN") &&
      env[key].length < 32)
  )
    throw Error("Missing or weak " + key);
if (!/^[a-z][a-z0-9_]{0,48}$/.test(env.DB_NAME)) throw Error("Invalid DB_NAME");
export const connection = {
  host: env.DB_HOST,
  port: Number(env.DB_PORT || 3306),
  socketPath: env.DB_SOCKET || undefined,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
};
export const pool = mysql.createPool({
  ...connection,
  dateStrings: true,
  supportBigNumbers: true,
  bigNumberStrings: true,
  connectionLimit: 6,
  timezone: "Z",
});
export const db = new Sequelize(
  env.DB_NAME,
  connection.user,
  connection.password,
  {
    ...connection,
    dialect: "mysql",
    dialectOptions: { socketPath: connection.socketPath },
    logging: false,
    define: { freezeTableName: true, timestamps: true },
  },
);
const S = T.STRING,
  I = T.INTEGER,
  B = T.BOOLEAN,
  X = T.TEXT,
  J = T.JSON;
const model = (name, fields, options) => db.define(name, fields, options);
// One ID space keeps workspace ownership unambiguous across both login tables.
export const Account = model("accounts", {});
const loginModel = (table, role) =>
  model(
    table,
    {
      id: { type: I, primaryKey: true },
      name: S,
      email: { type: S, unique: true },
      passwordHash: S,
      role: { type: T.VIRTUAL, get: () => role },
      active: { type: B, defaultValue: true },
      version: { type: I, defaultValue: 0 },
    },
    { defaultScope: { attributes: { exclude: ["passwordHash"] } } },
  );
export const User = loginModel("users", "user");
export const Admin = loginModel("admins", "admin");
export const Schema = model("database_schemas", {
  ownerId: I,
  name: S,
  description: X,
  domain: S,
  physical: S,
  revision: { type: I, defaultValue: 0 },
});
export const Table = model("schema_tables", {
  schemaId: I,
  keyId: S,
  name: S,
  description: X,
  position: J,
});
export const Column = model("schema_columns", {
  tableId: I,
  keyId: S,
  name: S,
  type: S,
  size: S,
  description: X,
  pk: B,
  uniqueKey: B,
  required: B,
  auto: B,
  defaultValue: X,
});
export const Relation = model("schema_relationships", {
  schemaId: I,
  sourceId: I,
  targetId: I,
});
export const Demo = model("demo_datasets", {
  schemaId: I,
  slug: S,
  examples: J,
  enabled: { type: B, defaultValue: true },
});
export const Recent = model(
  "recent_databases",
  { userId: I, schemaId: I, conversationId: T.CHAR(36) },
  { indexes: [{ unique: true, fields: ["userId", "schemaId"] }] },
);
const queryFields = {
  userId: I,
  schemaId: I,
  question: X,
  sql: X,
  status: S,
  model: S,
  duration: I,
  details: J,
};
export const History = model("query_history", {
  ...queryFields,
  memoryKey: S(50),
});
export const Saved = model("saved_queries", queryFields);
export const Metric = model("model_metrics", {
  model: S,
  duration: I,
  status: S,
  attempts: I,
});
export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
export const expose = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  active: u.active,
  createdAt: u.createdAt,
});
