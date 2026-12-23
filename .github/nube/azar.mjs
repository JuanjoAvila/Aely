// C2 y C6 al azar: la MISMA secuencia con la publicada y con la candidata, servidor de hoy y nuevo. Datos inventados.
// node azar.mjs <secuencias> <candidata> <publicada> [<otra> ...]      MUTA=n para meter un fallo a proposito
import { version, movil, vivo, proveedor, cuentaEB, usa, SERV, vuelve, confirma, conecta, quita, reloj, MS, DAY, MIN, OTRO, copia, iso, TIT, PAR, duenoDe } from "./lib.mjs";
const [N, CAND, ...PUBS] = process.argv.slice(2);
let sem = +(process.env.SEMILLA || 7); const rnd = () => { sem = (sem * 1103515245 + 12345) % 2147483648; return sem / 2147483648; }, de = (a) => a[Math.floor(rnd() * a.length)];
const MUT = { 1: ["pasa<BANK_RENUEVA_DURA", "true"], 2: ['&& (l.valid_until||null)===p.v', ""], 3: ['l.aspsp_name===p.n && l.status==="active"', 'l.aspsp_name===p.n'], 4: ["signOut(){ bankRenuevaCierra();", "signOut(){"], 5: ["},3000); })", "},9e9); })"], 6: ["&& !(new Date(l.valid_until||NaN).getTime()<=now)", ""], 7: ["    bankRenuevaLlego(nombre);\n", ""], 8: ["pasa>=0 && ", "!!p && "], 9: ["!!(p&&p.x) && !(now-p.d<BANK_RENUEVA_DURA)", "!!p"], 10: ["q&&q.i===id&&bankNoRenovado", "bankNoRenovado"], 12: [" && mcDatosSeguro(p.u)===p.o", ""], 13: ["bankRenuevaMia(p)&&p.u===u&&p.o===o?", "p&&p.r&&p.u===u?"], 11: ["nombre ? p.n!==nombre : ", "nombre ? false : "] }[process.env.MUTA];
let puesto = 0; const cambia = MUT ? (s) => { if (s.includes(MUT[0])) puesto++; return s.replaceAll(MUT[0], MUT[1]); } : undefined;
const Vs = [await version(CAND, cambia ? { cambia } : {}), ...(await Promise.all(PUBS.map((d) => version(d))))]; if (MUT && !puesto) throw new Error("mutante sin ancla");
const RED = [{}, {}, {}, {}, { tabla: "mudo" }, { tabla: "caida" }, { tabla: 2000 }, { tabla: 5000 }, { fn: "mudo" }, { fn: "caida" }, { tabla: "caida", fn: "caida" }, { tabla: "mudo", fn: "mudo" }];
const INICIO = { vivo: () => [vivo()], sinfecha: () => [vivo({ valid_until: null })], pronto: () => [vivo({ valid_until: iso(MS + 3 * DAY) })], caducado: () => [vivo({ status: "expired", valid_until: iso(MS - DAY) })], pasado: () => [vivo({ valid_until: iso(MS - DAY) })],
  cortado: () => [vivo({ status: "pending", valid_until: iso(MS + 88 * DAY) })], nuevo: () => [], dos: () => [vivo(), vivo({ id: "L2", aspsp_name: "BBVA", account_uid: "bb", iban: OTRO, accounts: [{ uid: "bb", iban: OTRO, name: null, currency: "EUR", hash: null }] })], sincuentas: () => [vivo({ accounts: [], account_uid: null, iban: null })] };
