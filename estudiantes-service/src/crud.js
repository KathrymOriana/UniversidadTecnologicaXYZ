"use strict";
const express = require("express");
const db = require("./db");

const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const INT_MAX = 2147483647;

/** Valida con lista blanca de campos: lo desconocido se descarta (evita mass-assignment). */
function validate(fields, body, partial = false) {
  const errors = [];
  const data = {};
  const src =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  for (const [name, rule] of Object.entries(fields)) {
    let v = src[name];
    if (typeof v === "string") v = v.trim();
    if (v === undefined || v === null || v === "") {
      if (!partial && rule.required) errors.push(`${name} es obligatorio`);
      continue;
    }
    if (rule.type === "int") {
      if (!Number.isInteger(v) || v < rule.min || v > rule.max) {
        errors.push(
          `${name} debe ser un entero entre ${rule.min} y ${rule.max}`,
        );
        continue;
      }
    } else if (typeof v !== "string") {
      errors.push(`${name} debe ser texto`);
      continue;
    } else if (v.length > rule.max) {
      errors.push(`${name} no puede superar ${rule.max} caracteres`);
      continue;
    } else if (rule.pattern && !rule.pattern.test(v)) {
      errors.push(`${name} tiene un formato inválido`);
      continue;
    } else if (rule.enum && !rule.enum.includes(v)) {
      errors.push(`${name} debe ser uno de: ${rule.enum.join(", ")}`);
      continue;
    }
    data[name] = v;
  }
  return { errors, data };
}

function crud({
  table,
  fields,
  filters = [],
  searchCols = [],
  beforeSave,
  beforeDelete,
}) {
  const router = express.Router();
  const bad = (res, detalles) =>
    res.status(400).json({ error: "Datos inválidos", detalles });
  const sortable = ["id", "creado_en", ...Object.keys(fields)];
  const parseId = (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || id > INT_MAX) {
      res.status(400).json({ error: "ID inválido" });
      return null;
    }
    return id;
  };
  // Nombres de tabla/columna salen SOLO del código (lista blanca); los valores siempre van como parámetros ($n).
  router.get(
    "/",
    wrap(async (req, res) => {
      const only = Object.fromEntries(filters.map((f) => [f, fields[f]]));
      const query = {};
      for (const f of filters) {
        const v = req.query[f];
        query[f] =
          only[f].type === "int" &&
          typeof v === "string" &&
          /^\d{1,10}$/.test(v)
            ? Number(v)
            : v;
      }
      const { errors, data } = validate(only, query, true);
      if (errors.length) return bad(res, errors);

      const params = [];
      const conds = [];
      for (const k of Object.keys(data)) {
        params.push(data[k]);
        conds.push(`${k} = $${params.length}`);
      }

      const { ids, q, sort } = req.query;
      if (ids !== undefined) {
        if (
          typeof ids !== "string" ||
          !/^\d{1,10}(,\d{1,10}){0,199}$/.test(ids)
        ) {
          return bad(res, [
            "ids debe ser una lista de enteros separada por comas (máximo 200)",
          ]);
        }
        params.push(ids.split(",").map(Number));
        conds.push(`id = ANY($${params.length}::int[])`);
      }
      if (q !== undefined) {
        if (typeof q !== "string" || q.length > 100)
          return bad(res, ["q debe ser texto de hasta 100 caracteres"]);
        const term = q.trim();
        if (term && searchCols.length) {
          params.push(`%${term.replace(/[\\%_]/g, "\\$&")}%`);
          conds.push(
            `(${searchCols.map((c) => `${c} ILIKE $${params.length}`).join(" OR ")})`,
          );
        }
      }
      const sortKey = typeof sort === "string" ? sort : "id";
      const col = sortKey.replace(/^-/, "");
      if (
        sort !== undefined &&
        (typeof sort !== "string" || !sortable.includes(col))
      ) {
        return bad(res, [
          `sort debe ser uno de: ${sortable.join(", ")} (prefijo "-" para descendente)`,
        ]);
      }
      const order = `${col} ${sortKey.startsWith("-") ? "DESC" : "ASC"} NULLS LAST${col === "id" ? "" : ", id ASC"}`;

      const limit = Math.min(
        Math.max(parseInt(req.query.limit, 10) || 50, 1),
        200,
      );
      const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
      const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
      const total = await db.query(
        `SELECT COUNT(*) AS count FROM ${table} ${where}`,
        params,
      );
      const rows = await db.query(
        `SELECT * FROM ${table} ${where} ORDER BY ${order} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, (page - 1) * limit],
      );
      return res.json({
        data: rows.rows,
        total: Number(total.rows[0].count),
        page,
        limit,
      });
    }),
  );

  router.get(
    "/:id",
    wrap(async (req, res) => {
      const id = parseId(req, res);
      if (id === null) return undefined;
      const r = await db.query(`SELECT * FROM ${table} WHERE id = $1`, [id]);
      return r.rows.length
        ? res.json(r.rows[0])
        : res.status(404).json({ error: "No encontrado" });
    }),
  );

  router.post(
    "/",
    wrap(async (req, res) => {
      const { errors, data } = validate(fields, req.body);
      if (errors.length) return bad(res, errors);
      if (beforeSave) await beforeSave(data);
      const keys = Object.keys(data);
      const r = await db.query(
        `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
        keys.map((k) => data[k]),
      );
      return res.status(201).json(r.rows[0]);
    }),
  );

  const update = (partial) =>
    wrap(async (req, res) => {
      const id = parseId(req, res);
      if (id === null) return undefined;
      const { errors, data } = validate(fields, req.body, partial);
      if (errors.length) return bad(res, errors);
      const keys = Object.keys(data);
      if (!keys.length) return bad(res, ["No hay campos para actualizar"]);
      if (beforeSave) await beforeSave(data);
      const r = await db.query(
        `UPDATE ${table} SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(", ")}, actualizado_en = NOW() WHERE id = $${keys.length + 1} RETURNING *`,
        [...keys.map((k) => data[k]), id],
      );
      return r.rows.length
        ? res.json(r.rows[0])
        : res.status(404).json({ error: "No encontrado" });
    });
  router.put("/:id", update(false));
  router.patch("/:id", update(true));

  router.delete(
    "/:id",
    wrap(async (req, res) => {
      const id = parseId(req, res);
      if (id === null) return undefined;
      if (beforeDelete) await beforeDelete(id);
      const r = await db.query(
        `DELETE FROM ${table} WHERE id = $1 RETURNING id`,
        [id],
      );
      return r.rows.length
        ? res.status(204).end()
        : res.status(404).json({ error: "No encontrado" });
    }),
  );

  return router;
}

module.exports = crud;
module.exports.validate = validate;
