"use strict";
const { HttpError } = require("./errors");

/** Consulta a otro microservicio por HTTP (3 s de espera máxima). 404 -> null. */
async function getJson(url) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(3000) });
  } catch {
    throw new HttpError(
      503,
      "No se pudo comunicar con otro microservicio. Intenta nuevamente.",
    );
  }
  if (res.status === 404) return null;
  if (!res.ok)
    throw new HttpError(
      503,
      "Otro microservicio respondió con un error. Intenta nuevamente.",
    );
  return res.json();
}

const exists = async (url) => (await getJson(url)) !== null;
const count = async (url) => {
  const j = await getJson(url);
  return j ? Number(j.total) : 0;
};

module.exports = { exists, count };
