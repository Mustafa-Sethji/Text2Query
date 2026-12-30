import app from "./app.js";
import { db, env } from "./db.js";
await db.authenticate();
app.listen(Number(env.API_PORT || 5000), env.API_HOST || "127.0.0.1", () =>
  console.log("Text2Query API ready"),
);
