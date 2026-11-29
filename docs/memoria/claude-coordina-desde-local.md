<!-- GENERADO POR scripts/sync-memoria.mjs — NO EDITAR A MANO.
     Espejo de la memoria del agente (claude-coordina-desde-local.md). Se regenera con `npm run memoria`.
     Pasado por el filtro de datos personales: el repo es PÚBLICO. -->

> **Memoria histórica.** Prevalece el protocolo Cloud vigente; consulta BACKLOG, ROADMAP y el brief actual. Los procedimientos locales antiguos no autorizan buzones ni vigías. La fuente editable está en `src/`.

---
name: claude-coordina-desde-local
description: Desde el 10/10/2026 COORDINA CLAUDE en local; Codex (local) y Grok/Cursor (nube) ejecutan; rutina de Claude en la nube pausada
metadata:
  node_type: memory
  type: project
  modified: 2026-10-10T08:11:38.880Z
---

El 10/10/2026 el dueño me pasó la coordinación de Aely, muy quemado con Codex. Sustituye a [[claude-a-la-nube-canal-rama]] y a [[canal-equipo-tres-agentes]] en lo de «dirige Codex».

**Reparto:** yo coordino desde el PC, verifico que no rompan nada y subo a beta. Codex trabaja en local conmigo, como ejecutor («tiene tokens de sobra, exprímelo»). Grok Bot dirige Cursor en la nube 24/7.

**Why:** en una semana de coordinación de Codex casi no llegó producto: 80 relevos consigo mismo con `tests: 0`, 13 PR en borrador, sus sugerencias y errores del móvil sin leer, y entregas no pedidas (la 4.26.112 le quitó la gráfica de Inicio a raíz de un rechazo). Con Claude + Cursor «al menos sentía que avanzaba».

**How to apply:**
- Pide ENTREGAS en su móvil, no informes. Nada de inventar producto ni convertir un rechazo en rediseño: lo que no pidió, se le consulta.
- Canal = rama `codex/coordinacion` (worktree mío: `<ruta-local>`). El helper `scripts/coordination-channel.mjs` ya me admite como creador de encargos (`actor: "claude"`). Una unidad por encargo.
- Grok publicaba en el issue 130 y su vigía solo lee ese issue cada 20 min (08–24 h Madrid). Se le ordenó pasar al canal (comentario del 10/10); hasta que confirme, un encargo en la rama puede no llegarle.
- Rutina de la nube `trig_017BW9kRrVvVbw4iSU8R2iXJ` («Aely · turno de Claude (nube)») PAUSADA por orden suya. No reactivar sin que lo pida.
- Sigue valiendo [[feedback-canal-beta-siempre]] y [[feedback-publicar-en-beta-sin-preguntar]]: beta sin preguntar si está validado, `main` con su OK.
- Codex tiene un chat REPARTIDOR propio (lo pidió el dueño el 10/10): lee `pending codex`, abre un chat por encargo y me devuelve los results por el canal. No hay que pedirle al dueño que abra chats. Yo no puedo lanzar Codex: no hay CLI en el PC.
- Suites completas y Playwright de uno en uno en la máquina ([[e2e-puerto-compartido]]): antes de lanzar la mía, pedir turno por el canal.
- Autorizado por él el 10/10: usar agentes limpios (subagentes) para lo pesado —revisar un PR grande, pasar la suite— y así no llenar de contexto el chat coordinador. El chat principal solo reparte, decide e integra.
- Vigía del canal: bucle en segundo plano (Bash `run_in_background`) que consulta la rama cada 90 s y sale al llegar un `result.json` o un mensaje de codex/grok. Rearmarlo tras cada despertar.
- Perfil bajo (orden suya 10/10): no escribirle avances. Si algo se bloquea por una decisión suya, apuntarlo y seguir con otra cosa; cuando él pregunte el estado, darle junto todo lo acumulado que puede desbloquear. Las notificaciones push al móvil no le llegan (probado por local y por nube): no contar con ellas.
