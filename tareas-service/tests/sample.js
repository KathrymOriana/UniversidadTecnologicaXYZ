'use strict';
module.exports = {
  valid: { curso_id: 1, titulo: 'Preparar informe final', descripcion: 'Informe del proyecto', prioridad: 'Alta', estado: 'En proceso', usuario_asignado: 'Dr. Luis Medina', fecha_limite: '2026-12-10' },
  invalid: { titulo: '', curso_id: 0, prioridad: 'Urgente', fecha_limite: '10/12/2026' },
};
