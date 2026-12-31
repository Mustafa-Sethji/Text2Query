import test from "node:test";
import assert from "node:assert/strict";
import {
  conversation,
  memorySummary,
  memoryTurns,
  resultPreview,
  chatMessage,
} from "../src/memory.js";
import { History, Recent } from "../src/db.js";

const answer = (question) => ({
  question,
  sql: "SELECT name FROM Books",
  status: "valid",
  details: { tables: ["Books"], explanation: "Omitted", filters: [] },
});

test("only whole recent turns fit in the prompt and the UI gets no SQL", () => {
  const rows = [
    answer("4"),
    {
      question: "3",
      status: "clarification",
      details: { message: "Which book?" },
    },
    answer("2"),
    answer("1"),
  ];
  const turns = memoryTurns(rows);
  assert.deepEqual(memorySummary(turns), [
    { question: "2", clarification: undefined },
    { question: "3", clarification: "Which book?" },
    { question: "4", clarification: undefined },
  ]);
  assert.deepEqual(turns[2], {
    question: "4",
    sql: rows[0].sql,
    tables: ["Books"],
  });
  rows[1] = { ...answer("huge"), sql: "x".repeat(4000) };
  assert.deepEqual(memoryTurns(rows), [turns[2]]);
  assert.deepEqual(memoryTurns(rows.slice(1)), []);
});

test("history lookup isolates user, schema, revision and conversation and skips failures", async (t) => {
  let conversationId = null;
  t.mock.method(Recent, "findOne", async ({ where }) => {
    assert.deepEqual(where, { userId: 7, schemaId: 4 });
    return { conversationId };
  });
  const lookups = [];
  t.mock.method(History, "findAll", async (options) => {
    lookups.push(options);
    return [];
  });
  const first = await conversation(7, 4, 1);
  assert.deepEqual(lookups[0].where, {
    userId: 7,
    schemaId: 4,
    memoryKey: first.memoryKey,
    status: ["valid", "clarification"],
  });
  assert.equal(lookups[0].limit, 3);
  assert.deepEqual(lookups[0].order, [["id", "DESC"]]);
  assert.notEqual((await conversation(7, 4, 2)).memoryKey, first.memoryKey);
  conversationId = "reset";
  assert.notEqual((await conversation(7, 4, 1)).memoryKey, first.memoryKey);
});

test("only verified keys go to the model, while chat previews are bounded", () => {
  const row = answer("Which book?");
  const keys = [{ table: "Books", column: "id", value: "42" }];
  const preview = resultPreview({
    columns: Array(8).fill("name"),
    rows: Array(10).fill(Array(8).fill("x".repeat(200))),
    truncated: false,
  });
  assert.equal(preview.count, 10);
  assert.equal(preview.columns.length, 6);
  assert.equal(preview.rows.length, 3);
  assert.equal(preview.rows[0][0].length, 120);
  Object.assign(row.details, { keys, preview });
  const [turn] = memoryTurns([row]);
  assert.deepEqual(turn.keys, keys);
  assert(!("preview" in turn));
  assert.deepEqual(chatMessage(row).preview, preview);
});
