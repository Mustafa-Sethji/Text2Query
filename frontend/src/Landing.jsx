import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CornerDownLeft,
  ArrowUp,
  ArrowUpRight,
  Menu,
  ChevronRight,
  CheckCircle2,
  CodeXml,
  Database,
  RefreshCw,
  Terminal,
  GitFork,
  TableProperties,
  CircleAlert,
  Maximize2,
} from "lucide-react";
import {
  Brand,
  shortcut,
  Theme,
  useLoad,
  api,
  Copy,
  Message,
  Loading,
  useMedia,
  DbIcon,
  QuestionField,
  Reveal,
  Empty,
  Modal,
} from "./shared";
import CreatorSignature from "./CreatorSignature";
import QueryMachine from "./QueryMachine";
import "./landing.css";

const keyword =
  /\b(SELECT|FROM|AS|WHERE|LEFT|RIGHT|INNER|JOIN|ON|GROUP BY|ORDER BY|DESC|ASC|HAVING|LIMIT|AND|DISTINCT|WITH|INTERVAL|MONTH|OR|BY|OVER|CASE|WHEN|THEN|ELSE|END)\b/i;
const token =
  /(\b(?:SELECT|FROM|AS|WHERE|LEFT|RIGHT|INNER|JOIN|ON|GROUP BY|ORDER BY|DESC|ASC|HAVING|LIMIT|AND|DISTINCT|WITH|INTERVAL|MONTH|OR|BY|OVER|CASE|WHEN|THEN|ELSE|END)\b|\b[A-Z_]+(?=\()|\b\d+\b|'[^']*')/gi;
function PreviewSQL({ sql }) {
  return (
    <Reveal className="lines">
      {sql.split("\n").map((line, i) => (
        <div key={i}>
          <i aria-hidden="true">{i + 1}</i>
          <code translate="no">
            {line.split(token).map((word, j) => (
              <span
                key={j}
                className={j % 2 ? (keyword.test(word) ? "kw" : "fn") : ""}
              >
                {word}
              </span>
            ))}
          </code>
        </div>
      ))}
    </Reveal>
  );
}
function Preview({ items, index, choose }) {
  const db = items[index],
    [q, ask] = useState(""),
    [answer, show] = useState(null),
    [busy, wait] = useState(false);
  const current = useRef(null);
  const [expanded, expand] = useState(false);
  async function generate(question) {
    current.current?.abort();
    const request = new AbortController();
    current.current = request;
    wait(true);
    show(null);
    try {
      const result = await api.post(
        "/preview",
        { schemaId: db.id, question },
        { signal: request.signal },
      );
      if (!request.signal.aborted) show(result);
    } catch (e) {
      if (!request.signal.aborted)
        show({ status: "failed", message: e.message });
    } finally {
      if (!request.signal.aborted) wait(false);
    }
  }
  useEffect(() => {
    const example = db.examples[0];
    ask(example);
    generate(example);
    return () => current.current?.abort();
  }, [db.id]);
  function change(text) {
    current.current?.abort();
    wait(false);
    ask(text);
    show(null);
  }
  function another() {
    const sample =
      db.examples[(db.examples.indexOf(q) + 1) % db.examples.length];
    ask(sample);
    generate(sample);
  }
  const valid = answer?.status === "valid";
  return (
    <div className="preview">
      <span className="transfer" aria-hidden="true">
        <ArrowRight />
      </span>
      <div className="prompt">
        <QuestionField
          value={q}
          onChange={change}
          submit={() => generate(q)}
          id="preview-question"
          maxLength={400}
          placeholder="Type your own question…"
        >
          <div className="pick">
            <Database />
            <select
              name="demo"
              aria-label="Demo database"
              value={index}
              onChange={(e) => choose(+e.target.value)}
            >
              {items.map((d, i) => (
                <option key={d.id} value={i}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </QuestionField>
        <div className="row between wrap prompt-actions">
          <button className="quiet" onClick={another}>
            <RefreshCw />
            Try another
          </button>
          <button
            className="primary hot"
            disabled={busy || q.trim().length < 2}
            onClick={() => generate(q)}
          >
            {busy ? "Generating…" : "Generate SQL"}
            <kbd aria-hidden="true">
              {shortcut}
              <CornerDownLeft />
            </kbd>
          </button>
        </div>
      </div>
      <div className="code">
        <div className="row between">
          <h2>
            <CodeXml />
            Generated SQL
          </h2>
          <div className="row">
            <small>MySQL</small>
            {valid && (
              <button
                className="icon"
                title="Expand SQL"
                aria-label="Expand SQL"
                onClick={() => expand(true)}
              >
                <Maximize2 />
              </button>
            )}
            <Copy value={valid ? answer.sql : ""} />
          </div>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label="SQL preview"
          className="preview-scroll"
          aria-live="polite"
          aria-busy={busy}
        >
          {busy ? (
            <Loading label="Writing SQL with the local model…" />
          ) : valid ? (
            <PreviewSQL sql={answer.sql} />
          ) : answer ? (
            <p className="response-error">
              <CircleAlert /> {answer.message}
            </p>
          ) : (
            <p className="waiting">
              Choose Generate SQL to see your query here.
            </p>
          )}
        </div>
        {valid && (
          <div className="row preview-valid">
            <CheckCircle2 />
            Schema validated
          </div>
        )}
      </div>
      {expanded && valid && (
        <Modal title="Generated SQL" close={() => expand(false)} wide>
          <div className="code full-code">
            <div className="row between">
              <small>MySQL</small>
              <Copy value={answer.sql} />
            </div>
            <PreviewSQL sql={answer.sql} />
          </div>
        </Modal>
      )}
    </div>
  );
}
function MobileMenu() {
  const [open, setOpen] = useState(false);
  const mobile = useMedia("(max-width:960px)");
  useEffect(() => {
    if (!mobile) setOpen(false);
  }, [mobile]);
  return (
    <div className="mobile-nav">
      <button
        className="icon"
        aria-label="Open navigation"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Menu />
      </button>
      {open && (
        <Modal
          title="Text2Query"
          close={() => setOpen(false)}
          variant="site-menu"
        >
          <nav aria-label="Mobile navigation" onClick={() => setOpen(false)}>
            <SectionLinks />
            <Link to="/login">Log in</Link>
            <Link to="/register">
              Get started <ArrowUpRight />
            </Link>
          </nav>
        </Modal>
      )}
    </div>
  );
}
function SectionLinks() {
  return (
    <>
      <a href="#playground">Playground</a>
      <a href="#how">How it works</a>
      <a href="#databases">Demo databases</a>
    </>
  );
}
const steps = [
  [
    GitFork,
    "Choose a database",
    "Explore a sample dataset or draw tables and relationships in the visual builder.",
  ],
  [
    Terminal,
    "Ask in plain English",
    "A local model uses your schema to write SQL. Review the joins and filters before you run it.",
  ],
  [
    TableProperties,
    "Inspect the results",
    "Run a read-only query, sort rows, chart the results or export a CSV.",
  ],
];
export default function Landing() {
  const [rev, refresh] = useState(0),
    [items, error] = useLoad("/preview", rev),
    [index, choose] = useState(0);
  function explore(i) {
    choose(i);
    document.querySelector("#playground").scrollIntoView({ block: "center" });
    document.querySelector("#preview-question")?.focus({ preventScroll: true });
  }
  return (
    <div className="landing">
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="site-nav">
        <nav className="measure row between" aria-label="Main">
          <Brand />
          <div className="row navlinks">
            <SectionLinks />
          </div>
          <div className="row nav-auth">
            <Theme />
            <Link className="login-link" to="/login">
              Log in
            </Link>
            <Link className="btn primary" to="/register">
              Get started <ArrowUpRight />
            </Link>
            <MobileMenu />
          </div>
        </nav>
      </header>
      <main id="main">
        <section className="hero">
          <div className="measure">
            <div className="pitch">
              <h1>
                From words
                <br />
                to <span>queries.</span>
              </h1>
              <p>
                Ask in plain English. Get MySQL queries that match your tables,
                columns, and relationships.
              </p>
              <div className="row wrap hero-actions">
                <a className="btn primary hot" href="#playground">
                  <Terminal /> Try the playground
                </a>
                <a href="#databases" className="btn">
                  Explore databases <ArrowRight />
                </a>
              </div>
            </div>
            <QueryMachine />
          </div>
        </section>
        <section
          className="measure"
          id="playground"
          aria-label="Live SQL playground"
        >
          {error ? (
            <Message error={error} retry={() => refresh(rev + 1)} />
          ) : !items ? (
            <Loading label="Loading sample databases…" />
          ) : !items.length ? (
            <Empty icon={Database} title="No demos available">
              <Link to="/register">Create your own database</Link> to start
              asking questions.
            </Empty>
          ) : (
            <Preview items={items} index={index} choose={choose} />
          )}
        </section>
        <section className="measure how" id="how">
          <h2>How it works</h2>
          <ol>
            {steps.map(([Icon, title, copy], i) => (
              <li key={title}>
                <div className="step-sign" aria-hidden="true">
                  <span>
                    <Icon />
                  </span>
                  <small>Step {i + 1}</small>
                </div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="directory" id="databases">
          <div className="measure">
            <div className="directory-copy">
              <h2>Demo databases</h2>
              <p>
                Choose a dataset to load an example in the playground. All
                records are synthetic.
              </p>
              <Link className="text-link" to="/register">
                Build your own database <ChevronRight />
              </Link>
            </div>
            <div>
              {error ? (
                <Empty icon={Database} title="Demo databases couldn’t load">
                  <a href="#playground">Return to the playground to retry.</a>
                </Empty>
              ) : !items ? (
                <Loading label="Loading demo databases…" />
              ) : !items.length ? (
                <Empty icon={Database} title="No demos available">
                  Create your own database to try a query.
                </Empty>
              ) : (
                items.map((d, i) => (
                  <button
                    key={d.id}
                    onClick={() => explore(i)}
                    className="dbcard"
                  >
                    <DbIcon slug={d.slug} />
                    <span>
                      <strong>{d.name}</strong>
                      <span>{d.description}</span>
                    </span>
                    <small>
                      {d.count} {d.count === 1 ? "table" : "tables"}
                    </small>
                    <ChevronRight />
                  </button>
                ))
              )}
            </div>
          </div>
        </section>
        <CreatorSignature />
      </main>
      <footer className="measure row between wrap">
        <Brand />
        <a href="#main">
          Back to top <ArrowUp />
        </a>
      </footer>
    </div>
  );
}
