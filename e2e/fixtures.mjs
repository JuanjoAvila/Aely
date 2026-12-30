import { expect } from "@playwright/test";
// Las suites de listas relativas necesitan el mismo mes en Node y en la página.
// Las pruebas con reloj explícito omiten este helper mediante la anotación own-clock.
export const FIXTURE_NOW = Date.parse("2026-09-26T12:00:00Z");
/** Un gasto viejo (enero de 2025) que no entra en ningún mes ni ciclo de los tests: sin un solo gasto, Gastos
 *  ya no enseña cifra, margen, filtros ni secciones e Inicio pierde «Últimos movimientos» (app vacía, 08/12/2026).
 *  Los tests que miran esas piezas, o necesitan recorrido de scroll, lo siembran para seguir midiendo lo suyo. */
export const GASTO_VIEJO = { id: "e2e-viejo", date: "2025-01-15T12:00:00Z", amount: 3, category: "otros", ent: "sabadell", merchant: "Gasto viejo sintético" };

/** Cartera como la del incidente de la 4.26.121 (13/10): todo existía antes de esta versión.
 *  Dos bienes heredados sin escalones, hipoteca y préstamo sin plazo con el ancla en el mes en
 *  curso y sin fecha explícita (la app nunca la escribe), dos financiaciones con plazo (una ya
 *  archivada), tres bancos con meses de movimientos, un sobre de efectivo con cierres desde el
 *  17/9, fotos de inversión desde el 30/9 y «Mi ciclo» con nómina. Sin ningún dato personal.
 *  Lo comparten el caso Node y el e2e para que las dos pruebas miren el mismo estado. */
export function estadoHeredado(today = "2026-10-13") {
  const [y, m] = today.split("-").map(Number), month = y * 12 + m - 1;
  const days = (from, to) => { const out = []; for (let ms = Date.parse(from + "T12:00:00Z"); ms <= Date.parse(to + "T12:00:00Z"); ms += 864e5) out.push(new Date(ms).toISOString().slice(0, 10)); return out; };
  const mov = (id, date, amount, ent, category = "super", extra = {}) => ({ id, date: date + "T12:00:00Z", amount, ent, category, merchant: "Movimiento sintético", ...extra });
  const expenses = [];
  days("2026-06-15", today).forEach((day, i) => {
    if (i % 3 === 0) expenses.push(mov("sab-" + i, day, 12.5, "sabadell"));
    if (day >= "2026-07-05" && i % 4 === 0) expenses.push(mov("cx-" + i, day, 20, "caixabank"));
    if (day >= "2026-07-10" && i % 5 === 0) expenses.push(mov("rv-" + i, day, 8, "revolut"));
    if (day.endsWith("-01")) {
      expenses.push(mov("sal-" + day, day, -2400, "sabadell", "ingreso", { merchant: "Nómina sintética" }));
      expenses.push(mov("hipo-" + day, day, 660.85, "sabadell", "deudas", { debtId: "hipo" }));
    }
    if (day.endsWith("-03")) expenses.push(mov("car-" + day, day, 197, "sabadell", "deudas", { debtId: "car-loan" }));
  });
  return {
    budget: 1000, settings: { autoPrices: false, theme: "green", budgetCycle: true },
    accounts: [
      { id: "sab", ent: "sabadell", name: "Cuenta corriente", value: 2500, role: "diario", spendFrom: true, bankIban: "ES-SYNTHETIC-SAB" },
      { id: "cash", ent: "efectivo", name: "Efectivo", value: 120, role: "fijos" }],
    obAccounts: [{ id: "ob-cx", ent: "caixabank", name: "Cuenta sintética", value: 1800, cur: "EUR" }, { id: "ob-rv", ent: "revolut", name: "Revolut sintética", value: 900, cur: "EUR" }],
    accountBalanceHistory: { "acc:cash": days("2026-09-17", today).map(day => ({ day, value: 120 })) },
    investments: [{ id: "fund", ent: "trade_republic", name: "Fondo sintético", value: 5200 }],
    invHistory: days("2026-09-30", today).map((d, i) => ({ d, v: 5000 + i * 15 })),
    assets: [{ id: "home", name: "Piso sintético", kind: "piso", value: 180000 }, { id: "car", name: "Coche sintético", kind: "coche", value: 15000 }],
    debts: [
      { id: "hipo", ent: "familia", name: "Hipoteca sintética", value: 176714.8, original: 180000, monthly: 660.85, day: 1, asOf: month, account: "sabadell" },
      { id: "car-loan", ent: "familia", name: "Préstamo coche sintético", value: 11212, original: 15000, monthly: 197, day: 3, asOf: month, account: "sabadell" },
      { id: "gym", ent: "familia", name: "Financiación sintética", value: 875.95, original: 875.95, monthly: 175.19, amort: 175.19, months: 5, day: 29, asOf: month - 3, account: "sabadell" },
      { id: "old", ent: "familia", name: "Financiación archivada sintética", value: 449.25, original: 449.25, monthly: 149.75, amort: 149.75, months: 3, day: 27, asOf: month - 3, account: "sabadell", archivedAt: "2026-10-02T10:00:00Z" }],
    expenses, fixed: [], flows: [], oneoffs: [], goals: [], shared: [], onboarded: true,
  };
}
export async function installFixtureClock(page, epoch = FIXTURE_NOW) {
  await page.addInitScript((epoch) => {
    const NativeDate = Date, offset = epoch - NativeDate.now();
    function FixtureDate(...args) {
      const values = args.length ? args : [NativeDate.now() + offset];
      return new.target ? Reflect.construct(NativeDate, values, new.target) : new NativeDate(NativeDate.now() + offset).toString();
    }
    Object.setPrototypeOf(FixtureDate, NativeDate);
    FixtureDate.prototype = NativeDate.prototype;
    FixtureDate.now = () => NativeDate.now() + offset;
    window.Date = FixtureDate;
  }, epoch);
}

