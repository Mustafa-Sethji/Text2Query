<a id="top" name="top"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/text2query-dark.png">
    <img src="docs/images/text2query-light.png" width="100%" alt="Text2Query’s orange computer turns “How many orders are there?” into SELECT COUNT(*) FROM Orders.">
  </picture>
</p>

# <img src="frontend/public/mark.svg" width="32" alt="Text2Query logo"> Text2Query

Ask a question in plain English, inspect the SQL side by side with your chat, then run it against MySQL. The AI runs locally through Ollama. You can start with **6 demo databases**, **39 tables** and **2,289 synthetic records**, or bring your own CSV.

[Run locally](#run-locally) · [Workflow](#workflow) · [Screenshot tour](#try-an-example) · [Chat memory](#conversational-memory) · [Your own data](#use-your-own-data) · [Architecture](#how-it-works)

## Workflow

![Ask a question, clarify if needed, generate and check SQL, review the draft, run a read-only query and explore results. Ask a follow-up to continue the same chat.](docs/images/workflow.svg)

**You choose when SQL runs.** If “most sales” could mean order count or revenue, Text2Query can ask which measure you want. Once you’ve checked the draft, choose **Run in chat** or edit it and choose **Run query**. The app checks the SQL again before sending it to MySQL.

## Try an example

Imagine you’re restocking a shop. You need to know which products sold the most units. Follow along with the screenshots or [run the app locally](#run-locally).

### 1. Choose a database

Sign in, open **Demo Databases** and choose **E-Commerce**. Its seven tables include products, orders and payments. Open **Schema** to trace how they connect.

<p align="center">
  <a href="docs/images/demos.png"><img src="docs/images/demos.png" width="49%" alt="The database picker lists six demos with E-Commerce first"></a>
  <a href="docs/images/shop-schema.png"><img src="docs/images/shop-schema.png" width="49%" alt="The E-Commerce schema connects Products to Order_Items through product_id"></a>
</p>

### 2. Ask in chat and check the draft

Choose **Back to workspace**, open **Chat** and send this question.

> Which five products sold the most units? Show the name and total for each. Break ties by lowest product ID.

Look for `SUM(quantity)` in the SQL. One order for four tents adds **4 units** to the total. Counting the order would give **1**. Choose **Run in chat** to see a preview beside the full results.

![The workspace shows the question, a three-row preview, editable SQL and all five products ranked by units sold](docs/images/results.png)

### 3. Chart the result

**Hammock and Trail pack tied at 57 units each.** To compare the five products visually, choose **Bar** in **Results**. If the draft includes a third column for product ID, use the two-column query below in the editor and choose **Run query**. The ID still breaks ties in `ORDER BY`.

<details>
<summary><strong>Show the chart query and all five totals</strong></summary>

```sql
SELECT p.name, SUM(i.quantity) AS units
FROM Products AS p
JOIN Order_Items AS i ON i.product_id = p.id
GROUP BY p.id, p.name
ORDER BY units DESC, p.id ASC
LIMIT 5;
```

`JOIN` connects each line item to its product. `GROUP BY` keeps separate products distinct even when they share a name.

| Product | Units sold |
| --- | ---: |
| Hammock | 57 |
| Trail pack | 57 |
| Tent | 55 |
| Journal | 47 |
| Fountain pen | 44 |

Try changing `LIMIT 5` to `LIMIT 6`. Desk pad also sold 44 units. Fountain pen took fifth place because it has the lower product ID.

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/chart-dark.png">
  <img src="docs/images/chart.png" width="100%" alt="The edited query returns two columns. A bar chart shows Hammock and Trail pack tied for first, followed by Tent, Journal and Fountain pen.">
</picture>

Choose **CSV** to download the rows or **Save** to keep the query. For a different question about the same data, [try a customer follow-up](#ask-about-the-same-customer).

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
2. To run it, sign in or choose **Get started**. Open the same database under **Demo Databases** and type your question in **Chat**. Press **Enter** or choose **Send**.
3. Expand **View SQL** in the reply and choose **Run in chat**. To edit the SQL first, use the **SQL editor** and choose **Run query**.
4. In **Results**, search or sort the rows, pick an available chart, or download a **CSV**. Choose **Save** in the editor to reuse the query.

**Shortcuts** · In chat, **Enter** sends your question and **Shift + Enter** inserts a line break. **Ctrl + Enter** also sends. Press <kbd>Ctrl</kbd> + <kbd>K</kbd> outside the editor and text fields to find a page or database. On Mac, use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd>.

## Find your way around

- **Back** in the top bar returns to the previous page in the app. When you open a database directly or after a reload, it takes you to the database picker.
- **Chat** and **Tables** share the left pane. Select an example to put it in the question box, or open **Tables** to inspect columns and records.
- The **SQL editor** sits above **Results** and **Explanation**. Press **Ctrl + Enter** or **⌘ + Enter** in the editor to run the current SQL. Use **Expand output** for large results and **Restore editor** to return.
- Drag the dividers to resize the panes. Double-click to reset. You can also focus a divider with **Tab**, resize with the arrow keys and press **Enter** to reset.
- **Schema** opens the full diagram. Choose **Back to workspace** to return to your draft.
- On smaller screens, use the **Chat**, **SQL**, **Results** and **Tables** tabs. Open **Tables** to reach **Schema** and **Results** to reach **Explanation**.

<details>
<summary><strong>See the mobile chat</strong></summary>

<p align="center">
  <img src="docs/images/mobile.png" width="320" alt="Mobile chat shows both questions and the same customer ID alongside the Chat, SQL, Results and Tables tabs">
</p>

</details>

## Conversational memory

### Ask about the same customer

Sign in and open **E-Commerce**. The chat keeps your questions, replies, SQL and result previews together. The input clears after you send a question. Scroll up to revisit earlier turns.

1. Ask **“Which customer has the most orders? Break ties by lowest customer ID.”** Review the SQL, then choose **Run in chat**.
2. Ask **“How much did that customer pay us?”** Review and run the second query. It should total payments for the customer shown in the first reply.

In the bundled data, **12 customers tie at 5 orders each**. The lowest ID is **1**, which belongs to **Anika Shah A**. Her payments total **10,273.00**. Check the second query for both the customer ID and `SUM` of the payment amounts. An order can include multiple products, so counting order items can give a different number.

![The E-Commerce chat shows Anika Shah A with five orders and a follow-up payment total of 10,273.00 for the same ID](docs/customer-chat.png)

**Run the first query before referring to its result.** For a single matching record, the app can reuse a verified numeric primary key. If the query returns only a name, the app checks that the name uniquely identifies a row. For a reference like “that customer,” the app checks the next query for the same ID. If it cannot verify the match, it asks you to identify the record. For multiple matches, include a name or ID in your follow-up.

### Clarify a question

When more than one interpretation is possible, the app can ask a question directly in the chat. Reply in the same input box.

![Text2Query asks whether to compare doctors by appointment count or distinct patients](docs/images/clarify.png)

- In **Healthcare Management**, try “Who is the better doctor?” and then “By number of appointments.” Appointment counts measure workload and cannot establish quality of care.
- In **Electronics Sales**, try “Who has more sales?” The demo supports comparing stores by order count, units sold or revenue. It lacks salesperson and cost data, so it cannot rank individual salespeople by profit.

Check that the generated SQL uses your intended metric. The model can still misinterpret ambiguous wording.

### Review or reset a conversation

- **View SQL** reveals the query for each reply. **Open in editor** lets you reuse it. **Run again** refreshes an active reply using the current database.
- **Earlier chats** lets you search older questions and SQL for this database without leaving the workspace. Choose **Back to chat** to continue. Use the trash icon to delete an exchange and its preview.
- **New conversation** clears the active chat and keeps earlier exchanges and saved queries. A schema revision also starts a new conversation. The public preview has no chat memory.

**What gets saved.** The local app stores the conversation for your account and database across reloads and sign-ins. Running an unchanged generated query saves a preview of up to **3 rows × 6 columns**, with long values shortened. Full results appear in **Results** after execution. Previews are snapshots and can become outdated when records change.

**What the model sees.** The chat displays the full active conversation. The local model receives up to **3 recent exchanges** within a 4,000-character history budget, including validated SQL or clarification questions. For supported single-record references it also receives the matching ID. For the payment example, the app supplies the verified ID and requested sum and leaves the previous ranking SQL out of the prompt. Preview rows, manual edits and failed drafts stay out of the model prompt. This works without retraining.

When upgrading, run `npm run setup` once to apply migration 004. Older questions remain under **Earlier chats**. Run a fresh query to establish a record reference for a new follow-up.

## Use your own data

Try building a small library to see how two tables work together.

1. Go to **My Databases** and choose **New database**. Name it `Library`.
2. In **Schema**, choose **Add table**. Create `Authors` with an integer `id` as its primary key and a text column called `name`.
3. Create `Books` with its own integer primary key `id`, a text column called `title`, and an integer `author_id`. Use **Relationship** to link `Books.author_id` to `Authors.id`.
4. Open the rows for each table. Add an author first, then add two books with that author's ID. You can also import a CSV with matching column names.
5. Ask **“How many books does each author have?”** Check that the author you added has two books.

Use the chat to revisit past questions and **Saved Queries** to reopen queries you kept. **Export SQL** in the schema view gives you the SQL to recreate the table structure.

## How it works

- **The app looks for relevant tables.** A schema is a map of tables, columns, and links. For a small database, the AI gets the whole map. For larger ones, MiniLM helps pick the parts that match your question.
- **The AI writes a draft.** Ollama runs Qwen3 on your computer. The app sends it your question, the map, recent exchanges and a verified ID when needed. It leaves out result previews and database passwords. The model can ask you to clarify.
- **The app checks the draft.** SQLGlot checks table names, columns, and joins. If the draft fails, the model gets one chance to fix it.
- **You decide when to run it.** The editor accepts a single read-only `SELECT` query. MySQL uses a separate account that can only read the chosen database. By default, queries have a three-second limit and return up to 500 rows.

> **Check the meaning, too.** A valid query can still answer the wrong question. In the shop example, counting sales and adding up units are both valid SQL. Only one tells you how many items sold.

<details>
<summary><strong>Who can do what?</strong></summary>

| Role | Access |
| --- | --- |
| Visitor | Preview SQL for enabled demos without signing up. |
| User | Run queries, build databases, edit records, save queries, and search earlier chats. |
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

[Architecture and API](docs/architecture.md) · [Benchmark results](docs/evaluation.md) · [Setup and troubleshooting](docs/setup.md)

## Project summary

- **Explore data in plain English.** Build a MySQL database and import CSV files, or try **6 demo databases** with **39 tables** and **2,289 synthetic records** across e-commerce, healthcare, electronics, aviation, sports and education.
- **Ask follow-ups locally.** Python and FastAPI combine MiniLM schema retrieval with Qwen3 8B running through Ollama. The app supplies up to **3 previous exchanges** so you can refine a query without repeating it.
- **Review SQL before execution.** Node.js and Express manage accounts and database access. If SQLGlot rejects a draft, the model gets **1 correction attempt**. Read-only MySQL execution defaults to **3 seconds** and **500 rows** per query.
- **Analyze and share results.** The React and Vite workspace includes an inline chat, a Monaco SQL editor, saved queries and CSV export. Recharts supports **3 chart types** for compatible results, including bar, line and pie charts.

---

<p align="center">
  <a href="https://github.com/Mustafa-Sethji"><img src="docs/images/creator.png" width="720" alt="Designed and developed by Mustafa Sethjiwala, MCA ’28, NIT Tiruchirappalli. His portrait appears on the orange Text2Query computer."></a>
</p>
<p align="center">
  <a href="https://github.com/Mustafa-Sethji">GitHub</a> · <a href="https://www.linkedin.com/in/mustafasethji/">LinkedIn</a> · <a href="#top">Back to top ↑</a>
</p>