// CRUCE=1: dos salidas seguidas y lo del primer banco llega con el segundo en marcha.
const paso = () => { if (process.env.CRUCE && rnd() < 0.35) { const b = de([["CaixaBank", "BBVA"], ["BBVA", "CaixaBank"], ["CaixaBank", "CaixaBank"]]); return { q: "cruce", b, fin1: de(["error", "error", "ok"]), fin2: de(["nada", "nada", "error", "ok"]), e1: de([1000, 2 * MIN, 12 * MIN]), e2: de([1000, 2 * MIN, 8 * MIN]), enmedio: rnd() < 0.25, red: de(RED), apk: rnd() < 0.4 }; } const r = rnd();
  if (rnd() < 0.18) return { q: "cartera", nosabe: rnd() < 0.15 };
  if (r < 0.42) return { q: "renueva", banco: rnd() < 0.85 ? "CaixaBank" : "BBVA", falla: rnd() < 0.12, red: de(RED), fin: de(["error", "error", "novuelve", "novuelve", "ok", "ok", "perdida", "sincuentas", "otras", "otronav", "mismafecha", "confsinred", "tarde"]), apk: rnd() < 0.4, redVuelta: de(RED), espera: de([0, 0, 2 * MIN, 11 * MIN]), enmedio: rnd() < 0.2 };
  if (r < 0.60) return { q: "sinc" }; if (r < 0.80) return { q: "reloj", ms: de([MIN, 11 * MIN, DAY, 40 * DAY, 70 * DAY, -2 * 3600e3, -DAY]) };
  if (r < 0.86) return { q: "otro", fin: de(["ok", "pulsa", "error"]) }; if (r < 0.90) return { q: "quita" }; if (r < 0.94) return { q: "cuenta" }; if (r < 0.97) return { q: "abre" }; return { q: "revoca" }; };
async function corre(X, serv, ini, pasos) {
  usa(SERV[serv]); reloj.ms = MS; const rows = INICIO[ini](); rows.push(vivo({ id: "Z", user_id: PAR })); const p = proveedor(), m = movil(rows, p), out = []; const leyo = new Set(); let tr = null; // tr: lo que paso DE VERDAD en el ultimo intento
  const mia = (b) => rows.find((r) => r.user_id === duenoDe(m).du && r.aspsp_name === b);
  // Otra cartera en la misma sesion: cambia lo que se ve, no la marca del telefono.
  const pasa = async (nosabe) => { if (m.user !== TIT) return; await X.pasaA(m, nosabe ? null : duenoDe(m).du === TIT && duenoDe(m).sabe ? PAR : TIT); m.state = copia(movil(rows, p).state); };
  if (ini === "nuevo") m.state.accounts = [];
  for (const a of pasos) { reloj.ms += 20000; // nadie pulsa dos veces en el mismo milisegundo
    rows.forEach((r) => { if (r.last_sync) leyo.add(r.user_id + r.aspsp_name); }); m.toasts = []; let salio = null; X.pagina(m); const l0 = m.lecturas;
    if (a.q === "renueva" && (m.user === TIT)) {
      const antes = mia(a.banco); m.red = a.red; const P = proveedor({ falla: a.falla, accounts: a.fin === "sincuentas" ? [] : a.fin === "otras" ? [cuentaEB("raro", OTRO)] : [cuentaEB(a.banco === "BBVA" ? "bb2" : "nuevo", a.banco === "BBVA" ? OTRO : undefined)], validUntil: a.fin === "mismafecha" && antes ? antes.valid_until : iso(reloj.ms + 80 * DAY) }); m.p = P;
      const ses = antes && antes.session_id, est = antes && antes.status; tr = { banco: a.banco, ses, est, de: duenoDe(m) };
      salio = await X.pulsa(m, a.banco); m.red = {};
      if (salio) { const st = mia(a.banco).state; reloj.ms += a.espera; if (!a.apk) X.pagina(m); if (a.enmedio) await pasa();
        if (a.fin === "tarde") { reloj.ms += 12 * MIN; await X.cartera(m); }
        if (a.fin !== "novuelve") { const v = await vuelve(rows, P, st, { error: a.fin === "error" });
          m.red = a.fin === "confsinred" ? { fn: "caida" } : a.redVuelta;
          if (a.fin !== "perdida" && a.fin !== "otronav") await X.vuelta(m, v, a.apk); } }
      m.red = {};
    } else if (a.q === "cruce" && m.user === TIT) {
      const sale = async (b) => { const antes = mia(b), P = m.p = proveedor({ accounts: [cuentaEB(b === "BBVA" ? "bb2" : "nuevo", b === "BBVA" ? OTRO : undefined)], validUntil: iso(reloj.ms + 80 * DAY) }); tr = { banco: b, ses: antes && antes.session_id, est: antes && antes.status, sale: reloj.ms, de: duenoDe(m) }; const ok = await X.pulsa(m, b); return { ok, P, st: mia(b) && mia(b).state }; };
      const uno = await sale(a.b[0]); reloj.ms += a.e1; if (!a.apk) X.pagina(m); if (a.enmedio) await pasa(); const dos = await sale(a.b[1]); salio = dos.ok; reloj.ms += a.e2; if (!a.apk) X.pagina(m); tr.curso = dos.ok; m.red = a.red;
      if (uno.ok) await X.vuelta(m, await vuelve(rows, uno.P, uno.st, { error: a.fin1 === "error" }), a.apk);
      tr.t = m.toasts.length; if (a.fin2 !== "nada" && dos.ok) { if (!a.apk) X.pagina(m); await X.vuelta(m, await vuelve(rows, dos.P, dos.st, { error: a.fin2 === "error" }), a.apk); tr.curso = false; } m.red = {};
    } else if (a.q === "sinc") await X.sync(m);
    else if (a.q === "cartera") await pasa(a.nosabe);
    else if (a.q === "reloj") reloj.ms += a.ms;
    else if (a.q === "otro" && m.user === TIT) { const P = proveedor({ validUntil: iso(reloj.ms + 85 * DAY) }), c = await conecta(rows, P, { confirm: true }, { user: duenoDe(m).du }); if (c.status === 200 && a.fin !== "pulsa") { const v = await vuelve(rows, P, mia("CaixaBank").state, { error: a.fin === "error" }); if (a.fin === "ok" && v.token) await confirma(rows, v.token, { user: duenoDe(m).du }); } }
    else if (a.q === "quita" && mia("CaixaBank") && m.user === TIT) { await quita(rows, p, { user: duenoDe(m).du }); m.state = X.box.trasQuitarBanco(m.state, "CaixaBank", "keep"); }
    else if (a.q === "cuenta") { await X.sale(m); m.user = m.user === TIT ? PAR : TIT; m.state = copia(movil(rows, p).state); tr = null; }
    else if (a.q === "revoca" && mia("CaixaBank") && m.user === TIT) { const r = mia("CaixaBank"); if (r.status === "active") { r.status = "expired"; } }
    rows.forEach((r) => { if (r.last_sync) leyo.add(r.user_id + r.aspsp_name); }); const cart = await X.cartera(m, { vuelveAVer: true });
    out.push({ leyo: [...leyo], salio, toasts: m.toasts.slice(), cart, filas: rows.map((r) => ({ u: r.user_id, b: r.aspsp_name, s: r.status, v: r.valid_until, l: r.last_sync, n: (r.accounts || []).length, ses: r.session_id })), user: duenoDe(m).du, sabe: duenoDe(m).sabe, ahora: reloj.ms, tr: tr && { ...tr }, lect: m.lecturas - l0, estado: JSON.stringify({ ...m.state, bankIssues: (m.state.bankIssues || []).map((i) => ({ ...i, corto: undefined })) }) });
  } return out; }
