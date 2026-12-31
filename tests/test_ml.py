import json
import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml-service"))
from validation import validate
from retrieval import describe, expand
import engine


def table(name, parent=None):
    cols = [dict(name="id", type="INT", pk=True), dict(name="name", type="VARCHAR")]
    if parent:
        cols.append(
            dict(name="parent_id", type="INT", ref=dict(table=parent, column="id"))
        )
    return dict(name=name, columns=cols)


tables = [table("Authors"), table("Books", "Authors")]


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM Books",
        "SELECT DISTINCT name FROM Books WHERE id IN (SELECT id FROM Authors)",
        "SELECT a.name, COUNT(*) AS n FROM Authors a LEFT JOIN Books b ON a.id=b.parent_id GROUP BY a.name HAVING COUNT(*)>1 ORDER BY n LIMIT 5",
        "SELECT a.name FROM Authors a RIGHT JOIN Books b ON a.id=b.parent_id",
        "WITH titles AS (SELECT name FROM Books) SELECT name FROM titles",
        "SELECT name, ROW_NUMBER() OVER (PARTITION BY parent_id ORDER BY id) AS n FROM Books",
        "SELECT * FROM Books WHERE id > (SELECT AVG(id) FROM Books)",
    ],
)
def test_select(sql):
    result = validate(sql, tables)
    assert result["status"] == "valid", result
    assert validate(result["sql"], tables)["status"] == "valid"


@pytest.mark.parametrize(
    "sql",
    [
        "DROP TABLE Books",
        "SELECT * FROM Books; SELECT * FROM Authors",
        "SELECT * FROM users",
        "SELECT typo FROM Books",
        "SELECT a.typo FROM Books a",
        "SELECT * FROM private.Books",
        "SELECT * FROM Books FOR UPDATE",
        "SELECT * FROM Books a JOIN Authors b ON a.id=b.id",
        "SELECT * FROM Authors a JOIN Books b ON a.id=b.parent_id OR 1=1",
        "SELECT name FROM Authors a JOIN Books b ON a.id=b.parent_id",
        "SELECT @x FROM Books",
        "SELECT LOAD_FILE(name) FROM Books",
        "SELECT SLEEP(2) FROM Books",
        "SELECT * FROM Books INTO OUTFILE 'out'",
        "SELECT * FROM Books /* comment */",
        "SELECT COUNT(*) FROM Missing",
        "WITH a AS (SELECT * FROM users) SELECT * FROM a",
        "SELECT * FROM Books CROSS JOIN Authors",
        "SELECT * FROM Books WHERE",
    ],
)
def test_reject(sql):
    assert validate(sql, tables)["status"] == "invalid"


def test_expansion():
    chain = [
        table("A"),
        table("B", "A"),
        table("C", "B"),
        table("D", "C"),
        table("E", "D"),
        table("Extra"),
    ]
    assert [t["name"] for t in expand(chain, ["A", "E"])] == list("ABCDE")


def test_retry_and_clarification(monkeypatch):
    responses = iter(["SELECT missing FROM Authors", "SELECT name FROM Authors"])
    monkeypatch.setattr(engine, "ask", lambda _: next(responses))
    r = engine.generate(tables, "List author names")
    assert r["status"] == "valid" and r["attempts"] == 2
    monkeypatch.setattr(engine, "ask", lambda _: "CLARIFY: Which table?")
    assert engine.generate(tables, "List names")["status"] == "clarification"
    monkeypatch.setattr(engine, "ask", lambda _: "SELECT missing FROM Authors")
    r = engine.generate(tables, "List names")
    assert r["status"] == "invalid" and r["attempts"] == 2


def test_follow_up_uses_memory_during_retrieval_and_retry(monkeypatch):
    history = [
        {
            "question": "List book names",
            "sql": "SELECT name FROM Books",
            "tables": ["Books"],
        },
        {"question": "Limit those", "clarification": "How many books?"},
    ]
    calls = []

    def retrieve_subset(schema, question, force):
        assert "Limit those" in question and "2" in question
        return [schema[0]]

    def ask(messages):
        calls.append(messages.copy())
        if len(calls) == 1:
            return "SELECT missing FROM Books"
        return "SELECT name FROM Books LIMIT 2"

    monkeypatch.setattr(engine, "retrieve", retrieve_subset)
    monkeypatch.setattr(engine, "ask", ask)
    result = engine.generate(tables, "2", history=history)
    assert result["status"] == "valid"
    system, original, sql, follow_up, clarification, user = calls[0]
    assert describe(tables[1]) in system["content"]
    assert "List book names" not in system["content"]
    assert json.loads(original["content"]) == {"question": "List book names"}
    assert sql == {"role": "assistant", "content": "SELECT name FROM Books"}
    assert json.loads(follow_up["content"]) == {"question": "Limit those"}
    assert clarification == {"role": "assistant", "content": "CLARIFY: How many books?"}
    assert json.loads(user["content"]) == {"question": "2"}
    assert calls[1][:6] == calls[0]


