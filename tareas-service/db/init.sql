CREATE TABLE IF NOT EXISTS tareas (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  curso_id INTEGER NOT NULL,
  titulo VARCHAR(150) NOT NULL,
  descripcion VARCHAR(1000),
  prioridad VARCHAR(10) NOT NULL DEFAULT 'Media' CHECK (prioridad IN ('Alta', 'Media', 'Baja')),
  estado VARCHAR(15) NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente', 'En proceso', 'Completada')),
  usuario_asignado VARCHAR(100) NOT NULL,
  fecha_limite DATE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tareas_curso ON tareas (curso_id);
CREATE INDEX IF NOT EXISTS idx_tareas_usuario ON tareas (usuario_asignado);
CREATE INDEX IF NOT EXISTS idx_tareas_estado ON tareas (estado);
