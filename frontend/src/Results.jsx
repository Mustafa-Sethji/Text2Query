import { lazy, Suspense, useState } from "react";
import {
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  Download,
  Table2,
} from "lucide-react";
import Papa from "papaparse";
import { download, Loading, Empty } from "./shared";
const Chart = lazy(() => import("./Chart"));
const display = (x) =>
  x == null ? "NULL" : typeof x === "object" ? JSON.stringify(x) : String(x);
function compare(a, b) {
  if (
    a != null &&
    b != null &&
    a !== "" &&
    b !== "" &&
    Number.isFinite(+a) &&
    Number.isFinite(+b)
  )
    return Number(a) - Number(b);
  return display(a).localeCompare(display(b), undefined, { numeric: true });
}
export default function Results({ data }) {
  const [q, search] = useState(""),
    [sort, order] = useState({}),
    [page, set] = useState(0),
    [mode, show] = useState("Table");
  if (!data)
    return (
      <Empty icon={Table2} title="No results yet">
        Choose Run query in the SQL editor or Run in chat to see rows here.
      </Empty>
    );
  const { columns, rows, duration, truncated } = data;
  const list = rows.filter((r) =>
    r.some((v) => display(v).toLowerCase().includes(q.toLowerCase())),
  );
  if (sort.i != null)
    list.sort((a, b) => compare(a[sort.i], b[sort.i]) * sort.dir);
  const chartable =
    columns.length === 2 &&
    list.length >= 2 &&
    list.length <= 50 &&
    !/(^id$|_id$)/i.test(columns[1]) &&
    list.every(
      ([x, y]) =>
        x != null && y != null && y !== "" && Number.isFinite(Number(y)),
    ) &&
    new Set(list.map((r) => r[0])).size === list.length;
  const chart = list.map(([label, value]) => ({
    label: display(label),
    value: +value,
  }));
  const modes = ["Table"];
  if (chartable) {
    modes.push("Bar");
    if (chart.every((r) => /^\d+(?:-\d+)*$/.test(r.label))) modes.push("Line");
    if (
      list.length <= 8 &&
      chart.every((r) => r.value >= 0) &&
      chart.some((r) => r.value > 0)
    )
      modes.push("Pie");
  }
  return (
    <div className="results">
      <div className="row wrap">
        <input
          type="search"
          aria-label="Search results"
          name="results"
          autoComplete="off"
          placeholder="Search results…"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            set(0);
            show("Table");
          }}
        />
        {chartable && (
          <select
            name="visualization"
            aria-label="Visualization"
            value={mode}
            onChange={(e) => show(e.target.value)}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        )}
        <button
          disabled={!list.length}
          onClick={() =>
            download(
              "results.csv",
              Papa.unparse(
                { fields: columns, data: list.map((r) => r.map(display)) },
                { escapeFormulae: true },
              ),
            )
          }
        >
          <Download />
          CSV
        </button>
      </div>
      <p role="status">
        {list.length} of {rows.length} rows · {duration} ms{" "}
        {truncated ? "· Row limit reached" : ""}
      </p>
      {mode === "Table" ? (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label="Query rows"
            className="scroll"
          >
            <table aria-label="Query results">
              <thead>
                <tr>
                  {columns.map((c, i) => (
                    <th
                      key={i}
                      aria-sort={
                        i === sort.i
                          ? sort.dir === 1
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button
                        onClick={() => {
                          order({ i, dir: sort.i === i ? -sort.dir : 1 });
                          set(0);
                        }}
                      >
                        {c}
                        {i !== sort.i ? (
                          <ArrowUpDown />
                        ) : sort.dir === 1 ? (
                          <ArrowUp />
                        ) : (
                          <ArrowDown />
                        )}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.slice(page * 12, page * 12 + 12).map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j}>{display(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!list.length && (
            <Empty
              icon={Table2}
              title={q ? "No matching rows" : "The query returned no rows"}
            >
              {q
                ? "Try a different search."
                : "Check the query filters and run it again."}
            </Empty>
          )}
          {list.length > 12 && (
            <div className="row mt-4">
              <button disabled={!page} onClick={() => set(page - 1)}>
                Previous
              </button>
              {page + 1}
              <button
                disabled={(page + 1) * 12 >= list.length}
                onClick={() => set(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <Suspense fallback={<Loading label="Loading chart…" />}>
          <Chart chart={chart} mode={mode} columns={columns} />
        </Suspense>
      )}{" "}
    </div>
  );
}