export async function simulaWebViewAndroid(page) {
  // Solo en las pasadas explícitas de WebView. El UA Android del navegador
  // por sí solo tiene que seguir probando la web. Respetar los dobles de plugins.
  if (process.env.MC_E2E_ANDROID === "1") await page.addInitScript(() => {
    if (!/Android/i.test(navigator.userAgent)) return;
    const c = window.Capacitor ||= { Plugins: {} };
    c.getPlatform = () => "android";
    c.isNativePlatform = () => true;
  });
}

/** Estado mínimo onboarded + sesión Supabase simulada (sin red).
 *  `overrides` se mezcla sobre el estado base (p.ej. {investments:[...]}) para que cada test
 *  no tenga que repetir el objeto entero. */
export async function seedLoggedInDashboard(page, overrides = {}) {
  await simulaWebViewAndroid(page);
  // Sin conexión, la app pregunta a la nube si de verdad no hay red (`redViva`), y ese ping salía a la
  // de producción: aquí no contesta, que es lo que dice una prueba sin red.
  await page.context().route("**/auth/v1/health**", (r) => r.abort("internetdisconnected"));
  await page.addInitScript((overrides) => {
    const seedOnce = !!overrides.__seedOnce;
    delete overrides.__seedOnce;
    const seenVersion = overrides.__seenVersion ?? "dev";
    delete overrides.__seenVersion;
    const session = { user: { id: "e2e-user", email: "e2e@test.local" } };
    // Filas por tabla para los tests que necesitan datos de la nube (p.ej. `bank_links` para
    // «Mis bancos»). Viaja dentro de `overrides` con un nombre que no choca con el estado real,
    // y se saca antes de mezclarlo para no sembrarlo como si fuera un campo de la cartera.
    const cloudRows = overrides.__cloudRows || {};
    delete overrides.__cloudRows;
    const cloudPersist = !!overrides.__cloudPersist;
    delete overrides.__cloudPersist;
    // Permite que una prueba simule una notificación recibida mientras la app está cerrada.
    window.__e2eCloudRows = cloudRows;
    try {
      const saved = sessionStorage.getItem("_e2eCloudSnapshot");
      if (saved) Object.assign(cloudRows, JSON.parse(saved));
    } catch (e) {}
    window.__e2ePersistCloud = cloudPersist ? function () {
      try { sessionStorage.setItem("_e2eCloudSnapshot", JSON.stringify(cloudRows)); } catch (e) {}
    } : null;
    // Respuestas de `supabase.functions.invoke(nombre, …)` por nombre de función Edge (p.ej.
    // "bank-sync", que sirve tanto el sync diario como el histórico). Solo datos JSON —nada de
    // funciones— porque `overrides` viaja serializado a `page.addInitScript`. Sin entrada para
    // ese nombre, se mantiene la respuesta genérica de siempre (compatibilidad con los tests que
    // ya había, que no miran el resultado de ninguna función).
    const cloudFns = overrides.__cloudFns || {};
    delete overrides.__cloudFns;
    // Retardo (ms) y error por tabla, para ver el ORDEN entre la nube y el banco (15/9): una nube
    // que tarda o que falla es justo cuando un móvil con el estado viejo repetía movimientos.
    const cloudDelays = overrides.__cloudDelays || {};
    delete overrides.__cloudDelays;
    window.__e2eCloudDelays = cloudDelays;
    // Una espera «suelta» no va por reloj: contesta cuando la prueba llama a `__e2eSuelta[nombre]()`.
    window.__e2eSuelta = {};
    const espera = (nombre, v) => new Promise((r) => { if (v === "suelta") window.__e2eSuelta[nombre] = r; else setTimeout(r, v); });
    const cloudErrors = overrides.__cloudErrors || {};
    delete overrides.__cloudErrors;
    const sessionDelay = overrides.__sessionDelayMs || 0;
    delete overrides.__sessionDelayMs;
    // Respuestas de `sb.rpc(nombre)` por nombre (SEG-10, Hogar). Sin entrada, la de una BD que no
    // tiene esa función (PGRST202), que es justo lo que el cliente tiene que saber esquivar.
    const cloudRpc = overrides.__cloudRpc || {};
    delete overrides.__cloudRpc;
    const authEvent = overrides.__authEvent || "INITIAL_SESSION";
    delete overrides.__authEvent;
    const authEventDelay = overrides.__authEventDelayMs || 0;
    delete overrides.__authEventDelayMs;
    const authEventUserId = overrides.__authEventUserId || null;
    let otherSession = null, sessionReady = null;
    delete overrides.__authEventUserId;
    const mockClient = () => {
      /* Una cadena POR consulta (15/9): con una sola compartida, un `from("bank_links")` que
         arrancaba entre el `from("expenses")` y su `await` le cambiaba la tabla a la otra. */
      const makeChain = (tabla) => {
      let rowLimit=Infinity, beforeId=null, rowOrders=[], read=true, operation=null, payload=null, upsertOpts=null, filters=[], columns=null;
      // Fila sin `user_id` = de quien tenga la sesión ahora (la RLS de siempre), también tras cambiar de usuario.
      const cell = (row, key) => (key === "user_id" ? row[key] ?? (otherSession || session).user.id : row[key]);
      const rowMatches = (row) => filters.every(([key, value, op]) => {
        if (op === "lt") return cell(row, key) < value;
        if (op === "is") return value == null ? cell(row, key) == null : cell(row, key) === value;
        if (op === "in") return Array.isArray(value) && value.includes(cell(row, key));
        const left = cell(row, key);
        if (key === "fecha" && left != null && value != null) {
          const pl = Date.parse(left), pv = Date.parse(value);
          if (Number.isFinite(pl) && Number.isFinite(pv) && pl === pv) return true;
        }
        if (key === "importe" && left != null && value != null) return Number(left) === Number(value);
        return left === value;
      });
      // Postgres asigna UUID al INSERT; filas sin id rompen mcPullExpensesPaged (FIN-07).
      const ensureExpenseId = (row) => {
        if (tabla !== "expenses" || (typeof row.id === "string" && row.id)) return row;
        const n = (window.__e2eExpenseIdSeq = (window.__e2eExpenseIdSeq || 0) + 1);
        row.id = `550e8400-e29b-41d4-a716-44665544${String(n).padStart(4, "0")}`;
        return row;
      };
      const tableRows = () => {
        if (!Array.isArray(cloudRows[tabla])) cloudRows[tabla] = [];
        return cloudRows[tabla];
      };
      const selectRows = (rows) => {
        if (!columns) return null;
        return rows.map((row) => columns === "*"
          ? JSON.parse(JSON.stringify(row))
          : Object.fromEntries(columns.split(",").map((k) => [k.trim(), row[k.trim()]])));
      };
      const expenseTerna = (r) => `${cell(r, "user_id")}|${r.fecha}|${r.importe}|${r.comercio}`;
      /** Una fila por terna en lecturas de pull: imita ignoreDuplicates y evita un UUID sintético
       *  distinto al id local que duplicaría el histórico si fallara el dedupe del cliente (M6). */
      /* Índice terna → primera fila, uno por LOTE (un insert/upsert). Con un `findIndex` por fila,
         subir 5.000 gastos eran 25 M de ternas montadas: 4,4 s de un perfil de 9,3 s eran del doble
         y no de la app (auditoría de rendimiento 14/11, I1). Por lote y no global: los tests tocan
         `__e2eCloudRows` a mano entre consultas y un índice vivo se quedaría viejo sin avisar. */
      /* Y el índice se monta PEREZOSO, a partir de la segunda fila del lote (19/11): la primera
         subida de un histórico sin nube va de UNA en una (`cloud.addExpense`), y montar el Map de
         todo `rows` en cada una de esas 20.000 llamadas costaba más del doble que el `findIndex`
         que sustituía (22 s frente a 10 s de arranque a CPU normal en inicio-v42-rendimiento; en CI
         pasó de los 45 s de su espera y el spec cayó dos veces en la 4.26.243 sin cambiar la app). */
      const indiceTernas = (rows) => {
        const m = new Map();
        rows.forEach((r, i) => { const k = expenseTerna(r); if (!m.has(k)) m.set(k, i); });
        return m;
      };
      const loteTernas = (rows) => {
        let m = null, vistas = 0;
        return {
          buscar(t) {
            if (!m && ++vistas < 2) return rows.findIndex((r) => expenseTerna(r) === t);
            if (!m) m = indiceTernas(rows);
            return m.has(t) ? m.get(t) : -1;
          },
          alta(t, i) { if (m && !m.has(t)) m.set(t, i); },
        };
      };
      const storeExpenseRow = (rows, fila, { ignoreDuplicates, indice } = {}) => {
        const copy = ensureExpenseId(JSON.parse(JSON.stringify(fila)));
        const t = expenseTerna(copy);
        const idx = indice ? indice.buscar(t) : rows.findIndex((r) => expenseTerna(r) === t);
        if (idx >= 0) {
          if (ignoreDuplicates) return null;
          const keepId = rows[idx].id;
          Object.assign(rows[idx], copy);
          rows[idx].id = keepId;
          if (typeof isExpenseUuid === "function" && isExpenseUuid(copy.id) && !isExpenseUuid(keepId)) {
            rows[idx].id = copy.id;
          }
          return rows[idx];
        }
        copy._e2ePullVisible = false;
        rows.push(copy);
        if (indice) indice.alta(t, rows.length - 1);
        return copy;
      };
      const finish = (resolve, out, delay) => {
        if (delay) setTimeout(() => resolve(out), delay);
        else resolve(out);
      };
      // app_state necesita INSERT único y UPDATE con CAS: un doble que los omite oculta
      // fallos de la primera lectura o inventa conflictos que el servidor no devolvería.
      const stateResult = () => {
        const rows=cloudRows.app_state||(cloudRows.app_state=[]);let result=rows.filter(rowMatches);
        if(operation==='insert'){
          const values=Array.isArray(payload)?payload:[payload];
          if(values.some((v,i)=>rows.some(r=>(r.user_id??session.user.id)===v.user_id)||values.slice(0,i).some(r=>r.user_id===v.user_id)))return {data:null,error:{code:'23505',message:'Synthetic unique app_state user_id'}};
          result=values.map(v=>JSON.parse(JSON.stringify(v)));rows.push(...result);
        }else if(operation==='update'){
          result=result.map(row=>{Object.assign(row,JSON.parse(JSON.stringify(payload)));return row;});
        }
        if(operation==='insert'||operation==='update'&&result.length)window.__e2eStateWrites=(window.__e2eStateWrites||0)+1;
        if(window.__e2ePersistCloud)window.__e2ePersistCloud();
        return {data:selectRows(result),error:null};
      };
      const expensesRead = (rows) => {
        let data = rows.filter(rowMatches);
        const paginated = rowOrders.length > 0 || beforeId != null || rowLimit < Infinity;
        if (paginated) data = data.filter((r) => r._e2ePullVisible !== false);
        rowOrders.slice().reverse().forEach(([key, opts]) => data.sort((a, b) =>
          (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (opts?.ascending === false ? -1 : 1)));
        if (beforeId) data = data.filter((r) => r.id < beforeId);
        return data.slice(0, rowLimit);
      };
      const tableResult = (resolve, delay) => {
        if (cloudErrors[tabla]) return finish(resolve, { data: null, error: { message: cloudErrors[tabla] } }, delay);
        const rows = tableRows();
        if (read) {
          const data = tabla === "expenses" ? expensesRead(rows) : rows.filter(rowMatches);
          if (tabla === "expenses" && !operation) {
            (window.__monthlyReads || (window.__monthlyReads = [])).push(JSON.parse(JSON.stringify(data)));
          }
          return finish(resolve, { data: selectRows(data) ?? data, error: null }, delay);
        }
        if (operation === "insert") {
          const values = Array.isArray(payload) ? payload : [payload];
          const inserted = [];
          const indice = tabla === "expenses" ? loteTernas(rows) : null;
          values.forEach((v) => {
            if (tabla === "expenses") {
              const stored = storeExpenseRow(rows, v, { ignoreDuplicates: false, indice });
              if (stored) inserted.push(stored);
            } else {
              const copy = ensureExpenseId(JSON.parse(JSON.stringify(v)));
              rows.push(copy);
              inserted.push(copy);
            }
          });
          if (window.__e2ePersistCloud) window.__e2ePersistCloud();
          return finish(resolve, { data: selectRows(inserted), error: null }, delay);
        }
        if (operation === "upsert") {
          const values = Array.isArray(payload) ? payload : [payload];
          const ack = [];
          const ignoreDuplicates = !!upsertOpts?.ignoreDuplicates;
          const indice = tabla === "expenses" ? loteTernas(rows) : null;
          values.forEach((fila) => {
            if (tabla === "expenses") {
              const stored = storeExpenseRow(rows, fila, { ignoreDuplicates, indice });
              if (stored) ack.push(stored);
            } else {
              const copy = ensureExpenseId(JSON.parse(JSON.stringify(fila)));
              rows.push(copy);
              ack.push(copy);
            }
          });
          if (window.__e2ePersistCloud) window.__e2ePersistCloud();
          return finish(resolve, { data: selectRows(ack) ?? ack.map((r) => ({ id: r.id })), error: null }, delay);
        }
        if (operation === "delete") {
          const removed = rows.filter(rowMatches);
          cloudRows[tabla] = rows.filter((r) => !rowMatches(r));
          if (window.__e2ePersistCloud) window.__e2ePersistCloud();
          return finish(resolve, { data: selectRows(removed), error: null }, delay);
        }
        if (operation === "update") {
          const patch = JSON.parse(JSON.stringify(payload));
          (window.__e2eUpdates || (window.__e2eUpdates = [])).push({ tabla, value: patch, filters: filters.slice() });
          if (tabla === "expenses") {
            (window.__monthlyUpdates || (window.__monthlyUpdates = [])).push({ patch, filters: filters.slice() });
          }
          const reject = window.__e2eExpenseRejectUpdate || window.__monthlyReject;
          let matched = reject ? [] : rows.filter(rowMatches);
          const apply = () => {
            matched.forEach((r) => Object.assign(r, patch));
            if (window.__e2ePersistCloud) window.__e2ePersistCloud();
            finish(resolve, { data: selectRows(matched), error: null }, delay);
          };
          const defer = tabla === "expenses" && (window.__e2eExpenseDeferUpdate || window.__monthlyDefer);
          if (defer) {
            const complete = () => apply();
            window.__e2eCompleteExpenseUpdate = complete;
            window.__monthlyCompleteUpdate = complete;
            return;
          }
          return apply();
        }
        return finish(resolve, { data: null, error: null }, delay);
      };
      const chain = {
        select: (value='*') => { columns=value; return chain; },
        order: (key,opts) => { rowOrders.push([key,opts]); return chain; },
        limit: (n) => { rowLimit=n; return chain; },
        eq: (key,value) => { filters.push([key,value]); return chain; },
        is: (key,value) => { filters.push([key,value,"is"]); return chain; },
        in: (key,values) => { filters.push([key,values,"in"]); return chain; },
        lt: (key,value) => { filters.push([key,value,"lt"]); if(key==="id") beforeId=value; return chain; },
        insert: (value) => { read=false; operation='insert'; payload=value; return chain; },
        update: (value) => { read=false; operation='update'; payload=value; return chain; },
        upsert: (value, opts) => { read=false; operation='upsert'; payload=value; upsertOpts=opts||null; return chain; },
        delete: () => { read=false; operation='delete'; return chain; },
        maybeSingle: async () => {
          if (cloudDelays[tabla]) await new Promise((r) => setTimeout(r, cloudDelays[tabla]));
          if (cloudErrors[tabla]) return { data: null, error: { message: cloudErrors[tabla] } };
          if (tabla === "app_state") {
            const result = stateResult();
            return { ...result, data: result.data?.[0] || null };
          }
          const rows = tabla === "expenses" ? expensesRead(tableRows()) : tableRows().filter(rowMatches);
          return { data: rows.length === 1 ? (selectRows([rows[0]])?.[0] ?? rows[0]) : null, error: null };
        },
        single: async () => ({ data: null, error: null }),
      };
      chain.then = (resolve) => {
        const delay = Array.isArray(cloudDelays[tabla]) ? cloudDelays[tabla].shift() : cloudDelays[tabla];
        if (tabla === "app_state" && !read) {
          const out = stateResult();
          return finish(resolve, out, delay);
        }
        if (tabla === "expenses" || operation === "insert" || operation === "update" || operation === "delete" || operation === "upsert") {
          return tableResult(resolve, delay);
        }
        let data = Array.isArray(cloudRows[tabla]) ? cloudRows[tabla].slice() : [];
        // Un banco sembrado con dueño solo sale si se pide ese dueño: sin esto, el de la otra cartera se colaba en la propia.
        if (tabla === "bank_links") data = data.filter((r) => r.user_id == null || rowMatches(r));
        const out = cloudErrors[tabla] ? { data: null, error: { message: cloudErrors[tabla] } } : { data, error: null };
        finish(resolve, out, delay);
      };
      return chain;
      };
      return {
        auth: {
          getSession: async () => {
            /* Como supabase-js: lo lento es arrancar (leer y renovar la sesión), una vez; las llamadas de
               después la tienen ya. Con la espera en CADA llamada, cualquier `session()` de más en un
               camino (la pregunta del dueño de los datos, 286) sumaba otros 6 s que en un móvil no existen. */
            if(sessionDelay){ sessionReady = sessionReady || new Promise((r) => setTimeout(r,sessionDelay)); await sessionReady; }
            return { data: { session: otherSession || session } };
          },
          onAuthStateChange: (cb) => {
            /* Con `__authEventUserId` la sesión nueva es la que devuelve también `getSession`, como en
               supabase-js: la app pregunta de quién son los datos con la sesión (dos correos, 286) y
               una identidad distinta en el evento y en la sesión dejaba la cartera sin bajar. */
            espera("auth", authEventDelay).then(() => { if(authEventUserId && authEvent!=="SIGNED_OUT") otherSession={user:{id:authEventUserId,email:"other@test.local"}};
              cb(authEvent,authEvent==="SIGNED_OUT"?null:otherSession||session); });
            return { data: { subscription: { unsubscribe: () => {} } } };
          },
          signOut: async () => {},
        },
        from: (t) => makeChain(t),
        rpc: async (nombre, args) => {
          (window.__e2eRpcCalls || (window.__e2eRpcCalls = [])).push({ name: nombre, args: args || null });
          // `delayMs`: una RPC lenta deja ver qué hace la app MIENTRAS espera la respuesta (p2d).
          if (cloudRpc[nombre] && cloudRpc[nombre].delayMs) await espera(nombre, cloudRpc[nombre].delayMs);
          return cloudRpc[nombre] || { data: null, error: { code: "PGRST202", message: "Could not find the function public." + nombre } };
        },
        functions: { invoke: async (nombre, opts) => {
          const rec = window.__e2eInvokes || (window.__e2eInvokes = []);
          rec.push({ name: nombre, body: (opts && opts.body) || null });
          // `__cloudDelays["fn:<nombre>"]`: la función Edge contesta tarde, como el banco de verdad.
          // Al instante, React junta en un solo pintado el aviso de antes y el resultado de después.
          if (cloudDelays["fn:" + nombre]) await espera("fn:" + nombre, cloudDelays["fn:" + nombre]);
          if (window.__monthlyFeed && nombre === "bank-sync") return window.__monthlyFeed;
          return cloudFns[nombre] || { data: {}, error: null };
        } },
      };
    };

    // Intercepta la asignación de supabase.min.js para devolver cliente mock.
    let _sb = null;
    Object.defineProperty(window, "supabase", {
      configurable: true,
      enumerable: true,
      get() {
        return _sb;
      },
      set(lib) {
        if (lib && typeof lib.createClient === "function") {
          _sb = { createClient: () => mockClient() };
        } else {
          _sb = lib;
        }
      },
    });

    const base = {
      fx: 0.92,
      budget: 500,
      monthStartNet: 1000,
      history: [],
      accounts: [{ id: "e2e", ent: "sabadell", name: "Cuenta", value: 1000 }],
      investments: [],
      assets: [],
      debts: [],
      fixed: [],
      flows: [],
      oneoffs: [],
      aportaciones: [],
      expenses: [],
      goals: [],
      shared: [],
      catOverrides: {},
      obAccounts: [],
      obLabels: {},
      verNotes: [],
      streak: 0,
      tourSeen: true,
      setupHint: false,
      settings: { autoPrices: false, theme: "green" },
      lastSync: null,
      lastPriceSync: null,
      onboarded: true,
      _dataVer: 6,
      trAnchor: new Date().toISOString().slice(0, 7),
    };
    if (!seedOnce || !sessionStorage.getItem("_e2eSeeded")) {
      const estado = Object.assign(base, overrides);
      // El globito de la ardilla sale la primera vez que se ve Inicio: quien no lo prueba lo trae ya
      // visto, también si siembra sus propios ajustes. Para verlo: `settings: { globito: false }`.
      estado.settings = Object.assign({ globito: true }, estado.settings);
      localStorage.setItem("micartera_v3", JSON.stringify(estado));
      if (seedOnce) sessionStorage.setItem("_e2eSeeded", "1");
    }
    localStorage.setItem("_seenVersion", seenVersion);
    // Guardamos lo sembrado, no lo que lea el helper después: al abrir el popup la app ya
    // sella _seenVersion, y confundir ese sello tardío con el inicial escondería la carrera.
    window.__e2eNewsSeenVersion = seenVersion;
    try {
      ["dash", "metas", "gastos", "fijos", "inv"].forEach((id) =>
        localStorage.setItem("_coach_" + id, "1")
      );
    } catch (e) {}
    // Informe mensual automático (11-app-main.js): sale solo a los 3s si el DÍA REAL es 1, y sin
    // esto se cuela por encima de cualquier test que tarde >=3s en interactuar — exactamente el
    // día 1 de cada mes, que es cuando nadie lo está mirando hasta que CI lo pilla (2026-08-01:
    // rendimiento-tabs, swipe-pestanas y la búsqueda de Gastos fallaron los tres a la vez, todos
    // con el mismo "tabsheet-back"/"Ahora no" tapando la pantalla — no es un bug del código, es
    // que ningún fixture lo silenciaba). Se marca como "ya visto este mes" con la MISMA clave que
    // usa la app (`_mr<año>-<mes>`), así el popup no vuelve a colarse en ningún test futuro.
    try {
      const d = new Date();
      localStorage.setItem(
        "_mr" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"),
        "1"
      );
    } catch (e) {}
  }, overrides);
}

/** Copia los gastos locales a `__e2eCloudRows.expenses` con la forma de la tabla. El sync de
 *  banco crea filas en el móvil antes de que `addExpense` las suba (y `obConfirmed` puede
 *  bloquear la subida en e2e); `setExpenseRecibo` lee la tabla antes del ACK, así que sin este
 *  espejo el doble devuelve cero filas aunque el mock ya haga CAS. */
export async function mirrorExpensesToCloud(page, owner = "e2e-user") {
  await page.evaluate((owner) => {
    const list = mcLoadRaw(mcStateKey()).expenses || [];
    window.__e2eCloudRows.expenses = list.map((e, i) => {
      const id = isExpenseUuid(e.id) ? e.id : `550e8400-e29b-41d4-a716-44665544${String(i + 1).padStart(4, "0")}`;
      return {
        id, user_id: owner, fecha: e.date, comercio: e.merchant, importe: e.amount,
        cat: e.category || "otros", source: expenseSourceForCloud(e), _e2ePullVisible: true,
      };
    });
    if (window.__e2ePersistCloud) window.__e2ePersistCloud();
  }, owner);
}

/** Espera a que el arranque deje de subir `app_state` y su ACK esté guardado en local.
 *  Desde la 4.26.170 el doble devuelve filas al UPDATE CAS, así que el envío con debounce que
 *  sigue al primer pull recibe acuse y reescribe `_goalSync.revision` ~1,5 s después. Una foto
 *  «estable» tomada antes compara contra un estado a medio asentar (beta 170: ~50 e2e en rojo
 *  sin ningún cambio de datos). Quieto = sin escrituras nuevas durante `quiet` ms reales y con
 *  la revisión local igual a la de la fila de la nube. */
export async function esperaNubeQuieta(page, { quiet = 2500, timeout = 20000 } = {}) {
  const probe = () => page.evaluate(() => {
    const row = (window.__e2eCloudRows?.app_state || [])[0];
    let rev = null;
    try { rev = JSON.parse(localStorage.getItem(mcStateKey()) || "{}")._goalSync?.revision ?? null; } catch (e) {}
    return { n: window.__e2eStateWrites || 0, ok: !row || rev === row.updated_at };
  });
  const end = Date.now() + timeout;
  let last = null, since = Date.now();
  for (;;) {
    const p = await probe();
    if (!last || last.n !== p.n || !p.ok) since = Date.now();
    else if (Date.now() - since >= quiet) return;
    last = p;
    if (Date.now() > end) throw new Error("la nube del arranque no se asentó: " + JSON.stringify(p));
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** Cierra el popup de Novedades si sale (cambia de versión en cada release). Llamar tras el
 *  primer goto("/") en cualquier test que necesite interactuar con la pantalla.
 *  ⚠ Esperar de verdad: con varias betas el mismo día el popup a veces monta DESPUÉS del
 *  primer tick y un `count()` a pelo lo dejaba abierto — luego interceptaba los clics del
 *  panel de revisión (CI 4.19.89). */
export async function dismissNews(page) {
  // La mayoría de pruebas siembran esta versión como vista. Esperar cuatro segundos por
  // un popup que la app no debe abrir añadía minutos a cada pasada (feedback 15/9).
  // Se consulta la versión DEL NAVEGADOR con la regla real, también para sufijos de beta.
  // Una versión vieja, un panel ya montado o cualquier duda conservan la espera de siempre.
  const alreadySeen = await page.evaluate(() => {
    if (typeof CONFIG === "undefined" || typeof mcVerBase !== "function") return false;
    const version = mcVerBase(CONFIG.APP_VERSION);
    return window.__e2eNewsSeenVersion === version &&
      localStorage.getItem("_seenVersion") === version && !document.querySelector(".wn-panel");
  }).catch(() => false);
  if (alreadySeen) return;
  // La etiqueta sale de la clave real (`wn_close`): un literal por idioma se quedó corto en
  // catalán, donde el botón siempre dijo «Entesos!» y el regex buscaba «D'acord» (i310b, 21/12).
  const label = await page.evaluate(() => (typeof t === "function" ? t("wn_close") : "")).catch(() => "");
  const btn = label
    ? page.locator(".wn-panel").getByRole("button", { name: label, exact: true })
    : page.getByRole("button", { name: /Entendido|Got it|Entesos/i });
  try {
    await btn.first().waitFor({ state: "visible", timeout: 4_000 });
  } catch (_) {
    return;
  }
  await btn.first().click();
  await page.locator(".wn-panel").waitFor({ state: "detached", timeout: 5_000 }).catch(() => {});
}

/* ===== Gastos v5 (20/10/2026) =====
   La tarjeta resumen y los botones de periodo se fueron: la cifra viva vive en la cabecera fija
   (`gastos-cifra`, texto entero en un nodo oculto a la vista) con su línea (`gastos-estado`), y el
   periodo (Meses · Mi ciclo · Rango · Todo) se elige en Filtros. Estas ayudas existen para que
   cada spec no reinvente el camino. */
/** La pantalla de Gastos ACTIVA (Gastos se premonta escondida; acotar evita leer la copia). */
/* Teclea en el teclado propio de una hoja (`.v4-keys`). El separador decimal, «.» o «,», es la tecla 10 en cualquier idioma. */
export async function padTeclea(zona, texto) {
  for (const c of String(texto)) {
    const k = /[.,]/.test(c) ? zona.locator(".v4-keys button").nth(9) : zona.locator('.v4-keys button[aria-label="' + c + '"]');
    await k.click();
  }
}
// Pone el valor de un bien en la hoja de Añadir/Editar bien: elige la cifra y la teclea (la primera tecla sustituye la que había).
export async function ponValorBien(hoja, texto) {
  await hoja.locator('[data-asset-field="value"]').click();
  await padTeclea(hoja, texto);
}
// Pone el valor de una celda de una hoja de AddHoja (editar deuda…): abre «Más datos» si la celda vive ahí y está plegado,
// la elige y la teclea con el teclado propio (la primera tecla sustituye lo que había; texto "" la deja vacía borrando con ⌫).
// `attr` es el data-* de los campos de la hoja (p. ej. "data-debt-field"); `clave`, el campo.
export async function ponCelda(hoja, attr, clave, texto) {
  const celda = hoja.locator("[" + attr + '="' + clave + '"]');
  const mas = hoja.locator('[data-act="mas-datos"]');
  const enMas = await celda.evaluate((el) => !!el.closest(".rpa-more"));
  if (enMas && (await mas.getAttribute("aria-expanded")) !== "true") await mas.click();
  await celda.click();
  if (texto !== "") { await padTeclea(hoja, texto); return; }
  const n = ((await celda.innerText()).match(/[0-9.,]/g) || []).length;
  for (let i = 0; i < n; i++) await hoja.locator(".v4-keys button").nth(11).click();
}
// Da de alta una deuda por la hoja de «Añadir deuda» (abierta): nombre y las cifras con el teclado propio, y guarda.
export async function rellenaDeuda(page, d) {
  const h = page.getByTestId("debt-add-form");
  if (d.name != null) await h.locator('[data-debt-add="name"]').fill(d.name);
  for (const k of ["value", "monthly", "months", "day"]) {
    if (d[k] == null) continue;
    const celda = h.locator('[data-debt-add="' + k + '"]');
    // Rellenar el nombre pliega el teclado y elegir la cifra lo despliega en 0,35 s, y mientras crece
    // `.rp4-body` se desplaza solo: la celda de la cuota queda bajo el borde, pegada a la cifra de
    // arriba, y con el runner cargado un toque cayó en la cifra (rojo beta 50506899686: «100» de la
    // cuota sustituyó a los 1.000 y el saldo salió 100,00 €). Se teclea con la hoja ya quieta.
    await expect.poll(() => h.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await celda.click();
    await expect.poll(() => h.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await padTeclea(h, String(d[k]));
    // Lo tecleado tiene que estar en SU celda: si un toque se va a otra, falla aquí y no en el saldo.
    await expect(celda).toHaveText(new RegExp("^\\D*" + String(d[k]).replace(/\B(?=(\d{3})+(?!\d))/g, "\\.") + "\\D*$"));
  }
  await h.locator('[data-act="hoja-guardar"]').click();
}
export const gastosRoot = (page) => page.locator(".page-scroll-host .gx-root");
export const gastosCifra = (page) => gastosRoot(page).getByTestId("gastos-cifra");
export const gastosEstado = (page) => gastosRoot(page).getByTestId("gastos-estado");
/** Cambia de sección de Gastos v5 tocando su icono: "movs" | "cats" | "subs". */
export async function gastosSeccion(page, id) {
  await gastosRoot(page).locator(`[role="tab"][data-gx-tab="${id}"]`).click();
  await expect(gastosRoot(page)).toHaveAttribute("data-secc", id);
}
/** Abre y cierra la hoja de Filtros de Gastos (ahí viven el periodo, la ayuda de Mi ciclo y el Rango). */
export async function gastosAbreFiltros(page) {
  await gastosRoot(page).getByTestId("gastos-filtros").click();
  await expect(page.locator(".v4-gastos-filter-sheet")).toBeVisible();
}
export async function gastosCierraFiltros(page) {
  await page.locator(".v4-sheet-back").click({ position: { x: 5, y: 5 } });
  await page.locator(".v4-sheet-back").waitFor({ state: "detached" });
}
/** Elige periodo en la hoja de Filtros: "months" | "cycle" | "custom" | "all". */
export async function gastosPeriodo(page, id) {
  await gastosAbreFiltros(page);
  await page.locator(`.v4-gastos-filter-sheet [data-periodo="${id}"]`).click();
  await gastosCierraFiltros(page);
  await expect(gastosRoot(page)).toHaveAttribute("data-periodo", id);
}
/** Baja la lista hasta dejar el día `ymd` (aaaa-mm-dd) justo bajo la cabecera ya encogida.
 *  `ym` (mes de Madrid) distingue las dos mitades de un día local que cae en dos meses (fuera de España). */
export async function gastosBajaAlDia(page, ymd, ym) {
  const k = ymd.replaceAll("-", "");
  await page.evaluate(async ([k, ym]) => {
    const host = document.querySelector(".page-scroll-host"), el = host.querySelector(`[data-gx-day="${k}"]` + (ym ? `[data-gx-ym="${ym}"]` : ""));
    const head = host.querySelector(".gx-head"), pad = parseFloat(getComputedStyle(host).paddingTop) || 0;
    // Con la letra «Normal» (zoom 0,92 en el body) los rect vienen en px de pantalla y scrollTop no.
    const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
    const top = host.scrollTop + (el.getBoundingClientRect().top - host.getBoundingClientRect().top) / z - (pad + head.offsetHeight + (head.classList.contains("meses-fijos") ? 0 : head.querySelector(".gx-meses") ? 36 : -16)) + 2;
    const max = host.scrollHeight - host.clientHeight;
    if (top <= max - host.clientHeight) { host.scrollTo(0, top); return; }
    /* Cerca del final de la lista (tanda 6, sin pie) la raya de la cabecera BAJA en el último
       tramo del scroll (lo que mida el final de la lista, como mucho una pantalla), así que poner
       el día justo bajo la cabecera ya no basta: se busca el scroll por bisección mirando qué día
       manda (`data-gx-vista`). La lista va de más nuevo a más viejo, así que bajar más solo puede
       dar días más viejos. */
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    // El día que manda se lee cuando el scroll ha llegado y la cabecera lleva dos frames sin cambiar
    // (la cabecera calcula en un rAF y React pinta después: un solo frame a veces leía el anterior).
    const lee = async (st) => {
      let prev = null, quietos = 0;
      for (let i = 0; i < 30 && quietos < 2; i++) {
        await frame();
        const v = head.getAttribute("data-gx-vista");
        quietos = Math.abs(host.scrollTop - st) <= 1 && v === prev ? quietos + 1 : 0;
        prev = v;
      }
      return prev;
    };
    const want = k + "|" + (ym || el.getAttribute("data-gx-ym"));
    const orden = (v) => { const [dk, dym] = v.split("|"); return +dk * 100 + (+dym.slice(5, 7)); };
    let lo = 0, hi = max;
    for (let i = 0; i < 30 && lo <= hi; i++) {
      const mid = Math.floor((lo + hi) / 2);
      host.scrollTo(0, mid);
      const v = await lee(mid);
      if (v === want) return;
      if (!v || orden(v) > orden(want)) lo = mid + 1; else hi = mid - 1;
    }
  }, [k, ym]);
}
/** Mantiene pulsado un elemento (pulsación larga de Gastos v5: el límite de una categoría). Con
 *  punteros, como la app: el ratón de Playwright los genera igual que un dedo. */
export async function gastosPulsaLarga(page, loc, ms = 700) {
  const box = await loc.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
/** Un cargo de una fila gris (recibos/cuotas agrupados por día, SPEC §4.4): abre su fila si está
 *  plegada y devuelve el cargo. Antes eran tarjetas sueltas (`button.v4-mov`). */
export async function gastosGrisFila(page, nombre) {
  // `has` va relativo a la fila gris: un localizador que empieza en la raíz no casaría nunca.
  const grupo = gastosRoot(page).locator(".gx-gris").filter({ has: page.locator(".gx-gris-it", { hasText: nombre }) }).first();
  const item = grupo.locator(".gx-gris-it").filter({ hasText: nombre }).first();
  const cab = grupo.locator(".gx-gris-h");
  if ((await cab.getAttribute("aria-expanded")) !== "true") await cab.click();
  await expect(item).toBeVisible();
  return item;
}
/** Abre la ficha de un gasto de la lista esté donde esté: tarjeta suelta o cargo de una fila gris.
 *  Los cargos vinculados a un recibo o a una deuda viven en su fila gris desde Gastos v5; un spec que
 *  no trata de la agrupación solo quiere la ficha, y así no depende de en qué cajón cae el cargo. */
export async function gastosAbreGasto(page, nombre) {
  const sitio = gastosRoot(page).locator(".v4-gastos-list-body button.v4-mov, .gx-gris-it").filter({ hasText: nombre }).first();
  await expect(sitio).toBeAttached();
  if (await sitio.evaluate((el) => el.classList.contains("gx-gris-it"))) await (await gastosGrisFila(page, nombre)).click();
  else await sitio.click();
}
/** Toca un mes (o ciclo) de la fila que sale al bajar, con la fila ya PARADA.
 *  Si el botón aún se mueve, `click()` reintenta con `scrollIntoView({block:"end"})`, y dentro de una
 *  cabecera `sticky` eso sube la página a 0: la fila se esconde y ya no vuelve (60 s «not visible»,
 *  run 49032829834). Un dedo no desplaza nada: en la app el toque entra aunque la fila se mueva. */
export async function gastosTocaMes(mes) {
  await expect(mes).toBeVisible();
  await mes.evaluate((el) => new Promise((ok) => {
    const host = el.closest(".page-scroll-host"), cab = el.closest(".gx-head");
    let antes = "", quietos = 0;
    const paso = () => {
      const r = el.getBoundingClientRect(), ahora = [r.left, r.top, r.width, host.scrollTop].join();
      quietos = ahora === antes && !cab.getAnimations({ subtree: true }).length ? quietos + 1 : 0;
      antes = ahora;
      if (quietos >= 8) ok(); else requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }));
  await mes.click();
}
/** Baja hasta el primer día pintado del mes `ym` (aaaa-mm, mes de Madrid) en la lista. */
export async function gastosBajaAlMes(page, ym) {
  const k = await gastosRoot(page).locator(`.gx-dia[data-gx-ym="${ym}"]`).first().getAttribute("data-gx-day");
  const ymd = k.slice(0, 4) + "-" + k.slice(4, 6) + "-" + k.slice(6, 8);
  await gastosBajaAlDia(page, ymd, ym);
}
