import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  ArrowLeft,
  CodeXml,
  History,
  ListTree,
  LoaderCircle,
  MessageSquarePlus,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { api, Copy, Message, useLoad } from "./shared";
import "./chat.css";

function singleAnswer(columns, row) {
  const value = (pattern) => row[columns.findIndex((c) => pattern.test(c))];
  const name = value(/^(customer_)?name$/i);
  if (!name || name === "NULL") return;
  const orders = value(/^(total_orders|order_count|number_of_orders)$/i);
  const paid = value(
    /^(amount_paid|total_paid|total_amount_paid|total_payment[s]?)$/i,
  );
  if (orders && orders !== "NULL")
    return `${name} placed ${orders} ${orders === "1" ? "order" : "orders"}.`;
  if (paid && paid !== "NULL") return `${name} paid ${paid} in total.`;
}

function Preview({ data }) {
  const { columns, rows, count, truncated, moreColumns } = data;
  if (!count) return <p>No matching rows.</p>;
  const sentence = count === 1 && !truncated && singleAnswer(columns, rows[0]);
  return (
    <>
      {sentence && <p className="chat-sentence">{sentence}</p>}
      <div
        className="chat-preview"
        role="region"
        aria-label="Result preview"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              {columns.map((name, i) => (
                <th key={i}>{name.replaceAll("_", " ")}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((value, j) => (
                  <td key={j}>{value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(moreColumns || count > rows.length || truncated) && (
        <small>
          Showing {rows.length} of {count}
          {truncated ? "+" : ""} rows{moreColumns ? " · first 6 columns" : ""}
        </small>
      )}
    </>
  );
}

function Exchange({ turn, busy, onRun, onDelete, onOpen, archived }) {
  const { question, preview, sql, reply, status } = turn;
  return (
    <article className="exchange">
      <p className="chat-question">
        <span className="sr-only">You asked </span>
        {question}
      </p>
      <div className="chat-answer">
        <img src="/mark.svg" alt="Text2Query" width="25" height="25" />
        <div>
          {preview ? (
            <Preview data={preview} />
          ) : (
            <p
              className={
                status === "failed" || status === "invalid" ? "warning" : ""
              }
            >
              {reply ||
                "I couldn't generate a query. Try a more specific question."}
            </p>
          )}
          {sql && (
            <details className="chat-sql">
              <summary>View SQL</summary>
              <pre translate="no">{sql}</pre>
              <div className="row wrap">
                <Copy value={sql} />
                <button disabled={busy} onClick={() => onOpen(turn)}>
                  <CodeXml />
                  Open in editor
                </button>
              </div>
            </details>
          )}
          <div className="row chat-options">
            {sql && !archived && (
              <button
                className="quiet"
                disabled={busy}
                onClick={() => onRun(turn)}
              >
                <Play />
                {preview ? "Run again" : "Run in chat"}
              </button>
            )}
            <button
              className="icon quiet"
              aria-label="Delete exchange"
              title="Delete exchange"
              disabled={busy}
              onClick={() => onDelete(turn)}
            >
              <Trash2 />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function QueryChat({
  d,
  q,
  question,
  busy,
  canGenerate,
  generate,
  newConversation,
  onRun,
  onOpen,
  onRemove,
  clarification,
  build,
}) {
  const log = useRef(null),
    input = useRef(null);
  const [archive, showArchive] = useState(false),
    [rev, reload] = useState(0);
  const [error, report] = useState("");
  const [filter, search] = useState("");
  const [past, problem] = useLoad(
    archive ? "/query/history?schemaId=" + d.id : null,
    rev,
  );
  const messages = d.messages || [];
  const ids = new Set(messages.map((t) => t.id));
  const turns = archive
    ? (past || [])
        .filter((t) => !ids.has(t.id))
        .filter((t) =>
          (t.question + " " + t.sql)
            .toLowerCase()
            .includes(filter.toLowerCase()),
        )
        .reverse()
        .map((t) => ({
          ...t,
          reply: t.details?.message || t.details?.explanation,
          preview: t.details?.preview,
        }))
    : messages;
  const pending = busy === "generate";
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, pending, archive, past]);
  async function remove(turn) {
    if (!confirm("Delete this question, reply and result preview?")) return;
    report("");
    try {
      await api.delete("/query/history/" + turn.id);
      if (archive) reload((v) => v + 1);
      else await onRemove(turn);
    } catch (e) {
      report(e.message);
    }
  }
  const send = () => {
    if (canGenerate) {
      showArchive(false);
      generate();
    }
  };
  return (
    <section
      className="ask chat"
      aria-label="Database chat"
      aria-busy={pending}
    >
      <div className="row between wrap chat-head">
        <h2>{archive ? "Earlier chats" : "Conversation"}</h2>
        <div className="row">
          <button
            className="quiet"
            disabled={!!busy}
            onClick={() => {
              showArchive(!archive);
              search("");
              report("");
            }}
          >
            {archive ? <ArrowLeft /> : <History />}
            {archive ? "Back to chat" : "Earlier chats"}
          </button>
          {!!messages.length && !archive && (
            <button
              className="quiet"
              disabled={!!busy}
              onClick={newConversation}
            >
              <MessageSquarePlus />
              New conversation
            </button>
          )}
        </div>
      </div>
      <Message error={error || problem} />
      {archive && (
        <input
          type="search"
          className="chat-search"
          aria-label="Search earlier chats"
          placeholder="Search earlier questions and SQL…"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div
        className="chat-log"
        ref={log}
        role="log"
        tabIndex={0}
        aria-label="Conversation"
        aria-live="polite"
      >
        {!turns.length && !pending && (
          <div className="chat-answer">
            <img src="/mark.svg" width="25" height="25" alt="Text2Query" />
            <p>
              {archive
                ? past
                  ? filter
                    ? "No matching questions or SQL."
                    : "No earlier chats for this database."
                  : "Loading earlier chats…"
                : d.tables.length
                  ? "Ask a question about " +
                    d.name +
                    ". I’ll write the SQL for you to review."
                  : "Create a table before asking a question."}
            </p>
          </div>
        )}
        {!messages.length && !pending && !archive && !!d.examples?.length && (
          <div className="chat-starters">
            <h3>Try a question</h3>
            {d.examples.slice(0, 3).map((example) => (
              <button
                key={example}
                onClick={() => {
                  question(example);
                  input.current.focus();
                }}
                disabled={!!busy}
              >
                {example}
                <ArrowUpRight />
              </button>
            ))}
          </div>
        )}
        {turns.map((turn) => (
          <Exchange
            key={turn.id}
            turn={turn}
            archived={archive}
            onOpen={onOpen}
            onDelete={remove}
            onRun={onRun}
            busy={!!busy}
          />
        ))}
        {pending && (
          <article className="exchange">
            <p className="chat-question">{q}</p>
            <div className="row">
              <LoaderCircle className="spin" />
              Writing a query…
            </div>
          </article>
        )}
      </div>
      {!archive &&
        (d.tables.length ? (
          <div className="composer">
            <textarea
              ref={input}
              id="question"
              name="question"
              aria-label="Your question"
              aria-keyshortcuts="Enter Control+Enter Meta+Enter"
              rows={2}
              disabled={!!busy}
              value={pending ? "" : q}
              maxLength={2000}
              placeholder={
                clarification
                  ? "Reply to the clarification…"
                  : messages.length
                    ? "Ask a follow-up or a new question…"
                    : "Ask a question about your data…"
              }
              onChange={(e) => question(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            {q && !busy && (
              <button
                className="icon quiet clear"
                aria-label="Clear question"
                onClick={() => {
                  question("");
                  input.current.focus();
                }}
              >
                <X />
              </button>
            )}
            <div className="row between">
              {!!d.examples?.length && (
                <div className="sample-select">
                  <ListTree />
                  <select
                    aria-label="Example questions"
                    value=""
                    disabled={!!busy}
                    onChange={(e) => {
                      question(e.target.value);
                      input.current.focus();
                    }}
                  >
                    <option value="" disabled>
                      Example questions
                    </option>
                    {d.examples.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              )}
              <button
                className="primary hot"
                disabled={!canGenerate}
                onClick={send}
                title="Enter to send · Shift + Enter for a new line"
              >
                {pending ? <LoaderCircle className="spin" /> : <ArrowUp />}Send
              </button>
            </div>
          </div>
        ) : (
          <button onClick={build}>Add a table to get started</button>
        ))}
    </section>
  );
}
