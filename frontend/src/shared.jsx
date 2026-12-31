import axios from "axios";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useId,
} from "react";
import { Link } from "react-router-dom";
import {
  Database,
  MessageSquareText,
  ShoppingBag,
  HeartPulse,
  Plane,
  Monitor,
  GraduationCap,
  Trophy,
  ChevronRight,
  X,
  Copy as CopyIcon,
  Check,
  Sun,
  Moon,
  AlertCircle,
} from "lucide-react";
import { m, useReducedMotion } from "framer-motion";
export const api = axios.create({ baseURL: "/api" });
api.interceptors.response.use(
  (r) => r.data,
  (e) => {
    if (e.response?.status === 401 && !e.config.url.startsWith("/auth"))
      window.dispatchEvent(new Event("expired"));
    const error = new Error(
      e.response?.data?.error ||
        "Couldn’t reach Text2Query. Check the connection and try again.",
    );
    error.status = e.response?.status;
    throw error;
  },
);
export const Context = createContext(null);
export const useApp = () => useContext(Context);
export function useMedia(query) {
  const [on, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => set(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return on;
}
export function useLoad(url, rev = 0) {
  const [state, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    if (url)
      api
        .get(url, { signal: controller.signal })
        .then((data) => {
          if (!controller.signal.aborted) set({ url, rev, data });
        })
        .catch((e) => {
          if (!controller.signal.aborted) set({ url, rev, error: e.message });
        });
    return () => controller.abort();
  }, [url, rev]);
  const ready = state.url === url && state.rev === rev;
  return [
    ready ? state.data : null,
    ready ? state.error : "",
    (value) =>
      set((old) => ({
        url,
        rev,
        data: typeof value === "function" ? value(old.data) : value,
      })),
  ];
}
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="Text2Query home" translate="no">
      <img src="/mark.svg" width="36" height="36" alt="" />
      <span>Text2Query</span>
    </Link>
  );
}
export function Theme() {
  const { dark, toggle } = useApp();
  return (
    <button
      className="icon"
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title="Toggle color mode"
      onClick={toggle}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
export function Modal({ title, close, children, wide = false, variant = "" }) {
  const ref = useRef(null),
    label = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    dialog.querySelector("[data-initial-focus]")?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""} ${variant}`}
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <div className="row between modal-top">
        <h2 id={label}>{title}</h2>
        <button
          type="button"
          className="icon"
          title="Close"
          aria-label="Close"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Copy({ value }) {
  const [notice, set] = useState(""),
    timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      set("Copied");
    } catch {
      set("Select the text to copy it manually.");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set(""), 2400);
  }
  return (
    <span className="clipboard">
      <button
        type="button"
        title="Copy SQL"
        aria-label="Copy SQL"
        disabled={!value}
        className="icon"
        onClick={copy}
      >
        {notice === "Copied" ? <Check /> : <CopyIcon />}
      </button>
      <span role="status">{notice}</span>
    </span>
  );
}
export function download(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function DbIcon({ slug }) {
  const I =
    {
      health: HeartPulse,
      sales: Monitor,
      flight: Plane,
      sport: Trophy,
      education: GraduationCap,
      shop: ShoppingBag,
    }[slug] || Database;
  return (
    <span className={"dbicon " + (slug || "custom")}>
      <I />
    </span>
  );
}
export function Cards({ items, details = false }) {
  return (
    <div className={"db-list " + (details ? "detailed" : "")}>
      {items.map((d) => (
        <Link className="dbcard" key={d.id} to={"/db/" + d.id}>
          <DbIcon slug={d.slug} />
          <div>
            <strong>{d.name}</strong>
            {details && (
              <p>{d.description || d.domain || "Personal database"}</p>
            )}
          </div>
          <small>
            {d.count} {d.count === 1 ? "table" : "tables"}
          </small>
          {details ? (
            <span className="explore-action">
              Explore <ChevronRight />
            </span>
          ) : (
            <ChevronRight />
          )}
        </Link>
      ))}
    </div>
  );
}
export function Message({ error, retry }) {
  return error ? (
    <div className="error row wrap" role="alert">
      <AlertCircle />
      <span>{error}</span>
      {retry && (
        <button type="button" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  ) : null;
}
export function Loading({ label = "Loading…" }) {
  return (
    <div className="loading" role="status">
      <span className="boot" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {label}
    </div>
  );
}
export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon />}
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}
export function Field({ label, ...props }) {
  return (
    <label>
      {label}
      <input
        autoComplete="off"
        spellCheck={props.type === "email" ? false : undefined}
        {...props}
      />
    </label>
  );
}
export function PageTitle({ title, children }) {
  return (
    <header className="page-title row between wrap">
      <h1>{title}</h1>
      {children && <div className="row wrap">{children}</div>}
    </header>
  );
}
export function Reveal({ children, className }) {
  const still = useReducedMotion();
  return (
    <m.div
      className={className}
      initial={still ? false : { opacity: 0.35, y: 7 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.19, 1, 0.22, 1] }}
    >
      {children}
    </m.div>
  );
}
export const shortcut = /Mac|iPad|iPhone/.test(navigator.platform)
  ? "⌘"
  : "Ctrl";
export function QuestionField({
  value,
  onChange,
  submit,
  disabled,
  minLength = 2,
  maxLength = 2000,
  children,
  id = "question",
  placeholder = "Type your question in plain English…",
}) {
  const ref = useRef(null);
  return (
    <div className="question-field">
      <div className="row between wrap">
        <label htmlFor={id}>
          <MessageSquareText aria-hidden="true" />
          Your question
        </label>
        {children}
      </div>
      <div className="input-frame">
        <textarea
          ref={ref}
          id={id}
          name={id}
          rows={3}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          value={value}
          disabled={disabled}
          autoComplete="off"
          placeholder={placeholder}
          maxLength={maxLength}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              (e.metaKey || e.ctrlKey) &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              if (value.trim().length >= minLength) submit();
            }
          }}
          onChange={(e) => onChange(e.target.value)}
        />
        {value && !disabled && (
          <button
            type="button"
            className="icon clear"
            title="Clear question"
            aria-label="Clear question"
            onClick={() => {
              onChange("");
              ref.current.focus();
            }}
          >
            <X />
          </button>
        )}
      </div>
    </div>
  );
}
