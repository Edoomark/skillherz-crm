import { Hono } from "hono";

const app = new Hono();

app.get("/health", (c) => c.json({ ok: true, servizio: "crm-api" }));

export default app;
