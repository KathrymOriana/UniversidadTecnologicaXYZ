'use strict';
// Datos de ejemplo con relaciones reales:  node scripts/seed.js   (requiere el sistema en marcha)
const base = process.env.GATEWAY_URL || 'http://localhost:8080';
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

async function call(method, path, body) {
  const res = await fetch(`${base}/api/${path}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: res.status === 204 ? null : await res.json().catch(() => null) };
}
// Crea el registro o, si ya existía (409), devuelve el existente buscándolo por código.
async function ensure(recurso, body) {
  const r = await call('POST', recurso, body);
  if (r.status === 201) return r.json;
  if (r.status === 409 && body.codigo) return (await call('GET', `${recurso}?codigo=${encodeURIComponent(body.codigo)}`)).json.data[0];
  throw new Error(`${recurso}: ${r.status} ${JSON.stringify(r.json)}`);
}

const carreras = ['Ingeniería de Sistemas', 'Ingeniería de Software', 'Ciencia de Datos', 'Ingeniería Industrial'];
const nombres = [
  ['Kathrym', 'Paredes'], ['Mateo', 'Quispe'], ['Lucía', 'Ramos'], ['Diego', 'Huamán'], ['Valeria', 'Cáceres'], ['Sebastián', 'Flores'],
  ['Camila', 'Mamani'], ['Andrés', 'Salazar'], ['Fernanda', 'Choque'], ['Joaquín', 'Vilca'], ['Renata', 'Núñez'], ['Bruno', 'Condori'],
  ['Alejandra', 'Tapia'], ['Gabriel', 'Zeballos'],
];
const cursos = [
  { codigo: 'CT-101', nombre: 'Inteligencia Artificial', creditos: 4, docente: 'Dr. Luis Medina' },
  { codigo: 'IN-202', nombre: 'Desarrollo Web', creditos: 3, docente: 'Mg. Carla Soto' },
  { codigo: 'BD-301', nombre: 'Bases de Datos', creditos: 4, docente: 'Ing. Raúl Vega' },
  { codigo: 'RD-210', nombre: 'Redes de Computadoras', creditos: 3, docente: 'Mg. Andrea Salas' },
  { codigo: 'SO-220', nombre: 'Sistemas Operativos', creditos: 3, docente: 'Dr. Jorge Paz' },
  { codigo: 'ES-150', nombre: 'Estadística Aplicada', creditos: 3, docente: 'Mg. Elena Rojas' },
];
const tareasPorCurso = [
  [['Preparar informe final', 'Alta', 'En proceso', 5], ['Taller de redes neuronales', 'Media', 'Completada', -4], ['Lectura: ética en IA', 'Baja', 'Pendiente', 12]],
  [['Entrega de proyecto', 'Alta', 'Pendiente', 0], ['Maquetar portafolio web', 'Media', 'En proceso', 8], ['Revisar proyecto de desarrollo', 'Baja', 'Pendiente', 3]],
  [['Estudiar para el examen de BD', 'Media', 'Completada', 2], ['Diseño del modelo relacional', 'Alta', 'En proceso', 6], ['Consultas SQL avanzadas', 'Media', 'Pendiente', 14]],
  [['Configurar red por VLAN', 'Alta', 'Pendiente', 4], ['Informe de topologías', 'Baja', 'Completada', -6]],
  [['Práctica de procesos e hilos', 'Media', 'En proceso', 9], ['Cuestionario de memoria virtual', 'Baja', 'Pendiente', 16]],
  [['Análisis de regresión', 'Alta', 'Pendiente', 11], ['Ejercicios de probabilidad', 'Media', 'Completada', -2]],
];

(async () => {
  const est = [];
  for (const [i, [n, a]] of nombres.entries()) {
    est.push(await ensure('estudiantes', {
      codigo: `U2024${String(i + 1).padStart(3, '0')}`, nombres: n, apellidos: a,
      correo: `${n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}.${a.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}@xyz.edu.pe`,
      carrera: carreras[i % carreras.length],
    }));
  }
  const cur = [];
  for (const c of cursos) cur.push(await ensure('cursos', c));

  let m = 0;
  for (const [i, e] of est.entries()) {
    for (const k of [0, 1, 2]) {
      if ((i + k) % 3 === 2 && i % 2) continue; // no todos llevan 3 cursos
      const r = await call('POST', 'matriculas', { estudiante_id: e.id, curso_id: cur[(i + k * 2) % cur.length].id });
      if (r.status === 201) m += 1;
    }
  }
  let t = 0;
  for (const [i, c] of cur.entries()) {
    for (const [titulo, prioridad, estado, d] of tareasPorCurso[i]) {
      const ya = (await call('GET', `tareas?curso_id=${c.id}&q=${encodeURIComponent(titulo)}`)).json.total;
      if (ya) continue;
      const r = await call('POST', 'tareas', { curso_id: c.id, titulo, prioridad, estado, usuario_asignado: c.docente, fecha_limite: day(d) });
      if (r.status === 201) t += 1;
    }
  }
  console.log(`Listo: ${est.length} estudiantes, ${cur.length} cursos, ${m} matrículas nuevas, ${t} tareas nuevas.`);
})().catch((e) => { console.error('Error al cargar datos de ejemplo:', e.message); process.exit(1); });
