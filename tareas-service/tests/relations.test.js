'use strict';
jest.mock('../src/db', () => ({ query: jest.fn(), pool: { end: jest.fn() } }));
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { valid } = require('./sample');

const app = createApp();
beforeEach(() => db.query.mockReset());

describe('Las tareas pertenecen a un curso existente', () => {
  test('rechaza crear una tarea si el curso no existe -> 422', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    const r = await request(app).post('/api/tareas').send(valid);
    expect(r.status).toBe(422);
    expect(db.query).not.toHaveBeenCalled();
  });
  test('exige curso_id al crear -> 400', async () => {
    const { curso_id, ...sinCurso } = valid; // eslint-disable-line no-unused-vars
    expect((await request(app).post('/api/tareas').send(sinCurso)).status).toBe(400);
  });
  test('crea la tarea si el curso existe', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 1 }) });
    db.query.mockResolvedValueOnce({ rows: [{ id: 9, ...valid }] });
    const r = await request(app).post('/api/tareas').send(valid);
    expect(r.status).toBe(201);
    expect(global.fetch.mock.calls[0][0]).toContain('/api/cursos/1');
  });
  test('un PATCH sin curso_id no consulta al servicio de cursos', async () => {
    global.fetch = jest.fn();
    db.query.mockResolvedValueOnce({ rows: [{ id: 1, ...valid }] });
    expect((await request(app).patch('/api/tareas/1').send({ estado: 'Completada' })).status).toBe(200);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
