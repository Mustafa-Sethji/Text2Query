"""Resolve a singular follow-up against a verified result, never a second ranking."""
import re
from sqlglot import exp
from validation import parse


def ambiguous_ranking(tables, question):
    words = question.lower().strip(" .?!")
    names = {t["name"].lower() for t in tables}
    if re.search(r"\b(?:best|better) doctor$", words) and "doctors" in names:
        if {"appointments", "patients"} <= names:
            return ("Which measure should I use, appointment count or distinct patients? "
                    "Both measure workload and cannot establish care quality.")
        return "Which measure should I use to compare doctors?"
    if re.search(r"\b(?:more|most|highest) sales$", words) and not re.search(
        r"\b(revenue|profit|count|transactions|units|number|amount)\b", words
    ):
        columns = {c["name"].lower() for t in tables for c in t["columns"]}
        if {"orders", "stores", "order_items"} <= names and "salesperson_id" not in columns:
            return ("Should I compare stores by number of orders, units sold or revenue? "
                    "I can't identify individual salespeople from these orders.")
        if "profit" in columns:
            return "Should I rank by number of sales, revenue or total profit?"
        return "Should I compare the number of sales or their total value?"
    return None


def reference(tables, question, history):
    clarification = ambiguous_ranking(tables, question)
    if clarification:
        return None, clarification
    names = {t["name"].lower().removesuffix("s"): t["name"] for t in tables}
    words = question.lower()
    target = next(
        (names[n] for n in re.findall(r"\b(?:that|this|(?:the )?same) (\w+)", words) if n in names),
        None,
    )
    singular = re.search(r"\b(he|she|him|her|his|that person|that one)\b", words)
    if not target and not singular:
        return None, None
    previous = next((t for t in reversed(history) if "sql" in t), None)
    if not previous:
        return None, "Which record do you mean? Please give its name or ID."
    keys = previous.get("keys") or []
    matches = [k for k in keys if not target or k["table"] == target]
    if len(matches) != 1:
        return None, (
            "Which record do you mean? Give its name or ID, or run the earlier "
            "query for one record and ask again."
        )
    return matches[0], None


def asks_payment_total(question, tables):
    """Recognize a total only when the schema has the payment measure."""
    return (
        re.search(r"\bhow much\b.*\b(?:pay|paid)\b", question, re.I)
        and not re.search(r"\b(?:each|per|average|mean|median|first|last payment|largest|smallest)\b", question, re.I)
        and any(t["name"] == "Payments" and any(c["name"] == "amount" for c in t["columns"])
                for t in tables)
    )


def sums_payments(sql):
    tree = parse(sql)
    sources = [tree.args["from"].this, *(j.this for j in tree.args.get("joins", []))]
    aliases = {s.alias_or_name for s in sources if isinstance(s, exp.Table) and s.name == "Payments"}
    return any(
        isinstance(total.this, exp.Column)
        and total.this.name == "amount"
        and total.this.table in aliases
        and total.find_ancestor(exp.Select) is tree
        for item in tree.selects
        for total in item.find_all(exp.Sum)
    )


def matches_reference(sql, key):
    # Only a direct equality in the outer WHERE joined by AND binds the result.
    tree = parse(sql)
    if not tree.args.get("from") or not tree.args.get("where") or tree.find(exp.With):
        return False
    sources = [tree.args["from"].this, *(j.this for j in tree.args.get("joins", []))]
    aliases = [s.alias_or_name for s in sources if isinstance(s, exp.Table) and s.name == key["table"]]
    if len(aliases) != 1:
        return False
    where = tree.args["where"].this.unnest()
    for term in where.flatten() if isinstance(where, exp.And) else [where]:
        term = term.unnest()
        if not isinstance(term, exp.EQ):
            continue
        col, value = term.left, term.right
        if (
            isinstance(col, exp.Column)
            and (col.table == aliases[0] or (not col.table and len(sources) == 1))
            and col.name == key["column"]
            and isinstance(value, exp.Literal)
            and value.is_int
            and value.this == key["value"]
        ):
            return True
    return False
