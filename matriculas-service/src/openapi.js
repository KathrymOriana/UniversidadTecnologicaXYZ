"use strict";
/** Genera la especificación OpenAPI 3 (Swagger) a partir de la definición del recurso. */
module.exports = ({ title, path, fields, filters = [] }) => {
  const props = {};
  for (const [n, f] of Object.entries(fields)) {
    props[n] =
      f.type === "int"
        ? { type: "integer", minimum: f.min, maximum: f.max }
        : {
            type: "string",
            maxLength: f.max,
            ...(f.enum ? { enum: f.enum } : {}),
          };
  }
  const required = Object.keys(fields).filter((n) => fields[n].required);
  const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
  const json = (schema) => ({ "application/json": { schema } });
  const body = { required: true, content: json(ref("Entrada")) };
  const R = {
    400: { description: "Datos inválidos" },
    404: { description: "No encontrado" },
    409: { description: "Valor único duplicado" },
  };
  const q = (name) => ({ name, in: "query", schema: { type: "string" } });
  return {
    openapi: "3.0.3",
    info: { title: `${title} - API REST`, version: "1.0.0" },
    paths: {
      [path]: {
        get: {
          summary: "Listar (con filtros y paginación)",
          parameters: [
            ...filters.map(q),
            {
              name: "q",
              in: "query",
              description: "Búsqueda de texto",
              schema: { type: "string", maxLength: 100 },
            },
            {
              name: "ids",
              in: "query",
              description: "IDs separados por comas (máx. 200)",
              schema: { type: "string" },
            },
            {
              name: "sort",
              in: "query",
              description: "Campo de orden; prefijo - para descendente",
              schema: { type: "string" },
            },
            {
              name: "page",
              in: "query",
              schema: { type: "integer", minimum: 1 },
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 200 },
            },
          ],
          responses: { 200: { description: "Listado paginado" }, 400: R[400] },
        },
        post: {
          summary: "Registrar",
          requestBody: body,
          responses: {
            201: { description: "Creado", content: json(ref("Recurso")) },
            400: R[400],
            409: R[409],
          },
        },
      },
      [`${path}/{id}`]: {
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "integer", minimum: 1 },
          },
        ],
        get: {
          summary: "Consultar",
          responses: {
            200: { description: "OK", content: json(ref("Recurso")) },
            400: R[400],
            404: R[404],
          },
        },
        put: {
          summary: "Actualizar (completo)",
          requestBody: body,
          responses: {
            200: { description: "OK" },
            400: R[400],
            404: R[404],
            409: R[409],
          },
        },
        patch: {
          summary: "Actualizar (parcial)",
          requestBody: body,
          responses: {
            200: { description: "OK" },
            400: R[400],
            404: R[404],
            409: R[409],
          },
        },
        delete: {
          summary: "Eliminar",
          responses: {
            204: { description: "Eliminado" },
            400: R[400],
            404: R[404],
          },
        },
      },
    },
    components: {
      schemas: {
        Recurso: {
          type: "object",
          properties: {
            id: { type: "integer", readOnly: true },
            ...props,
            creado_en: { type: "string", format: "date-time", readOnly: true },
            actualizado_en: {
              type: "string",
              format: "date-time",
              readOnly: true,
            },
          },
        },
        Entrada: { type: "object", properties: props, required },
      },
    },
  };
};
