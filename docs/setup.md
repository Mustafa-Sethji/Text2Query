# Run Text2Query locally

[Back to Text2Query](../README.md) · [Fresh installation](#fresh-installation) · [Restart](#restart-the-app) · [Accounts](#using-both-roles) · [Tests](#verify-and-evaluate)

Run commands from the project root. Use a dedicated MySQL server. Text2Query creates databases and accounts during setup and when you edit tables. Keep `.env` and `.local/` private.

## Fresh installation

Use a recent Node.js with npm workspaces (tested with Node 26), Python 3.11, Ollama, and MySQL 8.4 or later. The commands below use a Unix shell. Docker Compose runs only MySQL. The web app, API, Python service and Ollama run on your computer.

### 1. Install dependencies and generate secrets

```sh
npm ci
python3.11 -m venv .venv
.venv/bin/python -m pip install -r ml-service/requirements.txt
node database/configure.js
```

The configure script copies `.env.example` with independent random secrets and refuses to overwrite an existing `.env`. Set `ADMIN_EMAIL` in `.env` to an address you control before setup to enable the initial administrator. Leave it empty to skip that account. The generated password is already populated. The seed checks only the admin table. It leaves a regular user with the same email unchanged.

`ml-service/requirements-macos.lock` records the exact Python environment used for the local checks. Use the portable requirements file above on other systems.

### 2. Choose one dedicated MySQL instance

**Docker Desktop** — Leave `DB_SOCKET` empty. Start Docker Desktop and run

```sh
docker compose up -d --wait mysql
```

If another service uses 3306, set `DB_PORT` to an unused host port before starting. The Compose volume retains its original password until you explicitly change it in MySQL. Use `docker compose stop mysql` to stop the container and keep its data.

**Native macOS** — With the Oracle MySQL distribution installed under `/usr/local/mysql`, set `DB_SOCKET` in `.env` to the absolute path printed by the first command below. To use another package location set `MYSQL_BASEDIR` to its installation prefix.

```sh
printf '%s/.local/db.sock\n' "$PWD"
# After setting DB_SOCKET in .env
npm run db:local
```

This option creates an instance with networking disabled inside a user-only directory. It initializes the root password from `.env`. It does not use the data directory of a system MySQL service.

The API provisions databases and reader accounts. Its management connection needs those privileges on an **isolated server**. Never point it at a shared production MySQL server. SQL from the editor uses separate credentials limited to one database.

### 3. Prepare the local models

Launch the Ollama app, or run `ollama serve` in another terminal. Pull the model only if missing.

```sh
ollama list
ollama pull qwen3:8b
.venv/bin/python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2', device='cpu')"
```

To reduce memory use, pull `qwen3:4b` and change `OLLAMA_MODEL` accordingly. The default context size is 8192. MiniLM loads lazily on CPU for retrieval. Set `HF_HUB_OFFLINE=1` after caching its weights to avoid network lookups. The first request can take longer while the model loads.

### 4. Migrate, seed, and launch

```sh
npm run setup
npm run dev
```

| Component | Address |
| --- | --- |
| Vite and API proxy | http://localhost:5173 |
| Express | http://127.0.0.1:5000/api/health |
| FastAPI | http://127.0.0.1:8000 |
| Ollama | http://127.0.0.1:11434 |

Open the exact `WEB_ORIGIN` configured in `.env`. The browser uses same-origin `/api` requests. If port 5000 is occupied, change `API_PORT` and restart both Vite and Express. If you move FastAPI, update `ML_URL` and the Uvicorn command together. The API sends a service token to FastAPI, including for its health check. The admin page reports Ollama model availability.

To run the services separately use `npm run dev -w frontend`, `npm run start -w backend`, and `.venv/bin/python -m uvicorn main:app --app-dir ml-service --port 8000`. Restart Python after changing ML code or configuration.

## Restart the app

If the services are running, open [localhost:5173](http://localhost:5173). Otherwise, start Ollama and choose the MySQL command for your setup.

| Setup | Start MySQL | Stop MySQL |
| --- | --- | --- |
| Docker | `docker compose up -d --wait mysql` | `docker compose stop mysql` |
| Native macOS | `npm run db:local` | `npm run db:stop` |

Native MySQL keeps data in `.local/mysql-test` and uses `.local/db.sock` by default. Both setups keep your data when you stop MySQL. Keep your existing `.env` and its secrets.

Once MySQL is ready, run the following commands. Press Ctrl+C to stop the app when you're done.

```sh
npm run setup
npm run dev
```

On [Log in](http://localhost:5173/login), choose **User** for your personal workspace or **Admin** for administration. For the seeded admin use `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. Rerunning the seed preserves existing accounts, passwords and datasets. The seed uses these values only when creating an administrator. Changing the configuration later does not reset a stored login. Use Settings to change an existing password.

### Using both roles

- Create a regular account with **Get started** or choose **Administration → Add user** while signed in as an admin. Adding a user keeps the administrator signed in.
- Names can repeat. An email can belong to one admin and one regular user. Emails are compared without regard to capitalization. The two logins can use the same password, though separate passwords are safer.
- The accounts have independent profiles, session status, owned databases, history and saved queries. Signing up creates only a regular user. An admin who wants a separate user account registers it once.
- If you installed the app before user and admin logins were split, run `npm run setup` before restarting the API. Migration 003 preserves existing account IDs and data. Sign in again after migration to select the account type.

## Workspace tips

- Use the [workspace controls](../README.md#find-your-way-around) to switch between chat and tables, resize the editor and expand results. **Back to workspace** closes the schema diagram while keeping the draft open.

- Open a demo, choose **Tables**, expand a table, and use the rows icon to preview data. Choose a suggested question, generate SQL, inspect its explanation, and run it separately. Editing the SQL clears the validation state. Run and Save both revalidate it.
- Create a database. In **Schema**, add an Authors table with an integer primary key and a name. Add Books with its own primary key and an integer author_id. Choose **Relationship** to link Books.author_id to Authors.id, or drag the source column's right handle to the target's left handle. Select one-to-one for a unique source. Many-to-many creates a junction table with a composite primary key.
- Use each table's rows icon to add or edit data. Populate referenced keys first. CSV files need a header with exact column names, at most 1,000 rows and at most 2 MB. Omit auto-generated columns. MySQL checks constraints for the entire batch. Enter serialized JSON in JSON fields. Synthetic inserts can be rejected when the available keys or unique values cannot accommodate five rows.
- Drag tables, fit or rearrange the diagram, export MySQL DDL, and refresh to see persisted changes. Deleting a referenced table requires removing its incoming references in the referencing table editor first.
- Ask questions even with empty tables. Search, sort, paginate, or export returned rows. Chart options depend on the data. Try two columns with a distinct category and a numeric total. Use **Earlier chats** inside the workspace to search previous questions for that database. Saved queries reopen in their original database.
- The administrator can filter accounts, deactivate or reactivate regular users, check generation metrics, disable demos and reseed synthetic data. Reseeding refreshes date-relative examples.

## Verify and evaluate

```sh
npm test
npm run build
# With the local stack running, all six demos enabled and Google Chrome installed
npm run test:accounts
npm run test:live
npm run test:ui
npm run evaluate
```

The unit suite covers schema rules, synthetic foreign keys, SQL policy, retrieval paths, clarification, record references, preview limits and bounded correction. Live tests use temporary accounts on the configured local stack and clean up their schemas. They generate real model requests that count toward aggregate metrics. Run them on a development instance. Playwright saves screenshots in `.local` or `.impeccable/review` depending on the test. Chrome needs to be installed for its `chrome` channel.

The evaluation script uses the six questions and reference queries in `evaluation/benchmark.json`. It calls the actual model four ways per question and executes validated SQL with demo-specific readers. The admin page picks up `evaluation/results.json` after a complete run. Refresh the admin view after running it. See [evaluation notes](evaluation.md).

## Operating limits

This is a local development deployment. Keep its services on loopback. For deployment, serve `frontend/dist` with SPA fallback and reverse proxy `/api` on the same HTTPS origin, set `NODE_ENV=production` for Secure cookies, and put management credentials in a secret store. Review database privileges and resource quotas before hosting for other people. The in-memory rate limits and preview cache are per API process. Back up the full dedicated MySQL instance and secrets together. Changing `READER_SECRET` without rotating existing MySQL readers will break execution.

SQL validation covers a conservative MySQL SELECT subset. It can reject valid MySQL outside that subset. Give output fields distinct names, especially when joining tables. Schema validation cannot establish that a result answers the intended question. Review joins, filters and units. Execution defaults to 500 returned rows and a three-second server timeout. The returned subset is what the UI charts and exports.

[Implementation plan](plan.md) · [Architecture and API](architecture.md) · [Verification results](evaluation.md)
