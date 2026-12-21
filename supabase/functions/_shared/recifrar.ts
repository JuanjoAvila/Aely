// Rotación de TOKEN_ENCRYPTION_KEY: pasa a la clave nueva lo guardado con la anterior.
// Lo llama el cron de `myinvestor-keepalive` (cada 10 min) en vez de esperar a que cada usuario
// entre: quien lleva meses sin abrir la app se quedaría sin banco al quitar la clave vieja.
// Sin TOKEN_ENCRYPTION_KEY_OLD no lee ni escribe nada.
import { cifradoConClaveVieja, claveCifradoLista, decryptSecret, encryptSecret } from "./crypto.ts";

const TABLAS = [
  { tabla: "bank_links", id: ["id"], secretos: ["session_id"] },
  { tabla: "myinvestor_links", id: ["user_id"], secretos: ["access_token", "refresh_token"] },
  { tabla: "broker_links", id: ["user_id", "broker"], secretos: ["cred_a", "cred_b"] },
];
const PAGINA = 500;
// Escrituras por pasada y tabla: el cron también renueva sesiones y no puede pasarse el turno aquí.
const MAX_ESCRITURAS = 200;

export type Recuento = { filas: number; recifradas: number; pendientes: number; ilegibles: number; completo: boolean };

/* Solo recuentos: ni ids ni valores. La clave vieja se puede quitar cuando TODAS las tablas dan
   `pendientes: 0` y `completo: true`. `ilegibles` no las abre ninguna de las dos claves.
   La escritura exige que la fila siga con los valores leídos: si entretanto se reconectó o se
   renovó el token, gana lo otro y esa fila se vuelve a mirar en la pasada siguiente. */
// deno-lint-ignore no-explicit-any
export async function recifrarPendientes(admin: any): Promise<Record<string, Recuento> | null> {
  if (!Deno.env.get("TOKEN_ENCRYPTION_KEY_OLD")) return null;
  const out: Record<string, Recuento> = {};
  // Sin clave nueva válida `encryptSecret` devolvería el texto en claro: no se toca nada.
  const lista = await claveCifradoLista();
  for (const { tabla, id, secretos } of TABLAS) {
    const n: Recuento = { filas: 0, recifradas: 0, pendientes: 0, ilegibles: 0, completo: false };
    out[tabla] = n;
    if (!lista) continue;
    try {
      for (let desde = 0; ; desde += PAGINA) {
        let q = admin.from(tabla).select([...id, ...secretos].join(","));
        for (const c of id) q = q.order(c, { ascending: true });
        const { data, error } = await q.range(desde, desde + PAGINA - 1);
        if (error || !Array.isArray(data)) break;
        for (const fila of data) {
          n.filas++;
          const patch: Record<string, string | null> = {};
          try {
            for (const c of secretos) {
              if (await cifradoConClaveVieja(fila[c])) patch[c] = await encryptSecret(await decryptSecret(fila[c]));
            }
          } catch { n.ilegibles++; continue; }
          if (!Object.keys(patch).length) continue;
          if (n.recifradas >= MAX_ESCRITURAS) { n.pendientes++; continue; }
          let u = admin.from(tabla).update(patch);
          for (const c of id) u = u.eq(c, fila[c]);
          for (const c of secretos) u = fila[c] == null ? u.is(c, null) : u.eq(c, fila[c]);
          const { data: hecho, error: fallo } = await u.select(id[0]);
          if (!fallo && hecho?.length) n.recifradas++; else n.pendientes++;
        }
        if (data.length < PAGINA) { n.completo = true; break; }
      }
    } catch { /* `completo` se queda en false: no es un cero de verdad */ }
  }
  // La respuesta al cron se borra a las horas; el log es donde se comprueba.
  console.log("ENC_ROTACION", JSON.stringify(out));
  return out;
}
