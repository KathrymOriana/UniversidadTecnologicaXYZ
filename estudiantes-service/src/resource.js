'use strict';
const { HttpError } = require('./errors');
const { count } = require('./remote');

const MATRICULAS = process.env.MATRICULAS_URL || 'http://localhost:3004';

module.exports = {
  title: 'Microservicio de Estudiantes',
  path: '/api/estudiantes',
  port: 3001,
  table: 'estudiantes',
  filters: ['carrera', 'codigo'],
  searchCols: ['codigo', 'nombres', 'apellidos', 'correo', 'carrera'],
  conflictMsg: 'Ya existe un estudiante con ese código o correo.',
  fields: {
    codigo: { type: 'string', max: 20, pattern: /^[A-Za-z0-9-]+$/, required: true },
    nombres: { type: 'string', max: 100, required: true },
    apellidos: { type: 'string', max: 100, required: true },
    correo: { type: 'string', max: 150, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, required: true },
    carrera: { type: 'string', max: 100, required: true },
  },
  // Integridad entre servicios: no se elimina un estudiante con matrículas.
  async beforeDelete(id) {
    if ((await count(`${MATRICULAS}/api/matriculas?estudiante_id=${id}&limit=1`)) > 0) {
      throw new HttpError(409, 'El estudiante tiene matrículas. Retíralo de sus cursos antes de eliminarlo.');
    }
  },
};
