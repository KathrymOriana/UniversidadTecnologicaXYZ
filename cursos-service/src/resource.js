'use strict';
const { HttpError } = require('./errors');
const { count } = require('./remote');

const MATRICULAS = process.env.MATRICULAS_URL || 'http://localhost:3004';
const TAREAS = process.env.TAREAS_URL || 'http://localhost:3003';

module.exports = {
  title: 'Microservicio de Cursos',
  path: '/api/cursos',
  port: 3002,
  table: 'cursos',
  filters: ['docente', 'codigo'],
  searchCols: ['codigo', 'nombre', 'docente'],
  conflictMsg: 'Ya existe un curso con ese código.',
  fields: {
    codigo: { type: 'string', max: 20, pattern: /^[A-Za-z0-9-]+$/, required: true },
    nombre: { type: 'string', max: 150, required: true },
    creditos: { type: 'int', min: 1, max: 10, required: true },
    docente: { type: 'string', max: 100, required: true },
  },
  // Integridad entre servicios: no se elimina un curso con estudiantes o tareas.
  async beforeDelete(id) {
    if ((await count(`${MATRICULAS}/api/matriculas?curso_id=${id}&limit=1`)) > 0) {
      throw new HttpError(409, 'El curso tiene estudiantes matriculados. Retíralos antes de eliminarlo.');
    }
    if ((await count(`${TAREAS}/api/tareas?curso_id=${id}&limit=1`)) > 0) {
      throw new HttpError(409, 'El curso tiene tareas registradas. Elimínalas antes de borrar el curso.');
    }
  },
};
