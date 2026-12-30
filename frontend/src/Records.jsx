import { useState, useRef } from "react";
import Papa from "papaparse";
import { Pencil, Trash2, Plus, Upload, Dices, Table2 } from "lucide-react";
import { api, Modal, useLoad, Message, Loading, Empty } from "./shared";
const value = (v, c) =>
  v !== null && (typeof v === "object" || c?.type === "JSON")
    ? JSON.stringify(v)
    : v;
export default function Records({ d, t, close }) {
  const fileInput = useRef(null);
  const [offset, page] = useState(0),
    [rev, set] = useState(0),
    [form, edit] = useState(),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  const path = "/databases/" + d.id + "/records/" + t.name,
    [data, problem] = useLoad(path + "?offset=" + offset, rev);
  async function send(payload) {
    wait(true);
    err("");
    try {
      await api.post(path, { ...payload, revision: d.revision });
      edit();
      set((x) => x + 1);
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const row = Object.fromEntries(
      Object.entries(form.row)
        .filter(([k, v]) => form.original || v !== "")
        .map(([k, v]) => [k, v === "NULL" ? null : v]),
    );
    send(
      form.original
        ? { action: "update", row, original: form.original }
        : { rows: [row] },
    );
  }
  function csv(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2000000) return err("CSV must be under 2 MB");
    Papa.parse(file, {
      header: true,
      delimiter: ",",
      skipEmptyLines: "greedy",
      complete: (r) => {
        if (r.errors.length || Object.keys(r.meta.renamedHeaders || {}).length)
          return err("Check CSV headers and row lengths.");
        if (confirm("Import " + r.data.length + " rows?"))
          send({ rows: r.data });
      },
      error: (e) => err(e.message),
    });
    e.target.value = "";
  }
  return (
    <Modal wide title={t.name + " · Records"} close={close}>
      {form ? (
        <form className="form" onSubmit={submit}>
          <p>
            Enter NULL for an empty value. Blank fields on new rows use database
            defaults.
          </p>
          <div className="pair">
            {t.columns.map((c) => (
              <label key={c.name}>
                {c.name} · {c.type}
                <input
                  value={form.row[c.name] ?? ""}
                  onChange={(e) =>
                    edit({
                      ...form,
                      row: { ...form.row, [c.name]: e.target.value },
                    })
                  }
                />
              </label>
            ))}
          </div>
          <div className="row">
            <button className="primary" disabled={busy}>
              Save record
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                edit();
                err("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          {!d.slug && (
            <div className="row wrap mb-4">
              <button
                disabled={busy}
                className="primary"
                onClick={() => {
                  err("");
                  edit({ row: {} });
                }}
              >
                <Plus />
                Add record
              </button>
              <button disabled={busy} onClick={() => fileInput.current.click()}>
                <Upload />
                Import CSV
              </button>
              <input
                ref={fileInput}
                aria-label="CSV file"
                type="file"
                accept=".csv"
                hidden
                onChange={csv}
              />
              <button
                disabled={busy}
                onClick={() => send({ action: "synthetic", count: 5 })}
              >
                <Dices />
                Generate 5 rows
              </button>
            </div>
          )}
          <div
            tabIndex={0}
            role="region"
            aria-label="Table records"
            className="scroll"
          >
            <table aria-label={t.name + " records"}>
              <thead>
                <tr>
                  {t.columns.map((c) => (
                    <th key={c.name}>{c.name}</th>
                  ))}
                  {!d.slug && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {data?.rows.map((r, i) => {
                  const original = Object.fromEntries(
                    Object.entries(r).map(([k, v]) => [
                      k,
                      value(
                        v,
                        t.columns.find((c) => c.name === k),
                      ),
                    ]),
                  );
                  return (
                    <tr key={i}>
                      {t.columns.map((c) => (
                        <td key={c.name}>{original[c.name] ?? "NULL"}</td>
                      ))}
                      {!d.slug && (
                        <td>
                          <div className="row">
                            <button
                              className="icon"
                              disabled={busy}
                              aria-label="Edit record"
                              title="Edit record"
                              onClick={() =>
                                edit({
                                  original,
                                  row: Object.fromEntries(
                                    Object.entries(original).map(([k, v]) => [
                                      k,
                                      v ?? "NULL",
                                    ]),
                                  ),
                                })
                              }
                            >
                              <Pencil />
                            </button>
                            <button
                              className="icon danger"
                              disabled={busy}
                              aria-label="Delete record"
                              title="Delete record"
                              onClick={() =>
                                confirm("Delete this record?") &&
                                send({ action: "delete", original })
                              }
                            >
                              <Trash2 />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!data && !problem && <Loading label="Loading records…" />}
          {data && !data.rows.length && (
            <Empty icon={Table2} title="No records here">
              {offset
                ? "Go back to the previous page."
                : d.slug
                  ? "This table has no rows."
                  : "Add a record, import CSV or generate sample rows."}
            </Empty>
          )}
          {(offset > 0 || data?.more) && (
            <div className="row mt-4">
              <button disabled={!offset} onClick={() => page(offset - 50)}>
                Previous
              </button>
              {data?.rows.length || 0} rows
              <button disabled={!data?.more} onClick={() => page(offset + 50)}>
                Next
              </button>
            </div>
          )}
        </>
      )}
      <Message
        error={error || problem}
        retry={problem ? () => set(rev + 1) : null}
      />
    </Modal>
  );
}
