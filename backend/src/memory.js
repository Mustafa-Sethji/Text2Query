import { History, Recent } from "./db.js";

const limit = 3;

// Capture the key before inference so an in-flight answer cannot undo a reset.
export async function activeKey(userId, schemaId, revision) {
  const recent = await Recent.findOne({
    where: { userId, schemaId },
    attributes: ["conversationId"],
    raw: true,
  });
  return revision + ":" + (recent?.conversationId || "initial");
}

export async function conversation(userId, schemaId, revision) {
  const memoryKey = await activeKey(userId, schemaId, revision);
  const rows = await History.findAll({
    where: { userId, schemaId, memoryKey, status: ["valid", "clarification"] },
    attributes: ["question", "sql", "status", "details"],
    order: [["id", "DESC"]],
    limit,
    raw: true,
  });
  return { memoryKey, turns: memoryTurns(rows) };
}

export function memoryTurns(newestFirst) {
  const turns = [];
  let remaining = 4000;
  for (const row of newestFirst.slice(0, limit)) {
    const { question, sql, details, status } = row;
    const turn =
      status === "clarification"
        ? { question, clarification: details.message }
        : {
            question,
            sql,
            tables: details.tables,
            ...(details.keys?.length && { keys: details.keys }),
          };
    // Prefer whole recent exchanges over fragments of SQL.
    remaining -= JSON.stringify(turn).length;
    if (remaining < 0) break;
    turns.unshift(turn);
  }
  return turns;
}

export function chatMessage({ id, question, sql, status, details, createdAt }) {
  return {
    id,
    question,
    sql,
    status,
    createdAt,
    reply: details?.message || details?.explanation,
    preview: details?.preview,
  };
}

export async function transcript(userId, schemaId, memoryKey) {
  const rows = await History.findAll({
    where: { userId, schemaId, memoryKey },
    order: [["id", "ASC"]],
    raw: true,
  });
  return rows.map(chatMessage);
}

export function resultPreview({ columns, rows, truncated }) {
  const cell = (v) => {
    const text =
      v == null
        ? "NULL"
        : typeof v === "object"
          ? JSON.stringify(v)
          : String(v);
    return text.length > 120 ? text.slice(0, 119) + "…" : text;
  };
  return {
    columns: columns.slice(0, 6),
    rows: rows.slice(0, 3).map((row) => row.slice(0, 6).map(cell)),
    count: rows.length,
    truncated,
    moreColumns: columns.length > 6,
  };
}

export function memorySummary(turns) {
  return turns.map(({ question, clarification }) => ({
    question,
    clarification,
  }));
}
