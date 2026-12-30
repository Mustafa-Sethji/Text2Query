import { z } from "zod";
import { randomUUID } from "node:crypto";
import {
  fail,
  env,
  db,
  Table,
  Column,
  Relation,
  Schema,
  Demo,
  Recent,
} from "./db.js";
import { Op } from "sequelize";
export const identifier = z
  .string()
  .regex(
    /^[A-Za-z][A-Za-z0-9_]{0,63}$/,
    "Use letters, digits and underscores, starting with a letter",
  );
const key = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/)
  .default(() => randomUUID());
const description = z.string().trim().max(500).default("");
export const metadata = z.object({
  name: z.string().trim().min(1).max(90),
  description,
  domain: z.string().max(80).default(""),
});
const column = z.object({
  keyId: key,
  name: identifier,
  description,
  type: z.enum(
    "INT BIGINT FLOAT DOUBLE DECIMAL VARCHAR CHAR TEXT BOOLEAN DATE DATETIME TIMESTAMP JSON".split(
      " ",
    ),
  ),
  size: z.string().max(16).default(""),
  pk: z.boolean().default(false),
  required: z.boolean().default(false),
  uniqueKey: z.boolean().default(false),
  auto: z.boolean().default(false),
  defaultValue: z.string().max(500).nullish(),
  ref: z.object({ table: identifier, column: identifier }).nullish(),
});
export const position = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});
const table = z.object({
  keyId: key,
  name: identifier,
  description,
  position: position.default({ x: 0, y: 0 }),
  columns: z.array(column).min(1).max(100),
});
export function checkSchema(input) {
  const tables = z
    .array(table)
    .max(+env.MAX_TABLES || 60)
    .parse(input);
  function distinct(list) {
    if (
      new Set(list.map((t) => t.name.toLowerCase())).size !== list.length ||
      new Set(list.map((t) => t.keyId)).size !== list.length
    )
      fail("Duplicate table or column");
  }
  distinct(tables);
  for (const t of tables) {
    distinct(t.columns);
    const primary = t.columns.filter((c) => c.pk);
    if (t.columns.filter((c) => c.auto).length > 1)
      fail("Only one auto-increment per table");
    for (const c of t.columns) {
      if (c.pk) c.required = true;
      if (
        c.auto &&
        (!["INT", "BIGINT"].includes(c.type) ||
          !(c.uniqueKey || primary[0] === c) ||
          c.defaultValue != null ||
          c.ref)
      )
        fail(
          "Auto-increment needs an indexed integer without a default or foreign key",
        );
      if (
        ["TEXT", "JSON"].includes(c.type) &&
        (c.pk || c.uniqueKey || c.defaultValue != null)
      )
        fail("Text and JSON fields cannot have these constraints");
      if (c.defaultValue != null && /[\\\x00-\x1f]/.test(c.defaultValue))
        fail("Invalid default");
      if (c.type === "DECIMAL") {
        if (!c.size) c.size = "10,2";
        const [p, s] = c.size.split(",").map(Number);
        if (!/^[1-9]\d?,\d{1,2}$/.test(c.size) || p > 65 || s > 30 || s > p)
          fail("Use decimal precision,scale (e.g. 10,2)");
      } else if (["VARCHAR", "CHAR"].includes(c.type)) {
        if (
          !/^[1-9]\d{0,4}$/.test(c.size) ||
          +c.size > (c.type === "CHAR" ? 255 : 16383)
        )
          fail("Specify a valid character length");
      } else if (c.size) fail("Unexpected size for " + c.type);
    }
  }
  for (const t of tables)
    for (const c of t.columns)
      if (c.ref) {
        const target = tables.find((x) => x.name === c.ref.table),
          k = target?.columns.find((x) => x.name === c.ref.column);
        if (
          !k ||
          k === c ||
          !(
            k.uniqueKey ||
            (k.pk && target.columns.filter((x) => x.pk).length === 1)
          ) ||
          k.type !== c.type ||
          k.size !== c.size
        )
          fail(
            "Reference a compatible primary or unique column for " +
              t.name +
              "." +
              c.name,
          );
      }
  return tables;
}
export const quote = (s) => "`" + identifier.parse(s) + "`";
export function ddl(tables, database) {
  const name = (t) => (database ? quote(database) + "." : "") + quote(t);
  const creates = [],
    refs = [];
  for (const t of tables) {
    const pk = t.columns.filter((c) => c.pk).map((c) => quote(c.name));
    const parts = t.columns.map((c) =>
      [
        quote(c.name),
        c.type + (c.size ? "(" + c.size + ")" : ""),
        c.required ? "NOT NULL" : "",
        c.auto ? "AUTO_INCREMENT" : "",
        c.defaultValue == null
          ? ""
          : "DEFAULT '" + c.defaultValue.replaceAll("'", "''") + "'",
        c.uniqueKey ? "UNIQUE" : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    if (pk.length) parts.push("PRIMARY KEY (" + pk.join(", ") + ")");
    for (const c of t.columns)
      if (c.ref) {
        if (!c.uniqueKey && pk[0] !== quote(c.name))
          parts.push("INDEX (" + quote(c.name) + ")");
        refs.push(
          "ALTER TABLE " +
            name(t.name) +
            " ADD FOREIGN KEY (" +
            quote(c.name) +
            ") REFERENCES " +
            name(c.ref.table) +
            " (" +
            quote(c.ref.column) +
            ")",
        );
      }
    creates.push(
      "CREATE TABLE " +
        name(t.name) +
        " (\n  " +
        parts.join(",\n  ") +
        "\n) ENGINE=InnoDB",
    );
  }
  return {
    creates,
    refs,
    sql: [...creates, ...refs].map((q) => q + ";").join("\n\n"),
  };
}
export async function access(id, user, write = false) {
  const schema = await Schema.findByPk(
    z.coerce.number().int().positive().parse(id),
  );
  if (
    !schema ||
    !(
      (schema.ownerId != null && schema.ownerId === user?.id) ||
      (!write &&
        schema.ownerId == null &&
        (await Demo.findOne({ where: { schemaId: schema.id, enabled: true } })))
    )
  )
    fail("Database not found", 404);
  return schema;
}
export async function catalog(user) {
  const demos = await Demo.findAll({ where: { enabled: true }, raw: true });
  const ids = demos.map((d) => d.schemaId);
  const list = await Schema.findAll({
    where: { [Op.or]: [{ id: ids }, ...(user ? [{ ownerId: user.id }] : [])] },
    attributes: { exclude: ["physical", "ownerId"] },
    order: [["id", "ASC"]],
    raw: true,
  });
  const counts = await Table.findAll({
    attributes: ["schemaId", [db.fn("COUNT", db.col("id")), "count"]],
    raw: true,
    group: ["schemaId"],
    where: { schemaId: list.map((d) => d.id) },
  });
  const recent = user
    ? await Recent.findAll({ where: { userId: user.id }, raw: true })
    : [];
  return list.map((d) => {
    const demo = demos.find((x) => x.schemaId === d.id);
    return {
      ...d,
      count: Number(counts.find((x) => x.schemaId === d.id)?.count || 0),
      slug: demo?.slug,
      examples: demo?.examples,
      recent: recent.find((x) => x.schemaId === d.id)?.updatedAt,
    };
  });
}
export async function loadTables(schemaId) {
  const tables = await Table.findAll({
    where: { schemaId },
    raw: true,
    order: [["id", "ASC"]],
  });
  const columns = await Column.findAll({
    where: { tableId: tables.map((t) => t.id) },
    raw: true,
    order: [["id", "ASC"]],
  });
  const refs = await Relation.findAll({ where: { schemaId }, raw: true });
  return tables.map(({ name, keyId, description, position, id }) => ({
    name,
    keyId,
    description,
    position,
    columns: columns
      .filter((c) => c.tableId === id)
      .map(({ id, tableId, createdAt, updatedAt, ...c }) => {
        const k = columns.find(
          (x) => x.id === refs.find((r) => r.sourceId === id)?.targetId,
        );
        return {
          ...c,
          auto: !!c.auto,
          required: !!c.required,
          uniqueKey: !!c.uniqueKey,
          pk: !!c.pk,
          ref: k
            ? {
                table: tables.find((t) => t.id === k.tableId).name,
                column: k.name,
              }
            : undefined,
        };
      }),
  }));
}
export async function persist(schema, tables, physical) {
  await db.transaction(async (transaction) => {
    const opts = { transaction };
    const [changed] = await Schema.update(
      { physical, revision: schema.revision + 1 },
      { where: { id: schema.id, revision: schema.revision }, ...opts },
    );
    if (!changed) fail("Reload this database before saving", 409);
    const schemaId = schema.id;
    await Table.destroy({ where: { schemaId }, ...opts });
    const ids = new Map(),
      refs = [];
    for (const t of tables) {
      const row = await Table.create({ ...t, schemaId }, opts);
      await Column.bulkCreate(
        t.columns.map((c) => ({ ...c, tableId: row.id })),
        opts,
      );
      for (const c of await Column.findAll({
        where: { tableId: row.id },
        ...opts,
      }))
        ids.set(t.name + "." + c.name, c.id);
      for (const c of t.columns)
        if (c.ref)
          refs.push([t.name + "." + c.name, c.ref.table + "." + c.ref.column]);
    }
    if (refs.length)
      await Relation.bulkCreate(
        refs.map(([a, b]) => ({
          schemaId,
          sourceId: ids.get(a),
          targetId: ids.get(b),
        })),
        opts,
      );
  });
}
