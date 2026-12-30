import { env, fail } from "./db.js";
export async function ml(path, data) {
  let res;
  try {
    res = await fetch((env.ML_URL || "http://127.0.0.1:8000") + "/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Service-Token": env.SERVICE_TOKEN,
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(data ? 250000 : 5000),
    });
  } catch {
    fail("ML service unavailable. Check FastAPI and Ollama.", 503);
  }
  if (!res.ok)
    fail(
      res.status === 503
        ? "Ollama unavailable. Check the configured model."
        : "ML service error. Check service settings and logs.",
      503,
    );
  return res.json();
}
