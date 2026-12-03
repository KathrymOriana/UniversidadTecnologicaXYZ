CREATE TABLE IF NOT EXISTS matriculas (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  estudiante_id INTEGER NOT NULL,
  curso_id INTEGER NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (estudiante_id, curso_id)
);
CREATE INDEX IF NOT EXISTS idx_matriculas_curso ON matriculas (curso_id);
CREATE INDEX IF NOT EXISTS idx_matriculas_estudiante ON matriculas (estudiante_id);
