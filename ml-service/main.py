import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
import httpx
from fastapi import FastAPI, Depends, HTTPException, Header
from pydantic import BaseModel, Field
from typing import Literal
from engine import generate, MODEL, URL
from validation import validate
from retrieval import retrieve

TOKEN = os.environ["SERVICE_TOKEN"]
if len(TOKEN) < 32:
    raise RuntimeError("Set a strong service token")


def authorize(x_service_token: str = Header(default="")):
    if not secrets.compare_digest(TOKEN, x_service_token):
        raise HTTPException(403, "Private service")


app = FastAPI(title="Text2Query ML", dependencies=[Depends(authorize)])


class Schema(BaseModel):
    schemaId: int = Field(gt=0)
    tables: list[dict] = Field(min_length=1)


class Question(Schema):
    question: str = Field(min_length=2, max_length=2000)
    mode: Literal["default", "none", "full", "retrieval", "corrected"] = "default"


class Statement(Schema):
    sql: str = Field(min_length=1, max_length=16000)


@app.get("/health")
def health():
    try:
        data = httpx.get(URL + "/api/tags", timeout=3).raise_for_status().json()
        ready = any(m["name"] in (MODEL, MODEL + ":latest") for m in data["models"])
    except (httpx.HTTPError, KeyError):
        ready = False
    return {"model": MODEL, "ready": ready}


@app.post("/retrieve-schema")
def retrieval(q: Question):
    return {"tables": retrieve(q.tables, q.question, True)}


@app.post("/validate-sql")
def check(q: Statement):
    return validate(q.sql, q.tables)


@app.post("/generate-sql")
def generation(q: Question):
    try:
        return generate(q.tables, q.question, q.mode)
    except httpx.HTTPError:
        raise HTTPException(
            503, "Local Ollama unavailable. Check its address and installed model."
        )
