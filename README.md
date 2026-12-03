# TaskFlow Solutions · Universidad Tecnológica XYZ

Plataforma web académica con arquitectura de microservicios (Node.js + Express + PostgreSQL).
Panel de **administrador** para gestionar **estudiantes**, **cursos**, **matrículas** y **tareas** (cada tarea pertenece a un curso) mediante API REST, con API Gateway y panel web responsive.

## Diseño de la arquitectura backend

**Patrón:** Microservicios independientes detrás de un API Gateway. Cada servicio tiene su propio código y su propia base de datos PostgreSQL, y se despliega por separado (un contenedor por servicio).

**Usuario principal:** El **administrador** de la Universidad Tecnológica XYZ, que gestiona estudiantes, cursos, matrículas y tareas.

```mermaid
flowchart LR
  C[Administrador / Navegador] -->|HTTP| G[API Gateway :8080<br/>+ interfaz web]
  G -->|/api/estudiantes| E[Estudiantes :3001]
  G -->|/api/cursos| K[Cursos :3002]
  G -->|/api/matriculas| M[Matrículas :3004]
  G -->|/api/tareas| T[Tareas :3003]
  E --> DE[(estudiantes_db)]
  K --> DK[(cursos_db)]
  M --> DM[(matriculas_db)]
  T --> DT[(tareas_db)]
  M -. valida que existan .-> E
  M -. valida que exista .-> K
  T -. valida que exista .-> K
  E -. no elimina si hay matrículas .-> M
  K -. no elimina si hay matrículas o tareas .-> M
  K -.-> T
```

## Modelo de datos y relaciones

| Servicio | Campos | Relación |
|---|---|---|
| Estudiantes | id, código, nombres, apellidos, correo, carrera | — |
| Cursos | id, código, nombre, créditos, docente | — |
| Matrículas | id, estudiante_id, curso_id (único por par) | Estudiante ↔ Curso (muchos a muchos) |
| Tareas | id, curso_id, título, descripción, prioridad, estado, usuario_asignado, fecha_límite | Curso → Tareas (una tarea siempre pertenece a un curso) |

Como cada microservicio tiene su propia base de datos, no hay claves foráneas entre ellas: la integridad se garantiza por **validación entre servicios por HTTP** (existencia al crear, bloqueo al eliminar). Si otro servicio no responde, la operación se rechaza con 503 (falla de forma segura).

## Flujo de uso en la interfaz

`Inicio` → `Cursos` → **curso** → pestañas **Estudiantes matriculados** / **Tareas del curso** (crear, editar, eliminar).
`Estudiantes` → **ficha** → cursos matriculados (matricular / retirar).
`Matrículas` → listado general, filtro por curso y alta de matrícula.
`Tareas` → primero se **elige el curso** y luego se gestionan sus tareas.

## Capas dentro de cada servicio

| Archivo | Responsabilidad |
|---|---|
| `src/resource.js` | Definición del recurso: tabla, campos, validaciones, filtros, búsqueda y reglas entre servicios |
| `src/crud.js` | Rutas REST + validación (lista blanca) + SQL parametrizado, `q`, `ids`, `sort`, paginación |
| `src/remote.js` | Consultas HTTP a otros microservicios (3 s de espera máxima) |
| `src/app.js` | Express: helmet, CORS, rate limit, Swagger y manejo de errores |
| `src/db.js` / `src/server.js` | Pool PostgreSQL, arranque y cierre ordenado |

## Endpoints (todos vía gateway, puerto 8080)

| Método | Ruta | Acción |
|---|---|---|
| GET | `/api/{recurso}` | Listar: `page`, `limit`, `q` (búsqueda), `ids=1,2,3`, `sort=campo` o `-campo`, y filtros |
| GET | `/api/{recurso}/:id` | Consultar |
| POST | `/api/{recurso}` | Registrar |
| PUT / PATCH | `/api/{recurso}/:id` | Actualizar (completo / parcial) |
| DELETE | `/api/{recurso}/:id` | Eliminar |

