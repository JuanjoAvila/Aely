/**
 * EL PRESUPUESTO DEL MES, TAL Y COMO LO CUENTA LA APP — espejo servidor de `monthBudgetStats()`
 * (`src/modules/08-motor-bank.js`).
 *
 * Bug real 2026-08-06: le saltó «¡95% del presupuesto! 965 € de 1.000 €» en la noti y en el widget,
 * y al abrir la app no llegaba al 30%. Las dos cifras salían de la MISMA nube, pero de dos cuentas
 * distintas: `ingest` sumaba **todas** las filas del mes sin filtrar nada, mientras que la app
 * descarta tres cosas. Con sus datos reales de agosto: servidor 964,58 € contra app 234,30 €.
 *
 * Lo que se colaba, medido:
 *   · Sabadell, 448,39 € — es su banco de recibos, no de gasto diario. La app enseña sus
 *     movimientos en la lista, pero NO los cuenta contra el presupuesto («que entre todo, pero que
 *     solo reste el de gasto diario», 2026-08-05).
 *   · Categoría Inversión, 281,89 € — las neutras (inversión/traspaso) son dinero suyo que cambia
 *     de sitio, no dinero gastado.
 *   · Y el presupuesto de referencia iba en bruto, sin restarle lo que él ya haya RESERVADO para
 *     sus metas ese mes.
 *
 * Un aviso que miente es peor que no avisar: enseña a ignorar los avisos. Por eso esto vive en un
 * módulo propio y con tests, y no suelto dentro del handler.
 *
 * ⚠ SI CAMBIA `monthBudgetStats()` EN EL CLIENTE, HAY QUE CAMBIAR ESTO. Son la misma regla escrita
 * dos veces porque corren en dos sitios (el widget se pinta con la app cerrada, sin JS del bundle).
 */

/** Zona de la casa. Cliente e ingest deben usar LA MISMA (B09-B, 2026-09-07). */
export const MC_TZ = "Europe/Madrid";

/* «2026-12-13» (o «2026-12» si el formatter no lleva día). Espejo de `mcIsoDe` (01-i18n.js): el TEXTO
   de Intl cambia con la versión (con ICU 72 «en-CA» sale «12/13/2026» y partirlo por «-» da NaN); sus
   piezas, no. */
export function isoDe(fmt: Intl.DateTimeFormat, when: number): string {
  let y = "", m = "", d = "";
  for (const p of fmt.formatToParts(new Date(when))) {
    if (p.type === "year") y = p.value;
    else if (p.type === "month") m = p.value;
    else if (p.type === "day") d = p.value;
  }
  return y + "-" + m.padStart(2, "0") + (d ? "-" + d.padStart(2, "0") : "");
}

/**
 * Epoch ms del día 1 del mes calendario que contiene `when`, a las 00:00:00 en `timeZone`.
 * B09-B: ingest usaba `Date.UTC(y,m,1)` y el cliente `new Date(y,m,1)` local; una compra el
 * día 1 a las 00:30 en España caía en meses distintos → widget ≠ app.
 */
/* Formatters + ym→ms cacheados (espejo cliente 01-i18n.js). Misma semántica; evita
   recrear Intl en cada llamada cuando ingest/widget reevalúan el mes. */
let _inicioMesYmFmt: Intl.DateTimeFormat | null = null;
let _inicioMesDiaFmt: Intl.DateTimeFormat | null = null;
let _inicioMesTz: string | null = null;
let _inicioMesByYm: Record<string, number> = {};

export function inicioDeMesMs(when: number | Date = Date.now(), timeZone: string = MC_TZ): number {
  const t0 = when instanceof Date ? when.getTime() : Number(when);
  if (_inicioMesTz !== timeZone || !_inicioMesYmFmt) {
    _inicioMesTz = timeZone;
    _inicioMesYmFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit",
    });
    _inicioMesDiaFmt = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    });
    _inicioMesByYm = {};
  }
  const ym = isoDe(_inicioMesYmFmt, t0); // "2026-09"
  if (_inicioMesByYm[ym] != null) return _inicioMesByYm[ym];
  const [y, m] = ym.split("-").map(Number);
  const target = y + "-" + String(m).padStart(2, "0") + "-01";
  const localYmd = (ms: number) => isoDe(_inicioMesDiaFmt!, ms);
  // Primer ms UTC cuya fecha local en la zona es el día 1 (DST-safe).
  let lo = Date.UTC(y, m - 1, 1) - 14 * 3600_000;
  let hi = Date.UTC(y, m - 1, 1) + 14 * 3600_000;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (localYmd(mid) < target) lo = mid + 1;
    else hi = mid;
  }
  _inicioMesByYm[ym] = lo;
  return lo;
}

/** Igual que `CAT_NEUTRAS` en el cliente: ni suman gasto ni suman ingreso. */
const CAT_NEUTRAS: Record<string, number> = { inversion: 1, traspaso: 1, deudas: 1 };

export type FilaGasto = {
  ingest_event_id?: string | null;
  id?: string | null;
  importe: number | string;
  cat?: string | null;
  source?: string | null;
  fecha?: string | null;
  comercio?: string | null;
  ob_name?: string | null;
};

/**
 * La misma clave que usa la app al bajar gastos (`keyOfExpense` / `mergeExpenses`).
 * SIN la hora, a propósito (APOLLON Wallet+TR a 97 min = un solo cargo).
 *
 * 2026-09-11 Paso 0: si es MANUAL, la clave lleva el `id`. Él apuntó Bizums de 14,90 € a mano
 * tras perderlos en OB y la fusión se los comía otra vez. Comercio específico sigue sin id.
 */
export function esSourceManual(source?: string | null): boolean {
  const s = String(source || "");
  return !s || s === "manual" || s.indexOf("manual:") === 0 || s === "supabase";
}

/** La escritura cloud puede conservar solo source: no depender de una columna opcional. */
export function huellaNativaSource(source?: string | null): string {
  const raw=String(source || "");
  if (!raw.startsWith("native:trade_republic#")) return "";
  const match=/#e([^#]+)(?:#|$)/.exec(raw);
  try { return match ? decodeURIComponent(match[1]) : ""; } catch (_) { return ""; }
}

export function claveComoLaApp(f: {
  ingest_event_id?: string | null;
  fecha?: string | null;
  importe?: number | string;
  comercio?: string | null;
  source?: string | null;
  id?: string | null;
}): string {
  const base = String(f.fecha || "").slice(0, 10) + "|" + (Number(f.importe) || 0) + "|" + (f.comercio || "");
  if (esSourceManual(f.source)) return base + "|" + String(f.id || "");
  const ord = ordinalDeSource(f.source);
  const key = ord > 1 ? base + "|#" + ord : base;
  const native = String(f.source || "").indexOf("native:trade_republic#") === 0;
  const identity = native && (f.ingest_event_id || huellaNativaSource(f.source));
  return identity ? key + "|evt:" + encodeURIComponent(identity) : key;
}

