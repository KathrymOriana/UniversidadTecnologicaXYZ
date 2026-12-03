'use strict';
const request = require('supertest');
const { createApp, targets } = require('../src/app');

const app = createApp();

describe('API Gateway', () => {
  test('GET /health responde y lista las rutas', async () => {
    const r = await request(app).get('/health');
    expect(r.status).toBe(200);
    expect(r.body.rutas).toEqual(Object.keys(targets));
  });
  test('envía cabeceras de seguridad', async () => {
    const r = await request(app).get('/health');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['content-security-policy']).toContain("default-src 'self'");
  });
  test('sirve la interfaz web', async () => {
    const r = await request(app).get('/');
    expect(r.status).toBe(200);
    expect(r.text).toContain('Universidad');
  });
  test('ruta desconocida -> 404 JSON', async () => {
    const r = await request(app).get('/api/otra-cosa');
    expect(r.status).toBe(404);
  });
  test('si el microservicio no responde -> 502 sin detalles internos', async () => {
    const r = await request(app).get('/api/estudiantes');
    expect(r.status).toBe(502);
    expect(r.body.error).toBe('Servicio no disponible');
  });
});
