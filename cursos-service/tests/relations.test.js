'use strict';
jest.mock('../src/db', () => ({ query: jest.fn(), pool: { end: jest.fn() } }));
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');

const app = createApp();
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
beforeEach(() => db.query.mockReset());

describe('Integridad entre microservicios (cursos)', () => {
  test('no elimina un curso con estudiantes matriculados -> 409', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(ok({ total: 5 }));
    const r = await request(app).delete('/api/cursos/1');
    expect(r.status).toBe(409);
    expect(r.body.error).toMatch(/matriculados/);
    expect(db.query).not.toHaveBeenCalled();
  });
  test('no elimina un curso con tareas -> 409', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(ok({ total: 0 })).mockResolvedValueOnce(ok({ total: 3 }));
    const r = await request(app).delete('/api/cursos/1');
    expect(r.status).toBe(409);
    expect(r.body.error).toMatch(/tareas/);
  });
  test('elimina un curso sin dependencias', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ total: 0 }));
    db.query.mockResolvedValueOnce({ rows: [{ id: 1 }] });
    expect((await request(app).delete('/api/cursos/1')).status).toBe(204);
  });
});
