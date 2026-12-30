import test from "node:test";
import assert from "node:assert/strict";
import { checkSchema, ddl } from "../src/schema.js";
import { demos } from "../../datasets/demos.js";
test("all demo keys reference populated records", () => {
  assert.equal(demos.length, 6);
  for (const { tables } of demos) {
    const sql = ddl(checkSchema(tables)).sql;
    assert.match(sql, /FOREIGN KEY/);
    for (const t of tables)
      for (const c of t.columns.filter((c) => c.ref)) {
        const target = tables.find((x) => x.name === c.ref.table);
        assert(
          t.rows.every((r) =>
            target.rows.some((y) => y[c.ref.column] === r[c.name]),
          ),
        );
      }
  }
});
const table = {
  name: "Things",
  columns: [{ name: "id", type: "INT", pk: true }],
};
test("rejects unsafe and inconsistent schemas", () => {
  for (const tables of [
    [table, table],
    [{ ...table, name: "invalid name" }],
    [{ ...table, columns: [...table.columns, ...table.columns] }],
    ...[
      { type: "CHAR", size: "-1" },
      { type: "VARCHAR", size: "5", auto: true },
      { type: "INT", ref: { table: "Missing", column: "id" } },
      { type: "BIGINT", ref: { table: "Things", column: "id" } },
      { type: "INT", auto: true, uniqueKey: true, defaultValue: "5" },
    ].map((c) => [
      { ...table, columns: [...table.columns, { name: "other", ...c }] },
    ]),
  ])
    assert.throws(() => checkSchema(tables));
});
test("composite junction keys and unique constraints export to MySQL", () => {
  const join = {
    name: "Mapping",
    columns: ["a", "b"].map((name) => ({
      name,
      pk: true,
      type: "INT",
      ref: { table: "Things", column: "id" },
    })),
  };
  assert.match(ddl(checkSchema([table, join])).sql, /PRIMARY KEY \(`a`, `b`\)/);
});
