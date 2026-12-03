'use strict';
jest.mock('../src/db', () => ({ query: jest.fn(), pool: { end: jest.fn() } }));
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');

const app = createApp();
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
beforeEach(() => db.query.mockReset());

describe('Integridad entre microservicios (estudiantes)', () => {
  test('no elimina un estudiante con matrículas -> 409', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ total: 2 }));
    const r = await request(app).delete('/api/estudiantes/1');
    expect(r.status).toBe(409);
    expect(db.query).not.toHaveBeenCalled();
  });
  test('elimina si no tiene matrículas', async () => {
    global.fetch = jest.fn().mockResolvedValue(ok({ total: 0 }));
    db.query.mockResolvedValueOnce({ rows: [{ id: 1 }] });
    expect((await request(app).delete('/api/estudiantes/1')).status).toBe(204);
  });
  test('si el servicio de matrículas no responde -> 503 y no elimina', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const r = await request(app).delete('/api/estudiantes/1');
    expect(r.status).toBe(503);
    expect(db.query).not.toHaveBeenCalled();
  });
});
