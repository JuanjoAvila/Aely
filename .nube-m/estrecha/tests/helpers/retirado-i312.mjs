/* Código que salió del index en i312 (22/12/2026) porque la app ya no lo llamaba. Las pruebas de dinero montan con él casos
   que existen en carteras reales (repartos, reglas e importaciones hechos con versiones anteriores) y miran el motor vivo:
   por eso leen esta copia fiel (`retirado-i312.txt`) en vez de perder el caso. Si el index ya trae la función, manda la suya. */
import fs from "node:fs";
import vm from "node:vm";

const fuente = fs.readFileSync(new URL("./retirado-i312.txt", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const funciones = [...fuente.matchAll(/^function (\w+)\([\s\S]*?^}$/gm)];

/* Los textos que solo usaba el editor de reglas; en castellano, que es como lo leen esas pruebas. */
const textos = {
  h_reserva: "Cada regla aparta su importe del presupuesto y lo suma a la meta: al guardarla y cada mes. Las antiguas reparten cada ingreso si lo confirmas.",
  rr_add: "Añadir ahorro",
  rr_save: "Guardar regla",
  rr_edit: "Editar regla",
  rr_edit_monthly_hint: "Lo ya aportado no cambia. Si esta regla ya se aplicó este mes, los cambios se aplicarán el próximo mes.",
  rr_edit_income_hint: "Lo ya repartido no cambia. Los cambios se aplicarán al siguiente ingreso que se reparta.",
  rr_err_changed: "Esta regla cambió o se borró. Cancela y vuelve a abrirla para editar la versión actual.",
  rr_delete: "Borrar regla",
  rr_delete_q: "¿Borrar esta regla?",
  rr_delete_sub: "Se libera del presupuesto lo que siga reservado por esta regla y pueda comprobarse. Las aportaciones ya guardadas en la meta y su historial se conservan; no se mueve dinero.",
  rr_name_ph: "Nombre (opcional, ej. Parking recibos)",
  rr_title: "Ahorro mensual",
  rr_sub: "{n} reglas",
  rr_sub_one: "1 regla",
  rr_sub_empty: "sin reglas",
  rr_kind_fixed: "Importe fijo €",
  rr_kind_pct: "% del ingreso",
  rr_row_fixed: "{v} fijos",
  rr_row_pct: "{v} %",
  rr_goal_gone: "(meta borrada)",
  rr_err_amount: "Escribe un importe mayor que 0, por ejemplo 1200 o 1200,50.",
  rr_err_pct: "El porcentaje tiene que ser mayor que 0 y como máximo 100.",
  rr_err_goal: "Elige una meta que siga activa.",
  rr_st_pending: "Hay un ingreso del {d} pendiente de repartir: confírmalo en el aviso de arriba.",
  rr_st_applied: "El ingreso del {d} ya se repartió. Las reglas que añadas ahora no cambian ese reparto: entran en el siguiente que se detecte.",
  rr_st_dismissed: "Dijiste «Ahora no» al reparto del ingreso del {d}. Las reglas se aplicarán al siguiente que se detecte.",
  rr_st_none: "Ahora mismo no hay ningún ingreso detectado para repartir. Las reglas esperan al siguiente.",
  rr_st_noplan: "Con estas reglas no hay ningún importe que repartir. Revisa las reglas y sus metas.",
  rr_kind_pct_m: "% del presupuesto mensual",
  rr_row_fixed_m: "{v} cada mes",
  rr_row_pct_m: "{v} % del presupuesto, cada mes",
  rr_m_ok: "Este mes: {x} aportados",
  rr_m_base: "Este mes: —. Sin presupuesto mensual no se puede calcular el porcentaje.",
  rr_m_meta: "Este mes: —. La meta ya no está activa.",
  rr_m_none: "Este mes: —. Aún no se ha aplicado.",
  rr_m_hint: "Cada mes, al abrir la app, se descuenta del presupuesto y va a la meta.",
};

export function conRetirado(ctx) {
  for (const [codigo, nombre] of funciones) if (typeof ctx[nombre] !== "function") vm.runInContext(codigo, ctx, { filename: "retirado-i312.txt:" + nombre });
  vm.runInContext("(x)=>{ for(const k in x) if(LANG.es[k]===undefined) LANG.es[k]=x[k]; }", ctx)(textos);
  return ctx;
}
