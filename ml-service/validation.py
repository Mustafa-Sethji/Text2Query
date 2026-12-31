import re
import sqlglot
from sqlglot import exp
from sqlglot.optimizer.qualify import qualify
from sqlglot.optimizer.scope import traverse_scope

# Permit explicit expression types only. Never send the original text to MySQL.
ALLOWED = set(
    """
select from table tablealias identifier column alias star literal boolean null
distinct where group having order ordered limit offset join subquery paren
with cte window windowspec partition tuple exists in between like is not and or
eq neq gt gte lt lte nullsafeeq add sub mul div intdiv mod neg interval var
datatype datatypeparam cast extract case if ifnull coalesce nullif
sum count avg min max round abs ceil floor pow sqrt variance stddev stddevpop
rownumber rank denserank lag lead ntile firstvalue lastvalue percentrank
currentdate currenttimestamp currenttime date dateadd datesub datediff
timestampadd timestampsub tsordsadd tsordstodate year month day dayofmonth
dayofweek dayofyear lastday week weekofyear quarter hour minute second
timetostr strtotime strtodate monthname lower upper length concat concatws
substring trim replace groupconcat greatEST least left right""".lower().split()
)


def parse(sql):
    if not sql or len(sql) > 16000 or re.search(r"/\*|\*/|--|#|@|\x00", sql):
        raise ValueError("Use one SELECT without comments or variables")
    statements = sqlglot.parse(sql, read="mysql")
    if len(statements) != 1 or not isinstance(statements[0], exp.Select):
        raise ValueError("Only one read-only SELECT is supported")
    tree = statements[0]
    for node in tree.walk():
        if node.key not in ALLOWED:
            raise ValueError("Unsupported SQL construct: " + node.key)
        if isinstance(node, exp.Identifier) and not re.fullmatch(
            r"[A-Za-z_][A-Za-z0-9_ ]{0,63}", node.name
        ):
            raise ValueError("Use simple identifiers")
        if isinstance(node, exp.Table) and (
            node.db or node.catalog or not isinstance(node.this, exp.Identifier)
        ):
            raise ValueError("Use only unqualified schema tables")
        if isinstance(node, exp.Column) and (node.db or node.catalog):
            raise ValueError("Cross-database references are forbidden")
        if isinstance(node, exp.With) and node.args.get("recursive"):
            raise ValueError("Recursive queries are disabled")
        if isinstance(node, exp.Join) and (
            not node.args.get("on")
            or node.kind not in ("", "INNER", "OUTER")
            or node.side not in ("", "LEFT", "RIGHT")
        ):
            raise ValueError("Use an explicit JOIN ON a foreign key")
        if isinstance(node, (exp.Limit, exp.Offset)) and not getattr(
            node.expression, "is_int", False
        ):
            raise ValueError("Use an integer limit and offset")
    return tree


def inspect_sql(sql, tables):
    tree = parse(sql)
    schema = {t["name"]: {c["name"]: c["type"] for c in t["columns"]} for t in tables}
    keys = {
        frozenset(((t["name"], c["name"]), (r["table"], r["column"])))
        for t in tables
        for c in t["columns"]
        if (r := c.get("ref"))
    }
    used = set()
    for scope in traverse_scope(tree):
        for _, source in scope.selected_sources.values():
            if isinstance(source, exp.Table):
                if source.name not in schema:
                    raise ValueError("Unknown table " + source.name)
                used.add(source.name)
    if not used:
        raise ValueError("Reference a selected database table")
    qualified = qualify(
        tree.copy(),
        dialect="mysql",
        schema=schema,
        infer_schema=False,
        validate_qualify_columns=True,
    )
    columns = set()
    warnings = []
    for scope in traverse_scope(qualified):
        aliases = {
            k: v.name if isinstance(v, exp.Table) else None
            for k, (_, v) in scope.selected_sources.items()
        }
        for col in scope.columns:
            if base := aliases.get(col.table):
                if col.name not in schema[base]:
                    raise ValueError("Unknown column " + col.name)
                columns.add(base + "." + col.name)
        for join in scope.expression.args.get("joins") or []:
            target = join.this.alias_or_name
            valid = False
            for cond in (
                join.args["on"].flatten()
                if isinstance(join.args["on"], exp.And)
                else [join.args["on"]]
            ):
                if not isinstance(cond, exp.EQ) or not all(
                    isinstance(c, exp.Column) for c in (cond.left, cond.right)
                ):
                    continue
                a, b = cond.left, cond.right
                if target not in (a.table, b.table) or a.table == b.table:
                    continue
                if not aliases.get(a.table) or not aliases.get(b.table):
                    warnings.append(
                        "Check the join against the derived table manually."
                    )
                    valid = True
                elif (
                    frozenset(((aliases[a.table], a.name), (aliases[b.table], b.name)))
                    in keys
                ):
                    valid = True
            if not valid:
                raise ValueError(
                    "JOIN " + target + " must match a declared foreign key"
                )

    def render(n):
        return n.sql(
            dialect="mysql", comments=False, unsupported_level=sqlglot.ErrorLevel.RAISE
        )

    canonical = render(tree)
    parse(canonical)
    # Direct columns only. An alias on an aggregate never identifies a record.
    projections = []
    if not tree.args.get("with") and len(qualified.selects) == len(tree.selects):
        for index, item in enumerate(qualified.selects):
            col = item.unalias()
            if isinstance(col, exp.Column) and aliases.get(col.table):
                projections.append(dict(index=index, table=aliases[col.table], column=col.name))
    joins = [render(n) for n in tree.find_all(exp.Join)]
    filters = [render(n) for n in tree.find_all(exp.Where, exp.Having)]
    aggs = list(dict.fromkeys(render(n) for n in tree.find_all(exp.AggFunc)))
    text = "Reads " + ", ".join(sorted(used)) + "."
    if joins:
        text += f" Links records using {len(joins)} join(s)."
    if filters:
        text += " Keeps rows or groups matching the listed conditions."
    if aggs:
        text += " Calculates " + ", ".join(aggs) + "."
    if group := tree.args.get("group"):
        text += " Groups by " + ", ".join(render(c) for c in group.expressions) + "."
    if order := tree.args.get("order"):
        text += " Sorts by " + ", ".join(render(c) for c in order.expressions) + "."
    if limit := tree.args.get("limit"):
        text += " Returns at most " + render(limit.expression) + " rows."
    return dict(
        status="valid",
        sql=tree.sql(dialect="mysql", pretty=True, comments=False),
        tables=sorted(used),
        columns=sorted(columns),
        projections=projections,
        joins=joins,
        filters=filters,
        aggregations=aggs,
        explanation=text,
        warnings=warnings,
    )


def validate(sql, tables):
    try:
        return inspect_sql(sql, tables)
    except (
        ValueError,
        sqlglot.errors.SqlglotError,
        KeyError,
        TypeError,
        RecursionError,
    ) as e:
        return dict(
            status="invalid",
            message=re.sub(r"\x1b\[[0-9;]*m", "", str(e))[:400],
            sql="",
        )