const NOREN = /No se ha renovado\. Sigue funcionando hasta el día (.+)$/, fecha = (v) => (v ? new Date(v).toLocaleDateString("es-ES", { day: "numeric", month: "long" }) : "—");
function peor(c, p) { const v = [], mias = c.filas.filter((f) => f.u === c.user), mio = (b) => mias.find((f) => f.b === b);
  if (c.salio !== p.salio) v.push("salir al banco: " + p.salio + "→" + c.salio);
  const cerca = (a, b) => a === b || Math.abs(Date.parse(a) - Date.parse(b)) <= 6000; // la red lenta retrasa hasta 3 s la peticion
  if (c.filas.length !== p.filas.length || c.filas.some((f, i) => { const g = p.filas[i]; return f.b !== g.b || f.u !== g.u || f.s !== g.s || f.n !== g.n || f.ses !== g.ses || !cerca(f.v, g.v) || !cerca(f.l, g.l); })) v.push("filas del servidor " + JSON.stringify(c.filas.map((f, i) => Object.keys(f).filter((k) => JSON.stringify(f[k]) !== JSON.stringify((p.filas[i] || {})[k])).map((k) => k + " " + (p.filas[i] || {})[k] + "→" + f[k])).flat()));
  if (c.estado !== p.estado) v.push("estado de la app");
  if (p.toasts.length !== c.toasts.length) v.push("avisos al momento: " + p.toasts.length + "→" + c.toasts.length);
  for (const i of p.cart) if (!c.cart.some((x) => x.b === i.b && (x.k === i.k || (i.k === "soon" && x.k === "noren")))) v.push("la publicada avisa y la nueva no: " + i.b + " " + i.k);
  for (const i of c.cart) { if (/[a-z]_[a-z]/.test(i.t + i.s + i.btn)) v.push("clave cruda"); if (i.k !== "noren" && !p.cart.some((x) => x.b === i.b && x.k === i.k)) v.push("aviso de mas: " + i.b + " " + i.k);
    if (i.corto && !c.leyo.includes(c.user + i.b)) v.push("dice desconectado y nunca leyo"); }
  const dice = c.cart.filter((x) => x.k === "noren").map((x) => [x.b, x.t]); c.toasts.forEach((x, n) => { if (NOREN.test(x)) dice.push([/BBVA/.test(x) ? "BBVA" : "CaixaBank", x]); else if (x !== p.toasts[n]) v.push("aviso distinto: " + p.toasts[n] + " → " + x); });
  for (const [b, tx] of dice) { const f = mio(b), x = tx.match(NOREN)[1]; if (!f || f.s !== "active" || !f.n || (f.v && Date.parse(f.v) <= c.ahora)) v.push("dice que funciona y no"); else if (x !== fecha(f.v)) v.push("fecha que no es: " + x); if (!c.sabe) v.push("lo dice sin saber de quien es la cartera"); if (!c.tr) v.push("fallo de otra cuenta"); else if (c.tr.de.du !== c.user || !c.tr.de.sabe) v.push("aviso de otra cartera"); else if (c.tr.banco !== b) v.push("de otro banco"); else if (f && c.tr.ses !== f.ses) v.push("dice no renovado y si"); }
  if (c.tr && c.tr.sale) { c.toasts.slice(0, c.tr.t).forEach((x) => { if (NOREN.test(x)) v.push("acusa a un banco sin saber de cual es"); }); if (c.tr.curso && c.ahora - c.tr.sale < 10 * MIN && c.cart.some((x) => x.k === "noren")) v.push("Cartera acusa al que sigue en curso"); }
  return v; }
