<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (decisiones-duenyo-2026-11-18.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: decisiones-duenyo-2026-11-18
description: Respuestas del dueño del 18/11/2026 a la lista de pendientes (Round up perdido, web, Amortizar, banco por defecto, supabase, worktrees, repo privado sin pagar, brokers nuevos).
metadata:
  type: project
---
Respuestas del dueño, 18/11/2026:
- Round up de TR perdido desde el 16/11: «no pasa nada», no se revisa a mano.
- Nunca usa la web, siempre la app → el riesgo de convivencia beta/prod en su cuenta es bajo.
- «Amortizar» pasa dentro de la ficha de la deuda: sí.
- Banco por defecto en Apuntar = el del widget cuando no hay otro: sí.
- supabase-yml (21b090857) + migración 0027 a main/BD: OK.
- Texto real del Saveback: lo pasa cuando llegue.
- Borrar worktrees viejos: sí (con cuidado: nada sin subir de otra sesión).
- Repo privado: NO quiere pagar y quiere que todo siga funcionando (Pages, OTA, puente) → analizar cómo hacerlo gratis y bien.
- «Avanza masivamente con todo el backlog, hay que acabarlo todo».
- Tarea nueva: más brokers, todos los posibles. Un colega usa DEGIRO, Interactive Brokers, Kraken y Binance → planificarlo junto a cuando se mire MyInvestor y Trade Republic.

**Why:** cierra la lista para-el-duenyo del 18/11; evita volver a preguntarle lo mismo.
**How to apply:** ejecutar sin volver a preguntar; brokers y repo privado entran como tareas del inventario. Ver [[feedback-no-parar-beta-continua]].

**Segunda tanda, 18/11 noche («sí a todo, decide tú el resto»):**
- OK a desplegar las nueve funciones de la ronda A (bank-callback primero + reconexión real), migraciones 0028-0030, leer nóminas en solo lectura, proteger main/beta (hecho: ruleset `proteger-main-beta`, sin force-push ni borrado; Dependabot activado), cerrar altas nuevas en Supabase.
- Producto: fusionar «Ahorro mensual» con reglas de reservar; ojo de ocultar importes en Inicio; Perfil «Nombre del titular» sin «@usuario»; gasto = aportación mensual → PREGUNTAR; aro y «de más» de Inicio en menta como Recibos. Las otras trece preguntas de diseño las decido yo, conservador.
- El amigo NO puede pasar exports: brókers con fixtures de fuentes públicas.
- Runner en su PC: NO quiere que las pruebas le coman recursos para otros proyectos → repo privado vía la alternativa barata (notas fuera) salvo que diga otra cosa.
- Autor de git: email noreply de GitHub en el config del repo (hecho).
- Credencial de Supabase: se la guío yo (`supabase login`).
