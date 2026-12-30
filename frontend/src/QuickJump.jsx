import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { DbIcon, Modal, shortcut } from "./shared";

function Destinations({ pages, databases, close }) {
  const [filter, setFilter] = useState("");
  const input = useRef(null);
  const results = useRef(null);
  const matches = (name) =>
    name.toLowerCase().includes(filter.trim().toLowerCase());
  const links = pages.filter(([, , name]) => matches(name));
  const items = databases.filter((item) => matches(item.name));
  const count = links.length + items.length;

  function navigate(e) {
    if (e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" && e.target === input.current) {
      e.preventDefault();
      results.current.querySelector("a")?.click();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const order = [input.current, ...results.current.querySelectorAll("a")];
    const index = order.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
    order[(index + order.length) % order.length].focus();
  }
  return (
    <div onKeyDown={navigate}>
      <div className="searchbox">
        <Search />
        <input
          ref={input}
          data-initial-focus
          name="destination"
          type="search"
          autoComplete="off"
          placeholder="Search pages and databases…"
          aria-label="Search pages and databases"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <p role="status" className={count ? "sr-only" : "py-4"}>
        {count
          ? count + " destinations"
          : "No matches. Try a page or database name."}
      </p>
      <div className="jump-results" ref={results}>
        {links.map(([to, Icon, name]) => (
          <Link key={to} to={to} onClick={close}>
            <Icon />
            {name}
            <ArrowRight />
          </Link>
        ))}
        {items.length > 0 && <h3>Databases</h3>}
        {items.map((db) => (
          <Link key={db.id} to={"/db/" + db.id} onClick={close}>
            <DbIcon slug={db.slug} />
            {db.name}
            <ArrowRight />
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function QuickJump({ pages, databases, mobile }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function onKey(e) {
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== "k" ||
        e.defaultPrevented ||
        e.altKey ||
        e.shiftKey ||
        e.isComposing ||
        e.target.closest?.(
          "input,textarea,select,[contenteditable],.monaco-editor",
        ) ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      setOpen(true);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const close = () => setOpen(false);
  return (
    <>
      <button
        className="jump"
        type="button"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+k Control+k"
        onClick={() => setOpen(true)}
      >
        <Search />
        <span className={mobile ? "sr-only" : undefined}>Quick jump</span>
        <kbd aria-hidden="true">{shortcut} K</kbd>
      </button>
      {open && (
        <Modal title="Quick jump" variant="jump-dialog" close={close}>
          <Destinations
            pages={pages}
            databases={databases || []}
            close={close}
          />
        </Modal>
      )}
    </>
  );
}
