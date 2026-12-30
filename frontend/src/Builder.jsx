import { useState, useEffect, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Position,
  Handle,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Table2,
  KeyRound,
  Link2,
  Plus,
  Pencil,
  Trash2,
  Download,
  LayoutGrid,
  Rows3,
  X,
} from "lucide-react";
import { api, Modal, Message, Field, Copy, download, useApp } from "./shared";
const types =
  "INT BIGINT FLOAT DOUBLE DECIMAL VARCHAR CHAR TEXT BOOLEAN DATE DATETIME TIMESTAMP JSON".split(
    " ",
  );
const uid = () => crypto.randomUUID();
const fresh = (id = false) => ({
  name: id ? "id" : "",
  type: "INT",
  size: "",
  pk: id,
  required: id,
  auto: id,
  keyId: uid(),
});
const place = (i, h = 330) => ({ x: (i % 3) * 355, y: Math.floor(i / 3) * h });
function available(tables) {
  for (let i = 0; ; i++) {
    const p = place(i);
    if (
      !tables.some(
        (t) =>
          Math.abs(t.position.x - p.x) < 285 &&
          t.position.y < p.y + 285 &&
          p.y < t.position.y + t.columns.length * 36 + 80,
      )
    )
      return p;
  }
}
function Node({ data: { t, edit, records, remove } }) {
  return (
    <div className="node">
      <div className="row between">
        <strong>
          <Table2 /> {t.name}
        </strong>
        <div className="row gap-1 nodrag">
          <button
            aria-label="Records"
            title="Records"
            onClick={() => records(t)}
          >
            <Rows3 />
          </button>
          {edit && (
            <>
              <button
                aria-label="Edit table"
                title="Edit table"
                onClick={() => edit(t)}
              >
                <Pencil />
              </button>
              <button
                aria-label="Delete table"
                title="Delete table"
                onClick={() => remove(t)}
              >
                <Trash2 />
              </button>
            </>
          )}
        </div>
      </div>
      {t.columns.map((c) => (
        <div
          className="row between relative"
          key={c.name}
          title={c.description}
        >
          <Handle type="target" position={Position.Left} id={"to-" + c.name} />
          <code>
            {c.pk && <KeyRound />}
            {c.ref && <Link2 />} {c.name}
          </code>
          <small>
            {c.type}
            {c.size && "(" + c.size + ")"}
          </small>
          <Handle
            type="source"
            position={Position.Right}
            id={"from-" + c.name}
          />
        </div>
      ))}
    </div>
  );
}
const nodeTypes = { table: Node };
function TableForm({ initial, tables, save, busy }) {
  const [t, set] = useState(initial);
  function patch(i, change) {
    set({
      ...t,
      columns: t.columns.map((c, j) => (i === j ? { ...c, ...change } : c)),
    });
  }
  function submit(e) {
    e.preventDefault();
    const updated = tables.some((x) => x.keyId === t.keyId)
      ? tables.map((x) => (x.keyId === t.keyId ? t : x))
      : [...tables, t];
    const removed = initial.columns.filter(
      (c) => !t.columns.some((x) => x.keyId === c.keyId),
    );
    if (
      removed.length &&
      !confirm(
        "Remove these columns and their values? " +
          removed.map((c) => c.name).join(", "),
      )
    )
      return;
    save(
      updated.map((x) => ({
        ...x,
        columns: x.columns.map((c) => {
          if (c.ref?.table !== initial.name) return c;
          const old = initial.columns.find((y) => y.name === c.ref.column),
            next = t.columns.find((y) => y.keyId === old?.keyId);
          return {
            ...c,
            ref: { table: t.name, column: next?.name || c.ref.column },
          };
        }),
      })),
    );
  }
  return (
    <form className="form" onSubmit={submit}>
      <div className="pair">
        <Field
          label="Table name"
          required
          value={t.name}
          onChange={(e) => set({ ...t, name: e.target.value })}
        />
        <Field
          label="Description"
          value={t.description || ""}
          onChange={(e) => set({ ...t, description: e.target.value })}
        />
      </div>
      {t.columns.map((c, i) => (
        <div className="colform" key={c.keyId}>
          <div className="row wrap">
            <input
              required
              placeholder="Column name"
              aria-label="Column name"
              value={c.name}
              onChange={(e) => patch(i, { name: e.target.value })}
            />
            <select
              aria-label="Column type"
              value={c.type}
              onChange={(e) =>
                patch(i, {
                  type: e.target.value,
                  size:
                    { CHAR: "1", VARCHAR: "255", DECIMAL: "10,2" }[
                      e.target.value
                    ] || "",
                })
              }
            >
              {types.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            {["VARCHAR", "CHAR", "DECIMAL"].includes(c.type) && (
              <input
                required
                aria-label="Column size"
                placeholder="Size"
                value={c.size}
                onChange={(e) => patch(i, { size: e.target.value })}
              />
            )}
            <input
              aria-label="Column default"
              placeholder="Default"
              value={c.defaultValue ?? ""}
              onChange={(e) =>
                patch(i, { defaultValue: e.target.value || null })
              }
            />
            <input
              aria-label="Column description"
              placeholder="Description"
              value={c.description || ""}
              onChange={(e) => patch(i, { description: e.target.value })}
            />
            <button
              type="button"
              className="icon"
              aria-label="Remove column"
              title="Remove column"
              disabled={t.columns.length === 1}
              onClick={() =>
                set({ ...t, columns: t.columns.filter((x) => x !== c) })
              }
            >
              <Trash2 />
            </button>
          </div>
          <div className="row wrap mt-3">
            {Object.entries({
              pk: "Primary",
              uniqueKey: "Unique",
              required: "Not null",
              auto: "Auto increment",
            }).map(([key, label]) => (
              <label className="row" key={key}>
                <input
                  type="checkbox"
                  checked={!!c[key]}
                  onChange={(e) =>
                    patch(i, {
                      [key]: e.target.checked,
                      ...(key === "pk" && e.target.checked
                        ? { required: true }
                        : {}),
                    })
                  }
                />
                {label}
              </label>
            ))}
            {c.ref && (
              <button type="button" onClick={() => patch(i, { ref: null })}>
                {c.ref.table}.{c.ref.column}
                <X />
              </button>
            )}
          </div>
        </div>
      ))}
      <div className="row between">
        <button
          type="button"
          onClick={() => set({ ...t, columns: [...t.columns, fresh()] })}
        >
          <Plus />
          Add column
        </button>
        <button disabled={busy} className="primary">
          Save table
        </button>
      </div>
    </form>
  );
}
function Relationship({ tables, initial, save, busy }) {
  const [a, A] = useState(initial.a || tables[0].name),
    [b, B] = useState(initial.b || tables.at(-1).name),
    [x, X] = useState(initial.x || ""),
    [y, Y] = useState(initial.y || ""),
    [kind, K] = useState("Many to one"),
    [junction, J] = useState("");
  const left = tables.find((t) => t.name === a),
    right = tables.find((t) => t.name === b),
    many = kind === "Many to many";
  const source = left.columns.find((c) => c.name === x),
    target = right.columns.find((c) => c.name === y);
  const eligible = (t, c) =>
    c.uniqueKey || (c.pk && t.columns.filter((k) => k.pk).length === 1);
  function submit(e) {
    e.preventDefault();
    if (many) {
      const columns = [source, target].map((c, i) => ({
        ...fresh(),
        name: (i ? "right_" : "left_") + c.name,
        type: c.type,
        size: c.size,
        pk: true,
        required: true,
        ref: { table: i ? b : a, column: c.name },
      }));
      save([
        ...tables,
        { name: junction, keyId: uid(), position: available(tables), columns },
      ]);
    } else
      save(
        tables.map((t) =>
          t === left
            ? {
                ...t,
                columns: t.columns.map((c) =>
                  c === source
                    ? {
                        ...c,
                        uniqueKey: kind === "One to one" || c.uniqueKey,
                        ref: { table: b, column: y },
                      }
                    : c,
                ),
              }
            : t,
        ),
      );
  }
  return (
    <form className="form" onSubmit={submit}>
      <label>
        Relationship
        <select
          value={kind}
          onChange={(e) => {
            K(e.target.value);
            X("");
            Y("");
          }}
        >
          {["Many to one", "One to one", "Many to many"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {[left, right].map((t, i) => (
        <div className="pair" key={i}>
          <label>
            {i ? "Referenced table" : "Source table"}
            <select
              value={t.name}
              onChange={(e) => {
                (i ? B : A)(e.target.value);
                if (!i) X("");
                Y("");
              }}
            >
              {tables.map((v) => (
                <option key={v.name}>{v.name}</option>
              ))}
            </select>
          </label>
          <label>
            Column
            <select
              required
              value={i ? y : x}
              onChange={(e) => {
                (i ? Y : X)(e.target.value);
                if (!i) Y("");
              }}
            >
              <option value="">Select column</option>
              {t.columns
                .filter((c) =>
                  i
                    ? eligible(t, c) &&
                      (many ||
                        (c.type === source?.type && c.size === source.size))
                    : many
                      ? eligible(t, c)
                      : !c.auto,
                )
                .map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} · {c.type}
                  </option>
                ))}
            </select>
          </label>
        </div>
      ))}
      {many ? (
        <Field
          required
          label="Junction table name"
          value={junction}
          onChange={(e) => J(e.target.value)}
        />
      ) : (
        <p>
          Each source row points to one referenced key. One to one also makes
          the source unique.
        </p>
      )}
      <button
        className="primary"
        disabled={
          busy ||
          !source ||
          !target ||
          (!many &&
            (source.auto ||
              !eligible(right, target) ||
              source.type !== target.type ||
              source.size !== target.size))
        }
      >
        Add relationship
      </button>
    </form>
  );
}
export default function Builder({ d, update, records }) {
  const [modal, open] = useState(),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    { dark } = useApp(),
    flow = useRef(),
    fitTimer = useRef();
  useEffect(() => () => clearTimeout(fitTimer.current), []);
  const [nodes, set, onChange] = useNodesState([]);
  const ts = d.tables,
    custom = !d.slug;
  function dialog(m) {
    err("");
    open(m);
  }
  useEffect(() => {
    set(
      ts.map((t) => ({
        id: t.name,
        type: "table",
        position: t.position,
        data: {
          t,
          edit: custom ? (table) => dialog({ table }) : null,
          records,
          remove: (table) => {
            if (confirm("Delete " + table.name + " and all its records?"))
              save(ts.filter((x) => x !== table));
          },
        },
      })),
    );
    const frame = setTimeout(
      () => flow.current?.fitView({ padding: 0.18, maxZoom: 1 }),
      80,
    );
    return () => clearTimeout(frame);
  }, [ts]);
  const positions = new Map(nodes.map((n) => [n.id, n.position.x]));
  const edges = ts.flatMap((t) =>
    t.columns
      .filter((c) => c.ref)
      .map((c) => {
        const reverse = positions.get(t.name) > positions.get(c.ref.table);
        const one =
          c.uniqueKey || (c.pk && t.columns.filter((y) => y.pk).length === 1);
        return {
          id: t.name + "." + c.name,
          source: reverse ? c.ref.table : t.name,
          sourceHandle: "from-" + (reverse ? c.ref.column : c.name),
          target: reverse ? t.name : c.ref.table,
          targetHandle: "to-" + (reverse ? c.name : c.ref.column),

          type:
            positions.get(t.name) === positions.get(c.ref.table)
              ? "smoothstep"
              : "default",
          label: one ? "1 : 1" : reverse ? "1 : N" : "N : 1",
          style: { stroke: "var(--accent)", strokeWidth: 2 },
        };
      }),
  );
  async function save(tables) {
    wait(true);
    err("");
    try {
      await api.put("/databases/" + d.id + "/schema", {
        tables,
        revision: d.revision,
      });
      await update();
      dialog();
    } catch (e) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  async function layout(list) {
    if (custom)
      try {
        const positions = list.map((n) => ({
          keyId: ts.find((t) => t.name === n.id).keyId,
          position: n.position,
        }));
        await api.patch("/databases/" + d.id + "/layout", {
          revision: d.revision,
          positions,
        });
        for (const p of positions)
          ts.find((t) => t.keyId === p.keyId).position = p.position;
      } catch (e) {
        err(e.message);
      }
  }
  function auto() {
    const h = 140 + Math.max(...ts.map((t) => t.columns.length)) * 38;
    const next = nodes.map((n, i) => ({ ...n, position: place(i, h) }));
    set(next);
    layout(next);
    clearTimeout(fitTimer.current);
    fitTimer.current = setTimeout(
      () => flow.current?.fitView({ maxZoom: 1 }),
      50,
    );
  }
  return (
    <>
      <div className="row wrap mb-3">
        {custom && (
          <>
            <button
              className="primary"
              onClick={() =>
                dialog({
                  table: {
                    name: "",
                    keyId: uid(),
                    position: available(ts),
                    columns: [fresh(true)],
                  },
                })
              }
            >
              <Plus />
              Add table
            </button>
            <button
              disabled={!ts.length}
              onClick={() => dialog({ relation: {} })}
            >
              <Link2 />
              Relationship
            </button>
          </>
        )}
        <button disabled={!ts.length} onClick={auto}>
          <LayoutGrid />
          Auto layout
        </button>
        <button disabled={!ts.length} onClick={() => dialog({ ddl: true })}>
          <Download />
          Export SQL
        </button>
      </div>
      {!modal && <Message error={error} />}
      <div className="diagram">
        {!ts.length && <p>Add a table to start your diagram.</p>}
        <ReactFlow
          colorMode={dark ? "dark" : "light"}
          onInit={(f) => (flow.current = f)}
          nodes={nodes}
          onNodesChange={onChange}
          edges={edges}
          nodeTypes={nodeTypes}
          nodesConnectable={custom}
          onNodeDragStop={(_, n) => layout([n])}
          deleteKeyCode={null}
          onConnect={(c) =>
            dialog({
              relation: {
                a: c.source,
                b: c.target,
                x: c.sourceHandle.slice(5),
                y: c.targetHandle.slice(3),
              },
            })
          }
          fitView
        >
          <Background />
          <Controls />
          <MiniMap pannable zoomable />
        </ReactFlow>
      </div>
      {modal && (
        <Modal
          wide={!modal.relation}
          title={
            modal.table
              ? "Table editor"
              : modal.ddl
                ? "MySQL schema"
                : "Define relationship"
          }
          close={() => dialog()}
        >
          {modal.table ? (
            <TableForm
              initial={modal.table}
              tables={ts}
              save={save}
              busy={busy}
            />
          ) : modal.relation ? (
            <Relationship
              tables={ts}
              initial={modal.relation}
              save={save}
              busy={busy}
            />
          ) : (
            <>
              <div className="row mb-3">
                <Copy value={d.ddl} />
                <button onClick={() => download(d.name + ".sql", d.ddl)}>
                  Download .sql
                </button>
              </div>
              <pre>{d.ddl}</pre>
            </>
          )}
          <Message error={error} />
        </Modal>
      )}
    </>
  );
}
