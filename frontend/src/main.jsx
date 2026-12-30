import { useState, useEffect, lazy } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  Database,
  History,
  Bookmark,
  Shield,
  UserRound,
  Search,
  Plus,
  ArrowRight,
  Trash2,
  Eye,
  EyeOff,
  ChevronRight,
  Terminal,
  CodeXml,
} from "lucide-react";
import { LazyMotion, domAnimation, MotionConfig } from "framer-motion";
import "@fontsource-variable/manrope";
import "./style.css";
import {
  api,
  Context,
  useApp,
  Brand,
  Theme,
  PageTitle,
  Cards,
  Message,
  Field,
  Modal,
  Copy,
  useLoad,
  useMedia,
  Loading,
  Empty,
  QuestionField,
} from "./shared";
import Shell from "./Navigation";
import QueryMachine from "./QueryMachine";
import Landing from "./Landing";
const Workspace = lazy(() => import("./Workspace")),
  Admin = lazy(() => import("./Admin"));
function Password({ label, ...props }) {
  const [visible, show] = useState(false);
  return (
    <div className="password-field">
      <label htmlFor={props.name}>{label}</label>
      <div>
        <input
          id={props.name}
          {...props}
          type={visible ? "text" : "password"}
        />
        <button
          type="button"
          className="icon"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}
function Account({ mode }) {
  const loc = useLocation();
  const compact = useMedia("(max-width:900px)");
  const signup = mode === "register",
    settings = mode === "settings";
  const { user, setUser } = useApp(),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [done, setDone] = useState(false),
    [role, chooseRole] = useState("user");
  async function submit(e) {
    e.preventDefault();
    err("");
    wait(true);
    setDone(false);
    const info = Object.fromEntries(new FormData(e.target));
    if (mode === "login") info.role = role;
    if (!info.password) delete info.password;
    try {
      setUser(
        await (settings
          ? api.put("/auth/me", info)
          : api.post("/auth/" + mode, info)),
      );
      if (settings) {
        e.target.currentPassword.value = "";
        e.target.password.value = "";
        setDone(true);
      }
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div
      role={settings ? undefined : "main"}
      className={settings ? "settings" : "auth"}
    >
      <section>
        {!settings && (
          <div className="row between">
            <Brand />
            <Theme />
          </div>
        )}
        <form
          className="form"
          onSubmit={submit}
          onChange={() => setDone(false)}
        >
          <h1>
            {settings
              ? "Settings"
              : signup
                ? "Create an account"
                : "Welcome back"}
          </h1>
          {mode === "login" && <p>Log in to your Text2Query workspace.</p>}
          {mode === "login" && (
            <div className="login-role" role="group" aria-label="Sign in as">
              {[
                ["user", "User", UserRound],
                ["admin", "Admin", Shield],
              ].map(([value, title, Icon]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={role === value}
                  disabled={busy}
                  onClick={() => {
                    chooseRole(value);
                    err("");
                  }}
                >
                  <Icon />
                  {title}
                </button>
              ))}
            </div>
          )}
          {signup && (
            <p>Your user and admin accounts can share the same email.</p>
          )}
          {settings && (
            <p>
              Editing your {user.role === "admin" ? "admin" : "user"} account.
            </p>
          )}
          {(settings || signup) && (
            <Field
              label="Name"
              name="name"
              autoComplete="name"
              required
              defaultValue={user?.name}
            />
          )}
          <Field
            name="email"
            type="email"
            required
            label="Email"
            autoComplete="email"
            defaultValue={user?.email}
          />
          {settings && (
            <Password
              autoComplete="current-password"
              name="currentPassword"
              label="Current password"
              type="password"
              required
            />
          )}
          <Password
            autoComplete={
              signup || settings ? "new-password" : "current-password"
            }
            name="password"
            label={settings ? "New password (optional)" : "Password"}
            placeholder={
              signup || settings ? "At least 10 characters…" : undefined
            }
            type="password"
            minLength={10}
            required={!settings}
          />
          <Message error={error} />
          {done && (
            <p className="success" role="status">
              Profile updated
            </p>
          )}
          <button className="primary hot" disabled={busy}>
            {busy
              ? "Please wait…"
              : settings
                ? "Save changes"
                : signup
                  ? "Create account"
                  : "Log in"}{" "}
            <ArrowRight />
          </button>
          {!settings && (
            <Link state={loc.state} to={signup ? "/login" : "/register"}>
              {signup
                ? "Already registered? Log in"
                : "New here? Create an account"}
            </Link>
          )}
        </form>
      </section>
      {!settings && !compact && (
        <div className="art-board">
          <QueryMachine />
        </div>
      )}
    </div>
  );
}
function Create() {
  const [open, set] = useState(false),
    [busy, wait] = useState(false),
    [error, err] = useState(""),
    { reload } = useApp(),
    go = useNavigate();
  async function submit(e) {
    e.preventDefault();
    try {
      wait(true);
      let d = await api.post(
        "/databases",
        Object.fromEntries(new FormData(e.target)),
      );
      reload();
      go("/db/" + d.id + "?build=1");
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        className="btn primary"
        onClick={() => {
          err("");
          set(true);
        }}
      >
        <Plus /> New database
      </button>
      {open && (
        <Modal title="Create database" close={() => set(false)}>
          <form className="form" onSubmit={submit}>
            <Field name="name" label="Database name" required maxLength={90} />
            <Field label="Description" name="description" />
            <Field label="Domain (optional)" name="domain" />
            <Message error={error} />
            <button className="primary" disabled={busy}>
              Create database
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function LibraryView({ kind, brief = false }) {
  const { items } = useApp(),
    [rev, set] = useState(0),
    [data, error] = useLoad("/query/" + kind, rev),
    [term, search] = useState(""),
    [id, filter] = useState(""),
    [notice, note] = useState(""),
    [problem, fail] = useState("");
  const Icon = kind === "saved" ? Bookmark : History,
    Heading = brief ? "h2" : "h1";
  const rows = (data || [])
    .filter(
      (r) =>
        (!id || r.schemaId == id) &&
        (r.question + " " + r.sql).toLowerCase().includes(term.toLowerCase()),
    )
    .slice(0, brief ? 3 : undefined);
  async function action(r, save) {
    note("");
    fail("");
    try {
      if (save) {
        await api.post("/query/save", r);
        note("Query saved");
      } else if (confirm("Delete this entry?")) {
        await api.delete("/query/" + kind + "/" + r.id);
        set(rev + 1);
      }
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <section className={brief ? "library" : "library archive"}>
      <div className="row between wrap mb-4">
        <Heading>
          {brief && <Icon />}
          {kind === "history" ? "Query history" : "Saved queries"}
        </Heading>
        {brief ? (
          <Link to={"/" + kind}>
            View all <ArrowRight />
          </Link>
        ) : (
          <div className="row wrap">
            <div className="searchbox">
              <Search />
              <input
                name="query-search"
                autoComplete="off"
                type="search"
                aria-label="Search queries"
                placeholder="Search queries…"
                value={term}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select
              name="database-filter"
              aria-label="Filter by database"
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All databases</option>
              {items.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <Message error={error} retry={() => set(rev + 1)} />
      <Message error={problem} />
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
      {!error && !data && <Loading />}
      <div className="entries">
        {data && !rows.length && (
          <Empty
            icon={brief ? null : Icon}
            title={
              term || id
                ? "No matching queries"
                : kind === "saved"
                  ? "No saved queries"
                  : "No queries yet"
            }
          >
            {term || id ? (
              "Try another search or database."
            ) : kind === "saved" ? (
              "Use Save in the SQL editor to keep a query here."
            ) : (
              <Link to="/play">Open the playground to get started.</Link>
            )}
          </Empty>
        )}
        {rows.map((r) => (
          <div className="entry row between" key={r.id}>
            <Link to={"/db/" + r.schemaId} state={r}>
              <strong>{r.question || r.sql}</strong>
              {!brief && r.question && r.sql && (
                <code translate="no">
                  <CodeXml />
                  {r.sql}
                </code>
              )}
              <small>
                {items.find((i) => i.id === r.schemaId)?.name}
                {r.status && " · " + r.status} ·{" "}
                {new Date(r.createdAt).toLocaleString()}
              </small>
            </Link>
            {!brief && (
              <div className="row">
                {r.sql && (
                  <>
                    <Copy value={r.sql} />
                    {kind === "history" && (
                      <button
                        className="icon"
                        aria-label="Save query"
                        title="Save query"
                        onClick={() => action(r, true)}
                      >
                        <Bookmark />
                      </button>
                    )}
                  </>
                )}
                <button
                  className="icon"
                  aria-label="Delete"
                  title="Delete"
                  onClick={() => action(r)}
                >
                  <Trash2 />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
function QuickStart({ dbs }) {
  const [id, choose] = useState(dbs[0].id),
    [draft, ask] = useState("");
  const go = useNavigate();
  const open = () => go("/db/" + id, { state: { draft } });
  return (
    <section className="quick-start">
      <QuestionField id="draft" value={draft} onChange={ask} submit={open}>
        <div className="pick">
          <Database />
          <select
            name="database"
            aria-label="Database"
            value={id}
            onChange={(e) => choose(e.target.value)}
          >
            {dbs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </QuestionField>
      <div className="row between wrap">
        <p>You can edit the SQL before running it.</p>
        <button className="primary hot" onClick={open}>
          Open playground <ArrowRight />
        </button>
      </div>
    </section>
  );
}
function DatabaseList({ items }) {
  const [term, setTerm] = useState("");
  const visible = items.filter((item) =>
    item.name.toLowerCase().includes(term.trim().toLowerCase()),
  );
  if (!items.length)
    return (
      <Empty icon={Database} title="No databases here yet">
        Create a database to start designing tables.
      </Empty>
    );
  return (
    <section aria-label="Databases">
      <div className="row between wrap list-controls">
        <div className="searchbox">
          <Search />
          <input
            type="search"
            name="database-search"
            autoComplete="off"
            aria-label="Search databases"
            placeholder="Search databases…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </div>
        <small role="status">
          {visible.length} {visible.length === 1 ? "database" : "databases"}
        </small>
      </div>
      {visible.length ? (
        <Cards details items={visible} />
      ) : (
        <Empty icon={Search} title="No matching databases">
          <button className="quiet" onClick={() => setTerm("")}>
            Clear search
          </button>
        </Empty>
      )}
    </section>
  );
}
function Dashboard({ view }) {
  const { items, user } = useApp(),
    demo = items.filter((i) => i.slug),
    mine = items.filter((i) => !i.slug),
    recent = items
      .filter((i) => i.recent)
      .sort((a, b) => b.recent.localeCompare(a.recent))
      .slice(0, 3);
  if (view)
    return (
      <>
        <PageTitle
          title={
            {
              mine: "My databases",
              demos: "Demo databases",
              play: "Choose a database",
            }[view]
          }
        >
          <Create />
        </PageTitle>
        <DatabaseList
          key={view}
          items={view === "mine" ? mine : view === "play" ? items : demo}
        />
      </>
    );
  return (
    <div className="dashboard">
      <PageTitle title={"Welcome, " + user.name.split(" ")[0]}>
        <Create />
      </PageTitle>
      <div className="pair start-row">
        {items.some((d) => d.count > 0) ? (
          <QuickStart
            dbs={[...new Set([...recent, ...items])].filter((d) => d.count > 0)}
          />
        ) : (
          <Empty icon={Terminal} title="Start with a database">
            Create a database and add your first table.
          </Empty>
        )}
        <section>
          <div className="row between wrap mb-4">
            <h2>{recent.length ? "Recently opened" : "Demo databases"}</h2>
            <Link to={recent.length ? "/play" : "/demos"}>
              View all <ChevronRight />
            </Link>
          </div>
          <Cards items={recent.length ? recent : demo.slice(0, 3)} />
        </section>
      </div>
      <div className="pair">
        <LibraryView kind="history" brief />
        <LibraryView kind="saved" brief />
      </div>
      <section>
        <div className="row between mb-4">
          <h2>My databases</h2>
          <Link to="/mine">
            View all <ChevronRight />
          </Link>
        </div>
        {mine.length ? (
          <Cards items={mine} />
        ) : (
          <Empty icon={Database} title="No personal databases yet">
            Choose New database to design your own schema.
          </Empty>
        )}
      </section>
    </div>
  );
}
function App() {
  const loc = useLocation();
  const [failure, fail] = useState("");
  useEffect(() => {
    if (!user) {
      const title = { "/login": "Log in", "/register": "Create an account" }[
        loc.pathname
      ];
      document.title = title
        ? title + " · Text2Query"
        : "Text2Query · Text to SQL";
      if (!loc.hash) window.scrollTo(0, 0);
    }
  }, [loc.pathname]);

  const [user, setUser] = useState(),
    [dark, setDark] = useState(() =>
      document.documentElement.classList.contains("dark"),
    ),
    [rev, set] = useState(0);
  const [items, error, setItems] = useLoad(
    user ? "/databases" : null,
    user?.id + "-" + rev,
  );
  useEffect(() => {
    api
      .get("/auth/me")
      .then(setUser)
      .catch((e) => (e.status === 401 ? setUser(null) : fail(e.message)));
    const expire = () => setUser(null);
    window.addEventListener("expired", expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]').content = dark
      ? "#191917"
      : "#faf9f5";
    try {
      localStorage.theme = dark ? "dark" : "light";
    } catch {}
  }, [dark]);
  if (failure && loc.pathname !== "/" && !user)
    return (
      <main className="page">
        <Brand />
        <Message error={failure} retry={() => location.reload()} />
      </main>
    );
  if (user === undefined && !failure)
    return <Loading label="Opening Text2Query…" />;
  return (
    <Context.Provider
      value={{
        user,
        setUser,
        dark,
        toggle: () => setDark(!dark),
        items,
        error,
        opened: (d) =>
          setItems((list) =>
            list?.map((x) =>
              x.id === d.id
                ? {
                    ...x,
                    count: d.tables.length,
                    recent: new Date().toISOString(),
                  }
                : x,
            ),
          ),
        reload: () => set((x) => x + 1),
      }}
    >
      <Routes>
        <Route
          path="/"
          element={user ? <Navigate to="/home" /> : <Landing />}
        />
        {["login", "register"].map((mode) => (
          <Route
            key={mode}
            path={"/" + mode}
            element={
              user ? (
                <Navigate
                  to={
                    user.role === "admin"
                      ? "/admin"
                      : loc.state?.returnTo || "/home"
                  }
                  replace
                />
              ) : (
                <Account key={mode} mode={mode} />
              )
            }
          />
        ))}
        <Route
          element={
            user ? (
              <Shell />
            ) : (
              <Navigate
                to="/login"
                replace
                state={{ returnTo: loc.pathname }}
              />
            )
          }
        >
          <Route path="/home" element={<Dashboard />} />
          {["mine", "demos", "play"].map((v) => (
            <Route key={v} path={"/" + v} element={<Dashboard view={v} />} />
          ))}
          <Route path="/settings" element={<Account mode="settings" />} />
          <Route path="/db/:id" element={<Workspace />} />
          {["history", "saved"].map((k) => (
            <Route
              key={k}
              path={"/" + k}
              element={<LibraryView key={k} kind={k} />}
            />
          ))}
          <Route
            path="/admin"
            element={
              user?.role === "admin" ? (
                <Admin />
              ) : (
                <Navigate to="/home" replace />
              )
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation}>
        <App />
      </LazyMotion>
    </MotionConfig>
  </BrowserRouter>,
);
