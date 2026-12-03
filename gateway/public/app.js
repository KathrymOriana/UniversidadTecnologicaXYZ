"use strict";
/* Panel del administrador · Universidad Tecnológica XYZ.
   Todo el contenido dinámico se inserta con textContent. */
const $ = (s, r = document) => r.querySelector(s);
const API = "/api";

/* ---------- Iconos de línea ---------- */
const P = {
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  checkc: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
};
function ico(name, size = 20) {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;
  return t.content.firstChild;
}

/* ---------- Utilidades ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat(Infinity))
    if (k != null && k !== false) el.append(k);
  return el;
}
const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayISO = () => iso(new Date());
const addDays = (s, n) => {
  const [y, m, d] = s.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};
const fmtDate = (s) => (s ? s.split("-").reverse().join("/") : "—");
const fmtStamp = (s) => new Date(s).toLocaleDateString("es-PE");
const nf = new Intl.NumberFormat("es-PE");
const thumb = (id) => `img/curso-${((id - 1) % 3) + 1}.jpg`;
const initials = (a, b) => `${a[0] || ""}${b[0] || ""}`.toUpperCase();
const CHIP = {
  Alta: "red",
  Media: "orange",
  Baja: "blue",
  "En proceso": "blue",
  Completada: "green",
  Pendiente: "gray",
};
const chip = (t) => h("span", { class: `chip ${CHIP[t] || "gray"}` }, t);

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers: { "Content-Type": "application/json" },
      ...opts,
    });
  } catch {
    throw new Error(
      "No se pudo conectar con el servidor. Verifica que los servicios estén en marcha.",
    );
  }
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      [body.error, ...(body.detalles || [])].filter(Boolean).join(" · ") ||
        `Error ${res.status}`,
    );
    err.status = res.status;
    throw err;
  }
  return body;
}
const qs = (o) =>
  new URLSearchParams(
    Object.entries(o).filter(
      ([, v]) => v !== undefined && v !== "" && v !== null,
    ),
  ).toString();
const list = (res, params = {}) =>
  api(`${API}/${res}?${qs({ limit: 50, ...params })}`);
async function byIds(res, ids) {
  const uniq = [...new Set(ids)];
  const map = new Map();
  for (let i = 0; i < uniq.length; i += 100) {
    (
      await list(res, { ids: uniq.slice(i, i + 100).join(","), limit: 100 })
    ).data.forEach((x) => map.set(x.id, x));
  }
  return map;
}

const state = {
  tasks: [],
  ui: {
    students: { q: "", page: 1 },
    courses: { q: "", page: 1 },
    enroll: { curso: "", page: 1 },
    taskCourses: { q: "", page: 1 },
  },
};
const toast = (msg, kind = "ok") => {
  const t = h("div", { class: `toast ${kind}` }, msg);
  $("#toast").append(t);
  setTimeout(() => t.remove(), 4800);
};
const fail = (e) => toast(e.message, "err");

/* ---------- Diálogos ---------- */
const dlg = $("#dlg");
dlg.addEventListener("close", () => dlg.replaceChildren()); // no deja formularios ocultos en el DOM
function openDialog(...nodes) {
  dlg.replaceChildren(...nodes);
  if (!dlg.open) dlg.showModal();
}
function confirmBox({ title, text, ok = "Eliminar" }) {
  return new Promise((resolve) => {
    let result = false;
    const yes = h(
      "button",
      {
        class: "btn danger",
        type: "button",
        onclick: () => {
          result = true;
          dlg.close();
        },
      },
      ok,
    );
    const no = h(
      "button",
      { class: "btn", type: "button", onclick: () => dlg.close() },
      "Cancelar",
    );
    dlg.addEventListener("close", () => resolve(result), { once: true });
    openDialog(
      h("h2", {}, title),
      h("p", { class: "dlg-text" }, text),
      h("div", { class: "dlg-actions" }, no, yes),
    );
    no.focus();
  });
}
function formDialog({ title, fields, values = {}, submit = "Guardar", run }) {
  const err = h("p", { class: "form-err", role: "alert" });
  const inputs = {};
  const rows = fields.map((f) => {
    const id = `f_${f.name}`;
    let input;
    if (f.type === "select")
      input = h(
        "select",
        { id, name: f.name, class: "input" },
        f.options.map((o) => h("option", { value: o }, o)),
      );
    else if (f.type === "textarea")
      input = h("textarea", {
        id,
        name: f.name,
        class: "input",
        rows: 3,
        maxlength: f.len,
      });
    else
      input = h("input", {
        id,
        name: f.name,
        class: "input",
        type: f.type || "text",
        required: !!f.required,
        maxlength: f.len,
        min: f.min,
        max: f.max,
        pattern: f.pattern,
        title: f.hint,
        autocomplete: "off",
      });
    if (values[f.name] != null) input.value = values[f.name];
    inputs[f.name] = input;
    return h(
      "div",
      { class: "fld" },
      h("label", { for: id }, f.label + (f.required ? " *" : "")),
      input,
    );
  });
  const save = h("button", { class: "btn primary", type: "submit" }, submit);
  const form = h(
    "form",
    {},
    h("h2", {}, title),
    rows,
    err,
    h(
      "div",
      { class: "dlg-actions" },
      h(
        "button",
        { class: "btn", type: "button", onclick: () => dlg.close() },
        "Cancelar",
      ),
      save,
    ),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {};
    for (const f of fields) {
      const v = inputs[f.name].value.trim();
      if (v !== "") body[f.name] = f.type === "number" ? Number(v) : v;
    }
    save.disabled = true;
    err.textContent = "";
    try {
      await run(body);
      dlg.close();
    } catch (x) {
      err.textContent = x.message;
    } finally {
      save.disabled = false;
    }
  });
  openDialog(form);
  inputs[fields[0].name].focus();
}

/* ---------- Componentes ---------- */
function pageHead({ crumbs, title, sub, actions }) {
  const trail =
    crumbs &&
    h(
      "nav",
      { class: "crumbs", "aria-label": "Ruta" },
      crumbs.flatMap(([label, href], i) => [
        i ? h("span", { "aria-hidden": "true" }, "›") : null,
        href
          ? h("a", { href }, label)
          : h("span", { "aria-current": "page" }, label),
      ]),
    );
  return h(
    "div",
    { class: "page-h" },
    h("div", {}, trail, h("h1", {}, title), sub && h("p", {}, sub)),
    actions && h("div", { class: "ph-actions" }, actions),
  );
}
const phead = (icon, title, label, href) =>
  h(
    "div",
    { class: "ph" },
    ico(icon, 24),
    h("h2", {}, title),
    label && h("a", { class: "more", href }, label, ico("arrow", 16)),
  );
