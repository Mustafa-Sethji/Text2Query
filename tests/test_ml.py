import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml-service"))
from validation import validate
from retrieval import expand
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
