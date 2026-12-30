import { useEffect, useState, lazy, Suspense } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import {
  PanelLeft,
  CodeXml,
  Workflow,
  BookOpenText,
  PanelRight,
  Table2,
  Rows3,
  KeyRound,
  Link2,
  CheckCircle2,
  Terminal,
  Bookmark,
  Play,
  ShieldCheck,
  Settings,
  LoaderCircle,
  ChevronRight,
  Search,
  ListTree,
} from "lucide-react";
import {
  useApp,
  api,
  Copy,
  Modal,
  Message,
  Field,
  DbIcon,
  useLoad,
  useMedia,
  QuestionField,
  shortcut,
  Loading,
  Reveal,
} from "./shared";
import Records from "./Records";
import "./studio.css";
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
      <h2>Query explanation</h2>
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
      <h2>Database explorer</h2>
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
const views = [CodeXml, Table2, BookOpenText, Workflow];
const tabs = [
  "Generated SQL",
  "Query Results",
  "Explanation",
  "Database Schema",
];
function Studio({ d, set }) {
  const { state, search } = useLocation(),
    { dark, reload, opened } = useApp(),
    go = useNavigate();
  const [q, ask] = useState(state?.question || state?.draft || ""),
    [sql, write] = useState(state?.sql || ""),
    [source, setSource] = useState(state?.sql ? state.question : null),
    [info, explain] = useState(
      state?.details ? { ...state.details, status: state.status } : null,
    ),
    [data, result] = useState(),
    [tab, select] = useState(
      search.includes("build") || !d.tables.length ? 3 : 0,
    );
  const small = useMedia("(max-width:940px)"),
    narrow = useMedia("(max-width:1210px)");
  const [left, L] = useState(true),
    [right, R] = useState(true),
    [drawer, open] = useState(null),
    [record, records] = useState(),
    [busy, wait] = useState(""),
    [error, err] = useState(""),
    [saved, mark] = useState(false),
    [settings, manage] = useState(false),
    [problem, report] = useState("");
  useEffect(() => {
    opened(d);
  }, [d]);
  useEffect(() => {
    open(null);
  }, [small, narrow]);
  const path = "/databases/" + d.id,
    changed = source != null && q.trim() !== source.trim() && !!sql;
  const inactive = !sql.trim() || !!busy || changed;
  const canGenerate = !busy && q.trim().length >= 2 && !!d.tables.length;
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
  async function run(action) {
    if (action === "generate" ? !canGenerate : inactive) return;
    wait(action);
    err("");
    try {
      const r = await api.post("/query/" + action, {
        schemaId: d.id,
        question: q,
        sql,
      });
      if (action === "generate") {
        select(0);
        if (r.status !== "valid" && !r.sql) {
          if (!sql) explain(r);
          err(r.message || "Try a more specific question.");
          return;
        }
        write(r.sql || "");
        setSource(q);
        result(null);
        mark(false);
      }
      if (action === "save") mark(true);
      else if (action === "execute") {
        result(r);
        explain(r.validation);
        select(1);
      } else {
        explain(r);
        if (r.status !== "valid") err(r.message);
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
        go("/mine");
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
  const explorer = <Explorer d={d} records={records} />,
    explanation = <Explanation info={changed ? null : info} d={d} />;
  return (
    <>
      <header className="studiohead row between">
        <div className="row">
          <DbIcon slug={d.slug} />
          <h1>{d.name}</h1>
          {!d.slug && (
            <button
              className="icon"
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
          )}
        </div>
        <div className="row">
          <button
            onClick={() => (small ? open("tables") : L(!left))}
            title="Database explorer"
            aria-label="Database explorer"
            aria-expanded={small ? drawer === "tables" : left}
          >
            <PanelLeft />
            <span>Explorer</span>
          </button>
          {tab !== 2 && tab !== 3 && (
            <button
              onClick={() => (narrow ? open("explanation") : R(!right))}
              title="Query explanation"
              aria-label="Query explanation"
              aria-expanded={narrow ? drawer === "explanation" : right}
            >
              <PanelRight />
              <span>Explanation</span>
            </button>
          )}
        </div>
      </header>
      <div className="panes">
        {!small && left && <Reveal className="side">{explorer}</Reveal>}
        <div className="center">
          {tab !== 3 && (
            <section
              className="ask"
              aria-label="Ask a question"
              aria-busy={busy === "generate"}
            >
              <QuestionField
                value={q}
                disabled={!!busy}
                onChange={question}
                submit={() => run("generate")}
              >
                {d.examples?.length > 0 && (
                  <div className="sample-select">
                    <ListTree />
                    <select
                      value=""
                      disabled={!!busy}
                      onChange={(e) => {
                        question(e.target.value);
                        document.getElementById("question").focus();
                      }}
                      name="examples"
                      aria-label="Example questions"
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
              </QuestionField>
              <div className="row between wrap ask-actions">
                <span className="sr-only" role="status">
                  {busy === "generate"
                    ? "Generating SQL…"
                    : busy === "execute"
                      ? "Running query…"
                      : ""}
                </span>
                {!d.tables.length ? (
                  <button className="quiet" onClick={() => select(3)}>
                    Add a table to get started <ChevronRight />
                  </button>
                ) : (
                  <small>
                    {busy === "generate" ? (
                      "Writing SQL with the local model…"
                    ) : (
                      <>
                        <kbd>{shortcut}</kbd> + <kbd>Enter</kbd> to generate
                      </>
                    )}
                  </small>
                )}
                <button
                  className="primary hot"
                  disabled={!canGenerate}
                  onClick={() => run("generate")}
                >
                  {busy === "generate" ? (
                    <>
                      <LoaderCircle className="spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Terminal />
                      {sql && source != null && !changed
                        ? "Regenerate"
                        : "Generate SQL"}
                    </>
                  )}
                </button>
              </div>
            </section>
          )}
          <div className="tabs" role="group" aria-label="Workspace views">
            {tabs.map((t, i) => {
              const Icon = views[i];
              return (
                <button
                  key={t}
                  aria-pressed={tab === i}
                  disabled={!!busy}
                  onClick={() => select(i)}
                >
                  <Icon aria-hidden="true" />
                  {t}
                </button>
              );
            })}
          </div>
          <Message error={error} />
          {changed && tab !== 3 && (
            <div role="status" className="stale row between wrap">
              <span>SQL belongs to your previous question.</span>
              <button onClick={() => question(source)} disabled={!!busy}>
                Restore question
              </button>
            </div>
          )}
          <Suspense fallback={<Loading label="Loading workspace…" />}>
            {tab === 0 ? (
              <>
                <div className="row between wrap tools">
                  <div className="row">
                    <Copy value={sql} />
                    <button
                      onClick={() => run("save")}
                      disabled={inactive || saved}
                    >
                      <Bookmark />
                      {saved ? "Saved" : busy === "save" ? "Saving…" : "Save"}
                    </button>
                  </div>
                  <div className="row">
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
                      disabled={inactive}
                      onClick={() => run("execute")}
                    >
                      <Play />
                      {busy === "execute" ? "Running…" : "Run query"}
                    </button>
                  </div>
                </div>
                <div className="editor-area">
                  <Editor sql={sql} set={edit} dark={dark} busy={!!busy} />
                  {!sql && (
                    <span className="sql-hint">
                      Generate SQL above or type a SELECT query here…
                    </span>
                  )}
                </div>
                <div className="editor-meta row between wrap" role="status">
                  <small>MySQL</small>
                  {info?.model && !changed && (
                    <small>
                      {info.model} · {(info.duration / 1000).toFixed(1)}s ·{" "}
                      {info.attempts}{" "}
                      {info.attempts === 1 ? "attempt" : "attempts"}
                    </small>
                  )}
                </div>
              </>
            ) : tab === 1 ? (
              <Results data={changed ? null : data} />
            ) : tab === 2 ? (
              explanation
            ) : (
              <section className="builder">
                <Builder d={d} update={update} records={records} />
              </section>
            )}
          </Suspense>
        </div>
        {!narrow && right && tab !== 3 && tab !== 2 && (
          <Reveal className="side inspector">{explanation}</Reveal>
        )}
      </div>
      {drawer && (
        <Modal
          variant="panel-dialog"
          title={
            drawer === "tables" ? "Database explorer" : "Query explanation"
          }
          close={() => open(null)}
        >
          {drawer === "tables" ? explorer : explanation}
        </Modal>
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