const empty = (title, text, action) =>
  h(
    "div",
    { class: "empty" },
    h("strong", {}, title),
    h("span", {}, text),
    action,
  );
const personCell = (s) =>
  h(
    "div",
    { class: "cell-person" },
    h("span", { class: "mini-av" }, initials(s.nombres, s.apellidos)),
    h(
      "div",
      {},
      h(
        "a",
        { class: "strong", href: `#/estudiantes/${s.id}` },
        `${s.nombres} ${s.apellidos}`,
      ),
      h("span", { class: "sub" }, s.correo),
    ),
  );
function courseCard(c, href, { big = false, docente = false } = {}) {
  return h(
    "a",
    { class: `course${big ? " lg" : ""}`, href },
    h("img", { src: thumb(c.id), alt: "", loading: "lazy" }),
    h(
      "div",
      { class: "body" },
      h("b", {}, c.nombre),
      h(
        "div",
        { class: "meta" },
        h(
          "div",
          {},
          /*h('small', {}, c.codigo),*/ docente && h("small", {}, c.docente),
        ),
        h("span", { class: "chip blue" }, `${c.creditos} créditos`),
      ),
    ),
  );
}
function pager(r, u, load) {
  const from = r.total ? (r.page - 1) * r.limit + 1 : 0;
  const to = Math.min(r.page * r.limit, r.total);
  const go = (n) => {
    u.page = n;
    load().catch(fail);
  };
  return h(
    "div",
    { class: "pager" },
    h("span", {}, `Mostrando ${from}–${to} de ${nf.format(r.total)}`),
    h(
      "div",
      {},
      h(
        "button",
        {
          class: "btn sm",
          type: "button",
          disabled: r.page <= 1,
          onclick: () => go(r.page - 1),
        },
        "Anterior",
      ),
      h(
        "button",
        {
          class: "btn sm",
          type: "button",
          disabled: to >= r.total,
          onclick: () => go(r.page + 1),
        },
        "Siguiente",
      ),
    ),
  );
}
const refresh = () => route(true);

