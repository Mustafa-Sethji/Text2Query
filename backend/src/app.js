import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import cookies from "cookie-parser";
import { ZodError } from "zod";
import { env, fail } from "./db.js";
import authRoutes, { auth, admin } from "./auth.js";
import databases from "./databases.js";
import queries, { preview } from "./queries.js";
import adminRoutes from "./admin.js";
const app = express();
const origin = env.WEB_ORIGIN || "http://localhost:5173";
app.use(
  helmet(),
  cors({ origin, credentials: true }),
  cookies(),
  express.json({ limit: "3mb" }),
);
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  req.body ??= {};
  if (
    req.method !== "GET" &&
    req.headers.origin &&
    req.headers.origin !== origin
  )
    fail("Origin denied", 403);
  next();
});
app.use(
  rateLimit({
    limit: 300,
    windowMs: 60000,
    message: { error: "Please slow down" },
  }),
);
app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/preview", preview);
app.use("/api", auth);
app.use("/api/databases", databases);
app.use("/api/query", queries);
app.use("/api/admin", admin, adminRoutes);
app.use((req, res) => res.status(404).json({ error: "Not found" }));
app.use((error, req, res, next) => {
  if (error instanceof ZodError)
    return res.status(400).json({
      error: error.issues
        .map((i) => i.path.join(".") + " " + i.message)
        .join(", "),
    });
  if (error.name === "SequelizeUniqueConstraintError")
    return res
      .status(409)
      .json({
        error: error.errors?.some((item) => item.path === "email")
          ? "That email is already in use for this account type."
          : "That database name is already in use.",
      });
  if (!error.status)
    console.error(
      error.name,
      error.code || error.original?.code,
      error.stack?.split("\n").slice(1, 3),
    );
  res.status(error.status || 500).json({
    error:
      error.status && !error.type ? error.message : "Unable to process request",
  });
});
export default app;
