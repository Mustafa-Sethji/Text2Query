import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { Account, Admin, User, db, env, expose, fail } from "./db.js";
const profile = z.object({
  name: z.string().trim().min(1).max(90),
  email: z.string().trim().email().max(255).toLowerCase(),
});
export const credentials = profile.extend({
  password: z
    .string()
    .min(10)
    .refine((p) => Buffer.byteLength(p) <= 72, "Use at most 72 bytes"),
});
const cookie = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api",
};
const issue = (res, user) => {
  const token = jwt.sign({ v: user.version, role: user.role }, env.JWT_SECRET, {
    subject: String(user.id),
    expiresIn: "8h",
    issuer: "text2query",
  });
  return res
    .cookie("t2q", token, { ...cookie, maxAge: 28800000 })
    .json(expose(user));
};
export async function auth(req, res, next) {
  let data;
  try {
    data = jwt.verify(req.cookies.t2q, env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "text2query",
    });
  } catch {
    fail("Sign in to continue", 401);
  }
  if (data.role !== "admin" && data.role !== "user")
    fail("Please sign in again", 401);
  const model = data.role === "admin" ? Admin : User;
  const user = await model.findByPk(data.sub);
  if (!user?.active || user.version !== data.v)
    fail("Session expired or account inactive", 401);
  req.user = user;
  next();
}
export function admin(req, res, next) {
  if (req.user.role !== "admin") fail("Administrator access required", 403);
  next();
}
const router = Router();
const limit = rateLimit({
  windowMs: 900000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Please try again in 15 minutes" },
});
// Only trusted seed code passes the administrator model. HTTP registration
// always allocates an ordinary user, even if the request contains a role.
export async function createLogin(model, input) {
  const { name, email, password } = credentials.parse(input);
  const passwordHash = await bcrypt.hash(password, 12);
  return db.transaction(async (transaction) => {
    const account = await Account.create({}, { transaction });
    return model.create(
      { id: account.id, name, email, passwordHash },
      { transaction },
    );
  });
}
router.post("/register", limit, async (req, res) => {
  issue(res.status(201), await createLogin(User, req.body));
});
router.post("/login", limit, async (req, res) => {
  const { email, password, role } = credentials
    .pick({ email: true, password: true })
    .extend({ role: z.enum(["user", "admin"]).default("user") })
    .parse(req.body);
  const model = role === "admin" ? Admin : User;
  const user = await model.unscoped().findOne({ where: { email } });
  if (!user?.active || !(await bcrypt.compare(password, user.passwordHash)))
    fail("Invalid credentials or inactive account", 401);
  issue(res, user);
});
router.get("/me", auth, (req, res) => res.json(expose(req.user)));
router.put("/me", auth, async (req, res) => {
  const info = profile
    .extend({
      currentPassword: z.string().min(1),
      password: credentials.shape.password.optional(),
    })
    .parse(req.body);
  const user = await req.user.constructor.unscoped().findByPk(req.user.id);
  if (!(await bcrypt.compare(info.currentPassword, user.passwordHash)))
    fail("Incorrect password", 403);
  await user.update({
    name: info.name,
    email: info.email,
    version: user.version + 1,
    ...(info.password
      ? { passwordHash: await bcrypt.hash(info.password, 12) }
      : {}),
  });
  issue(res, user);
});
router.post("/logout", auth, async (req, res) => {
  await req.user.increment("version");
  res.clearCookie("t2q", cookie).json({ ok: true });
});
export default router;