/* ---------- Formularios de cada entidad ---------- */
const F_STUDENT = [
  {
    name: "codigo",
    label: "Código",
    required: true,
    len: 20,
    pattern: "[A-Za-z0-9\\-]+",
    hint: "Letras, números y guiones",
  },
  { name: "nombres", label: "Nombres", required: true, len: 100 },
  { name: "apellidos", label: "Apellidos", required: true, len: 100 },
  {
    name: "correo",
    label: "Correo institucional",
    type: "email",
    required: true,
    len: 150,
  },
  { name: "carrera", label: "Carrera", required: true, len: 100 },
];
const F_COURSE = [
  {
    name: "codigo",
    label: "Código",
    required: true,
    len: 20,
    pattern: "[A-Za-z0-9\\-]+",
    hint: "Letras, números y guiones",
  },
  { name: "nombre", label: "Nombre del curso", required: true, len: 150 },
  {
    name: "creditos",
    label: "Créditos",
    type: "number",
    required: true,
    min: 1,
    max: 10,
  },
  { name: "docente", label: "Docente", required: true, len: 100 },
];
function studentForm(s) {
  formDialog({
    title: s ? "Editar estudiante" : "Nuevo estudiante",
    fields: F_STUDENT,
    values: s || {},
    run: async (body) => {
      const r = s
        ? await api(`${API}/estudiantes/${s.id}`, {
            method: "PUT",
            body: JSON.stringify(body),
          })
        : await api(`${API}/estudiantes`, {
            method: "POST",
            body: JSON.stringify(body),
          });
      toast(s ? "Estudiante actualizado" : "Estudiante registrado");
      if (s) refresh();
      else location.hash = `#/estudiantes/${r.id}`;
    },
  });
}
function courseForm(c) {
  formDialog({
    title: c ? "Editar curso" : "Nuevo curso",
    fields: F_COURSE,
    values: c || {},
    run: async (body) => {
      const r = c
        ? await api(`${API}/cursos/${c.id}`, {
            method: "PUT",
            body: JSON.stringify(body),
          })
        : await api(`${API}/cursos`, {
            method: "POST",
            body: JSON.stringify(body),
          });
      toast(c ? "Curso actualizado" : "Curso creado");
      if (c) refresh();
      else location.hash = `#/cursos/${r.id}`;
    },
  });
}
function taskForm(curso, t) {
  const fields = [
    { name: "titulo", label: "Título", required: true, len: 150 },
    { name: "descripcion", label: "Descripción", type: "textarea", len: 1000 },
    {
      name: "prioridad",
      label: "Prioridad",
      type: "select",
      options: ["Media", "Alta", "Baja"],
    },
    {
      name: "estado",
      label: "Estado",
      type: "select",
      options: ["Pendiente", "En proceso", "Completada"],
    },
    {
      name: "usuario_asignado",
      label: "Responsable",
      required: true,
      len: 100,
    },
    { name: "fecha_limite", label: "Fecha límite", type: "date" },
  ];
  formDialog({
    title: t ? "Editar tarea" : `Nueva tarea · ${curso.nombre}`,
    fields,
    values: t || { usuario_asignado: curso.docente },
    run: async (body) => {
      body.curso_id = curso.id;
      await api(t ? `${API}/tareas/${t.id}` : `${API}/tareas`, {
        method: t ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      toast(t ? "Tarea actualizada" : "Tarea creada");
      await loadAlerts();
      refresh();
    },
  });
}
async function removeEntity(res, id, title, text, after) {
  if (!(await confirmBox({ title, text }))) return;
  try {
    await api(`${API}/${res}/${id}`, { method: "DELETE" });
    toast("Eliminado correctamente");
    await loadAlerts();
    after();
  } catch (e) {
    fail(e);
  }
}

/* ---------- Matrícula (estudiante + curso) ---------- */
async function openEnroll({ curso, estudiante } = {}) {
  let cs = curso || null,
    es = estudiante || null;
  const err = h("p", { class: "form-err", role: "alert" });
  const save = h(
    "button",
    { class: "btn primary", type: "submit", disabled: true },
    "Matricular",
  );
  const sync = () => {
    save.disabled = !(cs && es);
  };
  const parts = [];
  if (curso)
    parts.push(
      h(
        "div",
        { class: "fld" },
        h("label", {}, "Curso"),
        h("div", { class: "static" }, `${curso.nombre} (${curso.codigo})`),
      ),
    );
  else {
    const all = (await list("cursos", { limit: 200, sort: "nombre" })).data;
    const sel = h(
      "select",
      { id: "en_curso", class: "input" },
      h("option", { value: "" }, "Selecciona un curso…"),
      all.map((c) => h("option", { value: c.id }, `${c.nombre} (${c.codigo})`)),
    );
    sel.addEventListener("change", () => {
      cs = all.find((c) => String(c.id) === sel.value) || null;
      sync();
    });
    parts.push(
      h("div", { class: "fld" }, h("label", { for: "en_curso" }, "Curso"), sel),
    );
  }
  if (estudiante)
    parts.push(
      h(
        "div",
        { class: "fld" },
        h("label", {}, "Estudiante"),
        h(
          "div",
          { class: "static" },
          `${estudiante.nombres} ${estudiante.apellidos} (${estudiante.codigo})`,
        ),
      ),
    );
  else {
    const pick = h("div", { class: "picklist" });
    const chosen = h(
      "p",
      { class: "chosen" },
      "Ningún estudiante seleccionado",
    );
    const input = h("input", {
      id: "en_est",
      class: "input",
      type: "search",
      placeholder: "Nombre, código o correo",
      autocomplete: "off",
    });
    const find = async () => {
      const r = await list("estudiantes", { q: input.value, limit: 6 });
      pick.replaceChildren(
        ...(r.data.length
          ? r.data.map((s) =>
              h(
                "button",
                {
                  type: "button",
                  class: "pick",
                  "aria-pressed": String(es && es.id === s.id),
                  onclick: () => {
                    es = s;
                    chosen.textContent = `Seleccionado: ${s.nombres} ${s.apellidos}`;
                    sync();
                    find().catch(fail);
                  },
                },
                `${s.nombres} ${s.apellidos}`,
                h("small", {}, `${s.codigo} · ${s.carrera}`),
              ),
            )
          : [h("p", { class: "chosen" }, "Sin resultados")]),
      );
    };
    input.addEventListener(
      "input",
      debounce(() => find().catch(fail), 250),
    );
    parts.push(
      h(
        "div",
        { class: "fld" },
        h("label", { for: "en_est" }, "Estudiante"),
        input,
        pick,
        chosen,
      ),
    );
    find().catch(fail);
  }
  const form = h(
    "form",
    {},
    h("h2", {}, "Nueva matrícula"),
    parts,
    err,
    h(
      "div",
      { class: "dlg-actions" },
      h(
        "button",
        { class: "btn", type: "button", onclick: () => dlg.close() },
        "Cancelar",
      ),
      save,
    ),
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    save.disabled = true;
    err.textContent = "";
    try {
      await api(`${API}/matriculas`, {
        method: "POST",
        body: JSON.stringify({ estudiante_id: es.id, curso_id: cs.id }),
      });
      dlg.close();
      toast("Matrícula registrada");
      refresh();
    } catch (x) {
      err.textContent = x.message;
      sync();
    }
  });
  openDialog(form);
}

/* ---------- Vista: Inicio ---------- */
const cal = {
  y: new Date().getFullYear(),
  m: new Date().getMonth(),
  sel: todayISO(),
};
async function viewHome() {
  const [est, cur, mat, pen, pro, tasks] = await Promise.all([
    list("estudiantes", { limit: 1 }),
    list("cursos", { limit: 3 }),
    list("matriculas", { limit: 1 }),
    list("tareas", { estado: "Pendiente", limit: 1 }),
    list("tareas", { estado: "En proceso", limit: 1 }),
    list("tareas", { limit: 200, sort: "fecha_limite" }),
  ]);
  state.tasks = tasks.data;
  updateAlerts();
  const cmap = await byIds(
    "cursos",
    tasks.data.map((t) => t.curso_id),
  );
  const next = tasks.data.filter((t) => t.estado !== "Completada").slice(0, 3);
  const stat = (img, n, label, href) =>
    h(
      "a",
      { class: "stat", href },
      h("img", { src: `img/${img}.png`, alt: "" }),
      h("div", {}, h("strong", {}, nf.format(n)), h("span", {}, label)),
      h("span", { class: "go" }, ico("arrow", 18)),
    );
  const taskRows = next.map((t) =>
    h(
      "tr",
      {
        class: "link",
        onclick: () => {
          location.hash = `#/cursos/${t.curso_id}/tareas`;
        },
      },
      h("td", { class: "strong" }, t.titulo),
      h("td", {}, (cmap.get(t.curso_id) || {}).codigo || "—"),
      h("td", {}, chip(t.prioridad)),
      h("td", {}, chip(t.estado)),
      h(
        "td",
        {},
        h(
          "span",
          {
            class: `date${t.fecha_limite && t.fecha_limite < todayISO() ? " late" : ""}`,
          },
          ico("cal", 16),
          fmtDate(t.fecha_limite),
        ),
      ),
    ),
  );
  const pill = (label, fn) =>
    h(
      "button",
      { class: "pill", type: "button", onclick: fn },
      ico("plus", 14),
      label,
    );
  return h(
    "div",
    {},
    h(
      "section",
      { class: "banner" },
      h(
        "div",
        { class: "banner-in" },
        h("h1", {}, "Bienvenido, Administrador 👋"),
        h("p", {}, "Gestiona la vida académica de la universidad"),
      ),
    ),
    h(
      "section",
      { class: "stats" },
      stat("st-estudiantes", est.total, "Estudiantes", "#/estudiantes"),
      stat("st-cursos", cur.total, "Cursos", "#/cursos"),
      stat("st-matriculas", mat.total, "Matrículas", "#/matriculas"),
      stat("st-tareas", pen.total + pro.total, "Tareas activas", "#/tareas"),
    ),
    h(
      "div",
      { class: "dash" },
      h(
        "div",
        { class: "col l" },
        h(
          "section",
          { class: "panel" },
          phead("book", "Cursos", "Ver todos", "#/cursos"),
          cur.data.length
            ? h(
                "div",
                { class: "courses" },
                cur.data.map((c) => courseCard(c, `#/cursos/${c.id}`)),
              )
            : empty(
                "Aún no hay cursos",
                "Crea el primero para empezar a matricular estudiantes.",
                h(
                  "button",
                  {
                    class: "btn primary",
                    type: "button",
                    onclick: () => courseForm(),
                  },
                  "Nuevo curso",
                ),
              ),
        ),
        h(
          "section",
          { class: "panel" },
          phead("checkc", "Próximas entregas", "Ver todas", "#/tareas"),
          next.length
            ? h(
                "div",
                { class: "tbl-wrap" },
                h(
                  "table",
                  { class: "tbl compact" },
                  h(
                    "thead",
                    {},
                    h(
                      "tr",
                      {},
                      [
                        "Tarea",
                        "Curso",
                        "Prioridad",
                        "Estado",
                        "Fecha límite",
                      ].map((x) => h("th", {}, x)),
                    ),
                  ),
                  h("tbody", {}, taskRows),
                ),
              )
            : empty(
                "Sin entregas pendientes",
                "Las tareas activas aparecerán aquí.",
              ),
        ),
      ),
      h(
        "div",
        { class: "col r" },
        calendarPanel(tasks.data, cmap),
        h(
          "section",
          { class: "promo" },
          h("img", { src: "img/capelo.png", alt: "" }),
          h(
            "div",
            {},
            h("strong", {}, "Registro rápido"),
            h(
              "div",
              { class: "pills" },
              pill("Estudiante", () => studentForm()),
              pill("Curso", () => courseForm()),
              pill("Matrícula", () => openEnroll().catch(fail)),
              pill("Tarea", () => {
                location.hash = "#/tareas";
                toast(
                  "Elige primero el curso al que pertenecerá la tarea",
                  "info",
                );
              }),
            ),
          ),
        ),
      ),
    ),
  );
}
function calendarPanel(tasks, cmap) {
  const box = h("section", { class: "panel calpanel" });
  const draw = () => {
    const first = new Date(cal.y, cal.m, 1);
    const offset = (first.getDay() + 6) % 7;
    const total =
      Math.ceil((offset + new Date(cal.y, cal.m + 1, 0).getDate()) / 7) * 7;
    const due = new Set(
      tasks.filter((t) => t.estado !== "Completada").map((t) => t.fecha_limite),
    );
    const mname = new Intl.DateTimeFormat("es", { month: "long" }).format(
      first,
    );
    const cells = Array.from({ length: total }, (_, i) => {
      const d = new Date(cal.y, cal.m, i - offset + 1);
      const k = iso(d);
      return h(
        "button",
        {
          type: "button",
          "aria-label": d.toLocaleDateString("es-PE", { dateStyle: "long" }),
          class: [
            d.getMonth() !== cal.m && "off",
            due.has(k) && "has",
            k === cal.sel && "sel",
          ]
            .filter(Boolean)
            .join(" "),
          onclick: () => {
            cal.sel = k;
            draw();
          },
        },
        String(d.getDate()),
      );
    });
    const move = (n) => {
      const d = new Date(cal.y, cal.m + n, 1);
      cal.y = d.getFullYear();
      cal.m = d.getMonth();
      draw();
    };
    const ev = tasks.filter((t) => t.fecha_limite === cal.sel).slice(0, 2);
    box.replaceChildren(
      phead("cal", "Calendario académico"),
      h(
        "div",
        { class: "cal-nav" },
        h(
          "button",
          {
            type: "button",
            "aria-label": "Mes anterior",
            onclick: () => move(-1),
          },
          ico("left"),
        ),
        `${mname[0].toUpperCase()}${mname.slice(1)} ${cal.y}`,
        h(
          "button",
          {
            type: "button",
            "aria-label": "Mes siguiente",
            onclick: () => move(1),
          },
          ico("right"),
        ),
      ),
      h(
        "div",
        { class: "cal" },
        ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((x) =>
          h("div", { class: "dow" }, x),
        ),
        cells,
      ),
      h(
        "div",
        { class: "events" },
        ev.length
          ? ev.map((t) =>
              h(
                "a",
                { class: "event", href: `#/cursos/${t.curso_id}/tareas` },
                h("i"),
                h(
                  "div",
                  {},
                  t.titulo,
                  h(
                    "small",
                    {},
                    `${(cmap.get(t.curso_id) || {}).codigo || ""} · Todo el día`,
                  ),
                ),
              ),
            )
          : h("div", { class: "event none" }, "Sin entregas este día"),
      ),
    );
  };
  draw();
  return box;
}

/* ---------- Vista: Estudiantes ---------- */
async function viewStudents() {
  const u = state.ui.students;
  const box = h("div");
  const search = h("input", {
    class: "input grow",
    type: "search",
    placeholder: "Buscar por nombre, código, correo o carrera",
    "aria-label": "Buscar estudiantes",
    value: u.q,
  });
  async function load() {
    const r = await list("estudiantes", { q: u.q, page: u.page, limit: 10 });
    box.replaceChildren(
      r.data.length
        ? h(
            "div",
            { class: "tbl-wrap" },
            h(
              "table",
              { class: "tbl" },
              h(
                "thead",
                {},
                h(
                  "tr",
                  {},
                  ["Estudiante", "Código", "Carrera", ""].map((x) =>
                    h("th", {}, x),
                  ),
                ),
              ),
              h(
                "tbody",
                {},
                r.data.map((s) =>
                  h(
                    "tr",
                    {
                      class: "link",
                      onclick: () => {
                        location.hash = `#/estudiantes/${s.id}`;
                      },
                    },
                    h("td", {}, personCell(s)),
                    h("td", {}, s.codigo),
                    h("td", {}, s.carrera),
                    h(
                      "td",
                      {},
                      h(
                        "div",
                        { class: "actions" },
                        h(
                          "a",
                          { class: "btn sm", href: `#/estudiantes/${s.id}` },
                          "Ver ficha",
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          )
        : empty(
            u.q ? "Sin resultados" : "Aún no hay estudiantes",
            u.q
              ? "Prueba con otro nombre, código o correo."
              : "Registra al primer estudiante para comenzar.",
          ),
      pager(r, u, load),
    );
  }
  search.addEventListener(
    "input",
    debounce(() => {
      u.q = search.value;
      u.page = 1;
      load().catch(fail);
    }, 250),
  );
  await load();
  return h(
    "div",
    {},
    pageHead({
      title: "Estudiantes",
      sub: "Registro y consulta de los estudiantes de la universidad",
      actions: h(
        "button",
        { class: "btn primary", type: "button", onclick: () => studentForm() },
        ico("plus", 18),
        "Nuevo estudiante",
      ),
    }),
    h(
      "section",
      { class: "panel" },
      h("div", { class: "toolbar" }, search),
      box,
    ),
  );
}
async function viewStudent(id) {
  const s = await api(`${API}/estudiantes/${id}`);
  const m = await list("matriculas", { estudiante_id: id, limit: 200 });
  const cmap = await byIds(
    "cursos",
    m.data.map((x) => x.curso_id),
  );
  const rows = m.data
    .map((x) => ({ x, c: cmap.get(x.curso_id) }))
    .filter((r) => r.c);
  return h(
    "div",
    {},
    pageHead({
      crumbs: [
        ["Estudiantes", "#/estudiantes"],
        [`${s.nombres} ${s.apellidos}`],
      ],
      title: `${s.nombres} ${s.apellidos}`,
      sub: `Código ${s.codigo}`,
      actions: [
        h(
          "button",
          { class: "btn", type: "button", onclick: () => studentForm(s) },
          "Editar",
        ),
        h(
          "button",
          {
            class: "btn danger",
            type: "button",
            onclick: () =>
              removeEntity(
                "estudiantes",
                s.id,
                "Eliminar estudiante",
                `¿Eliminar a ${s.nombres} ${s.apellidos}? Esta acción no se puede deshacer.`,
                () => {
                  location.hash = "#/estudiantes";
                },
              ),
          },
          "Eliminar",
        ),
      ],
    }),
    h(
      "section",
      { class: "panel" },
      phead("checkc", "Datos del estudiante"),
      h(
        "dl",
        { class: "facts" },
        [
          ["Código", s.codigo],
          ["Nombres", s.nombres],
          ["Apellidos", s.apellidos],
          ["Correo", s.correo],
          ["Carrera", s.carrera],
          ["Registrado el", fmtStamp(s.creado_en)],
        ].map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))),
      ),
    ),
    h(
      "section",
      { class: "panel" },
      h(
        "div",
        { class: "ph" },
        ico("book", 24),
        h("h2", {}, `Cursos matriculados (${rows.length})`),
        h(
          "button",
          {
            class: "btn primary sm",
            type: "button",
            style: "margin-left:auto",
            onclick: () => openEnroll({ estudiante: s }).catch(fail),
          },
          "Matricular en un curso",
        ),
      ),
      rows.length
        ? h(
            "div",
            { class: "tbl-wrap" },
            h(
              "table",
              { class: "tbl" },
              h(
                "thead",
                {},
                h(
                  "tr",
                  {},
                  ["Curso", "Docente", "Créditos", "Matriculado el", ""].map(
                    (x) => h("th", {}, x),
                  ),
                ),
              ),
              h(
                "tbody",
                {},
                rows.map(({ x, c }) =>
                  h(
                    "tr",
                    {},
                    h(
                      "td",
                      {},
                      h(
                        "a",
                        { class: "strong", href: `#/cursos/${c.id}` },
                        c.nombre,
                      ),
                      h("span", { class: "sub" }, c.codigo),
                    ),
                    h("td", {}, c.docente),
                    h("td", {}, String(c.creditos)),
                    h("td", {}, fmtStamp(x.creado_en)),
                    h(
                      "td",
                      {},
                      h(
                        "div",
                        { class: "actions" },
                        h(
                          "button",
                          {
                            class: "btn danger sm",
                            type: "button",
                            onclick: () =>
                              removeEntity(
                                "matriculas",
                                x.id,
                                "Retirar del curso",
                                `¿Retirar a ${s.nombres} de ${c.nombre}?`,
                                refresh,
                              ),
                          },
                          "Retirar",
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          )
        : empty(
            "Sin cursos matriculados",
            "Matricula al estudiante en su primer curso.",
          ),
    ),
  );
}

/* ---------- Vista: Cursos ---------- */
async function coursesGrid({ key, hrefOf, title, sub, actions, intro }) {
  const u = state.ui[key];
  const box = h("div");
  const search = h("input", {
    class: "input grow",
    type: "search",
    placeholder: "Buscar por nombre, código o docente",
    "aria-label": "Buscar cursos",
    value: u.q,
  });
  async function load() {
    const r = await list("cursos", {
      q: u.q,
      page: u.page,
      limit: 12,
      sort: "nombre",
    });
    box.replaceChildren(
      r.data.length
        ? h(
            "div",
            { class: "cgrid" },
            r.data.map((c) =>
              courseCard(c, hrefOf(c), { big: true, docente: true }),
            ),
          )
        : empty(
            u.q ? "Sin resultados" : "Aún no hay cursos",
            u.q
              ? "Prueba con otro nombre, código o docente."
              : "Crea el primer curso para comenzar.",
          ),
      pager(r, u, load),
    );
  }
  search.addEventListener(
    "input",
    debounce(() => {
      u.q = search.value;
      u.page = 1;
      load().catch(fail);
    }, 250),
  );
  await load();
  return h(
    "div",
    {},
    pageHead({ title, sub, actions }),
    intro,
    h("div", { class: "toolbar" }, search),
    box,
  );
}
const viewCourses = () =>
  coursesGrid({
    key: "courses",
    hrefOf: (c) => `#/cursos/${c.id}`,
    title: "Cursos",
    sub: "Oferta académica, docentes y estudiantes matriculados",
    actions: h(
      "button",
      { class: "btn primary", type: "button", onclick: () => courseForm() },
      ico("plus", 18),
      "Nuevo curso",
    ),
  });
const viewTaskCourses = () =>
  coursesGrid({
    key: "taskCourses",
    hrefOf: (c) => `#/cursos/${c.id}/tareas`,
    title: "Tareas",
    sub: "Elige un curso para ver y gestionar sus tareas",
    intro: h(
      "div",
      { class: "note" },
      ico("checkc", 22),
      "Las tareas siempre pertenecen a un curso: selecciona primero el curso donde quieres crearlas o consultarlas.",
    ),
  });

async function viewCourse(id, tab) {
  const c = await api(`${API}/cursos/${id}`);
  const [mats, tasks] = await Promise.all([
    list("matriculas", { curso_id: id, limit: 200 }),
    list("tareas", { curso_id: id, limit: 200, sort: "fecha_limite" }),
  ]);
  const emap = await byIds(
    "estudiantes",
    mats.data.map((x) => x.estudiante_id),
  );
  const body = h("div");
  if (tab === "estudiantes") {
    const rows = mats.data
      .map((x) => ({ x, s: emap.get(x.estudiante_id) }))
      .filter((r) => r.s)
      .sort((a, b) => a.s.apellidos.localeCompare(b.s.apellidos, "es"));
    body.append(
      h(
        "section",
        { class: "panel" },
        h(
          "div",
          { class: "toolbar" },
          h(
            "span",
            { class: "count", style: "margin-left:0" },
            `${rows.length} estudiante(s) matriculado(s)`,
          ),
          h(
            "button",
            {
              class: "btn primary sm",
              type: "button",
              style: "margin-left:auto",
              onclick: () => openEnroll({ curso: c }).catch(fail),
            },
            ico("plus", 16),
            "Matricular estudiante",
          ),
        ),
        rows.length
          ? h(
              "div",
              { class: "tbl-wrap" },
              h(
                "table",
                { class: "tbl" },
                h(
                  "thead",
                  {},
                  h(
                    "tr",
                    {},
                    [
                      "Estudiante",
                      "Código",
                      "Carrera",
                      "Matriculado el",
                      "",
                    ].map((x) => h("th", {}, x)),
                  ),
                ),
                h(
                  "tbody",
                  {},
                  rows.map(({ x, s }) =>
                    h(
                      "tr",
                      {},
                      h("td", {}, personCell(s)),
                      h("td", {}, s.codigo),
                      h("td", {}, s.carrera),
                      h("td", {}, fmtStamp(x.creado_en)),
                      h(
                        "td",
                        {},
                        h(
                          "div",
                          { class: "actions" },
                          h(
                            "button",
                            {
                              class: "btn danger sm",
                              type: "button",
                              onclick: () =>
                                removeEntity(
                                  "matriculas",
                                  x.id,
                                  "Retirar del curso",
                                  `¿Retirar a ${s.nombres} ${s.apellidos} de este curso?`,
                                  refresh,
                                ),
                            },
                            "Retirar",
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            )
          : empty(
              "Aún no hay estudiantes matriculados",
              "Matricula al primer estudiante de este curso.",
            ),
      ),
    );
  } else {
    const f = { estado: "", prioridad: "" };
    const out = h("div");
    const sel = (key, label, opts) => {
      const s = h(
        "select",
        { class: "input", "aria-label": label },
        h("option", { value: "" }, label),
        opts.map((o) => h("option", { value: o }, o)),
      );
      s.addEventListener("change", () => {
        f[key] = s.value;
        draw();
      });
      return s;
    };
    const draw = () => {
      const rows = tasks.data.filter(
        (t) =>
          (!f.estado || t.estado === f.estado) &&
          (!f.prioridad || t.prioridad === f.prioridad),
      );
      out.replaceChildren(
        rows.length
          ? h(
              "div",
              { class: "tbl-wrap" },
              h(
                "table",
                { class: "tbl" },
                h(
                  "thead",
                  {},
                  h(
                    "tr",
                    {},
                    [
                      "Tarea",
                      "Prioridad",
                      "Estado",
                      "Responsable",
                      "Fecha límite",
                      "",
                    ].map((x) => h("th", {}, x)),
                  ),
                ),
                h(
                  "tbody",
                  {},
                  rows.map((t) =>
                    h(
                      "tr",
                      {},
                      h(
                        "td",
                        {},
                        h("span", { class: "strong" }, t.titulo),
                        t.descripcion &&
                          h("span", { class: "sub" }, t.descripcion),
                      ),
                      h("td", {}, chip(t.prioridad)),
                      h("td", {}, chip(t.estado)),
                      h("td", {}, t.usuario_asignado),
                      h(
                        "td",
                        {},
                        h(
                          "span",
                          {
                            class: `date${t.estado !== "Completada" && t.fecha_limite && t.fecha_limite < todayISO() ? " late" : ""}`,
                          },
                          ico("cal", 16),
                          fmtDate(t.fecha_limite),
                        ),
                      ),
                      h(
                        "td",
                        {},
                        h(
                          "div",
                          { class: "actions" },
                          h(
                            "button",
                            {
                              class: "btn sm",
                              type: "button",
                              onclick: () => taskForm(c, t),
                            },
                            "Editar",
                          ),
                          h(
                            "button",
                            {
                              class: "btn danger sm",
                              type: "button",
                              onclick: () =>
                                removeEntity(
                                  "tareas",
                                  t.id,
                                  "Eliminar tarea",
                                  `¿Eliminar la tarea “${t.titulo}”?`,
                                  refresh,
                                ),
                            },
                            "Eliminar",
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            )
          : empty(
              tasks.data.length
                ? "Ninguna tarea coincide con el filtro"
                : "Este curso aún no tiene tareas",
              tasks.data.length
                ? "Cambia los filtros para ver más resultados."
                : "Crea la primera tarea de este curso.",
            ),
      );
    };
    draw();
    body.append(
      h(
        "section",
        { class: "panel" },
        h(
          "div",
          { class: "toolbar" },
          sel("estado", "Todos los estados", [
            "Pendiente",
            "En proceso",
            "Completada",
          ]),
          sel("prioridad", "Todas las prioridades", ["Alta", "Media", "Baja"]),
          h(
            "button",
            {
              class: "btn primary sm",
              type: "button",
              style: "margin-left:auto",
              onclick: () => taskForm(c),
            },
            ico("plus", 16),
            "Nueva tarea",
          ),
        ),
        out,
      ),
    );
  }
  return h(
    "div",
    {},
    pageHead({
      crumbs: [
        [
          tab === "tareas" ? "Tareas" : "Cursos",
          tab === "tareas" ? "#/tareas" : "#/cursos",
        ],
        [c.nombre],
      ],
      title: c.nombre,
      sub: `${c.codigo} · ${c.docente}`,
      actions: [
        h(
          "button",
          { class: "btn", type: "button", onclick: () => courseForm(c) },
          "Editar",
        ),
        h(
          "button",
          {
            class: "btn danger",
            type: "button",
            onclick: () =>
              removeEntity(
                "cursos",
                c.id,
                "Eliminar curso",
                `¿Eliminar el curso ${c.nombre}? Solo es posible si no tiene estudiantes ni tareas.`,
                () => {
                  location.hash = "#/cursos";
                },
              ),
          },
          "Eliminar",
        ),
      ],
    }),
    h(
      "section",
      { class: "panel chead" },
      h("img", { src: thumb(c.id), alt: "" }),
      h(
        "dl",
        { class: "facts" },
        [
          ["Código", c.codigo],
          ["Docente", c.docente],
          ["Créditos", String(c.creditos)],
          ["Matriculados", String(mats.total)],
          ["Tareas", String(tasks.total)],
        ].map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))),
      ),
    ),
    h(
      "nav",
      { class: "tabs", "aria-label": "Secciones del curso" },
      h(
        "a",
        {
          class: "tab",
          href: `#/cursos/${c.id}`,
          "aria-current": tab === "estudiantes" ? "page" : false,
        },
        "Estudiantes",
        h("small", {}, String(mats.total)),
      ),
      h(
        "a",
        {
          class: "tab",
          href: `#/cursos/${c.id}/tareas`,
          "aria-current": tab === "tareas" ? "page" : false,
        },
        "Tareas",
        h("small", {}, String(tasks.total)),
      ),
    ),
    body,
  );
}

/* ---------- Vista: Matrículas ---------- */
async function viewEnrollments() {
  const u = state.ui.enroll;
  const courses = (await list("cursos", { limit: 200, sort: "nombre" })).data;
  const box = h("div");
  const sel = h(
    "select",
    { class: "input", "aria-label": "Filtrar por curso" },
    h("option", { value: "" }, "Todos los cursos"),
    courses.map((c) =>
      h("option", { value: c.id }, `${c.nombre} (${c.codigo})`),
    ),
  );
  sel.value = u.curso;
  async function load() {
    const r = await list("matriculas", {
      curso_id: u.curso,
      page: u.page,
      limit: 10,
      sort: "-creado_en",
    });
    const [em, cm] = await Promise.all([
      byIds(
        "estudiantes",
        r.data.map((x) => x.estudiante_id),
      ),
      byIds(
        "cursos",
        r.data.map((x) => x.curso_id),
      ),
    ]);
    box.replaceChildren(
      r.data.length
        ? h(
            "div",
            { class: "tbl-wrap" },
            h(
              "table",
              { class: "tbl" },
              h(
                "thead",
                {},
                h(
                  "tr",
                  {},
                  ["Estudiante", "Curso", "Fecha de matrícula", ""].map((x) =>
                    h("th", {}, x),
                  ),
                ),
              ),
              h(
                "tbody",
                {},
                r.data.map((x) => {
                  const s = em.get(x.estudiante_id);
                  const c = cm.get(x.curso_id);
                  if (!s || !c) return null;
                  return h(
                    "tr",
                    {},
                    h("td", {}, personCell(s)),
                    h(
                      "td",
                      {},
                      h(
                        "a",
                        { class: "strong", href: `#/cursos/${c.id}` },
                        c.nombre,
                      ),
                      h("span", { class: "sub" }, c.codigo),
                    ),
                    h("td", {}, fmtStamp(x.creado_en)),
                    h(
                      "td",
                      {},
                      h(
                        "div",
                        { class: "actions" },
                        h(
                          "button",
                          {
                            class: "btn danger sm",
                            type: "button",
                            onclick: () =>
                              removeEntity(
                                "matriculas",
                                x.id,
                                "Retirar matrícula",
                                `¿Retirar a ${s.nombres} ${s.apellidos} de ${c.nombre}?`,
                                refresh,
                              ),
                          },
                          "Retirar",
                        ),
                      ),
                    ),
                  );
                }),
              ),
            ),
          )
        : empty(
            "Sin matrículas",
            u.curso
              ? "Este curso aún no tiene estudiantes matriculados."
              : "Registra la primera matrícula para relacionar un estudiante con un curso.",
          ),
      pager(r, u, load),
    );
  }
  sel.addEventListener("change", () => {
    u.curso = sel.value;
    u.page = 1;
    load().catch(fail);
  });
  await load();
  return h(
    "div",
    {},
    pageHead({
      title: "Matrículas",
      sub: "Relación entre estudiantes y cursos",
      actions: h(
        "button",
        {
          class: "btn primary",
          type: "button",
          onclick: () => openEnroll().catch(fail),
        },
        ico("plus", 18),
        "Nueva matrícula",
      ),
    }),
    h("section", { class: "panel" }, h("div", { class: "toolbar" }, sel), box),
  );
}

/* ---------- Router ---------- */
let token = 0;
let lastPath = null;
const notFound = () =>
  h(
    "section",
    { class: "panel" },
    empty(
      "Página no encontrada",
      "La dirección no existe o fue eliminada.",
      h("a", { class: "btn primary", href: "#/" }, "Ir al inicio"),
    ),
  );
const ROUTES = [
  [/^#\/$/, "inicio", viewHome, "Inicio"],
  [/^#\/estudiantes$/, "estudiantes", viewStudents, "Estudiantes"],
  [/^#\/estudiantes\/(\d+)$/, "estudiantes", viewStudent, "Estudiante"],
  [/^#\/cursos$/, "cursos", viewCourses, "Cursos"],
  [
    /^#\/cursos\/(\d+)$/,
    "cursos",
    (id) => viewCourse(id, "estudiantes"),
    "Curso",
  ],
  [
    /^#\/cursos\/(\d+)\/tareas$/,
    "tareas",
    (id) => viewCourse(id, "tareas"),
    "Tareas del curso",
  ],
  [/^#\/matriculas$/, "matriculas", viewEnrollments, "Matrículas"],
  [/^#\/tareas$/, "tareas", viewTaskCourses, "Tareas"],
];
async function route(keepScroll = false) {
  const my = ++token;
  closeNav();
  closePopovers();
  const hash = location.hash || "#/";
  const v = $("#view");
  let hit = null;
  for (const [re, nav, fn, title] of ROUTES) {
    const m = hash.match(re);
    if (m) {
      hit = { nav, fn, title, args: m.slice(1) };
      break;
    }
  }
  document
    .querySelectorAll("#nav [data-nav]")
    .forEach((a) =>
      hit && a.dataset.nav === hit.nav
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current"),
    );
  if (!hit) {
    v.replaceChildren(notFound());
    return;
  }
  document.title = `${hit.title} · Universidad Tecnológica XYZ`;
  if (!keepScroll)
    v.replaceChildren(h("div", { class: "loading" }, "Cargando…"));
  let node;
  try {
    node = await hit.fn(...hit.args);
  } catch (e) {
    node =
      e.status === 404
        ? notFound()
        : h(
            "section",
            { class: "panel" },
            empty(
              "No se pudo cargar la información",
              e.message,
              h(
                "button",
                {
                  class: "btn primary",
                  type: "button",
                  onclick: () => route(),
                },
                "Reintentar",
              ),
            ),
          );
  }
  if (my !== token) return;
  const y = window.scrollY;
  v.replaceChildren(node);
  if (keepScroll) window.scrollTo(0, y);
  else if (hash !== lastPath) {
    window.scrollTo(0, 0);
    v.focus({ preventScroll: true });
  }
  lastPath = hash;
}

/* ---------- Menú lateral responsive (hamburguesa) ---------- */
const burger = $("#burger");
const scrim = $("#scrim");
const sidebar = $("#sidebar");
const mq = matchMedia("(max-width:1024px)");
const isOpen = () => document.body.classList.contains("nav-open");
function syncNav() {
  sidebar.inert = mq.matches && !isOpen();
  $("#main").inert = mq.matches && isOpen();
  scrim.hidden = !isOpen();
  burger.setAttribute("aria-expanded", String(isOpen()));
  burger.setAttribute("aria-label", isOpen() ? "Cerrar menú" : "Abrir menú");
}
function openNav() {
  document.body.classList.add("nav-open");
  syncNav();
  $("#nav a").focus();
}
function closeNav() {
  if (!isOpen() && !mq.matches) {
    syncNav();
    return;
  }
  const was = isOpen();
  document.body.classList.remove("nav-open");
  syncNav();
  if (was) burger.focus();
}
burger.addEventListener("click", () => (isOpen() ? closeNav() : openNav()));
scrim.addEventListener("click", closeNav);
mq.addEventListener("change", () => {
  document.body.classList.remove("nav-open");
  syncNav();
});
$("#logout").addEventListener("click", () =>
  toast(
    "La autenticación de administradores no forma parte de esta entrega (PA3).",
    "info",
  ),
);

/* ---------- Buscador global y notificaciones ---------- */
const gs = $("#gsearch");
const results = $("#results");
const bell = $("#bell");
const pop = $("#bellpop");
function closePopovers() {
  results.hidden = true;
  pop.hidden = true;
  bell.setAttribute("aria-expanded", "false");
}
gs.addEventListener(
  "input",
  debounce(async () => {
    const q = gs.value.trim();
    if (q.length < 2) {
      results.hidden = true;
      return;
    }
    try {
      const [e, c] = await Promise.all([
        list("estudiantes", { q, limit: 4 }),
        list("cursos", { q, limit: 4 }),
      ]);
      const item = (href, a, b) =>
        h(
          "a",
          {
            class: "res-item",
            href,
            onclick: () => {
              gs.value = "";
              closePopovers();
            },
          },
          a,
          h("small", {}, b),
        );
      results.replaceChildren(
        ...(e.data.length || c.data.length
          ? [
              e.data.length && h("h3", {}, "Estudiantes"),
              ...e.data.map((s) =>
                item(
                  `#/estudiantes/${s.id}`,
                  `${s.nombres} ${s.apellidos}`,
                  `${s.codigo} · ${s.carrera}`,
                ),
              ),
              c.data.length && h("h3", {}, "Cursos"),
              ...c.data.map((x) =>
                item(
                  `#/cursos/${x.id}`,
                  x.nombre,
                  `${x.codigo} · ${x.docente}`,
                ),
              ),
            ].filter(Boolean)
          : [h("p", { class: "res-empty" }, "Sin resultados")]),
      );
      results.hidden = false;
    } catch (err) {
      fail(err);
    }
  }, 250),
);
const dueSoon = () =>
  state.tasks.filter(
    (t) =>
      t.estado !== "Completada" &&
      t.fecha_limite &&
      t.fecha_limite <= addDays(todayISO(), 3),
  );
function updateAlerts() {
  const n = dueSoon().length;
  $("#badge").textContent = n > 9 ? "9+" : String(n);
  $("#badge").hidden = !n;
}
async function loadAlerts() {
  try {
    state.tasks = (
      await list("tareas", { limit: 200, sort: "fecha_limite" })
    ).data;
    updateAlerts();
  } catch {
    /* sin conexión: se ignora */
  }
}
bell.addEventListener("click", async () => {
  if (!pop.hidden) {
    closePopovers();
    return;
  }
  const due = dueSoon().slice(0, 6);
  const cmap = due.length
    ? await byIds(
        "cursos",
        due.map((t) => t.curso_id),
      ).catch(() => new Map())
    : new Map();
  pop.replaceChildren(
    h("h3", {}, "Tareas por vencer"),
    ...(due.length
      ? due.map((t) =>
          h(
            "a",
            {
              class: `res-item${t.fecha_limite < todayISO() ? " late" : ""}`,
              href: `#/cursos/${t.curso_id}/tareas`,
            },
            t.titulo,
            h(
              "small",
              {},
              `${(cmap.get(t.curso_id) || {}).codigo || ""} · ${t.fecha_limite < todayISO() ? "Vencida el" : "Vence el"} ${fmtDate(t.fecha_limite)}`,
            ),
          ),
        )
      : [h("p", { class: "res-empty" }, "No hay tareas próximas a vencer.")]),
  );
  pop.hidden = false;
  bell.setAttribute("aria-expanded", "true");
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search") && !e.target.closest(".bell-wrap"))
    closePopovers();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (isOpen()) closeNav();
    closePopovers();
  }
});

/* ---------- Arranque ---------- */
window.addEventListener("hashchange", () => route());
syncNav();
route();
loadAlerts();
