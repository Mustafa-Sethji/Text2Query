# Architecture and API

## Service boundaries

```text
React / Vite ── /api ── Express ── Sequelize ── application metadata
                          │
                          ├── mysql2 ── per-schema databases and readers
                          │
                          └── FastAPI ── local MiniLM / Ollama / SQLGlot
```

The frontend uses React Router, Axios, Tailwind, self-hosted Manrope, Framer Motion and Lucide. The public pages load a Three.js computer on demand and use a WebP still for reduced motion or unavailable WebGL. The workspace loads React Flow, Monaco with local SQL language support and worker, and Recharts on demand. No editor CDN or model API key is required.

**Identity.** Migration 003 moves administrator profiles and credentials to `admins` and regular profiles and credentials to `users`. Each table enforces its own unique email and allows repeated display names. The shared `accounts` table allocates a different numeric ID for every login in a transaction. It stores only IDs and timestamps. Existing schema, history, saved query and recent database references follow the renamed table and retain their original owner. Registration and admin-created users always write to `users`. Only the seed provisions an admin.

Passwords are bcrypt hashes with work factor 12. Registration accepts only a name, email and password. An eight-hour signed JWT in an HttpOnly, SameSite=Strict cookie identifies the account ID, role and session version. Express checks the current account status and version on every authenticated request. Logout, profile changes and admin status changes invalidate older sessions. Login uses the requested role to select exactly one credential table. The signed role is derived from the authenticated model. There is no fallback to the other table. Access to private schemas still requires ownership, including for administrators. Password fields are excluded from ordinary ORM reads and API responses.

**Storage.** Migrations in `database/migrations` create normalized application tables, constraints and indexes. `database_schemas` points to a randomly named physical database. Tables and columns have stable editor keys so renames can preserve data. Relationships refer to column IDs and are rebuilt in the same transaction as the schema metadata. Demos have no owner and require an enabled catalog entry. User history and saved queries are independent and cascade on schema deletion. Metrics retain operational fields without prompts or private data.

**Schema changes.** Express validates a complete revision of the graph. The server checks identifiers, sizes, key compatibility and constraints, then builds a new database, copies matching columns and creates foreign keys after loading the data. It grants SELECT on the new database to a new reader. A transaction swaps the metadata only after those steps succeed. A revision check rejects stale changes. MySQL named locks coordinate writes and execution for a schema. On ordinary failure the staged database is discarded. The old database is retired after commit. Positions can be updated without rebuilding tables. Because MySQL DDL commits independently, a process crash can leave an unreferenced database or reader. Compare physical identifiers to the metadata before manual cleanup. Staging needs free space for a second copy and is intended for modest local datasets.

**Data.** Builder writes use server-validated identifiers and parameterized values. Batch imports use an InnoDB transaction. Record edits match the original values using null-safe equality, with a one-row limit for tables without keys. Give editable tables primary keys to distinguish otherwise identical rows. Demo records can be refreshed by administrators only. Synthetic data is constructed locally in `datasets/demos.js`.

## Generation and execution

**Conversational memory.** Migration 004 adds a nullable conversation ID to each account’s recent database entry and an indexed memory key to generation history. Express constructs the key from the schema revision and the active conversation ID (initially `initial`). It scopes every lookup to the authenticated account and authorized schema. Older rows with a null key remain available in history. Starting a new conversation rotates the ID, preserving history and saved queries. Responses already in flight retain the key captured before generation. Deleting a history item removes that exchange from future lookups.

For each signed-in question, Express takes the newest three valid SQL or clarification exchanges and packs complete exchanges into a 4,000-character JSON budget, newest first. It passes the selected exchanges to FastAPI in chronological order. The database response includes the full active transcript in `messages` and a short `memory` summary. Generation and matching execution responses include the affected `turn`. The server ignores client-supplied history and keys. Manual edits and preview rows stay out of the prompt. Public preview and benchmark calls use no history.

**Result references.** SQLGlot reports the original table and column for direct projections. When the validated SQL matches a generated turn in the active conversation, Express saves up to three rows and six columns as a preview in the history details. Each displayed value is capped at 120 characters. For a single result the reader can identify a single-column nonnegative integer primary key directly or resolve an unambiguous name using a parameterized lookup in the same read-only transaction. An alias on an aggregate cannot supply the key.

