'use strict';
jest.mock('../src/db', () => ({ query: jest.fn(), pool: { end: jest.fn() } }));
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');

const app = createApp();
const found = { ok: true, status: 200, json: async () => ({ id: 1 }) };
const missing = { ok: false, status: 404, json: async () => ({}) };
beforeEach(() => db.query.mockReset());

describe('Matrículas: estudiante y curso deben existir', () => {
  test('rechaza un estudiante inexistente -> 422', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(missing);
    const r = await request(app).post('/api/matriculas').send({ estudiante_id: 9, curso_id: 1 });
    expect(r.status).toBe(422);
    expect(r.body.error).toMatch(/estudiante/);
  });
  test('rechaza un curso inexistente -> 422', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(found).mockResolvedValueOnce(missing);
    const r = await request(app).post('/api/matriculas').send({ estudiante_id: 1, curso_id: 9 });
    expect(r.status).toBe(422);
    expect(r.body.error).toMatch(/curso/);
  });
  test('matricula cuando ambos existen', async () => {
    global.fetch = jest.fn().mockResolvedValue(found);
    db.query.mockResolvedValueOnce({ rows: [{ id: 1, estudiante_id: 1, curso_id: 2 }] });
    expect((await request(app).post('/api/matriculas').send({ estudiante_id: 1, curso_id: 2 })).status).toBe(201);
  });
  test('evita matrícula duplicada -> 409 con mensaje claro', async () => {
    global.fetch = jest.fn().mockResolvedValue(found);
    db.query.mockRejectedValueOnce({ code: '23505' });
    const r = await request(app).post('/api/matriculas').send({ estudiante_id: 1, curso_id: 2 });
    expect(r.status).toBe(409);
    expect(r.body.error).toMatch(/ya está matriculado/);
  });
});