Filtros: `estudiantes` (`carrera`, `codigo`) · `cursos` (`docente`, `codigo`) · `matriculas` (`curso_id`, `estudiante_id`) · `tareas` (`curso_id`, `usuario_asignado`, `estado`, `prioridad`).
Swagger: `http://localhost:3001/docs` (estudiantes), `:3002/docs` (cursos), `:3003/docs` (tareas), `:3004/docs` (matrículas).

## Medidas de seguridad aplicadas

- Consultas SQL **parametrizadas**; orden y columnas solo desde listas blancas.
- **Validación estricta** de entrada y descarte de campos no declarados (anti mass-assignment).
- `helmet` (CSP y demás cabeceras), `x-powered-by` desactivado, **rate limiting**, límite de 10 KB por solicitud.
- CORS cerrado por defecto (`CORS_ORIGINS` para habilitar orígenes concretos).
- Errores internos **no revelan detalles**; códigos 400/404/409/422/413/502/503 consistentes.
- Secretos solo por variables de entorno; contenedores sin root; la base de datos no se expone fuera de Docker.
- Interfaz con `textContent` (sin `innerHTML` con datos) y CSP sin scripts en línea; fuente Inter servida localmente.
- `npm audit` en el CI.

## Opción A: Docker (recomendada)

```bash
cp .env.example .env          # cambia DB_PASSWORD (solo letras y números)
docker compose down -v        # solo si ya habías ejecutado una versión anterior (recrea las bases)
docker compose up --build
node scripts/seed.js          # datos de ejemplo con relaciones
```
Abre **http://localhost:8080**

## Opción B: sin Docker (Node 20+ y PostgreSQL instalados)

```bash
# 1) Crear las 3 bases de datos
psql -U postgres -c "CREATE DATABASE estudiantes_db;" -c "CREATE DATABASE cursos_db;" -c "CREATE DATABASE tareas_db;" -c "CREATE DATABASE matriculas_db;"

# 2) En cada carpeta (estudiantes-service, cursos-service, tareas-service, matriculas-service, gateway):
cp .env.example .env          # ajusta la clave en DATABASE_URL
npm install
npm run dev                   # una terminal por servicio

# 3) Datos de ejemplo
node scripts/seed.js
```
Puertos: gateway 8080 · estudiantes 3001 · cursos 3002 · tareas 3003 · matrículas 3004. Las tablas se crean solas al iniciar.

## Pruebas

```bash
npm run install:all && npm test      # todo el proyecto
cd tareas-service && npm run test:coverage
```
Cada microservicio: unas 30 pruebas (validación, integración con Supertest y reglas entre servicios). El gateway: 5.

## Control de versiones (Git y GitHub)

```bash
git init -b main
git add . && git commit -m "chore: estructura inicial del proyecto"
git remote add origin https://github.com/KathrymOriana/UniversidadTecnologicaXYZ.git
git push -u origin main
```
Para documentar el progreso usa ramas y commits pequeños (`feat:`, `fix:`, `test:`, `docs:`), por ejemplo `feature/estudiantes`, `feature/cursos`, `feature/tareas`, `feature/gateway`, y abre un Pull Request hacia `main` por cada una. El CI de `.github/workflows/ci.yml` corre las pruebas en cada push.

## Ejemplos con curl

```bash
curl -X POST localhost:8080/api/tareas -H "Content-Type: application/json" \
  -d '{"curso_id":1,"titulo":"Preparar informe","prioridad":"Alta","usuario_asignado":"Kathrym Paredes","fecha_limite":"2026-12-10"}'
curl "localhost:8080/api/tareas?curso_id=1&estado=Pendiente&prioridad=Alta"
curl "localhost:8080/api/matriculas?curso_id=1"      # estudiantes matriculados en el curso 1
```
