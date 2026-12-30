# Text2Query implementation plan

Each phase builds on the preceding service contracts. Verify integrated flows again in phase 11.

1. Bootstrap Vite, Express, Python, environment configuration, isolated MySQL, migrations and startup tooling. Verify a fresh install.
2. Add password hashing, revocable session cookies, authorization, account management and an environment-seeded administrator. Test cross-account access.
3. Build the public site, interactive demo, auth, responsive shell, dashboard and library views.
4. Generate six deterministic relational datasets, publish them through the catalog and verify reference queries.
5. Add a visual schema editor, persisted graph, relationships, DDL, record editing, imports and synthetic rows. Exercise valid and invalid schema revisions.
6. Connect the authorized workspace to FastAPI and local Ollama. Check demo and custom prompts.
7. Retrieve relevant schema context using local embeddings and expand paths through foreign keys.
8. Parse, qualify, validate and correct SQL independently. Test invalid references and execution restrictions.
9. Run revalidated SQL with isolated read-only credentials, time and row budgets. Add results, export and charts.
10. Implement administrator controls, service health and measured usage and evaluation reports.
11. Run automated tests, browser and local integration checks, evaluate real generations where available, tune and document installation and boundaries.

## Verification record

All eleven phases have implementations in this workspace. The build and 31 automated tests passed. Live integration covered both account roles, deactivation, owner isolation, all demo catalogs and previews, schema revision conflicts, import rollback, data preservation during rename, SQL validation, execution and history. Headless Chrome covered the landing page on desktop and mobile, registration, demo records, dark mode, the relationship diagram across reloads, synthetic rows, manual input, CSV import, DDL export, Qwen3 generation against a custom schema, result display, saving, reopening, admin search and logout.

The native MySQL path was used throughout. See [evaluation notes](evaluation.md) for the container verification boundary and measured model errors.
