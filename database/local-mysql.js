// Optional native instance for Macs with the Oracle MySQL distribution.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, chmodSync } from "node:fs";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";
const root = fileURLToPath(new URL("../", import.meta.url));
dotenv.config({ path: root + ".env", quiet: true });
const local = root + ".local";
const socketPath = local + "/db.sock";
const base = process.env.MYSQL_BASEDIR || "/usr/local/mysql";
const datadir = local + "/mysql-test";
if (
  process.env.DB_SOCKET !== socketPath ||
  !process.env.DB_PASSWORD ||
  process.env.DB_USER !== "root"
)
  throw Error(
    "Set DB_SOCKET to " +
      socketPath +
      " and configure DB_USER=root with a generated password.",
  );
const connect = (password) =>
  mysql.createConnection({ socketPath, user: "root", password });
const run = (args) => {
  const result = spawnSync(
    base + "/bin/mysqld",
    [
      "--no-defaults",
      "--basedir=" + base,
      "--datadir=" + datadir,
      "--secure-file-priv=NULL",
      ...args,
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0)
    throw Error("MySQL did not start. Check " + local + "/mysql.log");
};
const password = process.env.DB_PASSWORD;
if (process.argv[2] === "stop") {
  const c = await connect(password);
  await c.query("SHUTDOWN");
  await c.end();
} else {
  mkdirSync(local, { recursive: true });
  chmodSync(local, 0o700);
  const fresh = !existsSync(datadir);
  if (fresh) run(["--initialize-insecure"]);
  if (!existsSync(socketPath))
    run([
      "--daemonize",
      "--skip-networking",
      "--mysqlx=OFF",
      "--local-infile=OFF",
      "--socket=" + socketPath,
      "--pid-file=" + local + "/db.pid",
      "--log-error=" + local + "/mysql.log",
    ]);
  const c = await connect(fresh ? "" : password);
  try {
    if (fresh)
      await c.query("ALTER USER CURRENT_USER() IDENTIFIED BY ?", [password]);
    console.log("Local MySQL ready");
  } finally {
    await c.end();
  }
}