/**
 * El SEGUNDO apunte igual del mismo día es otro apunte (12/10/2026: «5 bizums iguales se apuntaban
 * como uno»). El cliente lo marca con `obOrd` y viaja como último tramo del `source`: «ob:tr#n2».
 * Sin esto, `filasComoLaApp` fundía las k filas iguales en una y el widget restaba de menos.
 * Espejo de `obOrdinalOf()` + `ordinalDeTramos()` del cliente. Un servidor sin esta función lee el
 * banco igual (`split("#")[0]`) y solo pierde la separación: degrada a lo de siempre, no inventa.
 */
export function ordinalDeSource(source?: string | null): number {
  const s = String(source || "");
  if (s.indexOf("ob:") !== 0 && s.indexOf("ob-hist:") !== 0 && s.indexOf("native:trade_republic#") !== 0) return 1;
  const tramos = s.split("#").slice(1);
  for (const t of tramos) {
    const m = /^n(\d{1,6})$/.exec(t);
    if (m) { const n = parseInt(m[1], 10); if (n > 1) return n; }
  }
  return 1;
}

// Espejo de expenseRenameKey: el alias solo retira el nombre anterior de esa fila.
function claveRenombre(f: FilaGasto): string {
  const source = String(f.source || "");
  if (!source.startsWith("ob:") && !source.startsWith("ob-hist:")) return "";
  // expenseFromRow reclasifica estas notificaciones como macrodroid: un alias OB previo no las borra.
  if (source.startsWith("ob:") && f.ingest_event_id && (source.slice(3).split("#")[1] === "dup" || ordinalDeSource(source) > 1)) return "";
  const bank = bancoDeSource(source) || "", account = cuentaDeSource(source), match = /#ref([^#]*)/.exec(source);
  let ref = ""; try { ref = match ? decodeURIComponent(match[1]) : ""; } catch (_) { /* Sin referencia válida no se amplía el alias. */ }
  const known = bank && account;
  if (!known && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(f.id || "")) return "";
  // expenseFromRow muestra Gasto cuando comercio falta; solo el alias nuevo replica ese lector.
  return "expense-rename|" + encodeURIComponent(JSON.stringify([bank, account, ref, known ? "" : f.id])) + "|" + claveComoLaApp({ ...f, comercio: f.comercio || "Gasto" });
}
function claveLegacySinId(f: { fecha?: string | null; importe?: number | string; comercio?: string | null }): string {
  return String(f.fecha || "").slice(0, 10) + "|" + (Number(f.importe) || 0) + "|" + (f.comercio || "");
}

// Espejo de obBookedPreferenceKey: decidir BOOK no amplía la identidad ni los borrados.
function clavePreferenciaBook(f: FilaGasto): string {
  const ref = referenciaOb(f), day = String(f.fecha || "").slice(0, 10), cents = Math.round(Number(f.importe) * 100);
  if (!ref || !JSON.parse(ref)[1].trim() || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isSafeInteger(cents) || !f.comercio) return "";
  const marks = String(f.source || "").split("#").filter(t => !/^(?:pdng|n\d{1,6})$/.test(t) && !/^ref|^acc/.test(t)).join("#");
  return JSON.stringify([...JSON.parse(ref), day, ordinalDeSource(f.source), cuentaDeSource(f.source), cents, f.comercio, f.cat || "", marks]);
}

/**
 * Lo que la app ve de la tabla: sin lápidas y una fila por identidad bancaria o clave legacy.
 * `ingest` tiene que pasar ESTO a `statsDelMes`, no el volcado crudo: si no, el widget suma
 * gastos que él ya borró y notis gemelas que la lista ya fusionó.
 * Lápidas viejas (sin id) siguen ocultando manuales borrados antes del Paso 0.
 */
