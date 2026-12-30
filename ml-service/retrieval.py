import os
from collections import deque
from functools import lru_cache


def describe(table):
    fields = []
    for col in table["columns"]:
        text = col["name"] + " " + col["type"]
        if col.get("pk"):
            text += " PK"
        if col.get("uniqueKey"):
            text += " UNIQUE"
        if ref := col.get("ref"):
            text += f" FK -> {ref['table']}.{ref['column']}"
        if col.get("description"):
            text += " (" + col["description"] + ")"
        fields.append(text)
    return f"{table['name']} {table.get('description', '')} (" + ", ".join(fields) + ")"


@lru_cache(maxsize=1)
def encoder():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(
        os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"),
        device="cpu",
    )


def expand(tables, ranked):
    graph = {t["name"]: set() for t in tables}
    for t in tables:
        for c in t["columns"]:
            if r := c.get("ref"):
                a, b = t["name"], r["table"]
                graph[a].add(b)
                graph[b].add(a)
    chosen = set(ranked)
    for start in ranked:
        chosen.update(graph[start])
        queue = deque([[start]])
        seen = {start}
        while queue:
            path = queue.popleft()
            if path[-1] in ranked:
                chosen.update(path)
            for n in sorted(graph[path[-1]] - seen):
                seen.add(n)
                queue.append(path + [n])
    return [t for t in tables if t["name"] in chosen]


def retrieve(tables, question, force=False):
    if not force and len(tables) <= 8 and sum(len(describe(t)) for t in tables) < 12000:
        return tables
    texts = [describe(t) for t in tables]
    vectors = encoder().encode([question, *texts], normalize_embeddings=True)
    scores = vectors[1:] @ vectors[0]
    ranked = [tables[i]["name"] for i in scores.argsort()[::-1][:3]]
    return expand(tables, ranked)
