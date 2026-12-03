'use strict';
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('./db');
const resource = require('./resource');
const { createApp } = require('./app');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Falta la variable DATABASE_URL');
  await db.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'init.sql'), 'utf8'));
  const port = Number(process.env.PORT) || resource.port;
  const server = createApp().listen(port, () => console.log(`${resource.title} escuchando en el puerto ${port}`));
  const stop = () => server.close(() => db.pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
