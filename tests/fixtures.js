import { randomUUID } from "node:crypto";
import { Account, Admin } from "../backend/src/db.js";
import { createLogin } from "../backend/src/auth.js";

// Real local logins should never be needed or signed out by the test suite.
export async function createTestAdmin() {
  const credentials = {
    email: randomUUID() + "@example.test",
    password: randomUUID(),
    role: "admin",
  };
  const account = await createLogin(Admin, {
    ...credentials,
    name: "Test admin",
  });
  return {
    credentials,
    remove: () => Account.destroy({ where: { id: account.id } }),
  };
}
