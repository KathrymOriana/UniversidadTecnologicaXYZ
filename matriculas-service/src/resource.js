'use strict';
const { HttpError } = require('./errors');
const { exists } = require('./remote');

const ESTUDIANTES = process.env.ESTUDIANTES_URL || 'http://localhost:3001';
const CURSOS = process.env.CURSOS_URL || 'http://localhost:3002';

module.exports = {
  title: 'Microservicio de Matrículas',
  path: '/api/matriculas',
  port: 3004,
  table: 'matriculas',
  filters: ['curso_id', 'estudiante_id'],
  searchCols: [],
  conflictMsg: 'El estudiante ya está matriculado en este curso.',
  fields: {
    estudiante_id: { type: 'int', min: 1, max: 2147483647, required: true },
    curso_id: { type: 'int', min: 1, max: 2147483647, required: true },
  },
  // Estudiante y curso deben existir en sus respectivos microservicios.
  async beforeSave(data) {
    if (data.estudiante_id !== undefined && !(await exists(`${ESTUDIANTES}/api/estudiantes/${data.estudiante_id}`))) {
      throw new HttpError(422, 'El estudiante indicado no existe.');
    }
    if (data.curso_id !== undefined && !(await exists(`${CURSOS}/api/cursos/${data.curso_id}`))) {
      throw new HttpError(422, 'El curso indicado no existe.');
    }
  },
};
