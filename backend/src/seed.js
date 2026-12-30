import { env, pool, Admin, db, Schema, Demo } from "./db.js";
import { demos } from "../../datasets/demos.js";
import { replace, locked } from "./storage.js";
import { credentials, createLogin } from "./auth.js";
try {
  if (env.ADMIN_EMAIL) {
    const { email, name, password } = credentials.parse({
      name: "Administrator",
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    const existing = await Admin.findOne({ where: { email } });
    if (!existing) await createLogin(Admin, { name, email, password });
  }
  for (const d of demos) {
    if (await Demo.findOne({ where: { slug: d.slug } })) continue;
    const schema = await Schema.create({
      name: d.name,
      description: d.description,
      domain: d.slug,
    });
    try {
      await locked(schema.id, (c) => replace(c, schema, d.tables, true));
      await Demo.create({
        schemaId: schema.id,
        slug: d.slug,
        examples: d.examples,
      });
      console.log("Seeded", d.name);
    } catch (e) {
      await schema.destroy();
      throw e;
    }
  }
} finally {
  await pool.end();
  await db.close();
}
