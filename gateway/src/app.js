'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { createProxyMiddleware } = require('http-proxy-middleware');

const targets = {
  '/api/estudiantes': process.env.ESTUDIANTES_URL || 'http://localhost:3001',
  '/api/cursos': process.env.CURSOS_URL || 'http://localhost:3002',
  '/api/tareas': process.env.TAREAS_URL || 'http://localhost:3003',
  '/api/matriculas': process.env.MATRICULAS_URL || 'http://localhost:3004',
};

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } } }));
  app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));
  app.get('/health', (req, res) => res.json({ servicio: 'API Gateway', estado: 'activo', rutas: Object.keys(targets) }));

  // No se usa express.json() aquí: el cuerpo se reenvía intacto y cada servicio lo valida.
  for (const [prefix, target] of Object.entries(targets)) {
    app.use(createProxyMiddleware({
      target, pathFilter: prefix, changeOrigin: true, timeout: 10000, proxyTimeout: 10000,
      on: { error: (err, req, res) => { if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Servicio no disponible' })); } },
    }));
  }

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  return app;
}

module.exports = { createApp, targets };
