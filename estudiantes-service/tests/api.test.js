'use strict';
jest.mock('../src/db', () => ({ query: jest.fn(), pool: { end: jest.fn() } }));
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const resource = require('../src/resource');
const crud = require('../src/crud');
const { valid, invalid } = require('./sample');

const app = createApp();
const base = resource.path;
const row = { id: 1, ...valid };
const firstKey = Object.keys(valid)[0];
beforeEach(() => {
  db.query.mockReset();
  // Los otros microservicios se simulan: por defecto "existe" y "no tiene dependencias".
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ total: 0, data: [] }) });
});

describe(`Pruebas unitarias: validación (${resource.table})`, () => {
  test('acepta datos válidos y descarta campos desconocidos', () => {
    const { errors, data } = crud.validate(resource.fields, { ...valid, admin: true });
    expect(errors).toEqual([]);
    expect(data).not.toHaveProperty('admin');
  });
  test('rechaza datos inválidos', () => {
    expect(crud.validate(resource.fields, invalid).errors.length).toBeGreaterThan(0);
  });
  test('exige los campos obligatorios', () => {
    expect(crud.validate(resource.fields, {}).errors.length).toBeGreaterThan(0);
  });
  test('en modo parcial no exige obligatorios', () => {
    expect(crud.validate(resource.fields, {}, true).errors).toEqual([]);
  });
});

describe(`Pruebas de integración: ${base}`, () => {
  test('GET /health', async () => {
    const r = await request(app).get('/health');
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe('activo');
  });

  test('cabeceras de seguridad activas', async () => {
    const r = await request(app).get('/health');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });

  test('GET lista paginada', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ count: '1' }] }).mockResolvedValueOnce({ rows: [row] });
    const r = await request(app).get(base);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ total: 1, page: 1, limit: 50 });
    expect(r.body.data).toHaveLength(1);
  });

  test('GET filtra con parámetros enlazados (no concatena valores)', async () => {
    const f = resource.filters.find((x) => resource.fields[x].type !== 'int');
    if (!f) return;
    const attack = "' OR 1=1 --";
    db.query.mockResolvedValue({ rows: [{ count: 0 }] });
    const r = await request(app).get(base).query({ [f]: attack });
    expect(r.status).toBe(200);
    expect(db.query.mock.calls[0][0]).not.toContain('OR 1=1');
    expect(db.query.mock.calls[0][1]).toEqual([attack]);
  });

  test('GET filtros enteros: acepta números y rechaza texto', async () => {
    const f = resource.filters.find((x) => resource.fields[x].type === 'int');
    if (!f) return;
    db.query.mockResolvedValue({ rows: [{ count: 0 }] });
    expect((await request(app).get(base).query({ [f]: '3' })).status).toBe(200);
    expect(db.query.mock.calls[0][1]).toEqual([3]);
    expect((await request(app).get(base).query({ [f]: 'abc' })).status).toBe(400);
  });

  test('GET ?ids= acepta lista de enteros y rechaza otras cosas', async () => {
    db.query.mockResolvedValue({ rows: [{ count: 0 }] });
    expect((await request(app).get(base).query({ ids: '1,2,3' })).status).toBe(200);
    expect(db.query.mock.calls[0][1]).toEqual([[1, 2, 3]]);
    expect((await request(app).get(base).query({ ids: '1;DROP TABLE x' })).status).toBe(400);
  });

  test('GET ?sort= solo admite campos conocidos', async () => {
    db.query.mockResolvedValue({ rows: [{ count: 0 }] });
    expect((await request(app).get(base).query({ sort: '-id' })).status).toBe(200);
    expect(db.query.mock.calls[1][0]).toContain('ORDER BY id DESC');
    expect((await request(app).get(base).query({ sort: 'id; DROP TABLE x' })).status).toBe(400);
  });

  test('GET ?q= escapa comodines y usa parámetros', async () => {
    if (!resource.searchCols.length) return;
    db.query.mockResolvedValue({ rows: [{ count: 0 }] });
    const r = await request(app).get(base).query({ q: '50%_x' });
    expect(r.status).toBe(200);
    expect(db.query.mock.calls[0][0]).toContain('ILIKE $1');
    expect(db.query.mock.calls[0][1]).toEqual(['%50\\%\\_x%']);
  });

  test('GET rechaza filtros con formato inesperado', async () => {
    const r = await request(app).get(`${base}?${resource.filters[0]}=a&${resource.filters[0]}=b`);
    expect(r.status).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('GET /:id existente', async () => {
    db.query.mockResolvedValueOnce({ rows: [row] });
    const r = await request(app).get(`${base}/1`);
    expect(r.status).toBe(200);
    expect(r.body.id).toBe(1);
  });

  test('GET /:id inexistente -> 404', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    expect((await request(app).get(`${base}/99`)).status).toBe(404);
  });

  test('GET /:id inválido -> 400 sin tocar la BD', async () => {
    expect((await request(app).get(`${base}/abc`)).status).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('POST crea (201)', async () => {
    db.query.mockResolvedValueOnce({ rows: [row] });
    const r = await request(app).post(base).send(valid);
    expect(r.status).toBe(201);
    expect(db.query.mock.calls[0][0]).toMatch(/^INSERT INTO/);
  });

  test('POST con datos inválidos -> 400', async () => {
    const r = await request(app).post(base).send(invalid);
    expect(r.status).toBe(400);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('POST duplicado -> 409', async () => {
    db.query.mockRejectedValueOnce({ code: '23505' });
    expect((await request(app).post(base).send(valid)).status).toBe(409);
  });

  test('POST con JSON mal formado -> 400', async () => {
    const r = await request(app).post(base).set('Content-Type', 'application/json').send('{bad');
    expect(r.status).toBe(400);
  });

  test('error interno no filtra detalles', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    db.query.mockRejectedValueOnce(new Error('password authentication failed'));
    const r = await request(app).get(`${base}/1`);
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('password');
    spy.mockRestore();
  });

  test('PUT actualiza (200)', async () => {
    db.query.mockResolvedValueOnce({ rows: [row] });
    expect((await request(app).put(`${base}/1`).send(valid)).status).toBe(200);
  });

  test('PATCH actualiza parcialmente (200)', async () => {
    db.query.mockResolvedValueOnce({ rows: [row] });
    expect((await request(app).patch(`${base}/1`).send({ [firstKey]: valid[firstKey] })).status).toBe(200);
  });

  test('PATCH vacío -> 400', async () => {
    expect((await request(app).patch(`${base}/1`).send({})).status).toBe(400);
  });

  test('PUT inexistente -> 404', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    expect((await request(app).put(`${base}/9`).send(valid)).status).toBe(404);
  });

  test('DELETE elimina (204)', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 1 }] });
    expect((await request(app).delete(`${base}/1`)).status).toBe(204);
  });

  test('DELETE inexistente -> 404', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    expect((await request(app).delete(`${base}/9`)).status).toBe(404);
  });

  test('ruta desconocida -> 404', async () => {
    expect((await request(app).get('/nada')).status).toBe(404);
  });
});
