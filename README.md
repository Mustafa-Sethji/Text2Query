<p align="center">
  <img src="frontend/public/machine.webp" width="220" alt="Text2Query’s orange query machine">
</p>

# Text2Query

Text2Query turns plain English questions into MySQL queries using local AI. Review and run read-only queries on six demos or your own database, then chart the results or export them as CSV.

[Try an example](#try-an-example) · [Run locally](#run-locally) · [Use your own data](#use-your-own-data) · [How it works](#how-it-works) · [Explore the code](#explore-the-code)

## Try an example

Imagine you run a shop. You want to know what to restock, so you ask the **E-Commerce** demo a question.

> Which five products sold the most units? Show the name and total for each. Break ties by lowest product ID.

Open each step below to follow the answer. You can do this right here on GitHub.

<details>
<summary><strong>1. Which tables hold the answer?</strong></summary>

`Products` holds the names. `Order_Items` tells us which product someone bought and how many units they bought. The product ID links the two tables.

If someone buys four tents in one order, that’s **one sale** but **four units**. We need to add up the units.

</details>

<details>
<summary><strong>2. Show the SQL</strong></summary>

SQL is the language used to ask a database for information. Here is one way to write the question.

```sql
SELECT p.name, SUM(i.quantity) AS units
FROM Products AS p
JOIN Order_Items AS i ON i.product_id = p.id
GROUP BY p.id, p.name
ORDER BY units DESC, p.id ASC
LIMIT 5;
```

`JOIN` matches each sale to a product. `SUM` adds up the units for each product. The last two lines put the biggest totals first and keep five rows.

</details>

<details>
<summary><strong>3. Reveal the top five</strong></summary>

| Product | Units sold |
| --- | ---: |
| Hammock | 57 |
| Trail pack | 57 |
| Tent | 55 |
| Journal | 47 |
| Fountain pen | 44 |

**Hammock and Trail pack tied for first.** Desk pad also sold 44 units. Fountain pen took fifth place because it has the lower product ID.

In the app, choose **Bar** in **Query Results** to compare the totals. Try changing `LIMIT 5` to `LIMIT 6` to see the tie at the bottom.

</details>

### Pick another demo

All six databases use made-up records. Open a question to see a sample query and its answer from the [demo data](datasets/demos.js). The AI may write the SQL differently.

<details>
<summary><strong>Healthcare Management</strong> · How many patients live in each city?</summary>

```sql
SELECT city, COUNT(*) AS patients
FROM Patients
GROUP BY city
ORDER BY city;
```

Each of the six cities has **6 patients**, for a total of 36. Counting rows works here because each patient appears once in this table.

</details>

<details>
<summary><strong>Electronics Sales</strong> · Which TV has the highest price?</summary>

```sql
SELECT name, price
FROM Products
WHERE category = 'Television'
ORDER BY price DESC
LIMIT 1;
```

**Atlas 28** has the highest price at **899.00**. The category filter keeps speakers out of the comparison.

</details>

<details>
<summary><strong>Airline Management</strong> · How many flights does each airline have?</summary>

```sql
SELECT a.name, COUNT(f.id) AS flights
FROM Airlines AS a
LEFT JOIN Flights AS f ON f.airline_id = a.id
GROUP BY a.id, a.name
ORDER BY flights DESC, a.name;
```

**Atlas Air, Lumina Air, and Orbit Air** each have **19 flights**. Nova Air has 15. Echo Air and Vertex Air each have 14. The left join would also show an airline with zero flights.

</details>

<details>
<summary><strong>Sports Management</strong> · Who scored the most goals?</summary>

```sql
SELECT p.name, SUM(s.goals) AS goals
FROM Players AS p
JOIN Player_Statistics AS s ON s.player_id = p.id
GROUP BY p.id, p.name
ORDER BY goals DESC
LIMIT 1;
```

**Leo Brooks B** leads with **19 goals** across all matches.

</details>

<details>
<summary><strong>Education Management</strong> · Which department has the highest average CGPA?</summary>

```sql
SELECT d.name, ROUND(AVG(s.cgpa), 2) AS average_cgpa
FROM Departments AS d
JOIN Students AS s ON s.department_id = d.id
GROUP BY d.id, d.name
ORDER BY average_cgpa DESC
LIMIT 1;
```

**Architecture** leads with an average grade point score of **7.67**, rounded to two decimal places.

</details>

## Run locally

**First time here?** Follow the [setup guide](docs/setup.md#fresh-installation) to install the tools, start a dedicated MySQL server, and download the models. You need Node.js, Python 3.11, MySQL 8.4 or later, and Ollama. No paid API key is needed.

**Already set up?** Start Ollama and MySQL. Run `docker compose up -d --wait mysql` for Docker or `npm run db:local` for the [native Mac setup](docs/setup.md#restart-the-app). Then run these commands from the project folder.

```sh
npm run setup
npm run dev
```

1. Open the [local playground](http://localhost:5173/#playground). Pick a demo and choose **Generate SQL** to preview a query without an account.
2. To run it, sign in or choose **Get started**. Open the same database under **Demo Databases** and ask your question again or paste the SQL.
3. Check **Generated SQL** and **Explanation**. Edit the query if needed, then choose **Run query**.
4. In **Query Results**, search or sort the rows, pick an available chart, or download a **CSV**. Choose **Save** in the editor to reuse the query.

**Shortcuts** · Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> in the question box to generate SQL. Press <kbd>Ctrl</kbd> + <kbd>K</kbd> outside the editor and text fields to find a page or database. On Mac, use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd>.

## Use your own data

Try building a small library to see how two tables work together.

1. Go to **My Databases** and choose **New database**. Name it `Library`.
2. In **Database Schema**, choose **Add table**. Create `Authors` with an integer `id` as its primary key and a text column called `name`.
3. Create `Books` with its own integer primary key `id`, a text column called `title`, and an integer `author_id`. Use **Relationship** to link `Books.author_id` to `Authors.id`.
4. Open the rows for each table. Add an author first, then add two books with that author's ID. You can also import a CSV with matching column names.
5. Ask **“How many books does each author have?”** Check that the author you added has two books.

Use **Query History** to revisit past questions and **Saved Queries** to reopen queries you kept. **Export SQL** in the schema view gives you the SQL to recreate the table structure.

## How it works

```mermaid
flowchart TD
    A[Ask a question] --> B[Find the relevant tables]
    B --> C[Write SQL with local AI]
    C --> D[Check the SQL]
    D --> E[Review or edit the query]
    E -->|Run query| F[Check again and read from MySQL]
    F --> G["View rows, charts, or CSV"]
```

- **The app looks for relevant tables.** A schema is a map of tables, columns, and links. For a small database, the AI gets the whole map. For larger ones, MiniLM helps pick the parts that match your question.
- **The AI writes a draft.** Ollama runs Qwen3 on your computer. The app sends it your question and the map. It leaves out stored rows and database passwords. The model can ask you to clarify.
- **The app checks the draft.** SQLGlot checks table names, columns, and joins. If the draft fails, the model gets one chance to fix it.
- **You decide when to run it.** The editor accepts a single read-only `SELECT` query. MySQL uses a separate account that can only read the chosen database. By default, queries have a three-second limit and return up to 500 rows.

> **Check the meaning, too.** A valid query can still answer the wrong question. In the shop example, counting sales and adding up units are both valid SQL. Only one tells you how many items sold.

<details>
<summary><strong>Who can do what?</strong></summary>

| Role | Access |
| --- | --- |
| Visitor | Preview SQL for enabled demos without signing up. |
| User | Run queries, build databases, edit records, save queries, and search history. |
| Admin | Manage user access, refresh or disable demos, and check model performance. Private databases stay with their owners. |

Use the table and record tools to change your own data. User and admin logins have separate workspaces, even when they share an email address.

</details>

## Explore the code

| Folder | What it does |
| --- | --- |
| [frontend](frontend/src/) | React and Vite power the playground, table designer, SQL editor, and charts. |
| [backend](backend/src/) | Node.js and Express handle accounts, access, saved queries, and MySQL requests. |
| [ml-service](ml-service/) | Python and FastAPI select tables, ask the model for SQL, and check the result. |
| [database](database/) | Scripts set up MySQL and update the app's tables. |
| [datasets](datasets/) | JavaScript builds the six demo databases and their sample records. |
| [tests](tests/) | Tests cover accounts, SQL checks, and browser workflows. |
| [evaluation](evaluation/) | A small benchmark compares model answers with results from reference queries. |

Run `npm test` for unit tests and `npm run build` to build the web app. See the [test guide](docs/setup.md#verify-and-evaluate) for browser checks and the model benchmark.

[Architecture and API](docs/architecture.md) · [Benchmark results](docs/evaluation.md) · [Setup and troubleshooting](docs/setup.md) · [Back to top](#text2query)
