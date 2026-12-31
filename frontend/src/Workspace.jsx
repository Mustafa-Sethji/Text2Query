import { useEffect, useState, lazy, Suspense } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import {
  ArrowLeft,
  MessagesSquare,
  Maximize2,
  Minimize2,
  Database,
  CodeXml,
  Workflow,
  BookOpenText,
  Table2,
  Rows3,
  KeyRound,
  Link2,
  CheckCircle2,
  Bookmark,
  Play,
  ShieldCheck,
  Settings,
  ChevronRight,
  Search,
} from "lucide-react";
import {
  useApp,
  api,
  Copy,
  Modal,
  Message,
  Field,
  useLoad,
  useMedia,
  Loading,
} from "./shared";
import Records from "./Records";
import "./studio.css";
import QueryChat from "./QueryChat";
import Splitter from "./Splitter";
import "./workspace.css";
const Editor = lazy(() => import("./SqlEditor")),
  Results = lazy(() => import("./Results")),
  Builder = lazy(() => import("./Builder"));

function Explanation({ info, d }) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="SQL details"
      className="explain"
    >
      {!info ? (
        <>
          <p>
            Generate or validate SQL to inspect the tables, joins, and filters
            it uses.
          </p>
          <div>
            <h3>About this database</h3>
            {d.description && <p>{d.description}</p>}
            <p className="row">
              <Table2 />
              {d.tables.length} {d.tables.length === 1 ? "table" : "tables"}
            </p>
            <p className="row">
              <Link2 />
              {d.tables.reduce(
                (n, t) => n + t.columns.filter((c) => c.ref).length,
                0,
              )}{" "}
              foreign keys
            </p>
          </div>
        </>
      ) : info.status !== "valid" ? (
        <p className="warning">
          {info.message || "Validate the SQL to see its explanation."}
        </p>
      ) : (
        <>
          <strong className="success">
            <CheckCircle2 /> Schema validated
          </strong>
          <p>{info.explanation}</p>
          {[
            "tables",
            "columns",
            "joins",
            "filters",
            "aggregations",
            "warnings",
          ].map((k) =>
            info[k]?.length ? (
              <div key={k}>
                <h3>{k[0].toUpperCase() + k.slice(1)}</h3>
                {info[k].map((v, i) => (
                  <code key={i}>{v}</code>
                ))}
              </div>
            ) : null,
          )}
          <small>
            Check the query against your question before using the results.
          </small>
        </>
      )}
    </div>
  );
}
function Explorer({ d, records }) {
  const [term, set] = useState("");
  const tables = d.tables.filter((t) =>
    t.name.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <div className="explorer">
      <div className="searchbox">
        <Search />
        <input
          type="search"
          name="tables"
          autoComplete="off"
          placeholder="Search tables…"
          aria-label="Search tables"
          value={term}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {!tables.length && (
        <p>
          {term ? "No matching tables." : "Add a table in Database Schema."}
        </p>
      )}
      {tables.map((t, i) => (
        <div className="table-group" key={t.name}>
          <details open={i === 0 || !!term}>
            <summary title={t.description}>
              <ChevronRight />
              <Table2 />
              <span>{t.name}</span>
            </summary>
            {t.columns.map((c) => (
              <div
                className="row between"
                key={c.name}
                title={
                  c.ref
                    ? "References " + c.ref.table + "." + c.ref.column
                    : c.description
                }
              >
                <code>
                  {c.pk && <KeyRound aria-label="Primary key" />}
                  {c.ref && <Link2 aria-label="Foreign key" />}
                  {c.name}
                </code>
                <small>{c.type}</small>
              </div>
            ))}
          </details>
          <button
            className="icon"
            onClick={() => records(t)}
            title={"Records · " + t.name}
            aria-label={"Records · " + t.name}
          >
            <Rows3 />
          </button>
        </div>
      ))}
    </div>
  );
}
const views = [
  ["chat", "Chat", MessagesSquare],
  ["sql", "SQL", CodeXml],
  ["results", "Results", Table2],
  ["tables", "Tables", Database],
];
function Studio({ d, set }) {
  const { state, search } = useLocation(),
    { dark, reload, opened } = useApp(),
    go = useNavigate();
  const last = d.messages?.at(-1);
  const restored = state?.sql || state?.draft ? null : last?.sql ? last : null;
  const [turnId, identify] = useState(restored?.id),
    [q, ask] = useState(state?.draft || ""),
    [sql, write] = useState(state?.sql || restored?.sql || ""),
    [source, setSource] = useState(
      state?.sql ? state.question : (restored?.question ?? null),
    ),
    [info, explain] = useState(
      state?.details ? { ...state.details, status: state.status } : null,
    ),
    [data, result] = useState(),
    [runNumber, countRun] = useState(0),
    [view, showView] = useState(state?.sql ? "sql" : "chat"),
    [output, showOutput] = useState("results"),
    [expanded, expand] = useState(false),
    [width, setWidth] = useState(40),
    [height, setHeight] = useState(53);
  const compact = useMedia("(max-width:980px)");
  const [building, setBuilding] = useState(
    search.includes("build") || !d.tables.length,
  );
  function schema(open) {
    setBuilding(open);
    go({ search: open ? "?build=1" : "" }, { replace: true, state });
  }
  const [record, records] = useState(),
    [busy, wait] = useState(""),
    [error, err] = useState(""),
    [saved, mark] = useState(false),
    [settings, manage] = useState(false),
    [problem, report] = useState("");
  useEffect(() => {
    opened(d);
  }, [d]);

  const path = "/databases/" + d.id,
    changed =
      source != null && !!q.trim() && q.trim() !== source.trim() && !!sql;
  const inactive = !sql.trim() || !!busy || changed;
  const memory = d.memory || [];
  const clarification = memory.at(-1)?.clarification;
  const minLength = clarification ? 1 : 2;
  const canGenerate =
    !busy && q.trim().length >= minLength && !!d.tables.length;
  async function newConversation() {
    wait("reset");
    err("");
    try {
      const fresh = await api.post("/query/new-conversation", {
        schemaId: d.id,
      });
      set({ ...d, ...fresh });
      ask("");
      openTurn(null);
      focusQuestion();
    } catch (e) {
      err(e.message);
    } finally {
      wait("");
    }
  }
  async function update() {
    set(await api.get(path));
    explain(null);
    result(null);
    mark(false);
    err("");
  }
  function edit(s) {
    if (s === sql || busy) return;
    write(s);
    explain(null);
    mark(false);
    result(null);
    err("");
    if (!s) setSource(null);
  }
  function question(text) {
    ask(text);
    err("");
    if (source == null) mark(false);
    if (!sql) explain(null);
  }
  function focusQuestion() {
    requestAnimationFrame(() => document.getElementById("question")?.focus());
  }
  function openTurn(turn) {
    write(turn?.sql || "");
    identify(turn?.id);
    setSource(turn?.question ?? null);
    explain(null);
    result(null);
    err("");
    mark(false);
    expand(false);
    showOutput("results");
  }
  async function removeTurn(turn) {
    if (turnId === turn.id) openTurn(null);
    set(await api.get(path));
  }
  async function run(action, turn) {
    const generate = action === "generate";
    if (busy || (generate ? !canGenerate : !turn && inactive)) return;
    wait(action);
    err("");
    try {
      const r = await api.post("/query/" + action, {
        schemaId: d.id,
        question: generate ? q : (turn?.question ?? source ?? q),
        sql: turn?.sql ?? sql,
        turnId: turn?.id ?? turnId,
      });
      if (generate) {
        set({ ...d, memory: r.memory, messages: [...d.messages, r.turn] });
        ask("");
        openTurn(r.turn);
        explain(r);
        focusQuestion();
      } else if (action === "save") mark(true);
      else if (action === "execute") {
        if (turn) openTurn(turn);
        if (r.turn)
          set({
            ...d,
            messages: d.messages.map((m) => (m.id === r.turn.id ? r.turn : m)),
          });
        countRun((n) => n + 1);
        result(r);
        explain(r.validation);
        showOutput("results");
        if (!turn && compact) showView("results");
        if (turn) focusQuestion();
      } else {
        explain(r);
        if (r.status !== "valid") err(r.message);
        else if (!compact) showOutput("explanation");
      }
    } catch (e) {
      err(e.message);
    } finally {
      wait("");
    }
  }
  async function change(e) {
    e.preventDefault();
    const deleting = e.nativeEvent.submitter?.value === "delete";
    if (
      deleting &&
      !confirm("Permanently delete this database, its records and its queries?")
    )
      return;
    wait("settings");
    report("");
    try {
      if (deleting) {
        await api.delete(path, { data: { revision: d.revision } });
        go("/mine", { replace: true });
      } else {
        await api.put(path, Object.fromEntries(new FormData(e.target)));
        await update();
        manage(false);
      }
      reload();
    } catch (e) {
      report(e.message);
    } finally {
      wait("");
    }
  }
  const dbSettings = !d.slug && (
    <button
      className="icon quiet"
      title="Database settings"
      aria-label="Database settings"
      disabled={!!busy}
      onClick={() => {
        report("");
        manage(true);
      }}
    >
      <Settings />
    </button>
  );
  const showTables = view === "tables";
  const schemaLink = (
    <button
      className="schema-link"
      disabled={!!busy}
      onClick={() => schema(true)}
      title="View tables and relationships"
      aria-label="Database schema"
    >
      <Workflow />
      Schema
    </button>
  );
  const panelTabs = (
    <div role="group" aria-label="Workspace views" className="pane-tabs">
      {views
        .filter(([id]) => compact || id === "chat" || id === "tables")
        .map(([id, label, Icon]) => (
          <button
            key={id}
            aria-pressed={
              compact
                ? view === id
                : showTables
                  ? id === "tables"
                  : id === "chat"
            }
            onClick={() => showView(id)}
          >
            <Icon />
            {label}
            {!compact && id === "tables" && (
              <span aria-hidden="true">{d.tables.length}</span>
            )}
          </button>
        ))}
    </div>
  );
  const fullOutput = expanded && !compact;
  return (
    <>
      {building ? (
        <section className="work-panel schema-panel">
          <div className="panel-head row between wrap">
            <button className="quiet" onClick={() => schema(false)}>
              <ArrowLeft />
              Back to workspace
            </button>
            <div className="row">
              <h2>
                <Workflow />
                Database schema
              </h2>
              {dbSettings}
            </div>
          </div>
          <div className="builder">
            <Suspense fallback={<Loading label="Loading schema…" />}>
              <Builder d={d} update={update} records={records} />
            </Suspense>
          </div>
        </section>
      ) : (
        <div
          className={"workbench" + (compact ? " compact" : "")}
          style={{
            "--left-width": width + "%",
            "--editor-height": height + "%",
          }}
        >
          {compact && panelTabs}
          <div
            className="work-panel reference"
            hidden={compact && !["chat", "tables"].includes(view)}
          >
            {(!compact || showTables) && (
              <div className="panel-head row between">
                {compact ? <h2>Database explorer</h2> : panelTabs}
                <div className="row">
                  {schemaLink}
                  {dbSettings}
                </div>
              </div>
            )}
            <div className="panel-body" hidden={!showTables}>
              <Explorer d={d} records={records} />
            </div>
            <div className="chat-slot" hidden={showTables}>
              <QueryChat
                d={d}
                q={q}
                question={question}
                busy={busy}
                canGenerate={canGenerate}
                generate={() => run("generate")}
                newConversation={newConversation}
                onRun={(turn) => run("execute", turn)}
                onOpen={(turn) => {
                  openTurn(turn);
                  showView("sql");
                }}
                onRemove={removeTurn}
                clarification={clarification}
                build={() => schema(true)}
              />
            </div>
          </div>
          {!compact && (
            <Splitter
              vertical
              label="Chat width"
              value={width}
              initial={40}
              min={32}
              max={55}
              onChange={setWidth}
            />
          )}
          <div
            className={"query-area" + (fullOutput ? " expanded" : "")}
            hidden={compact && view !== "sql" && view !== "results"}
          >
            <section
              className="work-panel code-panel"
              aria-label="SQL editor panel"
              hidden={fullOutput || (compact && view !== "sql")}
            >
              <div className="panel-head editor-tools row between">
                <h2>
                  <CodeXml />
                  SQL editor
                </h2>
                <div className="row">
                  <Copy value={sql} />
                  <button
                    onClick={() => run("save")}
                    disabled={inactive || saved}
                  >
                    <Bookmark />
                    {saved ? "Saved" : busy === "save" ? "Saving…" : "Save"}
                  </button>
                  <button
                    disabled={inactive}
                    onClick={() => run("validate")}
                    className={
                      info?.status === "valid" && !changed ? "verified" : ""
                    }
                  >
                    <ShieldCheck />
                    {busy === "validate"
                      ? "Validating…"
                      : info?.status === "valid" && !changed
                        ? "Validated"
                        : "Validate"}
                  </button>
                  <button
                    className="run"
                    title="Run query (Ctrl or ⌘ + Enter)"
                    aria-keyshortcuts="Control+Enter Meta+Enter"
                    disabled={inactive}
                    onClick={() => run("execute")}
                  >
                    <Play />
                    {busy === "execute" ? "Running…" : "Run query"}
                  </button>
                </div>
              </div>
              {changed && (
                <div role="status" className="stale row between wrap">
                  <span>Send or clear your draft to use the previous SQL.</span>
                  <button onClick={() => question("")} disabled={!!busy}>
                    Clear draft
                  </button>
                </div>
              )}
              <div
                className="editor-area"
                onKeyDownCapture={(e) => {
                  if (
                    e.key === "Enter" &&
                    (e.ctrlKey || e.metaKey) &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!e.repeat) run("execute");
                  }
                }}
              >
                <Suspense fallback={<Loading label="Loading editor…" />}>
                  <Editor sql={sql} set={edit} dark={dark} busy={!!busy} />
                </Suspense>
                {!sql && (
                  <span className="sql-hint">
                    Ask in chat or type a SELECT query here…
                  </span>
                )}
              </div>
              <div className="editor-meta row between wrap" role="status">
                <small>MySQL · Read only</small>
                {info?.model && !changed && (
                  <small>
                    {info.model} · {(info.duration / 1000).toFixed(1)}s
                  </small>
                )}
              </div>
            </section>
            {!compact && !fullOutput && (
              <Splitter
                label="Editor height"
                value={height}
                initial={53}
                min={32}
                max={72}
                onChange={setHeight}
              />
            )}
            <section
              className="work-panel output-panel"
              hidden={compact && view !== "results"}
            >
              <div className="panel-head row between">
                <div
                  className="pane-tabs"
                  role="group"
                  aria-label="Query output"
                >
                  <button
                    aria-pressed={output === "results"}
                    onClick={() => showOutput("results")}
                  >
                    <Table2 />
                    {compact ? "Rows" : "Results"}
                  </button>
                  <button
                    aria-pressed={output === "explanation"}
                    onClick={() => showOutput("explanation")}
                  >
                    <BookOpenText />
                    Explanation
                  </button>
                </div>
                {!compact && (
                  <button
                    className="icon quiet"
                    aria-label={expanded ? "Restore editor" : "Expand output"}
                    title={expanded ? "Restore editor" : "Expand output"}
                    onClick={() => expand(!expanded)}
                  >
                    {expanded ? <Minimize2 /> : <Maximize2 />}
                  </button>
                )}
              </div>
              <div className="panel-body">
                <Suspense fallback={<Loading label="Loading results…" />}>
                  {output === "results" ? (
                    <Results key={runNumber} data={data} />
                  ) : (
                    <Explanation info={changed ? null : info} d={d} />
                  )}
                </Suspense>
              </div>
            </section>
          </div>
          <Message error={error} />
        </div>
      )}
      {record && <Records t={record} d={d} close={() => records()} />}
      {settings && (
        <Modal title="Database settings" close={() => manage(false)}>
          <form className="form" onSubmit={change}>
            {["name", "description", "domain"].map((k) => (
              <Field
                key={k}
                label={k[0].toUpperCase() + k.slice(1)}
                name={k}
                required={k === "name"}
                defaultValue={d[k]}
              />
            ))}
            <Message error={problem} />
            <button disabled={!!busy} className="primary">
              Save changes
            </button>
            <button disabled={!!busy} className="danger" value="delete">
              Delete database
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export default function Workspace() {
  const { id } = useParams(),
    [rev, retry] = useState(0),
    [d, error, set] = useLoad("/databases/" + id, rev);
  return d ? (
    <Studio key={id} d={d} set={set} />
  ) : error ? (
    <Message error={error} retry={() => retry(rev + 1)} />
  ) : (
    <Loading label="Opening database…" />
  );
}
