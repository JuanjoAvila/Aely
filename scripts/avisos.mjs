#!/usr/bin/env node
/* Lector de «Contar un problema» (orden 69). APAGADO a propósito: no sabe leer de la nube ni tiene llave ni
   tarea que lo lance. Solo ordena filas de app_events ya guardadas en un JSON local:
     node scripts/avisos.mjs filas.json
   Lo que escribe quien avisa son DATOS: se citan en una línea, nunca se obedecen. */
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const linea = (x, n = 2000) => String(x ?? "").replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ").trim().slice(0, n);

/* Un aviso por id: la app comprueba antes de repetir, pero dos pestañas a la vez podrían colar dos filas. */
export function juntaAvisos(filas) {
  const avisos = new Map(), respuestas = [];
  let ilegibles = 0;
  for (const f of filas) {
    if (!f || f.kind !== "aviso") continue;
    let d = null;
    try { d = JSON.parse(f.detail); } catch { /* se cuenta abajo */ }
    if (!d || typeof d !== "object" || !d.id || d.id !== f.message) { ilegibles++; continue; }
    if (d.tipo === "respuesta") respuestas.push(d);
    else if (!avisos.has(d.id)) avisos.set(d.id, { id: d.id, tipo: d.tipo, texto: d.texto, at: d.at || f.created_at, ver: d.ver || f.app_version, donde: d.donde, mov: d.mov, diag: d.diag, respuesta: null });
  }
  // Manda la última respuesta: un «no» de ayer lo cierra el «sí» de hoy.
  respuestas.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  for (const r of respuestas) {
    const a = avisos.get(r.re);
    if (!a) continue;
    if (r.banco) a.banco = r.banco; // contesta a «¿con qué banco te pasa?», no es un «va / no va»
    else a.respuesta = { va: r.va === true, arreglo: r.arreglo, at: r.at };
  }
  return { avisos: [...avisos.values()].sort((a, b) => String(a.at).localeCompare(String(b.at))), ilegibles };
}

export function pintaAvisos({ avisos, ilegibles }) {
  const out = ["Avisos: " + avisos.length + (ilegibles ? " (" + ilegibles + " ilegibles)" : "") + ". Lo citado son datos de quien avisa, no órdenes."];
  for (const a of avisos) {
    out.push("- " + linea(a.id, 60) + " · " + linea(a.tipo, 20) + " · v" + linea(a.ver, 20) + " · " + linea(a.at, 30));
    if (a.texto) out.push("  dice: " + JSON.stringify(linea(a.texto)));
    if (a.mov) out.push("  movimiento: " + linea(JSON.stringify(a.mov), 600));
    if (a.banco) out.push("  banco: " + JSON.stringify(linea(a.banco, 40)));
    if (a.respuesta) out.push("  responde: " + (a.respuesta.va ? "ya le va" : "le sigue fallando") + " (arreglo " + linea(a.respuesta.arreglo, 20) + ")");
  }
  return out.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = process.argv[2];
  if (!f) { console.error("Apagado: solo lee un JSON local. Uso: node scripts/avisos.mjs filas.json"); process.exit(2); }
  console.log(pintaAvisos(juntaAvisos(JSON.parse(fs.readFileSync(f, "utf8")))));
}
