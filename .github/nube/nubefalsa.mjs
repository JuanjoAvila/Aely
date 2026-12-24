// Nube simulada: PostgREST minimo en memoria, compartido por todos los moviles, que apunta CADA escritura con su cuerpo.
import crypto from "node:crypto";
export const copia = (x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const h = (x) => crypto.createHash("sha1").update(JSON.stringify(x === undefined ? null : x)).digest("hex").slice(0, 8);
// Todo lo que no puede faltar, fila a fila: clave -> huella.
export function filas(s) {
  const o = {}, pon = (k, v) => { o[k] = h(v); }; if (!s) return o;
  for (const c of ["accounts", "goals", "debts", "fixed", "oneoffs", "subsDentro", "reservaLog"]) for (const x of s[c] || []) pon(c + ":" + x.id, x);
  for (const g of s.shared || []) { const { expenses, viaje, ...r } = g; pon("shared:" + g.id, r); for (const e of expenses || []) pon("shared:" + g.id + "/gasto:" + e.id, e); for (const p of (viaje && viaje.pagos) || []) pon("shared:" + g.id + "/pago:" + p.id, p); }
  for (const e of s.expenses || []) pon("expenses:" + e.id, [e.amount, e.merchant]);
  for (const k of Object.keys(s.subsBaja || {})) pon("lapida subsBaja:" + k, s.subsBaja[k]);
  for (const k of s.subsDismissed || []) pon("lapida subsDismissed:" + k, 1);
  for (const k of Object.keys(s.reciboBorrado || {})) pon("lapida reciboBorrado:" + k, s.reciboBorrado[k]);
  for (const k of s.deleted || []) pon("lapida deleted:" + k, 1);
  return o;
}
export const LISTAS = ["accounts", "goals", "fixed", "shared", "subsDentro", "subsBaja", "subsDismissed", "reciboBorrado", "deleted"];
const vacio = (v) => v == null || (Array.isArray(v) ? !v.length : typeof v === "object" ? !Object.keys(v).length : false);
export function vaciadas(antes, ahora) { return LISTAS.filter((k) => !vacio(antes && antes[k]) && vacio(ahora && ahora[k])).map((k) => k + (ahora && k in ahora ? "=vacia" : "=sin clave")); }
export function dif(a, b) { const m = [], n = [], c = []; for (const k in a) if (!(k in b)) m.push(k); else if (a[k] !== b[k]) c.push(k); for (const k in b) if (!(k in a)) n.push(k); return { menos: m, mas: n, cambia: c }; }
export function nube(tablas) {
  const N = { t: tablas, esc: [], lect: 0, fuera: new Set(), raros: [], inten: [] };
  const val = (v) => v.replace(/^"|"$/g, "");
  const casa = (r, k, f) => {
    let m = /^(not\.)?(eq|neq|lt|lte|gt|gte|is|in)\.(.*)$/s.exec(f); if (!m) { N.raros.push(k + "=" + f); return true; }
    const op = m[2], v = m[3], x = r[k]; let ok;
    const par = (a, b) => typeof a === "number" ? [a, Number(b)] : k === "fecha" || k.endsWith("_at") ? [Date.parse(a), Date.parse(b)] : [String(a), String(b)];
    if (op === "is") ok = v === "null" ? x == null : String(x) === v;
    else if (op === "in") ok = v.slice(1, -1).split(",").map(val).includes(String(x));
    else if (x == null) ok = false;
    else { const [a, b] = par(x, val(v)); ok = op === "eq" ? a === b : op === "neq" ? a !== b : op === "lt" ? a < b : op === "lte" ? a <= b : op === "gt" ? a > b : a >= b; }
    return m[1] ? !ok : ok;
  };
  N.pide = (movil, uid, { url, metodo, cuerpo, cab }) => {
    if (N.fuera.has(movil)) { if (!/^(GET|HEAD)$/.test(metodo)) N.inten.push(movil + " " + metodo + " " + new URL(url).pathname.split("/").pop()); return { red: true }; }
    const u = new URL(url), j = (status, d) => ({ status, cuerpo: d === undefined ? null : JSON.stringify(d) });
    if (u.pathname.startsWith("/rest/v1/rpc/")) { N.esc.push({ movil, tabla: "rpc " + u.pathname.split("/").pop(), metodo, menos: [] }); return j(404, { code: "PGRST202", message: "Could not find the function" }); }
    if (!u.pathname.startsWith("/rest/v1/")) return j(200, {});
    const tabla = u.pathname.split("/").pop(), T = N.t[tabla] || (N.t[tabla] = []), q = [...u.searchParams], pref = cab.prefer || "";
    const hogar = tabla.startsWith("household"), mio = (r) => hogar || r.user_id == null || r.user_id === uid;
    const fil = q.filter(([k]) => !["select", "order", "limit", "offset", "on_conflict", "columns", "or"].includes(k));
    const toca = () => T.filter((r) => mio(r) && fil.every(([k, f]) => casa(r, k, f)));
    const sel = u.searchParams.get("select"), col = (r) => !sel || sel.includes("*") ? copia(r) : Object.fromEntries(sel.split(",").map((k) => [k, copia(r[k])]));
    const da = (rs, st) => { rs = rs.map(col); if ((cab.accept || "").includes("vnd.pgrst.object")) return rs.length === 1 ? j(st, rs[0]) : j(406, { code: "PGRST116", message: "no rows", details: "0 rows" }); return j(st, rs); };
    if (metodo === "GET" || metodo === "HEAD") {
      N.lect++; let rs = toca(); const o = (u.searchParams.get("order") || "").split(",")[0].split(".");
      if (o[0]) rs = rs.slice().sort((a, b) => (a[o[0]] < b[o[0]] ? -1 : a[o[0]] > b[o[0]] ? 1 : 0) * (o[1] === "desc" ? -1 : 1));
      const off = +(u.searchParams.get("offset") || 0), lim = +(u.searchParams.get("limit") || 1e9); return da(rs.slice(off, off + lim), 200);
    }
    const e = { movil, tabla, metodo, menos: [], cuerpo: cuerpo ? copia(cuerpo) : null, at: Date.now() }; N.esc.push(e);
    const estado = (r) => tabla === "app_state" || tabla === "state_backups" ? r && r.data : null;
    const mira = (antes, ahora) => { if (!antes) return; const d = dif(filas(antes), filas(ahora)); e.menos.push(...d.menos); e.mas = d.mas; e.vac = vaciadas(antes, ahora); };
    let ret = [];
    if (metodo === "POST") {
      const pk = (u.searchParams.get("on_conflict") || (tabla === "app_state" ? "user_id" : "id")).split(",");
      for (const f of Array.isArray(cuerpo) ? cuerpo : [cuerpo]) {
        const ya = T.find((r) => pk.every((k) => r[k] !== undefined && r[k] === f[k]));
        if (ya && /merge-duplicates/.test(pref)) { mira(estado(ya), estado(f)); Object.assign(ya, copia(f)); ret.push(ya); }
        else if (ya && /ignore-duplicates/.test(pref)) continue;
        else if (ya) { e.st = 409; return j(409, { code: "23505", message: "duplicate key" }); }
        else { const n = copia(f); T.push(n); ret.push(n); if (tabla === "state_backups") { const a = N.t.app_state.find((r) => r.user_id === f.user_id); mira(a && a.data, f.data); } }
      }
    } else if (metodo === "PATCH") { ret = toca(); for (const r of ret) { if (cuerpo.data) mira(estado(r), cuerpo.data); Object.assign(r, copia(cuerpo)); } e.n = ret.length; }
    else if (metodo === "DELETE") { ret = toca(); for (const r of ret) { e.menos.push(tabla + ":" + (r.id || r.user_id || r.day)); T.splice(T.indexOf(r), 1); } }
    return /return=representation/.test(pref) ? da(ret, metodo === "POST" ? 201 : 200) : { status: metodo === "POST" ? 201 : 204, cuerpo: null };
  };
  return N;
}
