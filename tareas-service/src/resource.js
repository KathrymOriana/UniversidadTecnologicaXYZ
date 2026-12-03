'use strict';
const { HttpError } = require('./errors');
const { exists } = require('./remote');

const CURSOS = process.env.CURSOS_URL || 'http://localhost:3002';

module.exports = {
  title: 'Microservicio de Tareas',
  path: '/api/tareas',
  port: 3003,
  table: 'tareas',
  filters: ['curso_id', 'usuario_asignado', 'estado', 'prioridad'],
  searchCols: ['titulo', 'descripcion'],
  fields: {
    curso_id: { type: 'int', min: 1, max: 2147483647, required: true },
    titulo: { type: 'string', max: 150, required: true },
    descripcion: { type: 'string', max: 1000 },
    prioridad: { type: 'string', max: 10, enum: ['Alta', 'Media', 'Baja'] },
    estado: { type: 'string', max: 15, enum: ['Pendiente', 'En proceso', 'Completada'] },
    usuario_asignado: { type: 'string', max: 100, required: true },
    fecha_limite: { type: 'string', max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/ },
  },
  // Toda tarea pertenece a un curso que debe existir en el microservicio de cursos.
  async beforeSave(data) {
    if (data.curso_id !== undefined && !(await exists(`${CURSOS}/api/cursos/${data.curso_id}`))) {
      throw new HttpError(422, 'El curso indicado no existe.');
    }
  },
};