def test_stateless_generation_is_unchanged(monkeypatch):
    def ask(messages):
        assert json.loads(messages[1]["content"]) == {"question": "List books"}
        return "SELECT name FROM Books"

    monkeypatch.setattr(engine, "ask", ask)
    assert engine.generate(tables, "List books")["status"] == "valid"
    result = engine.generate(tables, "List books", "full", [{"question": "Old"}])
    assert result["status"] == "valid"


def test_record_identity_uses_direct_columns_only():
    result = validate(
        "SELECT b.name AS author, COUNT(*) AS id FROM Books b GROUP BY b.name",
        tables,
    )
    assert result["projections"] == [{"index": 0, "table": "Books", "column": "name"}]


@pytest.mark.parametrize("keys", [[], [{"table": "Books", "column": "id", "value": "7"}]])
def test_singular_follow_up_needs_a_matching_record(monkeypatch, keys):
    monkeypatch.setattr(engine, "ask", lambda _: pytest.fail("Should clarify first"))
    prior = dict(question="Top author", sql="SELECT name FROM Authors", tables=["Authors"], keys=keys)
    result = engine.generate(tables, "Show that author again", history=[prior])
    assert result["status"] == "clarification" and not result["sql"]


def test_follow_up_cannot_switch_records(monkeypatch):
    key = dict(table="Authors", column="id", value="42")
    prior = dict(question="Top author", sql="SELECT id, name FROM Authors LIMIT 1",
                 tables=["Authors"], keys=[key])
    attempts = iter(["SELECT name FROM Authors WHERE id = 5",
                     "SELECT a.name FROM Authors a WHERE a.id = 42"])

    def ask(messages):
        assert "Authors.id = 42" in messages[0]["content"]
        return next(attempts)

    monkeypatch.setattr(engine, "ask", ask)
    result = engine.generate(tables, "What is that author's name?", history=[prior])
    assert result["status"] == "valid" and result["attempts"] == 2
    monkeypatch.setattr(engine, "ask", lambda _: "SELECT name FROM Authors WHERE id = 42 OR id = 5")
    result = engine.generate(tables, "What is that author's name?", history=[prior])
    assert result["status"] == "clarification" and result["sql"] == ""


def test_ambiguous_sales_and_doctor_rankings_ask_before_generating(monkeypatch):
    monkeypatch.setattr(engine, "ask", lambda _: pytest.fail("Expected a clarification"))
    shop = [table(name) for name in ("Stores", "Orders", "Order_Items")]
    result = engine.generate(shop, "Who has more sales?")
    assert result["status"] == "clarification" and "revenue" in result["message"]
    result = engine.generate([table("Doctors")], "Who is the better doctor?")
    assert result["status"] == "clarification" and "measure" in result["message"]


def test_payment_follow_up_cannot_repeat_order_count(monkeypatch):
    payments = table("Payments", "Orders")
    payments["columns"].append(dict(name="amount", type="DECIMAL"))
    shop = [table("Customers"), table("Orders", "Customers"), payments]
    prior = dict(
        question="Which customer has the most orders?",
        sql="SELECT id, name FROM Customers LIMIT 1",
        tables=["Customers"],
        keys=[dict(table="Customers", column="id", value="1")],
    )
    question = "How much did that customer pay us?"
    repeated = (
        "SELECT c.name, COUNT(o.id) FROM Customers c JOIN Orders o ON o.parent_id=c.id "
        "WHERE c.id=1 GROUP BY c.name"
    )
    correct = (
        "SELECT c.name, SUM(p.amount) AS paid FROM Customers c JOIN Orders o ON o.parent_id=c.id "
        "JOIN Payments p ON p.parent_id=o.id WHERE c.id=1 GROUP BY c.name"
    )
    replies = iter([repeated, correct])

    def ask(messages):
        assert "Payments.parent_id = Orders.id" in messages[0]["content"]
        assert "SUM(Payments.amount)" in messages[1]["content"]
        assert "Customers.id = 1" in messages[1]["content"]
        assert all(m["content"] != prior["sql"] for m in messages)
        return next(replies)

    monkeypatch.setattr(engine, "ask", ask)
    result = engine.generate(shop, question, history=[prior])
    assert result["status"] == "valid" and result["attempts"] == 2
    assert "SUM(p.amount)" in result["sql"]
    monkeypatch.setattr(engine, "ask", lambda _: repeated)
    result = engine.generate(shop, question, history=[prior])
    assert result["status"] == "clarification" and not result["sql"]
    result = engine.generate(shop, "How many orders did that customer place?", history=[prior])
    assert result["status"] == "valid" and result["attempts"] == 1