type ConfirmacionOb = { owner?: string; id?: string; key?: string; keepKey?: string; keepId?: string; ackAt?: unknown };
/** El hash agrupa colisiones; solo el testigo completo puede excluir un movimiento. */
export function confirmadasOb(value: unknown, owner?: string | null): ConfirmacionOb[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const p = value as { v?: number; o?: string; d?: unknown[]; r?: Record<string, unknown> };
  if (p.v !== 1 || p.o !== owner || !Array.isArray(p.d) || !p.d.every(s => typeof s === "string") || !p.r || typeof p.r !== "object" || Array.isArray(p.r)) return [];
  const out: ConfirmacionOb[] = [], d = p.d as string[];
  for (const bucket of Object.values(p.r)) {
    if (!Array.isArray(bucket)) return [];
    for (const row of bucket) {
      if (!Array.isArray(row) || row.length !== 5 || !row.slice(0,4).every(n => Number.isInteger(n) && n >= 0 && n < d.length)) return [];
      out.push({owner:owner!,id:d[row[0]],key:d[row[1]],keepId:d[row[2]],keepKey:d[row[3]],ackAt:row[4]});
    }
  }
  return out;
}
export function filasComoLaApp<T extends FilaGasto>(filas: T[] | null | undefined, deleted: string[] | null | undefined,
  pending?: { owner?: string; key?: string }[] | null, owner?: string | null,
  confirmed?: unknown): T[] {
  const lap = new Set(deleted || []);
  // v2 (sin signo) sigue valiendo para las colas que guardó una versión anterior; v3 lleva el signo.
  const validKey = (k?: string) => /^ob-absorbed(?:2\|[^|]+\|[^|]+\|[1-9]\d{0,5}\|[^|]*\|\d{4}-\d{2}-\d{2}|3\|[^|]+\|[^|]+\|[1-9]\d{0,5}\|[^|]*\|\d{4}-\d{2}-\d{2}\|(?:-1|0|1))$/.test(k || "");
  const uuid = (id?: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || "");
  const own = confirmadasOb(confirmed,owner).filter(p => owner && p?.owner === owner && uuid(p.id) && uuid(p.keepId) && p.id !== p.keepId && validKey(p.key) && validKey(p.keepKey) && Object.prototype.hasOwnProperty.call(p,"ackAt"));
  const gone = new Set(own.map(p => p.key!)), kept = new Set(own.map(p => p.keepKey!)), keepIds = new Set(own.map(p => p.keepId));
  const index = (keys: Set<string>) => {
    const any = new Set<string>(), missing = new Set<string>();
    for (const key of keys) { const p = key.split("|"), base = p.slice(0,4).join("|") + "|" + p[5] + (p.length === 7 ? "|" + p[6] : ""); any.add(base); if (!p[4]) missing.add(base); }
    return { any, missing };
  };
  const goneIndex = index(gone), keptIndex = index(kept);
  const matches = (f: T, keys: Set<string>, ix: ReturnType<typeof index>) => {
    const key = claveAbsorcionOb(f); if (!key) return false;
    if (keys.has(key)) return true;
    // La fila siempre trae clave v3; una confirmada v2 lleva otro prefijo y sin esto no ocultaba
    // nada en el servidor (el widget contaba doble; integración 143, revisión independiente).
    const p = key.split("|"), base = p.slice(1,4).join("|");
    if (keys.has("ob-absorbed2|" + base + "|" + p[4] + "|" + p[5])) return true;
    const set = cuentaDeSource(f.source) ? ix.missing : ix.any;
    return set.has("ob-absorbed3|" + base + "|" + p[5] + "|" + p[6]) || set.has("ob-absorbed2|" + base + "|" + p[5]);
  };
  // Las no confirmadas tienen su propio tope y no caducan con las 500 lápidas normales.
  for (const p of Array.isArray(pending) ? pending : []) {
    if (owner && p?.owner === owner && validKey(p.key)) lap.add(p.key!);
  }
  // La ausencia de cuenta en cualquiera de los lados es el mismo comodín que usa
  // el escritor para proteger a la superviviente; ambos índices se calculan una vez.
  const sinCuenta = new Set<string>();
  const cuentaAusente = new Set<string>();
  const porCuenta = new Map<string, [string, string][]>();
  for (const k of lap) {
    const p = k.split("|");
    // Espejo de expenseDeletionKey: un DELETE fallido no devuelve al widget una
    // compra borrada, ni permite que su lápida oculte la de otra cuenta.
    if (p[0] === "expense-account") {
      try {
        const id = JSON.parse(decodeURIComponent(p[1]));
        if (Array.isArray(id) && id.length === 2 && id.every(x => typeof x === "string" && x)) {
          const key = p.slice(2).join("|"), list = porCuenta.get(key) || [];
          list.push(id as [string, string]); porCuenta.set(key, list);
        }
      } catch (_) { /* Una lápida corrupta no acredita ningún borrado. */ }
      continue;
    }
    if ((p.length === 6 && p[0] === "ob-absorbed2") || (p.length === 7 && p[0] === "ob-absorbed3")) {
      const base = p.slice(0, 4).join("|") + "||" + p[5] + (p.length === 7 ? "|" + p[6] : "");
      sinCuenta.add(base); if (!p[4]) cuentaAusente.add(base);
    }
  }
  const live: T[] = [], books = new Map<string, T>();
  for (const f of filas || []) {
    if (Number(f.importe) === 0) continue; // Preautorización sin importe: no reserva identidad.
    // Igual que FIN10 cliente: primero superviviente, cuenta/día/ordinal completos;
    // una fila confirmada no puede consumir la referencia antes de quedar oculta.
    if (!keepIds.has(String(f.id)) && !matches(f,kept,keptIndex) && matches(f,gone,goneIndex)) continue;
    const k = claveComoLaApp(f);
    const rename = claveRenombre(f);
    if (lap.has(k) || (rename && lap.has(rename))) continue;
    const oldNative = claveLegacySinId(f) + (ordinalDeSource(f.source) > 1 ? "|#" + ordinalDeSource(f.source) : "");
    if ((f.ingest_event_id || huellaNativaSource(f.source)) && lap.has(oldNative)) continue;
    if (porCuenta.size && !esSourceManual(f.source)) {
      // El otro móvil puede borrar antes de recibir el renombrado. Ambas claves
      // conservan el mismo ámbito; el nombre original no puede borrar otra cuenta.
      const key = k;
      const original = f.ob_name == null ? key : claveComoLaApp({ ...f, comercio: f.ob_name });
      const bank = bancoDeSource(f.source), account = cuentaDeSource(f.source);
      const matchesAccount = ([b, a]: [string, string]) => (!bank || bank === b) && (!account || account === a);
      if ((porCuenta.get(key) || []).some(matchesAccount) || (original !== key && (porCuenta.get(original) || []).some(matchesAccount))) continue;
    }
    const absorbed = claveAbsorcionOb(f);
    if (absorbed && lap.has(absorbed)) continue;
    // Reutilizar la base evita decodificar y codificar la referencia tres veces por fila.
    const p = absorbed ? absorbed.split("|") : null, base = p ? p.slice(1, 4).join("|") : "";
    const legacy = p ? "ob-absorbed|" + base : null;
    if (legacy && lap.has(legacy)) continue;
    const old = p ? "ob-absorbed2|" + base + "|" + p[4] + "|" + p[5] : null;
    if (old && lap.has(old)) continue;
    const lookup = p && p[4] ? cuentaAusente : sinCuenta;
    const omitida = p && (lookup.has("ob-absorbed3|" + base + "||" + p[5] + "|" + p[6]) || lookup.has("ob-absorbed2|" + base + "||" + p[5]));
    if (omitida) continue;
    if (esSourceManual(f.source) && lap.has(claveLegacySinId(f))) continue;
    live.push(f);
    const bookKey = clavePreferenciaBook(f);
    if (bookKey && !books.has(bookKey) && !/#pdng(?:#|$)/.test(String(f.source))) books.set(bookKey, f);
  }
  // Deshacer devuelve dos cuentas conocidas aunque su contenido sea idéntico. Las filas
  // incompletas ocupan una sola candidata, priorizando su banco como hace el cliente.
  const identidades = new Map<T, string>(), contenidos = new Map<string, string>(), bancos = new Map<string, string>();
  const ids = new Map<string, string>(), refs = new Map<string, string>();
  const unica = (map: Map<string, string>, key: string, id: string) => {
    if (!map.has(key)) map.set(key, id); else if (map.get(key) !== id) map.set(key, "");
  };
  for (const f of live) {
    const bank = bancoDeSource(f.source), account = cuentaDeSource(f.source);
    if (!bank || !account || esSourceManual(f.source)) continue;
    const id = JSON.stringify([bank, account]), key = claveComoLaApp(f), bankKey = bank + "|" + key;
    identidades.set(f, id);
    if (!contenidos.has(key) || id < contenidos.get(key)!) contenidos.set(key, id);
    if (!bancos.has(bankKey) || id < bancos.get(bankKey)!) bancos.set(bankKey, id);
    if (f.id) unica(ids, bank + "|" + f.id, id);
    const ref = referenciaOb(f); if (ref) unica(refs, ref, id);
  }
  const ambito = (f: T, key: string) => {
    if (esSourceManual(f.source)) return "";
    const bank = bancoDeSource(f.source);
    return identidades.get(f) || ids.get(bank + "|" + f.id) || refs.get(referenciaOb(f)) || bancos.get(bank + "|" + key) || contenidos.get(key) || "";
  };
  const vistas = new Map<string, Set<string>>(), referencias = new Set<string>();
  const out: T[] = [];
  for (const original of live) {
    const book = /#pdng(?:#|$)/.test(String(original.source)) && books.get(clavePreferenciaBook(original));
    const f = book || original, key = claveComoLaApp(f), scope = ambito(f, key), k = scope ? scope + "|" + key : key;
    // La fecha contable puede cambiar al pasar de PDNG a BOOK. El cliente identifica
    // banco+referencia antes de mirar el día; sin este espejo el widget suma ambos.
    // Las lápidas se aplican antes: una fila retirada no puede consumir la identidad.
    let ref = referenciaOb(f);
    if (ref && scope) {
      const parts = JSON.parse(ref);
      if (identidades.has(f) || scope.startsWith("[" + JSON.stringify(parts[0]) + ",")) ref = JSON.stringify([scope, parts[1], parts[2]]);
    }
    const anteriores = vistas.get(k);
    if (ref && referencias.has(ref)) continue;
    if (ref) referencias.add(ref);
    // Dos referencias conocidas distintas son compras distintas, incluso si todavía
    // no tienen ordinal. Las filas antiguas sin referencia conservan su dedup por clave.
    if (anteriores && (!ref || anteriores.has(""))) continue;
    if (!anteriores) vistas.set(k, new Set([ref]));
    else anteriores.add(ref);
    out.push(f);
  }
  return out;
}

function referenciaOb(f: FilaGasto): string {
  const source = String(f.source || ""), bank = bancoDeSource(source);
  if (!bank || (!source.startsWith("ob:") && !source.startsWith("ob-hist:"))) return "";
  const ref = /#ref([^#]+)/.exec(source);
  if (!ref) return "";
  try { return JSON.stringify([bank, decodeURIComponent(ref[1]), Number(f.importe)>0?1:Number(f.importe)<0?-1:0]); }
  catch (_) { return ""; }
}

function cuentaDeSource(source?: string | null): string {
  const m = /#acc([^#]*)/.exec(String(source || ""));
  try { return m ? decodeURIComponent(m[1]) : ""; } catch (_) { return ""; }
}
// El día es el de la fila almacenada, igual que en el escritor: sin convertir zonas.
function claveAbsorcionOb(f: FilaGasto, legacy: boolean | 2 = false): string | null {
  const source = String(f.source || "");
  if (!source.startsWith("ob:") && !source.startsWith("ob-hist:")) return null;
  const ref = /#ref([^#]*)/.exec(source), bank = bancoDeSource(source);
  if (!ref || !bank) return null;
  try {
    const base = encodeURIComponent(bank) + "|" + encodeURIComponent(decodeURIComponent(ref[1])) + "|" + ordinalDeSource(source);
    return legacy === true ? "ob-absorbed|" + base : (legacy === 2 ? "ob-absorbed2|" : "ob-absorbed3|") + base + "|" + encodeURIComponent(cuentaDeSource(source)) + "|" + String(f.fecha || "").slice(0, 10) + (legacy === 2 ? "" : "|" + (Number(f.importe)>0?1:Number(f.importe)<0?-1:0));
  }
  catch (_) { return null; }
}

/**
 * El banco (`ent`) de un gasto a partir de su `source`. Espejo de `expenseBankOf()`.
 * `source` lleva el banco embebido (`ob:caixa`, `manual:caixabank`…) porque no hay columna propia.
 * `null` = apuntado a mano sin banco → cuenta siempre, igual que en el cliente.
 */
export function bancoDeSource(source?: string | null): string | null {
  const s = String(source || "");
  if (s === "macrodroid" || s === "tr" || s.indexOf("native:trade_republic#") === 0) return "trade_republic";
  // «#dup» → B09-D; «#n2» → ordinal; «~deuda.» → cuota; «~recibo.» → cargo de un recibo (otra
  // entrega lo escribe; aquí ya se lee). El histórico (`ob-hist:`) lleva las mismas marcas: hasta
  // el 12/10/2026 devolvía «trade_republic#n2» y esa fila se caía del presupuesto del widget.
  if (s.indexOf("ob:") === 0) return s.slice(3).split("#")[0].split("~")[0] || null;
  if (s.indexOf("ob-hist:") === 0) return s.slice(8).split("#")[0].split("~")[0] || null;
  if (s.indexOf("manual:") === 0) return s.slice(7) || null;
  return null;
}

/** Rol de una cuenta. Espejo de `accRole()`: sin `role` explícito manda `spendFrom`.
 *  Exportada para que el test pueda compararla DE FRENTE con la del cliente, no de rebote. */
// deno-lint-ignore no-explicit-any
export function rolDeCuenta(a: any): string {
  return (a && a.role) || (a && a.spendFrom ? "diario" : "fijos");
}

/**
 * Bancos cuyas compras cuentan para el presupuesto. Espejo de `expenseBankEnts()`: los marcados a
 * mano en `settings.expenseBanks` MÁS la cuenta de gasto diario, que entra siempre aunque la lista
 * ya tenga otros (si no, cambiar de banco diario dejaba el nuevo fuera para siempre).
 */
// deno-lint-ignore no-explicit-any
export function bancosDeGastoDiario(data: any): string[] {
  const out: string[] = [];
  const raw = data?.settings?.expenseBanks;
  if (Array.isArray(raw)) raw.forEach((e: string) => { if (e && out.indexOf(e) < 0) out.push(e); });
  // deno-lint-ignore no-explicit-any
  const diaria = (data?.accounts || []).find((a: any) => {
    const r = rolDeCuenta(a);
    return r === "diario" || r === "ambos";
  });
  if (diaria?.ent && out.indexOf(diaria.ent) < 0) out.push(diaria.ent);
  return out;
}

/**
 * ¿Es un Open Banking marcado como POSIBLE REPETIDO y todavía sin decidir? (B09-D, 2026-09-08).
 * La marca viaja DENTRO de `source` («ob:trade_republic#dup») porque no hay columna propia —
 * mismo truco que el banco. Espejo de `e.possibleDup` en el cliente.
 *
 * El sufijo, y no un prefijo nuevo, para que un servidor SIN esta línea siga leyendo un banco
 * («trade_republic#dup») que no está en su lista y lo excluya, en vez de leer «sin banco» y
 * sumarlo. Así el arreglo no depende de que este Supabase compartido se despliegue.
 */
export function esPosibleRepetido(source?: string | null): boolean {
  const s = String(source || "");
  return s.indexOf("ob:") === 0 && s.slice(3).split("#")[1] === "dup";
}

/**
 * ¿Es la cuota de una deuda que mandó el banco? (4.21.0). Viaja como `ob:<ent>~deuda.<id>`.
 * `~` y no `#` a propósito: un servidor sin esta función hace `split("#")[0]`, lee el banco
 * «sabadell~deuda.x», no lo encuentra en la lista y la deja FUERA. Espejo de `e.debtId` en el
 * cliente, que la saca del gastado y del saldo (ya resta en el Plan).
 */
export function esCuotaDeDeuda(source?: string | null): boolean {
  const s = String(source || "");
  return s.indexOf("ob:") === 0 && s.slice(3).split("#")[0].indexOf("~deuda.") > 0;
}

/**
 * ¿Es el cargo de un recibo o un puntual del Plan? (13/10/2026). Viaja como
 * `ob:<ent>~recibo.<id>` u `ob-hist:<ent>~recibo.<id>`: se ve en Gastos y no cuenta, porque el
 * recibo ya resta por su lado. Hasta que `bancoDeSource` empezó a devolver el banco limpio, estas
 * filas se quedaban fuera por llevar un banco «raro»; ahora hay que decirlo. El servidor no sabe
 * si el recibo sigue existiendo: por eso el cliente quita la marca de la fila al borrarlo o al
 * decir «no es este recibo». Espejo de `cargoDeRecibo()`.
 */
export function esCargoDeRecibo(source?: string | null): boolean {
  const s = String(source || "");
  if (s.indexOf("ob:") !== 0 && s.indexOf("ob-hist:") !== 0) return false;
  return s.slice(s.indexOf(":") + 1).split("#")[0].indexOf("~recibo.") > 0;
}

/**
 * ¿Es dinero que va a una meta? (24/10/2026). Viaja como `ob:<ent>~meta.<id>` u
 * `ob-hist:<ent>~meta.<id>`: él lo marca desde la ficha del gasto y suma a la meta, no al gasto
 * del mes. Sola, como en el cliente: con cuota o recibo la fila es de ellos. Hasta que se
 * despliegue esta función, el servidor lee el banco limpio y la CUENTA (igual que una app vieja):
 * el widget diría más que Inicio solo para quien la use. Espejo de `metaDeGasto()`.
 */
export function esAportacionAMeta(source?: string | null): boolean {
  const s = String(source || "");
  if (s.indexOf("ob:") !== 0 && s.indexOf("ob-hist:") !== 0) return false;
  const tramo = s.slice(s.indexOf(":") + 1).split("#")[0];
  return tramo.indexOf("~meta.") > 0 && tramo.indexOf("~deuda.") < 0 && tramo.indexOf("~recibo.") < 0;
}

/** ¿Este movimiento mueve la cifra del presupuesto? Espejo de `expenseCountsBudget()`. */
export function cuentaParaPresupuesto(fila: FilaGasto, ents: string[]): boolean {
  if (!fila) return false;
  if (esCuotaDeDeuda(fila.source) || esCargoDeRecibo(fila.source) || esAportacionAMeta(fila.source)) return false;
  // Pendiente de que él diga «es el mismo» o «son distintos»: no mueve saldo ni presupuesto,
  // igual que en `expenseCountsCash()`. Sin esta línea el servidor sumaba lo que la app restaba
  // y el widget decía más que Inicio.
  if (esPosibleRepetido(fila.source)) return false;
  if (CAT_NEUTRAS[String(fila.cat || "")]) return false;
  const ent = bancoDeSource(fila.source);
  if (!ent) return true;                                   // a mano, sin banco → cuenta
  return ents.indexOf(ent) >= 0;
}

/**
 * ¿El comercio dice que es una nómina? Espejo de la parte por NOMBRE de `esNomina()` del cliente
 * (la que abre Mi ciclo), con la normalización de `recNorm()`. El cliente mira además el concepto y
 * los ingresos periódicos de Plan, que aquí no se tienen: por eso la app manda en `widgetPeriod`
 * qué ingresos grandes ya decidió, y esto solo sirve para una nómina que llega con la app cerrada.
 */
export function comercioDeNomina(comercio?: string | null): boolean {
  return /\b(nomina|salario|sueldo|salary|payroll|haberes)\b/.test(comercioLimpio(comercio));
}
/** Espejo de `recNorm()` del cliente, solo con el comercio: aquí no llegan ni la nota ni el concepto. */
function comercioLimpio(comercio?: string | null): string {
  return String(comercio || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/** Las categorías de gasto de `CATEGORIES` (src/modules/00-core.js), sin Bizum ni Otros. */
export const CATS_DE_GASTO = [
  "super", "pan", "bares", "cine", "padel", "heladeria", "ia", "ocio", "gaming", "viajes", "transporte", "gasolina",
  "taxi", "parking", "multas", "zona_azul", "peajes", "coche", "agua", "luz", "gas", "tasas", "recibos", "compras",
  "educacion", "salud", "pelu", "mascotas", "belleza", "hogar", "regalos", "joyeria", "ropa", "seguros", "deporte",
  "comisiones", "vivienda", "telefonia", "suscripciones", "juego", "tabaco", "hijos", "donaciones", "autonomo",
];
export const DEVOLUCION_COMERCIO_RE = /\b(devolucion|devoluciones|reembolso|retrocesion|anulacion|refund|chargeback|reversal)\b/;
/** Vuelve dinero, pero no de una compra (Hacienda, un recibo o una transferencia devueltos, una fianza…): espejo del cliente. */
export const DEVOLUCION_AJENA_RE = /\b(aeat|agencia tributaria|hacienda|irpf)\b|\b(devolucion|devoluciones|reembolso|retrocesion|anulacion)( (de|del|la|el|los|las|su|tu|un|una))* (renta|iva|impuestos?|recibos?|adeudos?|domiciliacion|transferencias?|transf|traspasos?|fianzas?|depositos?|prestamos?|hipoteca|fondos?|participaciones|nomina)\b|\b(recibo|adeudo|transferencia|traspaso) devuelt[oa]\b/;
/**
 * ¿Es la devolución de una compra? Espejo de `esDevolucionDeCompra()` del cliente: baja lo gastado; un
 * Bizum u otro ingreso, no (da margen al límite y nada más). El cliente mira además la nota y el
 * concepto, y si el cargo que deshace contó como gasto: manda en `widgetPeriod.devoluciones` las que solo él
 * puede reconocer, y con «!» delante las que aquí lo parecerían y no lo son.
 */
export function esDevolucionDeCompra(fila: FilaGasto): boolean {
  if (!(Number(fila.importe) < 0) || DEVOLUCION_AJENA_RE.test(comercioLimpio(fila.comercio))) return false;
  return CATS_DE_GASTO.includes(String(fila.cat || "")) || DEVOLUCION_COMERCIO_RE.test(comercioLimpio(fila.comercio));
}

/** Lo apartado para metas desde `desdeMs`. Espejo de `reservedSince()`: se resta del presupuesto. */
// deno-lint-ignore no-explicit-any
export function reservadoDesde(data: any, desdeMs: number): number {
  // deno-lint-ignore no-explicit-any
  return (data?.reservaLog || []).reduce((a: number, x: any) => {
    const ms = new Date(x?.date).getTime();
    return isFinite(ms) && ms >= desdeMs ? a + (Number(x?.amount) || 0) : a;
  }, 0);
}

/**
 * «Restar del presupuesto» (Plan › Deudas): cada deuda con `restarPres: true` baja el límite de gastos
 * lo que cuesta su cuota ese periodo. Espejo de `reservaDeudasPeriodo()` (`src/modules/17-plan-reparto.js`):
 * se CALCULA del plan cada vez, nunca se escribe en `reservaLog`. Sin ninguna deuda con el interruptor,
 * devuelve 0 sin tocar nada. Cuenta TU parte de la cuota: lo que sale del banco (`debtCuotaIn`) más lo que
 * se descuenta de un recibo compartido (`deudaDescuentoMes`).
 *
 * Lo que este espejo NO sabe: si un recibo con pausa o prueba gratis está ya pagado (en el cliente un
 * recibo sin cobro que ya se pagó sí reparte), y el cargo de cuota que el banco trae sin enlazar (el cliente
 * lo saca del gastado hasta que lo marca `cuotasDeDeudaPorMarcar`; aquí llega ya con `~deuda.` o cuenta).
 * En esos dos casos el widget puede ir un poco por detrás de Inicio hasta que la app enlace el cargo.
 */
const cleanDayTs = (v: unknown): number | null => { const n = parseInt(String(v), 10); return n >= 1 && n <= 31 ? n : null; };
const _ymdMadridFmt = new Intl.DateTimeFormat("en-CA", { timeZone: MC_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
function ymdMadrid(ms: number): { y: number; m: number; d: number } {
  const p = isoDe(_ymdMadridFmt, ms).split("-");
  return { y: +p[0], m: +p[1], d: +p[2] };
}
// deno-lint-ignore no-explicit-any
function chargeMonthsTs(e: any): number[] {
  const months = e?.schedule?.length ? e.schedule.map((x: { m: number }) => x.m) : e?.months?.length ? e.months : null;
  if (months) return Array.from(new Set<number>(months.filter((m: number) => Number.isInteger(m) && m >= 1 && m <= 12))).sort((a, b) => a - b);
  const f = e?.freq;
  if (f === "mes" || f === "mensual") return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  if (f === "bimestral") return [1, 3, 5, 7, 9, 11];
  if (f === "trimestral") return [1, 4, 7, 10];
  if (f === "semestral") return [1, 7];
  return [];
}
// deno-lint-ignore no-explicit-any
export function reservadoDeudas(data: any, desdeMs: number, ahoraMs: number = Date.now()): number {
  // deno-lint-ignore no-explicit-any
  const debts: any[] = (data?.debts || []).filter((d: any) => d && d.restarPres === true);
  if (!debts.length) return 0;
  const hoy = ymdMadrid(ahoraMs), ymNow = hoy.y * 12 + (hoy.m - 1);
  const cts = (x: unknown) => Math.round((Number(x) || 0) * 100);
  // deno-lint-ignore no-explicit-any
  const amort = (d: any) => d.amort != null ? d.amort : (d.monthly || 0);
  // Espejo de `debtAprNum`, `debtInteres`, `debtTipoMes`, `debtCuotaVale` y `debtPlazo` (07): con interés, cada cuota baja
  // solo su capital, y el resto que nace del redondeo se lo lleva la última.
  // deno-lint-ignore no-explicit-any
  const apr = (d: any): number => { const v = d.apr == null || d.apr === "" ? NaN : Number(String(d.apr).replace(",", ".")); return Number.isFinite(v) ? v : 0; };
  const cuotaVale = (v: number, q: number, r: number, n: number, fin: number) => { const z = Math.pow(1 + r, -n); return Math.round(q * 100) >= (v - 0.005 - fin * z) * r / (1 - z) * 100 - 1.001; };
  const frances = (v: number, q: number, r: number, n: number) => { const g = Math.pow(1 + r, n); return v * g - q * (g - 1) / r; };
  // deno-lint-ignore no-explicit-any
  const plazo = (d: any): { r: number; ultima: number } | null => {
    const q = Number(d.monthly) || 0, v = Number(d.value) || 0, fin = Number(d.balloon) || 0;
    if (d.settledAt || d.archivedAt || !(d.months >= 1) || !(q > 0) || !(apr(d) > 0)) return null;
    if (d.amort != null && Math.abs(d.amort - q) > 0.005 && !(Math.abs(d.amort - (v - fin) / d.months) < 0.0051)) return null;
    const es = (x: unknown) => x != null && cts(x) === cts(v);
    const marca = [cts(v), cts(q), apr(d), d.months, cts(fin), Number(d.day) || 1].join("|"); // `debtCuadroDe`
    if (es(d.restoDe) || (d.cuadro ? d.cuadro !== marca : !es(d.original))) return null;
    const r = apr(d) / 1200;
    if (!(v > 0.005) || v * r >= q) return null;
    const u = frances(v, q, r, d.months - 1) * (1 + r) - fin;
    return u > 0.005 && cuotaVale(v, q, r, d.months, fin) ? { r, ultima: Math.round(u * 100) / 100 } : null;
  };
  // deno-lint-ignore no-explicit-any
  const tipoMes = (d: any): number => {
    if (d.settledAt || d.archivedAt) return 0;
    if (d.months != null) return plazo(d)?.r || 0;
    if (!(Number(d.monthly) > 0) || !(apr(d) > 0)) return 0;
    if (d.amort != null && Math.abs(d.amort - d.monthly) > 0.005) return 0;
    const r = apr(d) / 1200;
    return Number(d.value) * r < Number(d.monthly) ? r : 0;
  };
  // deno-lint-ignore no-explicit-any
  const chargeDay = (d: any, y: number, m: number) => {
    const dd = cleanDayTs(d.day), n = dd != null && dd > 0 ? dd : 1;
    return Math.min(n, new Date(y, m, 0).getDate());
  };
  // deno-lint-ignore no-explicit-any
  const anchorOf = (d: any) => typeof d.asOf === "number" ? d.asOf : ymNow;
  // deno-lint-ignore no-explicit-any
  const desdeAncla = (d: any) => {
    const a = anchorOf(d);
    if (a > ymNow) return 0;
    let n = Math.max(0, ymNow - a);
    if (d.months != null && chargeDay(d, hoy.y, hoy.m) <= hoy.d) n += 1;
    return n;
  };
  // deno-lint-ignore no-explicit-any
  const pagadas = (d: any) => { const n = desdeAncla(d); return d.months != null ? Math.min(n, Math.max(0, d.months)) : n; };
  // deno-lint-ignore no-explicit-any
  const ultimaAjuste = (d: any): number | null => {
    if (!d || d.months == null || !(d.months >= 1)) return null;
    if (d.restoDe != null && cts(d.restoDe) === cts(d.value)) return null;
    const n = d.months, A = cts(amort(d)), P = cts(d.value) - cts(d.balloon);
    if (!(A > 0) || !(P > 0)) return null;
    const last = P - (n - 1) * A;
    return last > 0 && last <= A + Math.max(n, Math.round(A / 100)) ? last - A : null;
  };
  // deno-lint-ignore no-explicit-any
  const saldo = (d: any) => {
    if (d.value == null) return 0;
    let n = pagadas(d);
    const r = tipoMes(d);
    if (d.months != null) {
      n = Math.min(n, d.months);
      if (n >= d.months && (r > 0 || ultimaAjuste(d) != null)) return 0;
      if (r > 0) return n > 0 ? Math.max(0, frances(Number(d.value), Number(d.monthly), r, n)) : Number(d.value);
    }
    if (r > 0) { let s = Number(d.value); for (let i = 0; i < n && s > 0; i++) s = s + s * r - Number(d.monthly); return Math.max(0, s); }
    let b = d.value - amort(d) * n;
    if (d.balloon > 0 && d.months != null && n >= d.months) b -= d.balloon;
    return Math.max(0, b);
  };
  // deno-lint-ignore no-explicit-any
  const activa = (d: any) => {
    if (!d || !d.monthly) return false;
    const bal = saldo(d);
    if (d.months != null) { const a = anchorOf(d); return ymNow >= a && (ymNow - a) < d.months && bal > 0.005; }
    return bal > 0.005;
  };
  // Espejo de `debtFin` (07): mes de la última cuota y, sin plazo con interés, su importe. null = no se sabe.
  // deno-lint-ignore no-explicit-any
  const finDe = (d: any): { ym: number; cuota?: number } | null => {
    const q = Number(d.monthly) || 0, v = Number(d.value) || 0;
    if (!(q > 0)) return null;
    if (d.months != null) return d.months >= 1 ? { ym: anchorOf(d) + d.months - 1 } : null;
    const r = tipoMes(d);
    if (!(r > 0)) return null;
    let b = v, n = 0, i = 0;
    while (b > 0.005) { const it = b * r; if (it >= q || n >= 12000) return null; i += it; b = b + it - q; n++; }
    const u = Math.round((v + i - (n - 1) * q) * 100) / 100;
    return n && u > q * 0.02 ? { ym: anchorOf(d) + n, cuota: u } : null;
  };
  // Espejo de `debtCuentaEnMes`: nunca pasada la última, y el mes de la última cuenta aunque el saldo ya sea 0.
  // deno-lint-ignore no-explicit-any
  const activaEn = (d: any, y: number, m: number) => {
    const a = anchorOf(d), ym = y * 12 + (m - 1), f = finDe(d);
    if (f && f.ym === ym && !d.settledAt && !d.archivedAt) return true;
    if (!d.monthly || d.months == null || a <= ymNow) return activa(d) && !(f && ym > ymNow && ym > f.ym);
    return ym >= a && ym < a + d.months && Number(d.value) > 0.005;
  };
  // deno-lint-ignore no-explicit-any
  const cuotaEn = (d: any, y: number, m: number) => {
    const q = Number(d.monthly) || 0;
    if (!(q > 0)) return q;
    if (d.months == null) { const f = finDe(d); return f && f.ym === y * 12 + (m - 1) ? f.cuota! : q; }
    if (y * 12 + (m - 1) !== anchorOf(d) + d.months - 1) return q;
    const pl = plazo(d);
    if (pl) return pl.ultima;
    const adj = cts(amort(d)) === cts(q) ? ultimaAjuste(d) : null;
    return adj != null ? (cts(q) + adj) / 100 : q;
  };
  // Lo que se descuenta de recibos compartidos ese mes (`deudaDescuentoMes`), solo deudas sin interés.
  // deno-lint-ignore no-explicit-any
  const descuentoEn = (d: any, y: number, m: number): number => {
    if (!activa(d) || apr(d) > 0) return 0;
    let c = 0;
    // deno-lint-ignore no-explicit-any
    (data?.fixed || []).forEach((e: any) => {
      if (!e || chargeMonthsTs(e).length !== 12 || e.freq === "año" || e.freq === "anual" || e.schedule?.length || !(Number(e.bankAmount) > 0)) return;
      const ym = y * 12 + m, pausa = Number(e.pausedUntil) > 0 && ym >= (Number(e.pausedFrom) || 0) && ym < Number(e.pausedUntil);
      const k = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(e.pruebaHasta || "")), prueba = !!k && ym < Number(k[1]) * 12 + Number(k[2]);
      if (pausa || prueba) return;
      const solo = e.soloMes && typeof e.soloMes[ym] === "object" ? e.soloMes[ym] : null;
      if (solo && typeof solo.amt === "number" && !(solo.amt > 0)) return;
      const mia = solo && solo.amt != null ? solo.amt : e.amount, lista = solo && solo.amt != null ? solo.reparto : e.reparto;
      if (!Array.isArray(lista) || !lista.length) return;
      const ids: Record<string, number> = {};
      let partes = 0;
      for (const x of lista) {
        if (!x || typeof x.id !== "string" || !x.id || ids[x.id] || !String(x.n || "").trim() ||
          ["bizum", "transfer", "debt"].indexOf(x.via) < 0 || !(Number(x.amt) > 0)) return;
        ids[x.id] = 1; partes += cts(x.amt);
      }
      if (!(cts(mia) > 0) || cts(mia) + partes !== cts(e.bankAmount)) return;
      lista.forEach((x: { via: string; debtId: unknown; amt: number }) => { if (x.via === "debt" && x.debtId === d.id) c += cts(x.amt); });
    });
    return c;
  };
  // El periodo: el mes natural que empieza en `desdeMs`, o un ciclo (día de cobro → mismo día del mes siguiente).
  const ini = ymdMadrid(desdeMs + 12 * 3600000), natural = desdeMs === inicioDeMesMs(desdeMs);
  const meses: { y: number; m: number }[] = [{ y: ini.y, m: ini.m }];
  const fin = { y: ini.y + (ini.m === 12 ? 1 : 0), m: ini.m % 12 + 1, d: Math.min(ini.d, new Date(ini.y + (ini.m === 12 ? 1 : 0), ini.m % 12 + 1, 0).getDate()) };
  if (!natural) meses.push({ y: fin.y, m: fin.m });
  const k = (y: number, m: number, d: number) => (y * 12 + m - 1) * 32 + d;
  // Solo el periodo en curso o futuro: uno ya cerrado no cambia por las deudas de hoy (espejo del cliente).
  if (natural ? ini.y * 12 + ini.m < hoy.y * 12 + hoy.m : k(hoy.y, hoy.m, hoy.d) >= k(fin.y, fin.m, fin.d)) return 0;
  const dentro = (y: number, m: number, day: number | null) => {
    if (natural) return true;
    const v = k(y, m, day == null ? 1 : Math.min(day, new Date(y, m, 0).getDate()));
    return v >= k(ini.y, ini.m, ini.d) && v < k(fin.y, fin.m, fin.d);
  };
  let total = 0;
  for (const d of debts) {
    for (const mm of meses) {
      if (!activaEn(d, mm.y, mm.m) || !dentro(mm.y, mm.m, cleanDayTs(d.day))) continue;
      const a = cts(cuotaEn(d, mm.y, mm.m));
      if (a > 0) total += a + descuentoEn(d, mm.y, mm.m);
    }
  }
  return total / 100;
}

/**
 * EL SAVEBACK DE TR Y SUS DOS APUNTES DEL BANCO (#684, 2/12/2026). Espejo del bucle de saveback de
 * `reconcileObDupes()`. El aviso «Saveback» ya va a Inversión, pero el banco trae además el abono (−X)
 * y la retirada (+X) sin nombre. El cliente los pasa a Inversión solo al bajar gastos, así que en la
 * nube la retirada podía seguir en «Otros» y el widget la sumaba como gasto: 7,41 € contados dos veces.
 * Mismo criterio que el cliente: mismo céntimo, TR, sin comercio real; el abono hasta 10 días antes
 * del aviso (o 1 después) y la retirada ±3 días. Solo se apartan las que siguen en su categoría por
 * defecto: si él la reclasificó a mano, el cliente tampoco la toca. Devuelve las filas a no contar.
 */
const RECOMPENSA_SAVEBACK = "saveback";
const CATS_POR_DEFECTO: Record<string, number> = { "": 1, otros: 1, ingreso: 1, inversion: 1 };
export function apuntesDeSaveback(filas: FilaGasto[]): Set<FilaGasto> {
  const fuera = new Set<FilaGasto>();
  const lista = filas || [];
  const sinComercio = (f: FilaGasto) => {
    const m = String((f.ob_name != null ? f.ob_name : f.comercio) || "").trim().toLowerCase();
    return !m || m === "movimiento" || m === "compra" || m === "ingreso";
  };
  const esApunteTR = (f: FilaGasto) => {
    const s = String(f.source || "");
    // Solo el sync diario y sin marcas (cuota, recibo, meta, repetido): igual que `esOb` del cliente.
    return s.indexOf("ob:") === 0 && !f.ingest_event_id && bancoDeSource(s) === "trade_republic" &&
      s.slice(3).split("#")[0].indexOf("~") < 0;
  };
  for (const sb of lista) {
    if (!sb || String(sb.cat || "") !== "inversion" || bancoDeSource(sb.source) !== "trade_republic" ||
      String(sb.source || "").indexOf("ob") === 0 || String(sb.source || "").indexOf("manual") === 0 ||
      String((sb.ob_name != null ? sb.ob_name : sb.comercio) || "").trim().toLowerCase() !== RECOMPENSA_SAVEBACK) continue;
    const c = Math.round(Number(sb.importe) * 100), ms = new Date(String(sb.fecha || "")).getTime();
    if (!isFinite(ms) || !c) continue;
    const busca = (signo: number, antes: number, despues: number) => lista.find((f) => {
      if (!f || fuera.has(f) || !esApunteTR(f) || !sinComercio(f) || !CATS_POR_DEFECTO[String(f.cat || "")]) return false;
      if (Math.round(Number(f.importe) * 100) !== signo * c) return false;
      const d = new Date(String(f.fecha || "")).getTime() - ms;
      return d >= -antes && d <= despues;
    });
    for (const f of [busca(-1, 10 * 864e5, 864e5), busca(1, 3 * 864e5, 3 * 864e5)]) if (f) fuera.add(f);
  }
  return fuera;
}

export type StatsMes = {
  spent: number;      // gasto bruto que cuenta
  income: number;     // ingresos que cuentan (en positivo)
  against: number;    // la cifra que se compara con el presupuesto (según gTotalMode)
  shown: number;      // la que PINTA la cabecera de Gastos → la misma que debe ir al widget
  budget: number;     // el presupuesto YA con lo reservado descontado
  reserved: number;
};

/**
 * La cuenta entera. `filas` son las del mes que ya vienen filtradas por fecha desde la consulta.
 *
 * `gTotalMode` decide qué se compara contra el presupuesto, igual que en el cliente:
 *   · "net"   → gasto MENOS ingresos (es como lo tiene él: por eso ve 234 € y no 413 €)
 *   · resto   → gasto bruto
 */
// deno-lint-ignore no-explicit-any
export function statsDelMes(filas: FilaGasto[], data: any, desdeMs: number): StatsMes {
  const ents = bancosDeGastoDiario(data);
  // Los traspasos entre cuentas propias los reconoce la app (conoce Plan y al titular) y deja sus claves.
  const lista = data?.widgetPeriod?.traspasos;
  const traspasos = new Set<string>(Array.isArray(lista) ? lista.filter((k: unknown) => typeof k === "string") : []);
  const saveback = apuntesDeSaveback(filas);
  let spent = 0, income = 0;
  for (const f of filas || []) {
    if (!cuentaParaPresupuesto(f, ents) || traspasos.has(claveComoLaApp(f)) || saveback.has(f)) continue;
    const n = Number(f.importe) || 0;
    if (n > 0) spent += n; else if (n < 0) income += Math.abs(n);
  }
  const reserved = reservadoDesde(data, desdeMs) + reservadoDeudas(data, desdeMs);
  const bruto = Number(data?.budget) || 0;
  const budget = bruto > 0 ? Math.max(0, +(bruto - reserved).toFixed(2)) : 0;
  const modo = data?.settings?.gTotalMode || "split";
  const against = modo === "net" ? spent - income : spent;
  // `shown` es lo que el widget debe enseñar: la MISMA cifra que la cabecera de Gastos. Solo se
  // separa de `against` cuando en modo neto los ingresos superan al gasto (ahí la app pinta el
  // saldo en positivo y el presupuesto se compara con un número negativo).
  const shown = modo === "net" ? Math.abs(income - spent) : spent;
  return {
    spent: +spent.toFixed(2),
    income: +income.toFixed(2),
    against: +against.toFixed(2),
    shown: +shown.toFixed(2),
    budget,
    reserved: +reserved.toFixed(2),
  };
}
