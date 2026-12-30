import { useState } from "react";
import { RefreshCw, UserPlus } from "lucide-react";
import {
  api,
  useLoad,
  Loading,
  Message,
  PageTitle,
  DbIcon,
  useApp,
  Field,
  Modal,
} from "./shared";
const rate = (n, total) => (total ? ((100 * n) / total).toFixed(1) + "%" : "—");
function Evaluation({ data }) {
  if (!data)
    return <p>Run node evaluation/run.js to measure the local model.</p>;
  return (
    <>
      <p>
        {data.scores[0]?.model} · {new Date(data.measuredAt).toLocaleString()}
      </p>
      <div
        tabIndex={0}
        role="region"
        aria-label="Model scores"
        className="scroll"
      >
        <table>
          <thead>
            <tr>
              {[
                "Context",
                "Cases",
                "Execution",
                "Syntax",
                "Tables",
                "Columns",
                "Mean latency",
                "Correction success",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries({
              none: "No schema",
              full: "Full schema",
              retrieval: "Retrieval",
              corrected: "Validation + retry",
            }).map(([mode, title]) => {
              const rows = data.scores.filter((r) => r.mode === mode),
                retry = rows.filter((r) => r.attempts > 1);
              return (
                <tr key={mode}>
                  <td>{title}</td>
                  <td>{rows.length}</td>
                  {["equivalent", "syntax", "tables", "columns"].map((k) => (
                    <td key={k}>
                      {rate(rows.filter((r) => r[k]).length, rows.length)}
                    </td>
                  ))}
                  <td>
                    {rows.length
                      ? Math.round(
                          rows.reduce((n, r) => n + r.duration, 0) /
                            rows.length,
                        ) + " ms"
                      : "—"}
                  </td>
                  <td>
                    {rate(retry.filter((r) => r.valid).length, retry.length)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <small>
        Execution compares result rows. Correction measures validation after a
        retry. A dash means no attempts.
      </small>
    </>
  );
}
function AddUser({ onCreated }) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    const input = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const account = await api.post("/admin/users", input);
      setOpen(false);
      onCreated(account);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="primary"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        <UserPlus />
        Add user
      </button>
      {open && (
        <Modal
          title="Create user account"
          close={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form className="form" onSubmit={submit}>
            <p>
              Names can repeat. An admin email can also be used for one user
              account.
            </p>
            <Field label="Name" name="name" maxLength={90} required />
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="off"
              required
            />
            <Field
              label="Password"
              name="password"
              type="password"
              minLength={10}
              autoComplete="new-password"
              placeholder="At least 10 characters"
              required
            />
            <Message error={error} />
            <button className="primary" disabled={busy}>
              {busy ? "Creating…" : "Create user"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export default function Admin() {
  const { reload } = useApp();
  const [pending, wait] = useState(false),
    [rev, set] = useState(0),
    [users, u] = useLoad("/admin/users", rev),
    [stats, s] = useLoad("/admin/statistics", rev),
    [model, m] = useLoad("/admin/model-metrics", rev),
    [created, setCreated] = useState(""),
    [q, search] = useState(""),
    [filter, F] = useState(""),
    [error, err] = useState("");
  const filtered = users?.filter(
    (u) =>
      (!filter || u.active === (filter === "Active")) &&
      (u.name + " " + u.email).toLowerCase().includes(q.toLowerCase()),
  );
  async function patch(path, data) {
    try {
      err("");
      wait(true);
      await api.patch("/admin/" + path, data);
      if (path.startsWith("demos/")) reload();
      else set((r) => r + 1);
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <PageTitle title="Administration">
        <button
          disabled={pending}
          onClick={() => {
            err("");
            set(rev + 1);
          }}
        >
          <RefreshCw /> Refresh
        </button>
      </PageTitle>
      <Message
        error={error || u || s || m}
        retry={() => {
          err("");
          set(rev + 1);
        }}
      />
      {!stats && !s && <Loading label="Loading statistics…" />}
      {stats && (
        <div className="cards stats">
          {Object.entries({
            "Registered users": stats.users,
            "Custom databases": stats.custom,
            "Generation requests": stats.total,
            Validated: rate(stats.valid, stats.total),
            Failed: rate(
              stats.total - stats.valid - stats.clarifications,
              stats.total,
            ),
            Clarifications: stats.clarifications,
          }).map(([k, v]) => (
            <div className="card" key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      <section className="card my-6">
        <div className="row between wrap">
          <h2>Model evaluation</h2>
          {model && (
            <b className={model?.health.ready ? "success" : "warning"}>
              {model?.health.model}{" "}
              {model?.health.ready ? "Available" : "Unavailable"}{" "}
              {model?.latency &&
                "· " + Math.round(model.latency) + " ms average"}
            </b>
          )}
        </div>
        {model ? (
          <Evaluation data={model.evaluation} />
        ) : (
          !m && <Loading label="Checking local model…" />
        )}
      </section>
      <section className="card mb-6">
        <div className="row between wrap">
          <h2>Users</h2>
          <div className="row wrap">
            <input
              value={q}
              type="search"
              aria-label="Search name or email"
              name="users"
              autoComplete="off"
              placeholder="Search name or email…"
              onChange={(e) => search(e.target.value)}
            />
            <select
              name="status"
              aria-label="Filter by status"
              value={filter}
              onChange={(e) => F(e.target.value)}
            >
              <option value="">All accounts</option>
              <option>Active</option>
              <option>Inactive</option>
            </select>
            <AddUser
              onCreated={(account) => {
                setCreated(account.email);
                search("");
                F("");
                set((r) => r + 1);
              }}
            />
          </div>
        </div>
        {created && (
          <p role="status" className="success mt-3">
            User account created for {created}.
          </p>
        )}
        <div
          tabIndex={0}
          role="region"
          aria-label="User accounts"
          className="scroll"
        >
          <table>
            <thead>
              <tr>
                {["Name", "Email", "Role", "Status", "Actions"].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered?.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>
                    <span
                      className={
                        u.active
                          ? "account-status success"
                          : "account-status warning"
                      }
                    >
                      {u.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    {u.role === "user" && (
                      <button
                        disabled={pending}
                        onClick={() =>
                          patch("users/" + u.id + "/status", {
                            active: !u.active,
                          })
                        }
                      >
                        {u.active ? "Deactivate" : "Activate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!users && !u && <Loading label="Loading users…" />}
        {filtered?.length === 0 && <p role="status">No matching users.</p>}
      </section>
      <section className="card">
        <h2>Demo datasets</h2>
        {stats?.datasets.map((d) => (
          <div className="row between wrap demo-management" key={d.id}>
            <b className="row">
              <DbIcon slug={d.slug} />
              {d.slug}
            </b>
            <div className="row">
              <button
                disabled={pending}
                onClick={() => patch("demos/" + d.id, { enabled: !d.enabled })}
              >
                {d.enabled ? "Disable" : "Enable"}
              </button>
              <button
                disabled={pending}
                onClick={() =>
                  confirm("Replace this dataset with fresh synthetic rows?") &&
                  patch("demos/" + d.id, { refresh: true })
                }
              >
                Reseed
              </button>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
