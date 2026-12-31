import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  Database,
  Library,
  Terminal,
  Bookmark,
  Settings,
  PanelLeft,
  LogOut,
  Shield,
  Menu,
  ArrowLeft,
} from "lucide-react";
import {
  api,
  useApp,
  useMedia,
  Brand,
  DbIcon,
  Theme,
  Message,
  Loading,
  Modal,
  Reveal,
} from "./shared";

import QuickJump from "./QuickJump";
import "./navigation.css";

const links = [
  ["/home", LayoutGrid, "Overview"],
  ["/play", Terminal, "Query Playground"],
  ["/saved", Bookmark, "Saved Queries"],
  ["/demos", Library, "Demo Databases"],
  ["/mine", Database, "My Databases"],
  ["/settings", Settings, "Settings"],
];
export default function Shell() {
  const { user, setUser, items, error, reload } = useApp(),
    loc = useLocation(),
    studio = loc.pathname.startsWith("/db/");
  const go = useNavigate();
  const entryIndex = useRef(window.history.state?.idx ?? 0);
  const database = studio && items?.find((d) => loc.pathname === "/db/" + d.id);
  function back() {
    // Only go back through entries visited in this signed-in shell.
    if (window.history.state?.idx > entryIndex.current) go(-1);
    else go(studio ? "/play" : "/home", { replace: true });
  }
  const mobile = useMedia("(max-width:820px)"),
    tablet = useMedia("(max-width:1080px)");
  const [open, show] = useState(false),
    [prefs, setPrefs] = useState({}),
    [problem, report] = useState("");
  const group = studio ? "studio" : tablet ? "tablet" : "wide",
    mini = prefs[group] ?? (studio || tablet);
  const nav =
    user.role === "admin"
      ? [...links, ["/admin", Shield, "Administration"]]
      : links;
  const title =
    nav.find(([url]) => url === loc.pathname)?.[2] || "Query Playground";
  useEffect(() => {
    show(false);
    document.title = title + " · Text2Query";
    window.scrollTo(0, 0);
  }, [loc.pathname, title]);
  async function logout() {
    try {
      await api.post("/auth/logout");
      go("/login", { replace: true });
      setUser(null);
    } catch (e) {
      report(e.message);
      show(false);
    }
  }
  const groups = { "/home": "Workspace", "/demos": "Databases" };
  const menu = (
    <nav className="menu" aria-label="Workspace">
      {!mobile && <Brand />}
      {nav.map(([url, Icon, label]) => (
        <Fragment key={url}>
          {groups[url] && <span className="nav-group">{groups[url]}</span>}
          <Link
            to={url}
            title={label}
            aria-label={label}
            aria-current={
              loc.pathname === url
                ? "page"
                : studio && url === "/play"
                  ? "location"
                  : undefined
            }
            onClick={() => show(false)}
          >
            <Icon />
            <span>{label}</span>
          </Link>
        </Fragment>
      ))}
      <button title="Log out" aria-label="Log out" onClick={logout}>
        <LogOut />
        <span>Log out</span>
      </button>
    </nav>
  );
  return (
    <div className={"shell " + (mini && !mobile ? "mini" : "")}>
      <a href="#work" className="skip">
        Skip to workspace
      </a>
      {!mobile
        ? menu
        : open && (
            <Modal
              title="Text2Query"
              variant="drawer"
              close={() => show(false)}
            >
              {menu}
            </Modal>
          )}
      <div className="content">
        <header className="top row between">
          <div className="row">
            <button
              className="icon"
              title="Toggle sidebar"
              aria-label="Toggle sidebar"
              aria-expanded={mobile ? open : !mini}
              onClick={() =>
                mobile ? show(true) : setPrefs({ ...prefs, [group]: !mini })
              }
            >
              {mobile ? <Menu /> : <PanelLeft />}
            </button>
            {loc.pathname !== "/home" && (
              <button
                className="back-link"
                onClick={back}
                aria-label="Back"
                title="Go back"
              >
                <ArrowLeft /> <span>Back</span>
              </button>
            )}
            {database ? (
              <h1 className="row current-database" title={database.name}>
                <DbIcon slug={database.slug} />
                <span>{database.name}</span>
              </h1>
            ) : (
              <span className="current-view">{title}</span>
            )}
          </div>
          <div className="row">
            <QuickJump pages={nav} databases={items} mobile={mobile} />
            {user.role === "admin" && (
              <small className="row">
                <Shield /> Admin
              </small>
            )}
            <Theme />

            <Link
              className="account-link"
              to="/settings"
              title="Account settings"
            >
              <span className="avatar" aria-hidden="true">
                {user.name[0].toUpperCase()}
              </span>
              <span className={mobile ? "sr-only" : "account-name"}>
                {user.name}
              </span>
              <span className="sr-only">Account settings</span>
            </Link>
          </div>
        </header>
        <Message error={problem} />
        <Message error={error} retry={reload} />
        <main id="work" tabIndex={-1}>
          {items ? (
            <Suspense fallback={<Loading label="Opening workspace…" />}>
              <Reveal className={studio ? "studio" : "page"} key={loc.pathname}>
                <Outlet />
              </Reveal>
            </Suspense>
          ) : (
            !error && <Loading label="Loading databases…" />
          )}
        </main>
      </div>
    </div>
  );
}
