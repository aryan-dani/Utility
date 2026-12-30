import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { corsMiddleware } from "./middleware/cors.js";
import { healthRoutes } from "./routes/health.js";
import { v1Routes } from "./routes/v1.js";
import { adminRoutes } from "./routes/admin.js";
import { qaRoutes } from "./routes/qa.js";
import { videoRoutes } from "./routes/videos.js";
import { stateRoutes } from "./routes/state.js";
import { publicRoutes } from "./routes/public.js";
import { internalRoutes } from "./routes/internal.js";
import { env } from "../lib/env.js";
import { closeDb } from "../db/client.js";

const app = new Hono();

app.use("*", corsMiddleware());
app.use(
  "*",
  bodyLimit({
    maxSize: 512 * 1024,
    onError: (c) => c.json({ error: "Payload too large" }, 413),
  }),
);

app.route("/", healthRoutes);
app.route("/v1/admin", adminRoutes);
app.route("/v1/qa", qaRoutes);
app.route("/v1/videos", videoRoutes);
app.route("/v1", v1Routes);
app.route("/v1", stateRoutes);
app.route("/public", publicRoutes);
app.route("/internal", internalRoutes);

app.notFound((c) => c.json({ error: "Not found" }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Internal error" }, 500);
});

const port = env().PORT;
// Bind all interfaces inside the container. Host isolation still comes from
// compose publishing only 127.0.0.1:18100:18100 — not from this hostname.
console.log(`utility-api listening on 0.0.0.0:${port}`);
const server = serve({ fetch: app.fetch, port, hostname: "0.0.0.0" });

// Node is PID 1 in the container, so without a handler SIGTERM is ignored and
// Docker kills in-flight requests 10s later.
function shutdown() {
  setTimeout(() => process.exit(0), 8_000).unref();
  server.close(() => {
    void closeDb().finally(() => process.exit(0));
  });
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