let estados = 0, peores = 0, noren = 0, enOtra = 0, cortos = 0, mejor = 0, maxLect = 0; const tipos = {}, ej = {};
for (let n = 0; n < +N; n++) { const ini = de(Object.keys(INICIO)), pasos = Array.from({ length: 1 + Math.floor(rnd() * 6) }, paso);
  for (const s of ["hoy", "nuevo"]) { const r = []; for (const X of Vs) r.push(await corre(X, s, ini, pasos));
    r[0].forEach((c, i) => { estados++; if (c.tr && c.tr.de.du !== c.user) enOtra++; maxLect = Math.max(maxLect, c.lect); if (c.cart.some((x) => x.k === "noren") || c.toasts.some((x) => NOREN.test(x))) noren++; if (c.cart.some((x) => x.corto)) cortos++;
      for (let j = 1; j < r.length; j++) { const v = [...new Set(peor(c, r[j][i]))]; if (v.length) { peores++; v.forEach((x) => { const k = x.replace(/hasta el día.*/, "").slice(0, 150); tipos[k] = (tipos[k] || 0) + 1; ej[k] = ej[k] || JSON.stringify({ s, ini, contra: PUBS[j - 1].slice(-4), i, pasos: pasos.slice(0, i + 1), filas: c.filas.filter((f) => f.u === c.user), ahora: iso(c.ahora), cand: [c.toasts, c.cart.map((z) => [z.k, z.t])], pub: [r[j][i].toasts, r[j][i].cart.map((z) => [z.k, z.t])] }); }); } } }); } }
console.log("estados " + estados + " x " + PUBS.length + " versiones publicadas | peores " + peores + " | con «sigue funcionando» " + noren + " | con «se ha desconectado» " + cortos + " | viendo otra cartera con un intento apuntado " + enOtra + " | lecturas de la tabla por paso, maximo " + maxLect);
for (const k in tipos) console.log(tipos[k], k, "\n   ", ej[k].slice(0, 1500));
process.exit(peores ? 1 : 0);
