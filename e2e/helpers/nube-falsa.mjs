/* Nube simulada a nivel de RED (no del SDK): alta, entrada, salida y las tablas que escribe la app, en memoria.
 * Sirve para recorrer el primer día de una persona nueva con el bundle y el SDK de verdad; el doble de
 * `seedLoggedInDashboard` arranca ya con la sesión puesta y nunca pasa por el alta ni por el cierre. */
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const CLAVES = { app_state: ["user_id"], expenses: ["user_id", "source", "id"], state_backups: ["user_id", "day"], ingest_tokens: ["user_id"] };

export async function nubeFalsa(context, otra) {
  // `otra`: la nube de otro contexto, para abrir la misma cuenta en un segundo móvil.
  const nube = otra || { usuarios: new Map(), tablas: {}, rpc: [], fuera: [] };
  const usuario = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: "2026-09-26T10:00:00Z",
    app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: "2026-09-26T10:00:00Z", updated_at: "2026-09-26T10:00:00Z" });
  const sesion = (u) => { const exp = Math.floor(Date.now() / 1000) + 864000;
    return { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: u.id, exp, role: "authenticated", email: u.email }) + ".x",
      token_type: "bearer", expires_in: 864000, expires_at: exp, refresh_token: "r-" + u.id, user: usuario(u) }; };
  const deCabecera = (req) => { try { const p = JSON.parse(Buffer.from(req.headers().authorization.split(" ")[1].split(".")[1], "base64url").toString());
    return [...nube.usuarios.values()].find((u) => u.id === p.sub); } catch (e) { return null; } };
  await context.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname === "127.0.0.1") return route.continue();
    const json = (status, body, extra) => route.fulfill({ status, headers: Object.assign({ "content-type": "application/json" }, CORS, extra), body: body == null ? "" : JSON.stringify(body) });
    if (!/\.supabase\.co$/.test(url.hostname)) { nube.fuera.push(req.url()); return route.abort(); }
    if (req.method() === "OPTIONS") return json(200, {});
    const cuerpo = () => { try { return req.postDataJSON(); } catch (e) { return null; } };
    const camino = url.pathname;
    if (camino.startsWith("/auth/v1/")) {
      const que = camino.slice(9);
      if (que === "signup") { const c = cuerpo(); const u = { id: "00000000-0000-4000-8000-" + String(nube.usuarios.size + 1).padStart(12, "0"), email: c.email, clave: c.password };
        nube.usuarios.set(c.email, u); return json(200, nube.confirmar ? usuario(u) : sesion(u)); }
      // `nube.cerrada`: otro aparato cambió la contraseña. La sesión se cae al renovarla y volver a entrar sí vale.
      if (que === "token" && nube.cerrada && url.searchParams.get("grant_type") === "refresh_token")
        return json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
      if (que === "token") { const c = cuerpo() || {};
        const u = url.searchParams.get("grant_type") === "password" ? nube.usuarios.get(c.email) : [...nube.usuarios.values()].find((x) => "r-" + x.id === c.refresh_token);
        if (!u || (c.password && c.password !== u.clave)) return json(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
        return json(200, sesion(u)); }
      if (que === "user") { const u = deCabecera(req); return u ? json(200, usuario(u)) : json(401, {}); }
      return json(que === "logout" ? 204 : 200, que === "logout" ? null : {});
    }
    if (camino.startsWith("/rest/v1/rpc/")) { const f = camino.slice(13), yo = deCabecera(req); nube.rpc.push(f);
      return json(200, f === "datos_mi_dueno" && yo ? yo.id : null); } // sin dueño sabido la app no sube nada
    if (camino.startsWith("/rest/v1/")) {
      const tabla = camino.slice(9), yo = deCabecera(req), filas = nube.tablas[tabla] || (nube.tablas[tabla] = []);
      const pasa = (f) => [...url.searchParams].every(([k, v]) => { const m = /^(eq|gte|lt|in|neq)\.(.*)$/.exec(v); if (!m || /^(select|order|limit|on_conflict)$/.test(k)) return true;
        const x = String(f[k]); return m[1] === "eq" ? x === m[2] : m[1] === "neq" ? x !== m[2] : m[1] === "gte" ? x >= m[2] : m[1] === "lt" ? x < m[2] : m[2].slice(1, -1).split(",").map((s) => s.replace(/^"|"$/g, "")).includes(x); });
      // Como la RLS: sin sesión no hay filas, y cada cual ve solo las suyas.
      const mias = () => filas.filter((f) => yo && (!f.user_id || f.user_id === yo.id) && pasa(f));
      const uno = /vnd\.pgrst\.object/.test(req.headers().accept || "");
      const da = (r, st) => uno ? (r.length ? json(st || 200, r[0]) : json(406, { code: "PGRST116", details: "The result contains 0 rows", message: "0 rows" })) : json(st || 200, r, { "content-range": "0-" + Math.max(0, r.length - 1) + "/" + r.length });
      // La app baja los gastos por páginas y rechaza una que no venga ordenada por `id`.
      const [col, sentido] = (url.searchParams.get("order") || "").split(",")[0].split("."), tope = Number(url.searchParams.get("limit")) || Infinity;
      const enOrden = (r) => col ? r.slice().sort((x, y) => (String(x[col]) < String(y[col]) ? -1 : 1) * (sentido === "desc" ? -1 : 1)) : r;
      if (req.method() === "GET") return da(enOrden(mias()).slice(0, tope));
      if (req.method() === "DELETE") { const r = mias(); nube.tablas[tabla] = filas.filter((f) => !r.includes(f)); return da(r); }
      if (req.method() === "PATCH") {
        const r = mias(), p = cuerpo(); if (p.created_at === "now") p.created_at = new Date().toISOString();
        // El índice único de los gastos también manda en un UPDATE: si cae en otra fila, no se toca ninguna.
        const terna = (f) => [f.user_id, Date.parse(f.fecha), Number(f.importe), f.comercio].join("|");
        if (tabla === "expenses" && r.some((f) => { const t = terna(Object.assign({}, f, p)); return t !== terna(f) && filas.some((g) => g !== f && terna(g) === t); }))
          return json(409, { code: "23505", message: "duplicate key" });
        r.forEach((f) => Object.assign(f, p)); return da(r);
      }
      const nuevas = [].concat(cuerpo() || []), claves = (url.searchParams.get("on_conflict") || "").split(",").filter(Boolean), ks = claves.length ? claves : (CLAVES[tabla] || ["id"]);
      // `id` es la clave primaria de la tabla: aunque el conflicto que se perdona sea otro, un id repetido se rechaza.
      const mismo = (f, n) => ks.every((k) => n[k] != null && String(f[k]) === String(n[k]));
      if (tabla === "expenses" && nuevas.some((n) => n.id && filas.some((f) => f.id === n.id && !mismo(f, n))))
        return json(409, { code: "23505", message: 'duplicate key value violates unique constraint "expenses_pkey"' });
      const r = [];
      for (const n of nuevas) { const ya = filas.find((f) => mismo(f, n));
        if (ya) { if (/merge-duplicates/.test(req.headers().prefer || "")) { Object.assign(ya, n); r.push(ya); } else if (!/ignore-duplicates/.test(req.headers().prefer || "")) return json(409, { code: "23505", message: "duplicate key" }); }
        else { const f = Object.assign({ created_at: new Date().toISOString() }, n); filas.push(f); r.push(f); } }
      return da(r, 201);
    }
    return json(200, {});
  });
  return nube;
}