For recognized references such as “that customer,” the ML service takes the key from the most recent remembered SQL exchange and checks for a matching equality in the outer query. A mismatch gets one retry. Missing or ambiguous identity prompts a clarification. The model never receives the preview table. Changing or deleting a record does not refresh stored previews.

For a recognized “how much did that customer pay?” follow-up with a verified key and a `Payments.amount` column, the app supplies the key, the requested sum and relevant foreign keys. It omits the earlier ranking SQL so the model can switch from counting orders to summing payments. A draft that repeats the count without the payment sum triggers a correction attempt. If the check still fails, the app asks for clarification. This check covers a specific wording and schema pattern. It cannot verify every possible metric.

1. Express looks up the authorized schema ID and sends a snapshot of its definitions to the private ML service. No database passwords or sample rows enter prompts.
2. For up to eight small tables the full schema is supplied. Larger catalogs use normalized MiniLM embeddings of the question and table descriptions, including columns, data types, descriptions and foreign keys. Cosine similarity selects the top three. An undirected traversal adds adjacent tables and shortest connecting paths. Very broad or heavily described graphs can still exceed the model context.
3. Retrieval also keeps tables used in the latest remembered SQL and includes the previous question when resolving a clarification. Ollama receives a read-only MySQL instruction and schema, then the remembered user and assistant messages followed by the current question. The model can request clarification. SQLGlot parses the candidate, checks a conservative expression allowlist, resolves scoped tables and columns, qualifies aliases, and checks direct joins against foreign keys. Derived-table joins carry a manual review warning. Unsupported syntax, comments, variables, cross-database names, multiple statements and non-SELECT operations are rejected.
4. Invalid candidates get one correction attempt with the original prompt and error. The response includes structured analysis of tables, columns, joins, filters and aggregates. Generation history records the question, accepted SQL or failure, timing, model and validation details. The public demo has access only to enabled sample schemas. Only successful published example prompts are cached, scoped to the dataset revision.
5. Explicit execution repeats authorization and validation against the current schema. It uses the re-rendered SQL, a new restricted MySQL connection, a read-only transaction, a server time budget and a bounded outer SELECT. Duplicate projected names can require explicit aliases. Generated SQL never runs on the provisioning connection. Read credentials are derived from the physical database name and a private secret. The API sends only results and analysis to the browser.

## REST surface

All browser paths below are relative to `/api`. JSON success bodies use the resource or list directly. Failures use `{"error":"message"}` and an HTTP error status. Generation can return a domain status of `valid`, `clarification`, `invalid` or `failed`. The client must check that status before presenting SQL.

| Area | Methods and paths |
| --- | --- |
| Public | GET /health, GET and POST /preview, POST /auth/register, POST /auth/login |
| Session | GET and PUT /auth/me, POST /auth/logout |
| Catalog | GET and POST /databases, GET /databases/demo, GET, PUT and DELETE /databases/:id |
| Graph | PUT /databases/:id/schema with revision and tables, PATCH /databases/:id/layout with revision and positions |
| Records | GET /databases/:id/records/:table?offset=0, POST to the same path with revision and rows or an update, delete or synthetic action |
| Playground | POST /query/generate with schemaId and question, POST /query/validate and /query/execute with schemaId and sql (optional turnId for execution), POST /query/save with schemaId, sql and optional question |
| Memory | POST /query/new-conversation with schemaId clears active context for the signed-in account and returns empty `memory` and `messages` arrays |
| Library | GET /query/history and /query/saved with optional schemaId, DELETE /query/history/:id and /query/saved/:id |
| Administrator | GET and POST /admin/users, PATCH /admin/users/:id/status, PATCH /admin/demos/:id, GET /admin/statistics and /admin/model-metrics |

POST `/auth/login` takes `email`, `password` and `role` (either `user`, the default, or `admin`). POST `/auth/register` signs in the new user. POST `/admin/users` accepts the same name, email and password fields and leaves the admin session unchanged. User counts and account status actions cover regular users only.

The full graph endpoint handles adding, changing and deleting tables, columns and relationships together. Include the current revision in schema writes, record writes and database deletion. A 409 means reload the latest revision.

FastAPI uses `X-Service-Token`. GET `/health` checks Ollama's installed models. POST `/generate-sql` and `/retrieve-schema` accept schemaId, tables and question. POST `/validate-sql` accepts schemaId, tables and sql. The internal evaluation mode is available only to a trusted caller. The browser cannot submit its own schema snapshot to the generation or execution service.
