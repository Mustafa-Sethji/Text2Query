import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const secret = () => randomBytes(32).toString("hex");
const config = readFileSync(
  new URL("../.env.example", import.meta.url),
  "utf8",
).replace(
  /^(JWT_SECRET|SERVICE_TOKEN|READER_SECRET|DB_PASSWORD|ADMIN_PASSWORD)=$/gm,
  (_, key) => key + "=" + secret(),
);
writeFileSync(new URL("../.env", import.meta.url), config, {
  flag: "wx",
  mode: 0o600,
});
