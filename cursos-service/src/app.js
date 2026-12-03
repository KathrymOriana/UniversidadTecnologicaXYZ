"use strict";
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const swaggerUi = require("swagger-ui-express");
const { HttpError } = require("./errors");
const crud = require("./crud");
const openapi = require("./openapi");
const resource = require("./resource");

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { "upgrade-insecure-requests": null },
      },
    }),
  );
  const origins = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(cors({ origin: origins.length ? origins : false }));
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: "10kb" }));

  app.get("/health", (req, res) =>
    res.json({ servicio: resource.title, estado: "activo" }),
  );
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi(resource)));
  app.use(resource.path, crud(resource));

  app.use((req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

  app.use((err, req, res, next) => {
    if (err instanceof HttpError)
      return res.status(err.status).json({ error: err.message });
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ error: "JSON inválido" });
    if (err.type === "entity.too.large")
      return res.status(413).json({ error: "Solicitud demasiado grande" });
    if (err.code === "23505")
      return res
        .status(409)
        .json({
          error:
            resource.conflictMsg || "Ya existe un registro con ese valor único",
        });
    if (err.code && /^(22|23)/.test(err.code))
      return res.status(400).json({ error: "Datos inválidos" });
    console.error(err); // el detalle interno nunca se envía al cliente
    return res.status(500).json({ error: "Error interno del servidor" });
  });
  return app;
}

module.exports = { createApp };
