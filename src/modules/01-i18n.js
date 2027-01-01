function eurParts(n){ if(DISP.oculto) return {sign:"", ent:"••••", dec:"••", sep:numDecSep(), sym:DISP.sym}; const sep=numDecSep(), s=NF.format(Math.abs((n||0)*DISP.k)); const p=s.split(sep); return {sign:n<0?"-":"", ent:p[0], dec:p[1], sep:sep, sym:DISP.sym}; }
/* ============================================================
   i18n — idiomas (ES/EN/CA). t(clave) traduce; si falta, cae al español.
   Fase 1: navegación, Ajustes y onboarding. El resto se irá traduciendo.
   ============================================================ */
let CURLANG = "es";
const LANGS = [["es","Español"],["en","English"],["ca","Català"]];
const LANG = {
  es:{
    tr_monthly_title:"Inversión mensual", tr_monthly_question:"¿Es tu aportación mensual?", tr_monthly_semantic:"Las próximas del mismo plan, cuenta e importe, a principios de mes, se reconocerán solas.", tr_monthly_confirm:"Confirmar inversión", tr_monthly_done:"Aportación confirmada.", tr_monthly_error:"Quizá no se guardó. Vuelve a intentarlo.",
    f_incomeown_action:"Es un traspaso entre mis cuentas",f_incomeown_income:"Contar como ingreso",f_incomeown_income_hint:"Solo cambia esta entrada. La salida se cambia en su ficha.",f_incomeown_peer:"Marcar también la salida de {amount} en {bank}",f_incomeown_done:"Entrada marcada como traspaso.",f_incomeown_income_done:"La entrada cuenta como ingreso.",f_incomeown_partial:"Entrada guardada. Puede que la salida no. Vuelve a intentarlo.",
    f_source_pending:"Guardando cambio…",f_source_unconfirmed:"Puede que no se haya guardado",
    f_source_save_error:"Quizá no se guardó. Vuelve a intentarlo.",f_source_refresh:"Actualizar movimientos",
    f_owntransfer_title:"¿Lo enviaste a otra cuenta tuya?", f_owntransfer_sub:"Han entrado {amount} en {bank}. Si es tu mismo dinero, esta salida no contará como gasto.", f_owntransfer_yes:"Sí, es mi dinero", f_owntransfer_no:"No, es un pago", f_owntransfer_pending:"Guardando tu respuesta…", f_owntransfer_done:"Traspaso confirmado. Ya no cuenta como gasto.", f_owntransfer_rejected:"Guardado. No te lo volveremos a preguntar.", f_owntransfer_error:"Quizá no se guardó. Vuelve a intentarlo.",
    mode_change_reopen:"Cierra y vuelve a abrir la app para terminar el cambio de modo.",
    beta_review_intro:"Revisa lo nuevo. Aprobar una tanda no la publica; su entrega se comprueba aparte.",
    notes_unavailable:"No se han podido comprobar las novedades. Conecta y vuelve a intentarlo.",
    beta_notes_unavailable:"Comprobaciones sin confirmar. Conecta y vuelve a abrir para cargar las de esta versión.", beta_android_app:"app Android", beta_approved_pending:"Aprobada. No necesitas aprobarla otra vez; falta confirmar su entrega.", beta_delivery_pending:"Pendiente de publicar: {x}.", beta_delivery_unknown:"Entrega sin confirmar: {x}.",
    // Archivo109 es: una función retirada no acredita entrega vigente.
    beta_historical_absent:"Referencia histórica: esta función ya no está en la app. Se conserva la decisión anterior; no acredita una entrega ni necesita probarse otra vez.", beta_historical_no_verdict:"Decisión anterior sin confirmar.", beta_historical_failed:"✗ Fallo guardado", beta_historical_ok:"✓ Resultado guardado: va bien", beta_historical_na:"— Resultado guardado: no se pudo probar", beta_historical_note:"Comentario guardado", beta_historical_note_missing:"El comentario anterior no está disponible aquí.",
    beta_historical_rejected:"⛔ Rechazada", beta_historical_approved:"✅ Aprobada",
    beta_historical_no_active:"No hay comprobaciones activas pendientes. Las referencias históricas conservan las decisiones guardadas.", beta_historical_reset_locked:"El reinicio conserva las decisiones históricas y no puede borrarlas.",
    // Archivo109 es: fin de la referencia.
    beta_revoked:"↺ Veredicto retirado", beta_server:"servidor", beta_revision_changed:"El código cambió ({x}). El resultado anterior sigue guardado; prueba esta revisión.", beta_reset_verdicts:"Para empezar de cero, retira antes cada veredicto con «Cambiar de opinión».",
    log_private:"[dato privado omitido]",
    help_create_cash:"Crear el efectivo",
    help_cue_balance_miss:"No encuentro esa cuenta en tu cartera.",
    help_cue_balance:"En {bank} tienes {x}.",
    help_cue_balance_many:"Tienes {n} cuentas en {bank}: míralas en Cartera.",
    help_banks:"Faltan movimientos del banco",
    help_banks_body:"Abre Mis bancos y reconecta si aparece un aviso.\nPulsa Actualizar una vez.\nRevisa el mes y el banco en Gastos; para meses anteriores usa Importar histórico.",
    help_cash:"Gastar en efectivo",
    help_cash_body:"Crea Efectivo en Cartera si aún no existe.\nAbre Apuntar en efectivo e indica la compra y el importe.\nGuarda con Efectivo seleccionado; el cajero no cuenta como compra.",
    help_categories:"Corregir una categoría",
    help_categories_body:"Abre el movimiento en Gastos.\nElige la categoría correcta.\nGuarda y revisa futuras sugerencias antes de aceptarlas.",
    help_debts:"Préstamos y cuotas",
    help_debts_body:"Abre Plan → Deudas.\nAñade el préstamo con su saldo y su cuota.\nVincula cada cobro solo una vez.",
    help_goals:"Ahorrar para una meta",
    help_goals_body:"Abre Plan → Metas.\nCrea la meta e indica el objetivo y la fecha.\nRevisa el ahorro mensual que le asignas.",
    help_history:"Importar histórico",
    help_history_body:"Abre Importar histórico.\nElige el banco y el periodo.\nRevisa cada movimiento antes de importarlo.",
    help_intro:"Escribe o dicta qué quieres hacer.",
    help_limited:"Has llegado al límite temporal de consultas. Las guías siguen disponibles.",
    help_open_accounts:"Abrir cuentas",
    help_open_banks:"Abrir Mis bancos",
    help_open_cash:"Apuntar en efectivo",
    help_open_debts:"Abrir Deudas",
    help_open_expenses:"Abrir Gastos",
    help_open_goals:"Abrir Metas",
    help_open_history:"Abrir Importar histórico",
    help_open_receipts:"Abrir Recibos",
    help_placeholder:"Puedes dictarlo con el micro del teclado",
    help_question:"¿En qué necesitas ayuda?",
    help_receipts:"Recibos del mes",
    help_receipts_body:"Abre Plan → Recibos.\nRevisa lo pendiente y lo cobrado.\nSi falta un cargo antiguo, usa Importar histórico y no lo apuntes dos veces.",
    help_send:"Preguntar",
    help_show_settings:"Mostrar pantalla desde Ajustes",
    help_title:"Pregúntame",
    help_globito:"Pregúntame lo que quieras",
    help_cue_cash:"Sacar del cajero no es gastar. Lo que apuntas es lo que compras luego.",
    help_cue_cash_add:"El efectivo se añade en Cartera → Cuentas. Luego apuntas las compras desde Apuntar.",
    help_cue_goals:"Si estás apartando para una compra, crea una Meta en Plan.",
    help_cue_debts:"Si ya pagas cuotas de un préstamo, revísalas en Deudas.",
    help_cue_banks:"Primero comprueba la conexión en Mis bancos y pulsa Actualizar.",
    help_cue_history:"Para meses anteriores, usa Importar histórico y revisa cada movimiento.",
    help_cue_categories:"Abre el movimiento en Gastos y cambia la categoría; Fuvy la recordará.",
    help_cue_receipts:"En Recibos ves lo pendiente del mes y lo ya cobrado.",
    help_cue_budget_left:"Te quedan {x} de {b} en tu presupuesto actual.",
    help_remote_try:"Probar con más ayuda",
    help_remote_status_on:"OpenAI solo se usa si la guía local no basta y tú pides más ayuda. No cambia el resto de respuestas.",
    help_consent_no:"No, gracias",
    help_consent_yes:"Sí",
    help_consent_body:"Fuvy enviará a OpenAI solo la pregunta que has escrito. Nunca envía saldos ni movimientos. Puedes quitar este permiso en Ajustes.",
    help_consent_title:"¿Usar OpenAI para entender esta pregunta?",
    help_remote_setting:"Más ayuda con OpenAI (solo dudas difíciles)",
    help_remote_setting_hint:"Solo envía la pregunta escrita, nunca tus cifras.",
    help_cue_goals_simple:"Metas está escondido en el modo sencillo. Te lo enseño en Ajustes.",
    help_cue_next_bills_amount:"Te quedan recibos por {x} este mes.",
    help_cue_next_bills_one:"Te queda 1 recibo por {x} este mes.",
    help_cue_end_unknown:"Todavía no puedo calcular cómo acabas el mes.",
    help_cue_budget_over:"Te has pasado {x} del presupuesto actual.",
    help_cue_budget_none:"Aún no hay un presupuesto. Puedes ver el gasto en Gastos.",
    help_cue_next_bills:"Te quedan {n} recibos por {x} este mes.",
    help_cue_next_bills_none:"No veo recibos pendientes este mes.",
    help_cue_budget_unknown:"Presupuesto que te queda: {x}, porque hay un importe que no puedo leer.",
    help_cue_next_bills_unknown:"Recibos pendientes este mes: {n}. Total: {x}, porque hay un importe que no puedo leer.",
    help_cue_end_ok:"Con lo que falta por pagar, en {bank} acabarías el mes con unos {x}.",
    help_cue_end_warn:"Ojo: con lo que falta por pagar, {bank} acabaría en {x}.",
    help_cue_clarify:"¿Cuál de estos temas buscas?",
    help_maybe:"Creo que buscas esto:",
    help_secret:"No escribas números de cuenta ni claves. Pregunta sin esos datos.",
    help_steps_show:"Paso a paso ▾",
    help_steps_hide:"Paso a paso ▴",
    help_try_again:"Probar otra vez",
    help_unavailable:"OpenAI no ha podido responder ahora. La ayuda local sigue disponible.",
    help_unknown:"No lo tengo claro. Elige un tema o explica qué querías hacer.",
    tq_abriendo:"Abriendo…", rp_otra:"Ha cambiado la cartera. Crea la imagen otra vez.",
    help_wait:"Buscando una guía…",
    ch_calc:"Calculado en tu móvil con tus movimientos", ch_mirando:"Mirando tus movimientos…", ch_falla:"No he podido calcularlo. Prueba otra vez.", ch_miro:"Miro tus movimientos",
    ch_que:"¿Qué quieres saber?", ch_escribe:"Escribe o dicta", ch_mas:"Más ayuda", ch_hoy:"hoy",
    ch_q_dinero:"¿En qué se me va el dinero?", ch_q_llego:"¿Llego a fin de mes?", ch_q_semana:"¿Qué me cobran esta semana?", ch_d_titulo:"Tus gastos",
    ch_d_vacio:"Aún no hay gastos apuntados, así que no puedo decirte en qué se te va.", ch_d_vacio_sub:"Sin gastos todavía",
    ch_d_ult:"Tu último mes con gastos", ch_d_sin:"Sin movimientos de ese mes", ch_d_curso:"Este mes, hasta el día {d}", ch_d_medias:"Mes a medias, no lo comparo", ch_d_base:"Desde aquí comparo", ch_d_enero:"Así empezó el año", ch_l_ultimo:"Para el último día", ch_l_apartado:"Los {x} de recibos que faltan ya están apartados.", ch_manana:"mañana", ch_s_el:"el {d}", ch_s_num:"Dos,Tres,Cuatro,Cinco,Seis,Siete,Ocho,Nueve,Diez",
    ch_d_mas:"{x} más que en {m}", ch_d_menos:"{x} menos que en {m}", ch_d_igual:"Igual que en {m}", ch_l_titulo:"Lo que te queda",
    ch_l_pasado:"Te has pasado", ch_l_limite:"De un límite de {x}.", ch_l_sin:"No lo sé: no tienes puesto un límite de gasto.", ch_l_sin_sub:"Ponlo en Inicio y te digo cuánto puedes gastar al día.",
    ch_l_est_no:"No llegas", ch_l_no:"No: ya te has pasado {x} de tu límite.", ch_l_todo:"Tienes todo tu límite apartado: no queda nada para gastar.", ch_l_cero:"Has gastado justo tu límite: ya no te queda nada.", ch_l_acaba:"Tu ciclo acaba ya. Esto es lo que te queda.",
    ch_l_si:"Sí, si gastas {x} al día.", ch_l_ojo:"Por tu límite sí, gastando {x} al día como mucho.", ch_l_rojo:"Ojo: {bank} acabaría en números rojos.", ch_l_justo:"Justo: llegas si gastas {x} al día como mucho.", ch_l_ritmo:"A este ritmo, no. Para llegar, {x} al día como mucho.", ch_l_dia:"Queda un día.",
    ch_l_dias:"Quedan {n} días.", ch_l_hasta:"{x} al día hasta el {d}", ch_l_si_gastas:"Al empezar el día, si gastas {x}", ch_s_titulo:"Próximos 7 días",
    ch_s_lado:"del {a} al {b}", ch_s_est0:"Nada a la vista", ch_s_est1:"Un cargo hasta el {d}", ch_s_est:"{n} cargos hasta el {d}",
    ch_s_uno:"Un cargo de aquí al {d}: {x}.", ch_s_van:"{n} cargos de aquí al {d}: {x} en total.", ch_s_nada:"Nada de aquí al {d}.", ch_s_sin:"No lo sé: aún no tienes recibos ni cuotas apuntados.",
    ch_s_sin_sub:"Apúntalos en Plan y te aviso de lo que viene.", ch_s_tarde1:"Aparte, uno ya debería haberse cobrado. Está en Plan.", ch_s_tarde:"Aparte, {n} ya deberían haberse cobrado. Están en Plan.", ch_s_sindia1:"Uno no tiene día puesto y no lo cuento.",
    ch_s_sindia:"{n} no tienen día puesto y no los cuento.",

    beta_group:"Revisión", beta_collapse:"Encoger", beta_expand:"Desplegar",
    tab_dash:"Inicio", tab_gastos:"Gastos", tab_plan:"Plan", tab_cartera:"Cartera", tab_inv:"Inversiones", tab_patri:"Patrimonio", tab_compartido:"Compartido",
    tab_logros:"Logros",
    v4_hola:"Hola, {n}", v4_hola_anon:"Hola",
    v4_money_total:"Tu dinero en total", v4_of_month:"del mes",
    // INC-0810 es: patrimonio de ahora.
    v4_hist_empty:"Tu histórico empieza hoy", v4_net_first_acc:"Añade tu primera cuenta", v4_net_unknown:"El total actual no está disponible.",
    v42_net_info_title:"Cómo se calcula", v42_net_chart:"Evolución del patrimonio",
    v42_net_i_flows:"Un traspaso resta sin entrada igual a otra cuenta propia en 3 días, enlace a bróker o aporte periódico coincidente. El cajero resta sin cuenta o bolsillo de efectivo.",
    v42_this_month:"Este mes", v42_remaining:"Te quedan", v42_cycle_under_one:"<1\u00a0%",
    v42_net_missing:"Todavía no hay gráfica: los datos empiezan hoy. Mañana ya aparecerá.", v42_net_falta:"Falta el saldo de {bank}.", v42_net_falta_n:"{n} bancos", v42_net_bien:"Añade tu piso o tu coche", v42_net_nobien:"No tengo",
    v42_net_i_accounts:"Cuentas", v42_net_i_accounts_v:"movimientos reales desde {day}", v42_net_i_accounts_later:" (alguna desde más tarde)",
    v42_net_i_kept_inv:"Inversiones", v42_net_i_kept_assets:"Bienes", v42_net_i_kept_manual:"Cuentas manuales", v42_net_i_and:" y ", v42_net_i_kept_v:"valor conocido mantenido", v42_net_i_bridge:"Desde el {day}", v42_net_i_bridge_v:"{what}: sin datos hasta hoy, la línea va recta",
    v42_net_i_debts:"Deudas", v42_net_i_debts_est:"según sus cuotas", v42_net_i_debts_kept:"saldo actual mantenido", v42_net_i_debts_mixed:"según sus cuotas; alguna, saldo actual", v42_net_i_debts_norate:"; las cuotas sin tipo de interés se cuentan enteras como capital", v42_net_i_debts_badrate:"; un tipo de interés que no cuadra con su cuota se ignora", v42_net_i_ok:"Entendido", v42_net_i_share:"Cuentas compartidas", v42_net_i_share_v:"solo tu parte del saldo y de sus movimientos", v42_net_i_share_legacy:"; los antiguos de {bank}, como dijiste en la ficha de la cuenta", v42_net_i_share_unsplit:"; los movimientos antiguos de {bank} no dicen de qué cuenta salieron y cuentan enteros",
    v42_range_1m:"1M", v42_range_3m:"3M", v42_range_6m:"6M", v42_range_1y:"1A", v42_range_all:"Todo",
    v42_net_cmp_up:"{x} más que {when}", v42_net_cmp_down:"{x} menos que {when}", v42_net_cmp_same:"Igual que {when}", v42_net_cmp_none:"Aún sin datos para comparar", v42_net_tap:"Toca para verlos",
    v42_net_when_1:"el mes pasado", v42_net_when_n:"hace {n} meses", v42_net_when_12:"hace un año", v42_net_i_cmp:"Comparación", v42_net_i_cmp_1m:"frente al mismo día del mes pasado", v42_net_i_cmp_n:"frente al mismo día de hace {n} meses", v42_net_i_cmp_12:"frente al mismo día de hace un año", v42_net_i_cmp_all:"desde el principio",
    v42_this_cycle:"Este ciclo", v42_cycle_over:"Te has pasado {x}", v42_cycle_start:"Ciclo recién empezado", v42_cycle_comfort:"Vas sobrado", v42_cycle_good:"Vas bien", v42_cycle_tight:"Vas justito", v42_cycle_slow:"Toca frenar un poco", v42_cycle_of:"libres de {x}", v42_cycle_excess_of:"de más · límite {x}", v42_cycle_daily:"{x} al día", v42_cycle_day:"durante 1 día", v42_cycle_days:"durante {n} días",
    // INC-0810 es: fin del patrimonio de ahora.
    v4_nobud_t:"Ponle un presupuesto", v4_nobud_p:"Sin un tope al mes no se puede saber cuánto te queda.", v4_nobud_cta:"Ponle un presupuesto", v4_noup_row:"Tus recibos saldrán aquí", v4_recent_first:"Apunta tu primer gasto", v4_noup_cta:"Conecta tu banco", v4_nogoal_t:"Ponte una meta de ahorro",
    v4_upcoming:"Próximos cargos", v4_upcoming_in:"En {mes}", v4_upcoming_in_v:"En {mes}", 
    v4_payment_pending:"Por confirmar",
    v4_payment_pending_hint:"No suma en lo que queda por pagar.",
    v4_payment_mixed_hint:"Los traspasos no suman en lo que queda por pagar.",
    v4_payment_all_except_one:"Todo pagado, salvo {n} cargo por confirmar.", v4_payment_all_except:"Todo pagado, salvo {n} cargos por confirmar.",
    v4_plan_transfers:"Traspasos previstos", f_link_unconfirmed:"{name} · sin confirmar",
    v4_charge_actual:"Cargo {x}", v4_charge_expected:"Previsto {x}",
    v4_your_goals:"Tus metas", v4_recent:"Últimos movimientos",     v4_all:"Ver todo ›", v4_plan_title:"Tu plan del mes", v4_plan_recibos:"Recibos", v4_plan_deudas:"Deudas", v4_plan_metas:"Metas",
    v4_plan_left:"Queda por pagar en {month}",
    v4_plan_state_ok_h:"Vas bien este mes", v4_plan_state_warn_h:"Ojo este mes", v4_plan_state_bad_h:"Este mes se queda corto",
    v4_plan_state_ok:"Recibos que salen de {bank}: {left}. El día {day} te quedarían {min}, sin contar tus compras.",
    v4_plan_state_warn:"Vas justo. Recibos que salen de {bank}: {left}. El día {day} te quedarían {min}, sin contar tus compras.", v4_plan_state_ok_noday:"Recibos que salen de {bank}: {left}. Te quedarían {min}, sin contar tus compras.", v4_plan_state_warn_noday:"Vas justo. Recibos que salen de {bank}: {left}. Te quedarían {min}, sin contar tus compras.", v4_plan_state_left:"Te quedan {left} de recibos.",
    v4_plan_state_all_paid:"Ya has pagado todos los recibos de este mes; tienes {x} en {bank}.",
    v4_plan_state_all_paid_nobank:"Ya has pagado todos los recibos de este mes.",
    v4_plan_state_none:"Aún no hay recibos este mes.",
    v4_plan_biggest:"El cargo más grande: {name} · {amount}",
    v4_aun_saldra:"Lo que aún saldrá", v4_aun_saldra_empty:"Nada por pagar este mes.",
    v4_aun_entrara:"Lo que aún entrará",
    v4_paid_fold:"Ya has pagado {n} recibos · {amount}", v4_paid_fold_one:"Ya has pagado 1 recibo · {amount}",
    v4s_plan_left_title:"Lo que te queda por pagar", v4s_change_bills:"Cambiar mis recibos",
    v4s_row_from:"sale de {bank}", v4s_row_debt:"la cuota de {name}", v4s_row_income:"te entra en {bank}", v4s_row_to:"traspaso a {bank}", v4s_row_invest:"para invertir en {bank}",
    pr6_por_pagar:"Por pagar", pr6_ojo_ocultar:"Ocultar importes", pr6_ojo_ver:"Enseñar importes",
    v4_ver_mas:"Ver más · {n}", v4_ver_menos:"Ver menos",
    // Plan › Recibos v6 (SPEC docs/design/plan-recibos): una línea útil o nada.
    pr6_revisar:"Por revisar", pr6_ya_pagados:"Ya pagados", pr6_todos:"Todos", pr6_ver_los:"Ver los {n}",
    pr6_count:"{n} recibos", pr6_count_one:"1 recibo", pr6_count_week:"{n} esta semana", pr6_all_paid:"Todo pagado", pr6_nada:"Nada por pagar este mes",
    pr6_llega:"Te llega", pr6_falta:"Faltan {x}", pr6_no_llegado:"No ha llegado",
    pr6_hoy:"hoy", pr6_manana:"mañana", pr6_en_dias:"en {n} días", pr6_tocaba_ayer:"tocaba ayer", pr6_tocaba:"tocaba hace {n} días",
    pr6_cargo_de:"cargo de {bank}", pr6_se_cobra:"Se cobra el {d} · {bank}", pr6_se_cobra_v:"Se cobra el {d} · {bank}", pr6_este_ano:"Este año {x}",
    pr6_ya_pagado_btn:"Ya está pagado", pr6_no_es_este:"No es este recibo", pr6_es_este:"Sí, es este", pr6_ya_llego:"Ya llegó: es este cargo", pr6_editar:"Editar",
    pr6_cual_cargo:"¿Cuál es el cargo?", pr6_con_cual:"¿Con cuál se pagó?", pr6_buscar_cargo:"Buscar por nombre o importe",
    pr6_otros_cargos:"Otros cargos de {bank}", pr6_menos_cargos:"Menos cargos", pr6_sin_cargos:"Sin cargos de {bank} este mes", pr6_pend_banco:"Pendiente del banco · podrás elegirlo al confirmarse",pr6_pend_tocar:"Pendiente del banco · tócalo para darlo por pagado",pr6_sin_resultados:"Nada con «{q}»",
    pr6_aun_no:"Aún no se ha cobrado", pr6_marcar_a_mano:"Lo pagué de otra forma", pr6_a_mano:"Marcado a mano", pr6_a_mano_sub:"marcado a mano", pr6_a_mano_toast:"{name} marcado a mano", pr6_desmarcar:"Desmarcar", pr6_a_pagados_toast:"{name} pasa a Ya pagados", pr6_undo_cambio:"No se pudo deshacer: ha cambiado mientras tanto", pr6_pagado_toast:"{name} pagado", pr6_vuelve_toast:"{name} vuelve a Por pagar", pr6_revisar_toast:"{name} pasa a Por revisar", pr6_sin_cargo:"Sin cargo del banco", pr6_link_fail:"No se ha unido el cargo. Vuelve a intentarlo.",
    pr6_fantasma:"Hace {n} meses que no se cobra", pr6_ha_subido:"Ha subido {x}", pr6_esperabas:"Esperabas {x}",
    pr6_nota_late:"Tocaba el {d} y no ha llegado", pr6_nota_diff:"Cobró {x} · esperabas {y}", pr6_nota_up:"Antes {x}",
    pr6_solo_mes:"Solo este mes", pr6_desde_ahora:"Desde ahora", pr6_actualizar:"Actualizar precio", pr6_sigue:"Sigue activo",
    pr6_ya_no:"Ya no lo tengo", pr6_seguro_borrar:"¿Seguro? Borrar", pr6_baja:"Cómo darte de baja en {name}",
    pr6_manana_btn:"Recuérdamelo mañana", pr6_manana_toast:"{name}: te lo recuerdo mañana",
    pr6_pausar:"Pausar", pr6_hasta:"Hasta {m}", pr6_reanudar:"Reanudar", pr6_pausado_hasta:"pausado hasta {m}", pr6_este_mes_no:"este mes no",
    pr6_pausado_toast:"{name} pausado hasta {m}", pr6_pausa_mes_toast:"{name}: este mes no", pr6_reanudado_toast:"{name} reanudado",
    pr6_precio_toast:"{name}: ahora {x}",
    pr6_llega_t:"¿Te llega?", pr6_te_faltan:"te faltan", pr6_justo:"lo más justo, el {d}", pr6_justo_hoy:"lo más justo, hoy", pr6_justo_sin:"lo más justo",
    pr6_tienes_hoy:"Tienes hoy", pr6_faltan_recibos:"Recibos que faltan", pr6_parte_otros:"Parte de otros", pr6_dia_n:"{name} · día {d}",
    pr6_pasa:"Pasa {x} a {bank} antes del {d}", pr6_pasa_hoy:"Pasa {x} a {bank} hoy", pr6_pasa_sin:"Pasa {x} a {bank}",
    pr6_enlazado_x:"Unido · {x}", pr6_enlazado:"Unido", pr6_enlazado_d:"Unido al cargo del {d}", pr6_ver_deuda:"Ver en Deudas", pr6_deuda_mas:"El banco cobró {x} más que la cuota.", pr6_deuda_menos:"El banco cobró {x} menos que la cuota.", pr6_parcial:"Pagado {a} de {b}", pr6_parcial_falta:"faltan {c}", pr6_es_cuota:"Sí, es la cuota", pr6_cuota_a:"Cambiar la cuota a {x}", pr6_cuota_a_t:"¿Cambiar la cuota a {x}?", pr6_cuota_a_s:"Cambia el total o el plazo de la deuda.", pr6_cuota_a_ok:"Cambiar", pr6_deuda_sin_dia:"La cuota no tiene día de cargo.", pr6_deuda_sin_banco:"Aún no está en el extracto del banco.",
    pr6_de_una_vez:"De una vez", pr6_a_plazos:"A plazos", pr6_meses_n:"{n} meses", pr6_meses:"Meses", pr6_meses_min:"De 2 a 120 meses", pr6_entrada:"Entrada", pr6_entrada_x:"Entrada {x}", pr6_cuota_hasta:"Sin intereses, hasta {d}", pr6_al_mes:"{x}/mes", pr6_plazos_que:"¿Qué compras?", pr6_crear_deuda:"Crear la deuda", pr6_colchon:"Colchón tras el gasto", pr6_colchon_de:"{bank} · mín. {x}",
    pr6_si_gasto:"¿Y si gasto…?", pr6_importe:"Importe", pr6_si_llega:"Llega · te quedan {x}", pr6_no_llega:"No llega · faltan {x}",
    pr6_entra_en:"entra en {bank}", pr6_dia:"día {d}", pr6_dia_menos:"Un día antes", pr6_dia_mas:"Un día después",
    pr6_sin_restar:"Pagado, aún sin restar del saldo", pr6_ya_restado:"Sin cobrar, ya restado del saldo", pr6_fresh_now:"saldo de ahora", pr6_fresh_min:"saldo de hace {n} min", pr6_fresh_h:"saldo de hace {n} h", pr6_fresh_ayer:"saldo de ayer", pr6_fresh_d:"saldo de hace {n} días", pr6_fresh_fecha:"saldo del {x}",
    // Plan › Recibos v6, tanda 6: resumen del mes cerrado, vista del mes siguiente y primer uso.
    pr6c_titulo:"{mes} cerrado", pr6c_total:"{x} en recibos", pr6c_vs:"{d} frente a {mes}", pr6c_vs_sin_datos:"Frente a {mes}: sin datos de {largo}", pr6c_vs_sin_recibos:"Frente a {mes}: sin recibos en {largo}", pr6c_igual:"igual que {mes}",
    pr6c_sube:"{name}, más que {mes}", pr6c_subio:"{name} subió", pr6c_bajo:"{name} bajó", pr6c_no_llegaron:"Recibos que no llegaron", pr6c_cerrar:"Cerrar el resumen",
    pr6_se_van:"Se te van en {month}", pr6_nada_sig:"Nada previsto en {month}",
    pr6_onb_n:"{n} cargos que se repiten", pr6_onb_1:"1 cargo que se repite", pr6_onb_en:"en {x}", pr6_onb_vacio:"Aún no tienes recibos", pr6_empezar:"Empezar", pr6_add_vacio:"Añadir un recibo",
    pr6_imp_t:"{n} de {m} son recibos", pr6_imp_quitar:"Quitar todos", pr6_imp_marcar:"Marcar todos", pr6_imp_add:"Añadir {n} recibos", pr6_imp_add1:"Añadir 1 recibo", pr6_imp_ninguno:"Ninguno",
    pr6_imp_toast:"{n} recibos añadidos", pr6_imp_toast1:"1 recibo añadido",
    // Plan › Recibos v6, tanda 4: añadir y editar por pasos (SPEC §7).
    rp4_t_name:"¿Qué recibo es?", rp4_name_ph:"Netflix, luz, alquiler…", rp4_visto:"Visto en tu banco", rp4_dia:"día", rp4_dup:"Ya tienes «{name}»", rp4_dup_dia:"{x} el día {d}", rp4_dup_ver:"Ver ese", pr6_cuota:"cuota",
    rp4_t_amount:"¿Cuánto es?", rp4_variable:"Cambia cada mes", rp4_t_when:"¿Cuándo se cobra?", rp4_once:"Solo una vez", rp4_split:"En varios pagos",
    rp4_otro_pago:"Otro pago", rp4_quitar_pago:"Quitar este pago", rp4_dia_menos:"Un día antes", rp4_dia_mas:"Un día después", rp4_dia_n:"día {d}",
    rp4_importe_pago:"Importe del pago {n}", rp4_t_account:"¿De qué cuenta sale?", rp4_t_sum:"¿Todo bien?", rp4_t_edit:"Editar recibo",
    rp4_r_name:"Nombre", rp4_r_amount:"Importe", rp4_r_day:"Día", rp4_r_date:"Fecha", rp4_r_pays:"Pagos", rp4_r_account:"Cuenta",
    rp4_en_pagos:"{x} en {n} pagos", rp4_una_vez:"una sola vez", rp4_solo_mes:"Solo {m}", rp4_scope:"Cuándo se aplica", rp4_mes_cobra:"Este mes se cobra {x}", rp4_mes_pagado:"{m} ya está pagado",
    rp4_next:"Siguiente", rp4_add:"Añadir recibo", rp4_listo:"Listo", rp4_guardar:"Guardar", rp4_cerrar:"Cerrar",
    rp4_saved:"{name} actualizado", rp4_saved_mes:"{name}: solo este mes", rp4_baja_antes:"Antes, date de baja en {name}",
    rp4_s_luz:"Luz", rp4_s_agua:"Agua", rp4_s_gas:"Gas", rp4_s_internet:"Internet", rp4_s_movil:"Móvil", rp4_s_alquiler:"Alquiler",
    rp4_s_seguro:"Seguro", rp4_s_gimnasio:"Gimnasio", rp4_s_netflix:"Netflix", rp4_s_spotify:"Spotify", rp4_s_hacienda:"Hacienda", rp4_s_comunidad:"Comunidad",
    v4_gastos_title:"Tus gastos",
    v4_gastos_cat_limit:"límite {x}",
    g_cat_budget_title:"Límite en {cat}", g_cat_budget_sub:"Orientativo: no cambia tu presupuesto. Vacío o 0 = sin límite.",
    g_cat_budget_clear:"Quitar límite",
    v4_cartera_title:"Tu cartera", v4_cuentas:"Tus cuentas", v4_connect_accounts:"Conectar cuentas", v4_inversiones:"Tus inversiones", v4_inv_positions:"{n} posiciones", v4_inv_position:"1 posición",
    v4_sync_banks:"Sincronizar bancos", v4_sync_banks_done:"✓ Bancos sincronizados",
    v4_sync_broker_ok:"📈 {b} al día", v4_sync_broker_sin_efectivo:"{b}: efectivo no leído, se conserva el anterior", v4_sync_brokers_ok:"📈 Brókers al día", v4_sync_broker_exp:"⚠ {b}: sesión caducada · reconecta en Ajustes → Bancos", v4_tr_inv_exp:"⚠ Inversiones de Trade Republic: sesión caducada", v4_tr_bk_exp:"⚠ Cuenta de Trade Republic: hay que reconectarla",
    ap_bank:"Banco", ap_bank_none:"Sin banco", ap_date:"Fecha",
    cal_today:"Hoy", cal_prev:"Mes anterior", cal_next:"Mes siguiente",
    bk_soon_sub:"El banco pide renovar el permiso cada pocos meses. Si caduca, saldo y movimientos dejan de actualizarse.", bk_soon_cta:"Renovar el permiso de {bank}",
    bk_issue:"{bank} necesita tu permiso", bk_issue_sub:"El permiso de lectura caducó (obligatorio cada pocos meses): el saldo puede estar desfasado. Un toque y listo.",
    bk_issue_cta:"Reconectar {bank}",
    // Aviso al sincronizar con algún banco caído (petición 2026-07-24): sale como notificación de
    // verdad y al tocarla lleva a Cartera → Mis bancos, que era lo que no se encontraba.
    bk_notif_title:"Un banco necesita que lo reconectes",
    bk_notif_one:"{bank} pide permiso otra vez · toca para ver el aviso",
    bk_notif_noacct:"{bank} está enlazado pero sin cuentas · toca para ver el aviso",
    bk_notif_n:"{n} bancos necesitan que los reconectes · toca para verlos",
    bk_tr_notif_title:"Inversiones de Trade Republic desconectadas",
    bk_tr_notif_body:"La sesión caducó · toca para ver el aviso en Cartera",
    bk_issue_pending:"{bank} se quedó a medio conectar", bk_issue_pending_sub:"Empezaste a conectarlo pero el banco no llegó a dar el permiso, así que no trae ni saldo ni movimientos. Vuelve a intentarlo desde aquí.", bk_notif_pending:"{bank} no llegó a conectarse · toca para terminar",
    bk_issue_corto:"{bank} se ha desconectado", bk_issue_corto_sub:"La renovación no llegó a terminar: no trae saldo ni movimientos hasta que lo reconectes.", bk_noren:"No se ha renovado. Sigue funcionando hasta el día {x}",
    bk_issue_noacct:"{bank} está conectado a medias", bk_issue_noacct_sub:"El enlace existe pero el banco no da ninguna cuenta. Vuelve a conectarlo y elige las cuentas que quieres ver.",
    bs_dead:"Sesión caducada", bs_cta:"Reconectar", bs_aria:"{broker}: sesión caducada, último dato {x}. Reconectar",
    bs_aria_0:"{broker}: sesión caducada. Reconectar", bk_mi_notif_title:"MyInvestor está desconectado",
    bk_tr_ob:"Trade Republic (banco): permiso caducado",
    bk_tr_ob_noacct:"Trade Republic (banco): no devuelve ninguna cuenta",
    bk_tr_ob_sub:"Conexión de banco: trae tus compras con tarjeta. No afecta a tus posiciones ni al efectivo.",
    bk_tr_ob_cta:"Renovar el permiso del banco",
    bk_tr_ob_btn:"Renovar",
    ini_bank_issue_many:"{n} bancos necesitan atención", ini_bank_issue_cta:"Revisar", ses_cerrada:"Se ha cerrado tu sesión", ses_cerrada_bancos:"Entra otra vez y tus bancos vuelven.", ses_entrar:"Entrar",
    v4_acc_locked:"El saldo de las cuentas conectadas lo trae el banco solo; el nombre y el rol sí puedes cambiarlos.",
    v4_sel_partial:"Seleccionado", v4_edit_goods:"Editar bienes",
    goods_add:"Añadir bien", goods_name:"Nombre del bien", goods_value:"Valor en euros", goods_home:"Vivienda", goods_car:"Vehículo", goods_invalid:"Escribe un nombre y un valor válido, con hasta dos decimales.", goods_delete:"Borrar bien", goods_delete_q:"¿Borrar {name}?", goods_delete_sub:"Dejará de contar en el patrimonio. No se borran cuentas ni movimientos.",
    v4_debts_foot_a:"Deudas", v4_debts_foot_b:"ya descontadas",
    v4_apuntar:"Apuntar", v4_gasto:"Gasto", v4_ingreso:"Ingreso", 
    v4_apuntar_need:"Pon un importe 🙂", v4_apuntar_ok:"✓ Gasto apuntado", v4_apuntar_ok_in:"✓ Ingreso apuntado",
    v4_back:"Volver",
    v4_debts_ends:"acabas en {d}", v4_amort_now:"Amortizar ahora",
    v4_debt_party_1:"🎉 {name}: ¡ÚLTIMA cuota este mes ({x})!", v4_debt_party_sub:"Después, {x}/mes libres para ti.",
    v4_goals_hero:"Ahorrado en metas", v4_goal_new:"Nueva meta de ahorro",
    v4_set_profile_sync:"sincronizado ✓", v4_set_profile_local:"en este dispositivo",
    v4_set_appear:"Apariencia", v4_set_easy:"Para empezar fácil",
    v4_set_money:"Dinero",
    v4_set_g_look:"Cómo se ve", v4_set_g_money:"Dinero y bancos", v4_set_g_data:"Datos", v4_set_g_account:"Cuenta y privacidad",
    v4_set_tour:"Ver el tutorial",
   hv_copied:"Valores copiados", hv_copy_fail:"No se pudieron copiar",
    v4_moved_cat:"Movido a {cat}", v4_cuota_confirmada:"Confirmada como cuota de {name}", 
    v4_exp_del:"Borrar", v4_exp_del_q:"¿Borrar «{name}»?", v4_exp_del_sub:"Podrás recuperarlo durante 5 segundos.",
    f_amount_aria:"Importe", f_concept_ph:"Añade el concepto", f_cat:"Categoría",
    f_cat_all:"Todas ›", f_kb_done:"Listo", f_cat_all_title:"Todas las categorías", f_meta_cash:"Efectivo", 
    f_cta_add:"Apuntar {x}", f_cta_add_in:"Apuntar ingreso de {x}", f_autosaved:"Guardado ✓", f_del:"Borrar gasto", f_del_in:"Borrar ingreso",
    f_note_row:"Nota", f_debt_row:"Es la cuota de una deuda", f_no:"No",
    f_adj_recibo:"Recibo", f_adj_deuda:"Deuda", f_adj_meta:"Meta", f_adj_retirada:"Retirada",
    f_receipt_row:"Paga un recibo", f_receipt_hint:"Elige el recibo que paga este cargo. Puedes deshacerlo.",
    f_receipt_none:"Ningún recibo por pagar de ese mes encaja con este cargo.", f_receipt_diag:"Copiar datos para pedir ayuda",
    f_receipt_confirm:"Confirmar pago de {name}", f_receipt_confirm_sub:"Cargo: {merchant} · {amount} · {bank} · {date}. Previsto: {expected} · {planned}. Confirma solo si paga el recibo entero, aunque cambie el importe; si es una parte, cancela. Contará en el Plan, no en tu presupuesto.",
    f_receipt_yes:"Confirmar pago completo", f_receipt_unlink:"Quitar del recibo",
    f_receipt_cede:"Sustituye al cargo de {merchant} del {date}.",
    f_receipt_possible_same:"Puede ser el mismo cargo que {name} del {date}", f_receipt_other_payment:"Es otro pago",
    f_recibo_marca:"Es el cargo de tu recibo «{name}»: ya cuenta en el Plan y aquí no suma.", f_recibo_quiza:"Parece el cargo de tu recibo «{name}» y aquí no suma. ¿No lo es? Dilo y contará.", f_recibo_no:"No es este recibo", f_recibo_si:"Sí, es este recibo",
    f_locked_toast:"El banco fija el importe, la cuenta y si entra o sale dinero. La categoría sí se puede corregir aquí.",
    f_withdraw_action:"Es una retirada de efectivo",
    f_withdraw_title:"¿Es una retirada de efectivo?",
    f_withdraw_sub:"Estos {x} pasarán a Traspaso y no contarán como gasto. Tu efectivo no cambia.",
    f_withdraw_ok:"Marcar como traspaso",
    f_withdraw_pending:"Guardando la retirada…",
    f_withdraw_done:"Traspaso: no cuenta como gasto.",f_traspaso_derivado:"Traspaso entre tus cuentas: no cuenta.",f_traspaso_no:"No es un traspaso",f_dividendo:"Dividendo reinvertido: entró y salió el mismo importe. No cuenta.",f_dividendo_no:"No es un dividendo",f_dividendo_sigue:"Vuelve a contar en {cat}", f_dividendo_si:"¿Es un dividendo reinvertido?",
    f_tarjeta_q:"¿Es el pago de tu tarjeta?", f_tarjeta_sub:"Las compras con tarjeta ya cuentan una a una.", f_tarjeta_si:"Sí, es el pago", f_tarjeta_no:"No es esto",
    f_tarjeta_seguro:"Es el pago de tu tarjeta: no suma, porque sus compras ya cuentan. Si lleva intereses, tampoco se cuentan.",
    f_withdraw_unconfirmed:"Puede que no se haya guardado",
    f_withdraw_error:"Puede que no se haya guardado. Actualiza los movimientos y vuelve a intentarlo.",
    f_withdraw_cash_limit:"Esto no suma en tu efectivo. Apúntalo a mano en Cartera.",
    f_withdraw_receipt_blocked:"Este cargo paga un recibo. Primero toca «Quitar del recibo».",
    f_withdraw_receipt_pending:"Espera a que se guarde la retirada.",
    f_withdraw_receipt_undone:"Retirada guardada. Se ha quitado del recibo, que vuelve a estar por pagar.",
    f_fx_eq:"= {x} con el cambio del {date}", f_undo_deleted:"Gasto borrado", f_undo:"Deshacer",
    // Concepto del movimiento (petición del padre 2026-07-24: «solo salía el título y tenía que
    // ir al banco todo el rato para saber lo que era»).
    v4_exp_note:"Concepto", v4_exp_note_ph:"De qué era (ej. cena del sábado)",
    v4_budget_sheet:"Tu presupuesto del mes", v4_budget_sheet_h:"Solo el día a día: súper, bares, caprichos. Los recibos van aparte.",
    v4_budget_usar:"Usar {x}", v4_budget_sug_s:"Sueldos {x}", v4_budget_sug_r:"recibos {x}", v4_budget_sug_d:"deudas {x}",
    desp_t:"Te he guardado {x}", desp_s:"Te sobran con recibos, deudas, metas y ahorro ya apartados", desp_mas:"Ya descontados los {x} de más", desp_tapa:"Puedo tapar {x}", desp_falta:"Seguirás {x} por encima", desp_justo:"Te quedas justo en el límite", desp_usar:"Usarlos", desp_guardo:"Esta me la guardo:\nes para tus recibos", desp_linea:"Con lo de la despensa", desp_hecho:"{x} más para gastar", desp_tapado:"{x} tapados",
    // Estas tres estaban SOLO en inglés y catalán: en castellano (el idioma de la casa) la app
    // pintaba la clave pelada «tb_removed» / «tb_nodel» en el toast (bug encontrado 2026-07-24
    // por el test de claves i18n).
    st_mode_hint:"Plan solo con recibos: sin deudas ni metas.",
    settings:"Ajustes", language:"Idioma", theme:"Tema de color", currency:"Moneda en pantalla",
    save:"Guardar", backup:"Copia de seguridad", st_imports:"Importaciones",
    st_export_data:"Descargar mis datos", st_export_data_row:"Descargar mis datos",
    st_export_data_hint:"Genera un fichero JSON con tu cartera, gastos, deudas, metas y hogar. No incluye contraseñas ni tokens.",
    st_export_data_confirm:"Se descargará un fichero JSON con todos tus datos de la app (cuentas, gastos, deudas, metas, hogar…). No lleva contraseñas ni tokens de sesión.",
    st_export_data_ok:"⬇️ Descargar", st_export_data_done:"✓ Copia descargada",
    st_exp_nosave:"Este dispositivo no ha podido guardar los últimos movimientos. Podrían faltar al reabrir la app.",
    eb_title:"Algo se ha torcido", eb_msg:"La app ha tenido un error al dibujar. Tus datos están a salvo. Descarga una copia por si acaso y recarga.", eb_export:"⬇️ Descargar copia de seguridad", eb_export_fail:"No se pudo descargar la copia. Recarga y prueba otra vez.", err_generic:"No ha salido bien. Prueba otra vez.", err_offline:"Sin conexión. Prueba otra vez.", err_login:"Correo o contraseña incorrectos.", err_pass:"Contraseña incorrecta.", err_registered:"Ese correo ya tiene cuenta.", err_unconfirmed:"Confirma el correo antes de entrar.", err_signup_off:"Las altas están cerradas por ahora.", err_ratelimit:"Demasiados intentos. Espera unos minutos y prueba otra vez.", err_captcha:"No se ha podido comprobar que no eres un robot. Prueba otra vez.", err_cloud_off:"Nube no disponible.", err_cloud_format:"La nube trae datos raros: se quedan los de este móvil.", err_cloud_pull:"No se ha podido traer lo de la nube. Lo de este móvil sigue aquí.", au_bio_need:"Configura primero la huella o el bloqueo de pantalla del móvil.", au_bio_nosupport:"Este móvil no permite usar la huella aquí.", pr_no_tickers:"Ninguna inversión tiene precio automático.", pr_login:"Inicia sesión para actualizar precios.", pr_updating:"Actualizando precios…", pr_none:"No han llegado precios. Prueba más tarde.", nav_aria:"Navegación", eb_reload:"🔄 Recargar la app",
    off_pill:"📴 Sin conexión · se guarda en este dispositivo",
    upd_ready:"✨ Nueva versión · toca para actualizar",
    upd_downloading:"⬇️ Descargando versión nueva…",
    upd_notif:"Hay una actualización (v{v}) lista. Toca para instalarla.",
    upd_notif_web:"Hay una versión nueva de la app. Toca el botón de arriba para actualizar.",
    upd_notif_apk:"Hay una app nueva (v{v}). Toca el botón de arriba para instalarla.",
    apk_ready:"⬇️ App {v} lista · toca para instalar", apk_downloading:"Descargando la actualización… se abrirá el instalador", apk_perm:"Permite «instalar apps desconocidas» a Fuvy y vuelve a tocar el botón",
    // El porqué de que la app no se actualice sola: antes este camino se callaba y «no pasaba nada».
    apk_why_noapp:"Instalar la app solo se puede desde la app de Android", apk_why_oldapk:"La app que tienes instalada no sabe actualizarse sola: instala la última a mano una vez",
    apk_why_manifest:"El canal {ch} no dice qué app hay publicada", apk_why_noinfo:"No se puede leer qué versión de la app tienes instalada", apk_why_play:"Las actualizaciones de la app llegan por Google Play",
    apk_why_state:"app: canal {ch} ofrece la {want}, tienes la {have}", apk_ch_beta:"pruebas", apk_ch_stable:"estable",
    ob_signup:"Crear cuenta nueva",
    st_notifs:"Notificaciones", st_simple_lbl:"Modo sencillo",
    st_search_ph:"Buscar en ajustes…", st_search_none:"Nada con ese nombre. Prueba con «tema», «banco», «copia»…",
    st_updates:"Actualizaciones", st_update:"Buscar actualización",
    st_up_ok:"✓ Estás a la última", ota_sin_firma:"Actualización sin firma: no se instala", st_up_applying:"⬇️ Actualizando a la v{v}… la app se recarga sola en unos segundos", st_up_apk:"⬇️ App {v} disponible · descargando, se abrirá el instalador",
    st_widget_hint:"📱 Widget: mantén pulsado el escritorio → Widgets → Fuvy. Verás el gasto del mes y lo que te queda.",
    st_news:"Novedades", st_news_row:"Ver novedades",
    st_feedback:"Enviar sugerencia o error", st_shared:"Hogar y gastos compartidos",
    st_telemetry:"Enviar diagnóstico y uso", st_telemetry_hint:"Errores y pantallas usadas, sin importes ni comercios. Apágalo y no se envía nada.",
    st_account:"Tu cuenta", st_privacy:"Privacidad y datos", st_delete_acc:"Borrar mi cuenta",
    st_delete_acc_sub:"Se borrarán todos tus datos en la nube (gastos, cuentas, inversiones…). No se puede deshacer.",
    st_delete_acc_ok:"Sí, borrar todo", st_delete_acc_pwd:"Confirma con tu contraseña",
    st_delete_acc_pwd_sub:"Por seguridad, escribe la contraseña de tu cuenta de Fuvy.",
    st_delete_acc_done:"✓ Cuenta borrada · datos eliminados",
    st_delete_acc_members:"✕ Compartes tu cartera con otra persona. Deja de compartirla antes de borrar la cuenta.",
    st_sync_conflict:"⚠ Otro dispositivo guardó cambios antes: se ha recargado la versión de la nube",
    wn_title:"Novedades", wn_current:"tu versión",
    wn_older:"Ver {n} versiones anteriores",
    wn_fb_title:"💬 ¿Algo que contar?", wn_fb_hint:"Sugerencias o errores: quedan guardados y llegan con tu versión.",
    wn_fb_ph:"Escribe la sugerencia o el error que has visto…", wn_fb_send:"Enviar", wn_fb_sent:"✓ Apuntado y enviado", wn_fb_offline:"✓ Apuntado en tus notas (no se pudo enviar; se queda guardado)",
    av_title:"Contar un problema", av_kw:"fallo error aviso avisos sugerencia idea",
    av_hint:"Llega con tu versión. Elige qué pasa y, si quieres, cuéntalo.", av_hint_mov:"Se envía con los datos de este movimiento. Elige qué pasa y, si quieres, cuéntalo.",
    av_hint_sin:"Se envía sin los datos del movimiento: la cartera es de otra persona.",
    av_que:"¿Qué pasa?", av_falta:"Falta un movimiento", av_sobra:"Sobra un movimiento", av_repetido:"Está repetido", av_importe:"Importe mal", av_ajeno:"Datos que no son míos", av_carga:"No carga", av_idea:"Una idea", av_otra:"Otra cosa",
    av_ph:"Cuéntalo si quieres…", av_sent:"✓ Enviado", av_saved:"Guardado. Se enviará en cuanto se pueda.", av_full:"No se pudo guardar: no queda sitio en este móvil.",
    av_mine:"Tus avisos", av_st_wait:"Pendiente de enviar", av_st_sent:"Enviado", av_st_fixed:"Arreglado en la versión {v}", av_ask:"¿Te va ya?", av_yes:"Sí", av_no:"No", av_va:"Te va", av_no_va:"Te sigue fallando",
    av_r_dato:"Nos falta un dato. ¿Con qué banco te pasa?", av_r_sabido:"Ya lo sabemos: nos lo ha contado más gente.", av_r_ayuda:"Esto está explicado en la ayuda.", av_r_apuntada:"Apuntada. Si la pide más gente, la estudiamos.", av_r_no:"Por ahora no la vamos a hacer.", av_r_banco:"Tu banco no responde ahora. Prueba más tarde.", av_r_borrar:"Puedes borrar tu cuenta y tus datos desde Ajustes.", av_r_fuera:"Aquí solo vemos fallos e ideas de la app.", av_otro:"Otro", av_abrir_ayuda:"Abrir la ayuda", av_ir_ajustes:"Ir a Ajustes",
    wn_yours:"Tus apuntes", wn_close:"¡Entendido!",
    st_trnotif:"Un aviso por cada gasto apuntado", st_trnotif_hint:"Los de presupuesto llegan igual",
    st_tring:"Apuntar mis compras solas", st_tring_hint:"Trade Republic y Google Wallet de este móvil", st_tring_on:"✓ Listo · tus compras con la tarjeta de Trade Republic entrarán solas en esta cuenta", st_tring_off:"Apuntado de Trade Republic desactivado", st_tring_nornd:"✕ Este navegador no puede generar una clave segura · no se activa (mejor eso que una clave adivinable)", st_ios_shortcut:"Atajo de iPhone", st_ios_copy_url:"Copiar URL del Atajo", st_ios_copied:"URL copiada", st_ios_hint:"Pégala en el Atajo de iPhone para que tus compras con Apple Pay se apunten solas. Es personal: no la compartas.",
    st_banksync_notif:"Sincronizar al llegar un aviso del banco", st_banksync_notif_hint:"Como mucho cada 12 h",
    th_green:"Verde", th_dark:"Oscuro", th_light:"Claro", th_blue:"Azul", th_cyber:"Cyberpunk", cur_eur:"€ Euro", cur_usd:"$ Dólar", cur_gbp:"£ Libra", cur_chf:"CHF Franco suizo",
    rp_saved:"Informe guardado en Descargas",
    rp_saved_notif:"{f} · Toca para abrirlo", rp_saved_app:"Informe guardado. Toca el aviso para abrirlo.", rp_need_apk:"Para guardar el informe, actualiza la app.", ios_au_bio_on:"Activar Face ID, Touch ID o código",ios_au_bio_off:"Desactivar Face ID, Touch ID o código",ios_au_bio_en:"Bloqueo activado",ios_au_bio_dis:"Bloqueo desactivado",ios_lk_unlockbtn:"Desbloquear",ios_lk_nocode:"Pon un código en el dispositivo para desbloquear.",ios_bio_need:"Configura un código en el dispositivo para activar el bloqueo.",ios_tr_unavailable:"La conexión directa con Trade Republic no está disponible en iOS.",ios_bill:"Recibo",ios_instalment:"Cuota",ios_export:"Exportar mis datos",ios_shared:"Archivo compartido",ios_share_error:"No se ha podido compartir el archivo.",rp_share:"Compartir",
    // v4.6 — aportar a metas con banco + teclado propio
    gl_contribute_title:"Aportar a {name}", gl_contribute_from:"¿De qué banco sale?", gl_contribute_save:"Aportar {x}",
    // Accesibilidad
    v4_set_a11y:"Accesibilidad",
    st_textsize:"Tamaño de letra",
    ts_small:"Normal", ts_normal:"Grande", ts_big:"Muy grande", ts_huge:"Enorme",
    st_reduce_motion:"Reducir animaciones",
    st_contrast:"Más contraste",
    // Temáticas de temporada
    st_theme_season:"Decoración de temporada", st_theme_season_hint:"Colores y un detalle suave de fondo según la estación.",
    th_none:"Ninguna", th_mundial:"Mundial 🇪🇸", th_halloween:"Halloween 🎃", th_navidad:"Navidad 🎄", th_verano:"Verano ☀️", th_invierno:"Invierno ❄️", th_pascua:"Pascua 🐣", th_otono:"Otoño 🍂", th_primavera:"Primavera 🌸",
    // Bancos de gasto diario (varios)
    // Comparativa de monedas
    st_cur_compare_empty:"Aún no hay tipos de cambio. Comprueba la conexión y pulsa reintentar.",
    st_cur_compare_retry:"Reintentar",
    st_cur_convert:"Conversor de monedas",
    st_cur_convert_from:"De esta moneda",
    st_cur_convert_to:"A esta moneda",
    st_cur_convert_swap:"Intercambiar",
    st_cur_convert_hint:"Tipos del BCE (referencia). El resultado usa el cambio del día.",
    st_cur_convert_search_ph:"🔎 Buscar moneda…", st_cur_convert_search_none:"Ninguna moneda con ese nombre.",
    currency_hint:"Cómo se ven los importes en toda la app. Al apuntar eliges la moneda aparte.",
    fx_unconverted:"Sin conversión", fx_total_incomplete:"Total incompleto: faltan tipos de cambio. Los importes sin convertir no se incluyen en euros.",
    cur_czk:"Corona checa", cur_hkd:"Dólar de Hong Kong", cur_huf:"Forinto húngaro", cur_idr:"Rupia indonesia", cur_ils:"Séquel israelí", cur_isk:"Corona islandesa", cur_krw:"Won surcoreano", cur_myr:"Ringgit malasio", cur_nzd:"Dólar neozelandés", cur_php:"Peso filipino", cur_ron:"Leu rumano", cur_sgd:"Dólar de Singapur", cur_thb:"Baht tailandés", cur_zar:"Rand sudafricano",
    fx_waiting:"⏳ Trayendo el tipo de cambio…", fx_no_rate:"✕ Sin tipo de cambio para esa moneda. Prueba con conexión.",
    ap_cur_lbl:"Moneda del apunte", 
    cur_jpy:"¥ Yen", cur_cad:"C$ Dólar canadiense", cur_aud:"A$ Dólar australiano", cur_cny:"¥ Yuan", cur_mxn:"$ Peso mexicano", cur_sek:"kr Corona sueca", cur_nok:"kr Corona noruega", cur_dkk:"kr Corona danesa", cur_pln:"zł Złoty", cur_brl:"R$ Real", cur_inr:"₹ Rupia", cur_try:"₺ Lira turca",
  },
  en:{
    tr_monthly_title:"Monthly investment", tr_monthly_question:"Is this your monthly contribution?", tr_monthly_semantic:"Next ones with the same plan, account and amount, early in the month, are recognised on their own.", tr_monthly_confirm:"Confirm investment", tr_monthly_done:"Contribution confirmed.", tr_monthly_error:"It may not have been saved. Try again.",
    f_incomeown_action:"This is a transfer between my accounts",f_incomeown_income:"Count as income",f_incomeown_income_hint:"Only this money in changes. Change the money out in its own details.",f_incomeown_peer:"Also mark the outgoing {amount} at {bank}",f_incomeown_done:"Incoming transaction marked as a transfer.",f_incomeown_income_done:"The incoming transaction counts as income.",f_incomeown_partial:"Money in saved; money out may not be. Try again.",
    f_source_pending:"Saving change…",f_source_unconfirmed:"May not be saved",
    f_source_save_error:"It may not have been saved. Try again.",f_source_refresh:"Update transactions",
    f_owntransfer_title:"Did you send this to another account of yours?", f_owntransfer_sub:"{amount} came into {bank}. If it's your own money, this payment won't count as spending.", f_owntransfer_yes:"Yes, it is my money", f_owntransfer_no:"No, it is a payment", f_owntransfer_pending:"Saving your answer…", f_owntransfer_done:"Transfer confirmed. It no longer counts as spending.", f_owntransfer_rejected:"Saved. We won't ask again.", f_owntransfer_error:"It may not have been saved. Try again.",
    mode_change_reopen:"Close and reopen the app to finish changing mode.",
    beta_review_intro:"Review new changes. Approving a batch does not publish it; delivery is checked separately.",
    notes_unavailable:"The updates could not be verified. Connect and try again.",
    beta_notes_unavailable:"Checks are unconfirmed. Connect and reopen to load the checks for this version.", beta_android_app:"Android app", beta_approved_pending:"Approved. You do not need to approve it again; delivery still needs confirmation.", beta_delivery_pending:"Awaiting publication: {x}.", beta_delivery_unknown:"Delivery unconfirmed: {x}.",
    // Archivo109 en: una función retirada no acredita entrega vigente.
    beta_historical_absent:"Historical reference: this feature is no longer in the app. The previous decision is retained; it does not confirm a delivery or require another test.", beta_historical_no_verdict:"Previous decision unconfirmed.", beta_historical_failed:"✗ Saved failure", beta_historical_ok:"✓ Saved result: works", beta_historical_na:"— Saved result: could not test", beta_historical_note:"Saved comment", beta_historical_note_missing:"The previous comment is not available here.",
    beta_historical_rejected:"⛔ Rejected", beta_historical_approved:"✅ Approved",
    beta_historical_no_active:"There are no active checks pending. Historical references retain saved decisions.", beta_historical_reset_locked:"Starting over preserves historical decisions and cannot erase them.",
    // Archivo109 en: fin de la referencia.
    beta_revoked:"↺ Verdict withdrawn", beta_server:"server", beta_revision_changed:"The code changed ({x}). The previous result stays in history; this revision needs new checks.", beta_reset_verdicts:"To start over, first withdraw each verdict with “Change my mind”.",
    log_private:"[private data omitted]",

    help_create_cash:"Create cash account",
    help_cue_balance_miss:"I cannot find that account in your portfolio.",
    help_cue_balance_many:"You have {n} accounts in {bank}: check them in Portfolio.",
    help_cue_balance:"In {bank} you have {x}.",
    help_banks:"Missing bank transactions",
    help_banks_body:"Open My banks and reconnect if a warning appears.\nTap Update once.\nCheck the month and bank in Spending; use Import history for earlier months.",
    help_cash:"Spend cash",
    help_cash_body:"Create Cash in Portfolio if it does not exist yet.\nOpen Record cash expense and enter the purchase and amount.\nSave with Cash selected; the ATM withdrawal is not the purchase.",
    help_categories:"Correct a category",
    help_categories_body:"Open the transaction in Spending.\nChoose the correct category.\nSave and review future suggestions before accepting them.",
    help_debts:"Loans and instalments",
    help_debts_body:"Open Plan → Debts.\nAdd the loan with its balance and instalment.\nLink each charge only once.",
    help_goals:"Save towards a goal",
    help_goals_body:"Open Plan → Goals.\nCreate the goal and enter its target and date.\nReview the monthly saving assigned to it.",
    help_history:"Import history",
    help_history_body:"Open Import history.\nChoose the bank and period.\nReview every transaction before importing it.",
    help_intro:"Type or dictate what you want to do.",
    help_limited:"You have reached the temporary request limit. The guides remain available.",
    help_open_accounts:"Open accounts",
    help_open_banks:"Open My banks",
    help_open_cash:"Record cash expense",
    help_open_debts:"Open Debts",
    help_open_expenses:"Open Spending",
    help_open_goals:"Open Goals",
    help_open_history:"Open Import history",
    help_open_receipts:"Open Bills",
    help_placeholder:"You can dictate it with the keyboard mic",
    help_question:"What do you need help with?",
    help_receipts:"Monthly bills",
    help_receipts_body:"Open Plan → Bills.\nReview what is pending and what was paid.\nIf an old charge is missing, use Import history and do not record it twice.",
    help_send:"Ask",
    help_show_settings:"Show screen in Settings",
    help_title:"Ask me",
    help_globito:"Ask me anything",
    help_cue_cash:"Taking cash out is not spending. You record what you buy afterwards.",
    help_cue_cash_add:"Cash is added in Portfolio → Accounts. Then you record purchases from Add.",
    help_cue_goals:"If you are setting money aside for a purchase, create a Goal in Plan.",
    help_cue_debts:"If you already pay loan instalments, review them in Debts.",
    help_cue_banks:"First check the connection in My banks and tap Update.",
    help_cue_history:"For earlier months, use Import history and review each transaction.",
    help_cue_categories:"Open the transaction in Spending and change the category; Fuvy will remember it.",
    help_cue_receipts:"In Bills you see what is still due this month and what is already paid.",
    help_cue_budget_left:"You have {x} left of {b} in your current budget.",
    help_remote_try:"Try with more help",
    help_remote_status_on:"OpenAI is only used when the local guide is unsure and you ask for more help. It does not change other answers.",
    help_consent_no:"No thanks",
    help_consent_yes:"Yes",
    help_consent_body:"Fuvy will send OpenAI only the question you typed. It never sends balances or transactions. You can revoke this permission in Settings.",
    help_consent_title:"Use OpenAI to understand this question?",
    help_remote_setting:"More help with OpenAI (hard questions only)",
    help_remote_setting_hint:"Only your typed question is sent, never your numbers.",
    help_cue_goals_simple:"Goals is hidden in simple mode. I can show it in Settings.",
    help_cue_next_bills_amount:"You still have bills for {x} this month.",
    help_cue_next_bills_one:"You still have 1 bill for {x} this month.",
    help_cue_end_unknown:"I cannot yet tell how the month will end.",
    help_cue_budget_over:"You are {x} over your current budget.",
    help_cue_budget_none:"There is no budget yet. You can still check spending in Spending.",
    help_cue_next_bills:"You still have {n} bills for {x} this month.",
    help_cue_next_bills_none:"I do not see any pending bills this month.",
    help_cue_budget_unknown:"Budget left: {x}, because there is an amount I cannot read.",
    help_cue_next_bills_unknown:"Pending bills this month: {n}. Total: {x}, because there is an amount I cannot read.",
    help_cue_end_ok:"With what is still due, {bank} would end the month around {x}.",
    help_cue_end_warn:"Careful: with what is still due, {bank} would end at {x}.",
    help_cue_clarify:"Which of these topics are you looking for?",
    help_maybe:"I think you are looking for this:",
    help_secret:"Do not write account numbers or passwords. Ask without those details.",
    help_steps_show:"Step by step ▾",
    help_steps_hide:"Step by step ▴",
    help_try_again:"Try again",
    help_unavailable:"OpenAI could not answer right now. Local help is still available.",
    help_unknown:"I am not sure. Choose a topic or say what you wanted to do.",
    tq_abriendo:"Opening…", rp_otra:"The portfolio has changed. Create the image again.",
    help_wait:"Finding a guide…",
    ch_calc:"Worked out on your phone from your transactions", ch_mirando:"Looking at your transactions…", ch_falla:"I could not work it out. Try again.", ch_miro:"I look at your transactions",
    ch_que:"What do you want to know?", ch_escribe:"Type or dictate", ch_mas:"More help", ch_hoy:"today",
    ch_q_dinero:"Where is my money going?", ch_q_llego:"Will I make it to the end of the month?", ch_q_semana:"What will I be charged this week?", ch_d_titulo:"Your spending",
    ch_d_vacio:"There is no spending yet, so I cannot tell you where it goes.", ch_d_vacio_sub:"No spending yet",
    ch_d_ult:"Your last month with spending", ch_d_sin:"No transactions from that month", ch_d_curso:"This month, up to day {d}", ch_d_medias:"Partial month, not compared", ch_d_base:"I compare from here", ch_d_enero:"How the year started", ch_l_ultimo:"For the last day", ch_l_apartado:"The {x} of bills still due is already set aside.", ch_manana:"tomorrow", ch_s_el:"on {d}", ch_s_num:"Two,Three,Four,Five,Six,Seven,Eight,Nine,Ten",
    ch_d_mas:"{x} more than in {m}", ch_d_menos:"{x} less than in {m}", ch_d_igual:"Same as in {m}", ch_l_titulo:"What you have left",
    ch_l_pasado:"Over your limit", ch_l_limite:"Out of a limit of {x}.", ch_l_sin:"I do not know: you have not set a spending limit.", ch_l_sin_sub:"Set it in Home and I will tell you how much you can spend a day.",
    ch_l_est_no:"You will not make it", ch_l_no:"No: you are already {x} over your limit.", ch_l_todo:"Your whole limit is set aside: there is nothing left to spend.", ch_l_cero:"You have spent exactly your limit: nothing left.", ch_l_acaba:"Your cycle is ending. This is what you have left.",
    ch_l_si:"Yes, if you spend {x} a day.", ch_l_ojo:"By your limit, yes, spending {x} a day at most.", ch_l_rojo:"Careful: {bank} would end up overdrawn.", ch_l_justo:"Just about: you will if you spend {x} a day at most.", ch_l_ritmo:"Not at this pace. To make it, {x} a day at most.", ch_l_dia:"One day left.",
    ch_l_dias:"{n} days left.", ch_l_hasta:"{x} a day until {d}", ch_l_si_gastas:"At the start of the day, if you spend {x}", ch_s_titulo:"Next 7 days",
    ch_s_lado:"{a} to {b}", ch_s_est0:"Nothing in sight", ch_s_est1:"One charge until {d}", ch_s_est:"{n} charges until {d}",
    ch_s_uno:"One charge between now and {d}: {x}.", ch_s_van:"{n} charges between now and {d}: {x} in total.", ch_s_nada:"Nothing between now and {d}.", ch_s_sin:"I do not know: you have no bills or instalments yet.",
    ch_s_sin_sub:"Add them in Plan and I will tell you what is coming.", ch_s_tarde1:"Also, one should have been charged already. It is in Plan.", ch_s_tarde:"Also, {n} should have been charged already. They are in Plan.", ch_s_sindia1:"One has no date and is not counted.",
    ch_s_sindia:"{n} have no date and are not counted.",

    beta_group:"Review", beta_collapse:"Collapse", beta_expand:"Expand",
    tab_dash:"Home", tab_gastos:"Spending", tab_plan:"Plan", tab_cartera:"Portfolio", tab_inv:"Investments", tab_patri:"Net worth", tab_compartido:"Shared",
    tab_logros:"Achievements",
    v4_hola:"Hi, {n}", v4_hola_anon:"Hi",
    v4_money_total:"All your money", v4_of_month:"of month",
    // INC-0810 en: patrimonio de ahora.
    v4_hist_empty:"Your history starts today", v4_net_first_acc:"Add your first account", v4_net_unknown:"The current total is unavailable.",
    v42_net_info_title:"How it's worked out", v42_net_chart:"Net worth history",
    v42_net_i_flows:"A transfer is an outflow without an equal inflow in another own account within three days, a broker link or a matching regular contribution. ATM withdrawals reduce net worth without a cash account or pocket.",
    v42_this_month:"This month", v42_remaining:"Left to spend", v42_cycle_under_one:"<1%",
    v42_net_missing:"No chart yet: your data starts today. It will appear tomorrow.", v42_net_falta:"Missing the balance from {bank}.", v42_net_falta_n:"{n} banks", v42_net_bien:"Add your home or your car", v42_net_nobien:"I don’t have any",
    v42_net_i_accounts:"Accounts", v42_net_i_accounts_v:"real transactions from {day}", v42_net_i_accounts_later:" (some from later)",
    v42_net_i_kept_inv:"Investments", v42_net_i_kept_assets:"Property", v42_net_i_kept_manual:"Manual accounts", v42_net_i_and:" and ", v42_net_i_kept_v:"known value kept", v42_net_i_bridge:"Since {day}", v42_net_i_bridge_v:"{what}: no data until today, so the line goes straight",
    v42_net_i_debts:"Debts", v42_net_i_debts_est:"by their payment schedule", v42_net_i_debts_kept:"current balance kept", v42_net_i_debts_mixed:"by their payment schedule; some, current balance", v42_net_i_debts_norate:"; payments with no interest rate count in full as capital", v42_net_i_debts_badrate:"; an interest rate that doesn't fit its payment is ignored", v42_net_i_ok:"Got it", v42_net_i_share:"Shared accounts", v42_net_i_share_v:"only your share of the balance and its movements", v42_net_i_share_legacy:"; older {bank} ones, as you said on the account card", v42_net_i_share_unsplit:"; older {bank} movements don't say which account they came from and count in full",
    v42_range_1m:"1M", v42_range_3m:"3M", v42_range_6m:"6M", v42_range_1y:"1Y", v42_range_all:"All",
    v42_net_cmp_up:"{x} more than {when}", v42_net_cmp_down:"{x} less than {when}", v42_net_cmp_same:"Same as {when}", v42_net_cmp_none:"Not enough data to compare yet", v42_net_tap:"Tap to show",
    v42_net_when_1:"last month", v42_net_when_n:"{n} months ago", v42_net_when_12:"a year ago", v42_net_i_cmp:"Comparison", v42_net_i_cmp_1m:"against the same day last month", v42_net_i_cmp_n:"against the same day {n} months ago", v42_net_i_cmp_12:"against the same day a year ago", v42_net_i_cmp_all:"since the start",
    v42_this_cycle:"This cycle", v42_cycle_over:"You are {x} over budget", v42_cycle_start:"Cycle just started", v42_cycle_comfort:"Plenty of room", v42_cycle_good:"On track", v42_cycle_tight:"Getting tight", v42_cycle_slow:"Time to slow down", v42_cycle_of:"left of {x}", v42_cycle_excess_of:"over · limit {x}", v42_cycle_daily:"{x} a day", v42_cycle_day:"for 1 day", v42_cycle_days:"for {n} days",
    // INC-0810 en: fin del patrimonio de ahora.
    v4_nobud_t:"Set a monthly budget", v4_nobud_p:"Without a monthly cap there's no way to know what's left.", v4_nobud_cta:"Set a budget", v4_noup_row:"Your bills will show up here", v4_recent_first:"Log your first expense", v4_noup_cta:"Connect your bank", v4_nogoal_t:"Set a savings goal",
    v4_upcoming:"Upcoming", v4_upcoming_in:"In {mes}", v4_upcoming_in_v:"In {mes}", 
    v4_payment_pending:"To confirm",
    v4_payment_pending_hint:"Doesn't count in what's left to pay.",
    v4_payment_mixed_hint:"Transfers don't count in what's left to pay.",
    v4_payment_all_except_one:"Everything paid, except {n} charge awaiting confirmation.", v4_payment_all_except:"Everything paid, except {n} charges awaiting confirmation.",
    v4_plan_transfers:"Planned transfers", f_link_unconfirmed:"{name} · unconfirmed",
    v4_charge_actual:"Charge {x}", v4_charge_expected:"Expected {x}",
    v4_your_goals:"Your goals", v4_recent:"Latest activity",     v4_all:"See all ›", v4_plan_title:"Your plan this month", v4_plan_recibos:"Bills", v4_plan_deudas:"Debts", v4_plan_metas:"Goals",
    v4_plan_left:"Still to pay in {month}",
    v4_plan_state_ok_h:"This month looks fine", v4_plan_state_warn_h:"Watch this month", v4_plan_state_bad_h:"This month falls short",
    v4_plan_state_ok:"Bills paid from {bank}: {left}. On day {day} you'd have {min}, not counting your purchases.",
    v4_plan_state_warn:"It's tight. Bills paid from {bank}: {left}. On day {day} you'd have {min}, not counting your purchases.", v4_plan_state_ok_noday:"Bills paid from {bank}: {left}. You'd have {min}, not counting your purchases.", v4_plan_state_warn_noday:"It's tight. Bills paid from {bank}: {left}. You'd have {min}, not counting your purchases.", v4_plan_state_left:"You still have {left} in bills.",
    v4_plan_state_all_paid:"You have already paid all bills this month; you have {x} in {bank}.",
    v4_plan_state_all_paid_nobank:"You have already paid all bills this month.",
    v4_plan_state_none:"No bills this month yet.",
    v4_plan_biggest:"Biggest charge: {name} · {amount}",
    v4_aun_saldra:"Still to go out", v4_aun_saldra_empty:"Nothing left to pay this month.",
    v4_aun_entrara:"Still to come in",
    v4_paid_fold:"You already paid {n} bills · {amount}", v4_paid_fold_one:"You already paid 1 bill · {amount}",
    v4s_plan_left_title:"What you still have to pay", v4s_change_bills:"Change my bills",
    v4s_row_from:"from {bank}", v4s_row_debt:"the {name} instalment", v4s_row_income:"into {bank}", v4s_row_to:"transfer to {bank}", v4s_row_invest:"to invest in {bank}",
    pr6_por_pagar:"To pay", pr6_ojo_ocultar:"Hide amounts", pr6_ojo_ver:"Show amounts",
    v4_ver_mas:"See more · {n}", v4_ver_menos:"See less",
    pr6_revisar:"To review", pr6_ya_pagados:"Already paid", pr6_todos:"All", pr6_ver_los:"See all {n}",
    pr6_count:"{n} bills", pr6_count_one:"1 bill", pr6_count_week:"{n} this week", pr6_all_paid:"All paid", pr6_nada:"Nothing left to pay this month",
    pr6_llega:"You're covered", pr6_falta:"Short {x}", pr6_no_llegado:"Hasn't arrived",
    pr6_hoy:"today", pr6_manana:"tomorrow", pr6_en_dias:"in {n} days", pr6_tocaba_ayer:"due yesterday", pr6_tocaba:"due {n} days ago",
    pr6_cargo_de:"charge from {bank}", pr6_se_cobra:"Charged on day {d} · {bank}", pr6_se_cobra_v:"Charged on day {d} · {bank}", pr6_este_ano:"This year {x}",
    pr6_ya_pagado_btn:"It's paid", pr6_no_es_este:"Not this bill", pr6_es_este:"Yes, it is", pr6_ya_llego:"It came: this is the charge", pr6_editar:"Edit",
    pr6_cual_cargo:"Which charge is it?", pr6_con_cual:"Which one paid it?", pr6_buscar_cargo:"Search by name or amount",
    pr6_otros_cargos:"Other charges from {bank}", pr6_menos_cargos:"Fewer charges", pr6_sin_cargos:"No charges from {bank} this month", pr6_pend_banco:"Pending at the bank · you can pick it once confirmed",pr6_pend_tocar:"Pending at the bank · tap to mark it paid",pr6_sin_resultados:"Nothing matches “{q}”",
    pr6_aun_no:"Not charged yet", pr6_marcar_a_mano:"I paid it another way", pr6_a_mano:"Marked by hand", pr6_a_mano_sub:"marked by hand", pr6_a_mano_toast:"{name} marked by hand", pr6_desmarcar:"Unmark", pr6_a_pagados_toast:"{name} moves to Already paid", pr6_undo_cambio:"Couldn't undo: it changed in the meantime", pr6_pagado_toast:"{name} paid", pr6_vuelve_toast:"{name} is back in To pay", pr6_revisar_toast:"{name} moves to To review", pr6_sin_cargo:"No bank charge", pr6_link_fail:"The charge wasn't linked. Try again.",
    pr6_fantasma:"Not charged for {n} months", pr6_ha_subido:"Up {x}", pr6_esperabas:"You expected {x}",
    pr6_nota_late:"Due on day {d} and not here yet", pr6_nota_diff:"Charged {x} · you expected {y}", pr6_nota_up:"Was {x}",
    pr6_solo_mes:"Just this month", pr6_desde_ahora:"From now on", pr6_actualizar:"Update price", pr6_sigue:"Still active",
    pr6_ya_no:"I don't have it anymore", pr6_seguro_borrar:"Sure? Delete", pr6_baja:"How to cancel {name}",
    pr6_manana_btn:"Remind me tomorrow", pr6_manana_toast:"{name}: I'll remind you tomorrow",
    pr6_pausar:"Pause", pr6_hasta:"Until {m}", pr6_reanudar:"Resume", pr6_pausado_hasta:"paused until {m}", pr6_este_mes_no:"not this month",
    pr6_pausado_toast:"{name} paused until {m}", pr6_pausa_mes_toast:"{name}: not this month", pr6_reanudado_toast:"{name} resumed",
    pr6_precio_toast:"{name}: now {x}",
    pr6_llega_t:"Will it cover?", pr6_te_faltan:"short by", pr6_justo:"lowest on day {d}", pr6_justo_hoy:"lowest today", pr6_justo_sin:"lowest point",
    pr6_tienes_hoy:"You have today", pr6_faltan_recibos:"Bills to come", pr6_parte_otros:"Others' share", pr6_dia_n:"{name} · day {d}",
    pr6_pasa:"Move {x} to {bank} before the {d}", pr6_pasa_hoy:"Move {x} to {bank} today", pr6_pasa_sin:"Move {x} to {bank}",
    pr6_enlazado_x:"Linked · {x}", pr6_enlazado:"Linked", pr6_enlazado_d:"Linked to the {d} charge", pr6_ver_deuda:"See in Debts", pr6_deuda_mas:"The bank charged {x} more than the instalment.", pr6_deuda_menos:"The bank charged {x} less than the instalment.", pr6_parcial:"Paid {a} of {b}", pr6_parcial_falta:"{c} to go", pr6_es_cuota:"Yes, it's the instalment", pr6_cuota_a:"Change instalment to {x}", pr6_cuota_a_t:"Change the instalment to {x}?", pr6_cuota_a_s:"The debt's total or term will change.", pr6_cuota_a_ok:"Change", pr6_deuda_sin_dia:"The instalment has no payment day.", pr6_deuda_sin_banco:"Not in the bank statement yet.",
    pr6_de_una_vez:"All at once", pr6_a_plazos:"In instalments", pr6_meses_n:"{n} months", pr6_meses:"Months", pr6_meses_min:"2 to 120 months", pr6_entrada:"Down payment", pr6_entrada_x:"Down payment {x}", pr6_cuota_hasta:"Interest-free, until {d}", pr6_al_mes:"{x}/mo", pr6_plazos_que:"What are you buying?", pr6_crear_deuda:"Create the debt", pr6_colchon:"Cushion after spending", pr6_colchon_de:"{bank} · min. {x}",
    pr6_si_gasto:"What if I spend…?", pr6_importe:"Amount", pr6_si_llega:"Covered · {x} left", pr6_no_llega:"Not covered · short {x}",
    pr6_entra_en:"goes into {bank}", pr6_dia:"day {d}", pr6_dia_menos:"One day earlier", pr6_dia_mas:"One day later",
    pr6_sin_restar:"Paid, not yet in the balance", pr6_ya_restado:"Not charged, already in the balance", pr6_fresh_now:"balance from just now", pr6_fresh_min:"balance from {n} min ago", pr6_fresh_h:"balance from {n} h ago", pr6_fresh_ayer:"balance from yesterday", pr6_fresh_d:"balance from {n} days ago", pr6_fresh_fecha:"balance from {x}",
    // Plan › Bills v6, batch 6: closed-month summary, next-month view and first use.
    pr6c_titulo:"{mes} closed", pr6c_total:"{x} in bills", pr6c_vs:"{d} vs {mes}", pr6c_vs_sin_datos:"vs {mes}: no data for {largo}", pr6c_vs_sin_recibos:"vs {mes}: no bills in {largo}", pr6c_igual:"same as {mes}",
    pr6c_sube:"{name}, more than {mes}", pr6c_subio:"{name} went up", pr6c_bajo:"{name} went down", pr6c_no_llegaron:"Bills that didn't arrive", pr6c_cerrar:"Close the summary",
    pr6_se_van:"Going out in {month}", pr6_nada_sig:"Nothing due in {month}",
    pr6_onb_n:"{n} repeating charges", pr6_onb_1:"1 repeating charge", pr6_onb_en:"in {x}", pr6_onb_vacio:"No bills yet", pr6_empezar:"Get started", pr6_add_vacio:"Add a bill",
    pr6_imp_t:"{n} of {m} are bills", pr6_imp_quitar:"Clear all", pr6_imp_marcar:"Select all", pr6_imp_add:"Add {n} bills", pr6_imp_add1:"Add 1 bill", pr6_imp_ninguno:"None",
    pr6_imp_toast:"{n} bills added", pr6_imp_toast1:"1 bill added",
    // Plan › Bills v6, batch 4: add and edit step by step (SPEC §7).
    rp4_t_name:"Which bill is it?", rp4_name_ph:"Netflix, electricity, rent…", rp4_visto:"Seen in your bank", rp4_dia:"day", rp4_dup:"You already have “{name}”", rp4_dup_dia:"{x} on day {d}", rp4_dup_ver:"See it", pr6_cuota:"instalment",
    rp4_t_amount:"How much is it?", rp4_variable:"Changes every month", rp4_t_when:"When is it charged?", rp4_once:"Just once", rp4_split:"In several payments",
    rp4_otro_pago:"Another payment", rp4_quitar_pago:"Remove this payment", rp4_dia_menos:"One day earlier", rp4_dia_mas:"One day later", rp4_dia_n:"day {d}",
    rp4_importe_pago:"Amount of payment {n}", rp4_t_account:"Which account pays it?", rp4_t_sum:"All good?", rp4_t_edit:"Edit bill",
    rp4_r_name:"Name", rp4_r_amount:"Amount", rp4_r_day:"Day", rp4_r_date:"Date", rp4_r_pays:"Payments", rp4_r_account:"Account",
    rp4_en_pagos:"{x} in {n} payments", rp4_una_vez:"one time only", rp4_solo_mes:"Only {m}", rp4_scope:"When it applies", rp4_mes_cobra:"This month it charges {x}", rp4_mes_pagado:"{m} is already paid",
    rp4_next:"Next", rp4_add:"Add bill", rp4_listo:"Done", rp4_guardar:"Save", rp4_cerrar:"Close",
    rp4_saved:"{name} updated", rp4_saved_mes:"{name}: this month only", rp4_baja_antes:"First, cancel it at {name}",
    rp4_s_luz:"Electricity", rp4_s_agua:"Water", rp4_s_gas:"Gas", rp4_s_internet:"Internet", rp4_s_movil:"Mobile", rp4_s_alquiler:"Rent",
    rp4_s_seguro:"Insurance", rp4_s_gimnasio:"Gym", rp4_s_netflix:"Netflix", rp4_s_spotify:"Spotify", rp4_s_hacienda:"Taxes", rp4_s_comunidad:"Community fees",
    v4_gastos_title:"Your spending",
    v4_gastos_cat_limit:"limit {x}",
    g_cat_budget_title:"Limit for {cat}", g_cat_budget_sub:"Just a guide: it doesn't change your budget. Empty or 0 = no limit.",
    g_cat_budget_clear:"Remove limit",
    v4_cartera_title:"Your portfolio", v4_cuentas:"Your accounts", v4_connect_accounts:"Connect accounts", v4_inversiones:"Your investments", v4_inv_positions:"{n} positions", v4_inv_position:"1 position",
    v4_sync_banks:"Sync banks", v4_sync_banks_done:"✓ Banks synced",
    v4_sync_broker_ok:"📈 {b} up to date", v4_sync_broker_sin_efectivo:"{b}: cash not read, previous balance kept", v4_sync_brokers_ok:"📈 Brokers up to date", v4_sync_broker_exp:"⚠ {b}: session expired · reconnect in Settings → Banks", v4_tr_inv_exp:"⚠ Trade Republic investments: session expired", v4_tr_bk_exp:"⚠ Trade Republic account: needs reconnecting",
    ap_bank:"Bank", ap_bank_none:"No bank", ap_date:"Date",
    cal_today:"Today", cal_prev:"Previous month", cal_next:"Next month",
    bk_soon_sub:"The bank asks to renew the consent every few months. If it expires, balance and transactions stop updating.", bk_soon_cta:"Renew the {bank} consent",
    bk_issue:"{bank} needs your permission", bk_issue_sub:"The read consent expired (required every few months): the balance may be stale. One tap fixes it.",
    bk_issue_cta:"Reconnect {bank}",
    bk_notif_title:"A bank needs reconnecting",
    bk_notif_one:"{bank} is asking for permission again · tap to see the warning",
    bk_notif_noacct:"{bank} is linked but has no accounts · tap to see the warning",
    bk_notif_n:"{n} banks need reconnecting · tap to see them",
    bk_tr_notif_title:"Trade Republic investments disconnected",
    bk_tr_notif_body:"The session expired · tap to see the warning in Portfolio",
    bk_issue_pending:"{bank} was left half-connected", bk_issue_pending_sub:"You started connecting it but the bank never granted permission, so it brings no balance and no transactions. Try again from here.", bk_notif_pending:"{bank} never finished connecting · tap to finish",
    bk_issue_corto:"{bank} was disconnected", bk_issue_corto_sub:"The renewal didn't finish: no balance or transactions until you reconnect it.", bk_noren:"Not renewed. It keeps working until {x}",
    bk_issue_noacct:"{bank} is only half connected", bk_issue_noacct_sub:"The link exists but the bank returns no account. Connect it again and pick the accounts you want to see.",
    bs_dead:"Session expired", bs_cta:"Reconnect", bs_aria:"{broker}: session expired, last data {x}. Reconnect",
    bs_aria_0:"{broker}: session expired. Reconnect", bk_mi_notif_title:"MyInvestor is disconnected",
    bk_tr_ob:"Trade Republic (bank): permission expired",
    bk_tr_ob_noacct:"Trade Republic (bank): returns no account",
    bk_tr_ob_sub:"Bank connection: brings your card purchases. Your positions and cash aren't affected.",
    bk_tr_ob_cta:"Renew the bank permission",
    bk_tr_ob_btn:"Renew",
    ini_bank_issue_many:"{n} banks need attention", ini_bank_issue_cta:"Review", ses_cerrada:"You've been signed out", ses_cerrada_bancos:"Sign in again and your banks come back.", ses_entrar:"Sign in",
    v4_acc_locked:"Connected accounts get their balance from the bank; you can still change the name and role.",
    v4_sel_partial:"Selected", v4_edit_goods:"Edit assets",
    goods_add:"Add asset", goods_name:"Asset name", goods_value:"Value in euros", goods_home:"Home", goods_car:"Vehicle", goods_invalid:"Enter a name and a valid value with up to two decimal places.", goods_delete:"Delete asset", goods_delete_q:"Delete {name}?", goods_delete_sub:"It will no longer count towards net worth. Accounts and transactions are kept.",
    v4_debts_foot_a:"Debts", v4_debts_foot_b:"already subtracted",
    v4_apuntar:"Add", v4_gasto:"Expense", v4_ingreso:"Income", 
    v4_apuntar_need:"Enter an amount 🙂", v4_apuntar_ok:"✓ Expense added", v4_apuntar_ok_in:"✓ Income added",
    v4_back:"Back",
    v4_debts_ends:"done by {d}", v4_amort_now:"Pay down now",
    v4_debt_party_1:"🎉 {name}: LAST instalment this month ({x})!", v4_debt_party_sub:"After that, {x}/mo back in your pocket.",
    v4_goals_hero:"Saved in goals", v4_goal_new:"New savings goal",
    v4_set_profile_sync:"synced ✓", v4_set_profile_local:"on this device",
    v4_set_appear:"Look & feel", v4_set_easy:"Easy start",
    v4_set_money:"Money",
    v4_set_g_look:"How it looks", v4_set_g_money:"Money and banks", v4_set_g_data:"Data", v4_set_g_account:"Account and privacy",
    v4_set_tour:"See the tour",
   hv_copied:"Values copied", hv_copy_fail:"Could not copy",
    v4_moved_cat:"Moved to {cat}", v4_cuota_confirmada:"Confirmed as the {name} instalment", 
    v4_exp_del:"Delete", v4_exp_del_q:"Delete “{name}”?", v4_exp_del_sub:"You can recover it for 5 seconds.",
    f_amount_aria:"Amount", f_concept_ph:"Add a description", f_cat:"Category",
    f_cat_all:"All ›", f_kb_done:"Done", f_cat_all_title:"All categories", f_meta_cash:"Cash", 
    f_cta_add:"Add {x}", f_cta_add_in:"Add income of {x}", f_autosaved:"Saved ✓", f_del:"Delete expense", f_del_in:"Delete income",
    f_note_row:"Note", f_debt_row:"It's a debt instalment", f_no:"No",
    f_adj_recibo:"Bill", f_adj_deuda:"Debt", f_adj_meta:"Goal", f_adj_retirada:"Cash out",
    f_receipt_row:"Pays a bill", f_receipt_hint:"Choose the bill this charge pays. You can undo it.",
    f_receipt_none:"No bill left to pay that month matches this charge.", f_receipt_diag:"Copy details to get help",
    f_receipt_confirm:"Confirm payment of {name}", f_receipt_confirm_sub:"Charge: {merchant} · {amount} · {bank} · {date}. Expected: {expected} · {planned}. Confirm only if it pays the whole bill, even if the amount changed; cancel if it's only part. It counts in the Plan, not your budget.",
    f_receipt_yes:"Confirm full payment", f_receipt_unlink:"Remove from the bill",
    f_receipt_cede:"Replaces the {merchant} charge of {date}.",
    f_receipt_possible_same:"This may be the same charge as {name} on {date}", f_receipt_other_payment:"It is another payment",
    f_recibo_marca:"This is the charge for your bill “{name}”: it's in the Plan and not added here.", f_recibo_quiza:"Looks like the charge for your bill “{name}”, so it's not added. If it isn't, say so and it will count.", f_recibo_no:"Not this bill", f_recibo_si:"Yes, it’s this bill",
    f_locked_toast:"The bank sets the amount, account and money direction. You can correct the category here.",
    f_withdraw_action:"This is a cash withdrawal",
    f_withdraw_title:"Is this a cash withdrawal?",
    f_withdraw_sub:"These {x} will become a Transfer and won't count as spending. Your cash doesn't change.",
    f_withdraw_ok:"Mark as transfer",
    f_withdraw_pending:"Saving the withdrawal…",
    f_withdraw_done:"Transfer: does not count as spending.",f_traspaso_derivado:"Transfer between your accounts: not counted.",f_traspaso_no:"Not a transfer",f_dividendo:"Reinvested dividend: the same amount came in and went out. Not counted.",f_dividendo_no:"Not a dividend",f_dividendo_sigue:"Counts again in {cat}", f_dividendo_si:"Is it a reinvested dividend?",
    f_tarjeta_q:"Is this your credit card bill?", f_tarjeta_sub:"Your card purchases already count one by one.", f_tarjeta_si:"Yes, it’s the bill", f_tarjeta_no:"That’s not it",
    f_tarjeta_seguro:"This is your credit card bill: it isn’t added, because its purchases already count. If it includes interest, that isn’t counted either.",
    f_withdraw_unconfirmed:"May not be saved",
    f_withdraw_error:"It may not have been saved. Update your transactions and try again.",
    f_withdraw_cash_limit:"This doesn't add to your cash. Add it by hand in Portfolio.",
    f_withdraw_receipt_blocked:"This charge pays a bill. First tap “Remove from the bill”.",
    f_withdraw_receipt_pending:"Wait until the withdrawal is saved.",
    f_withdraw_receipt_undone:"Withdrawal saved. Removed from the bill, which is to pay again.",
    f_fx_eq:"= {x} at the rate from {date}", f_undo_deleted:"Expense deleted", f_undo:"Undo",
    v4_exp_note:"Description", v4_exp_note_ph:"What it was for (e.g. Saturday dinner)",
    v4_budget_sheet:"Your monthly budget", v4_budget_sheet_h:"Day-to-day only: groceries, eating out, treats. Bills are separate.",
    v4_budget_usar:"Use {x}", v4_budget_sug_s:"Pay {x}", v4_budget_sug_r:"bills {x}", v4_budget_sug_d:"debts {x}",
    desp_t:"I've saved you {x}", desp_s:"Left over once bills, debts, goals and savings are set aside", desp_mas:"The {x} you went over is already taken off", desp_tapa:"I can cover {x}", desp_falta:"You'll still be {x} over", desp_justo:"That leaves you right at the limit", desp_usar:"Use it", desp_guardo:"I'm keeping this one:\nit's for your bills", desp_linea:"Including the stash", desp_hecho:"{x} more to spend", desp_tapado:"{x} covered",
    st_mode_hint:"Plan shows bills only: no debts or goals.",
    settings:"Settings", language:"Language", theme:"Colour theme", currency:"Display currency",
    save:"Save", backup:"Backup", st_imports:"Imports",
    st_export_data:"Download my data", st_export_data_row:"Download my data",
    st_export_data_hint:"Creates a JSON file with your portfolio, expenses, debts, goals and household. No passwords or tokens.",
    st_export_data_confirm:"A JSON file with all your app data will download (accounts, expenses, debts, goals, household…). It never includes passwords or session tokens.",
    st_export_data_ok:"⬇️ Download", st_export_data_done:"✓ Copy downloaded",
    st_exp_nosave:"This device couldn't save your latest transactions. They may be missing when you reopen the app.",
    eb_title:"Something went wrong", eb_msg:"The app hit a rendering error. Your data is safe. Download a backup just in case and reload.", eb_export:"⬇️ Download backup", eb_export_fail:"Couldn't download the backup. Reload and try again.", err_generic:"That didn't work. Try again.", err_offline:"No connection. Try again.", err_login:"Wrong email or password.", err_pass:"Wrong password.", err_registered:"That email already has an account.", err_unconfirmed:"Confirm your email before signing in.", err_signup_off:"Sign-ups are closed for now.", err_ratelimit:"Too many attempts. Wait a few minutes and try again.", err_captcha:"Couldn't verify you're not a robot. Try again.", err_cloud_off:"Cloud unavailable.", err_cloud_format:"The cloud sent odd data: this phone's data is kept.", err_cloud_pull:"Couldn't fetch your data from the cloud. This phone's data is still here.", au_bio_need:"Set up fingerprint or screen lock on your phone first.", au_bio_nosupport:"This device can't use fingerprint here.", pr_no_tickers:"No investment has an automatic price.", pr_login:"Sign in to update prices.", pr_updating:"Updating prices…", pr_none:"No prices came back. Try later.", nav_aria:"Navigation", eb_reload:"🔄 Reload the app",
    off_pill:"📴 Offline · saved on this device",
    upd_ready:"✨ New version · tap to update",
    upd_downloading:"⬇️ Downloading new version…",
    upd_notif:"An update (v{v}) is ready. Tap to install it.",
    upd_notif_web:"A new app version is ready. Tap the button at the top to update.",
    upd_notif_apk:"A new app (v{v}) is ready. Tap the button at the top to install it.",
    apk_ready:"⬇️ App {v} ready · tap to install", apk_downloading:"Downloading the update… the installer will open", apk_perm:"Allow «install unknown apps» for Fuvy and tap the button again",
    apk_why_noapp:"Installing the app only works from the Android app", apk_why_oldapk:"The app you have installed can't update itself: install the latest one by hand once",
    apk_why_manifest:"The {ch} channel doesn't say which app is published", apk_why_noinfo:"Can't read which version of the app you have installed", apk_why_play:"App updates come through Google Play",
    apk_why_state:"app: {ch} channel offers {want}, you have {have}", apk_ch_beta:"testing", apk_ch_stable:"stable",
    ob_signup:"Create a new account",
    st_notifs:"Notifications", st_simple_lbl:"Simple mode",
    st_search_ph:"Search settings…", st_search_none:"Nothing by that name. Try “theme”, “bank”, “backup”…",
    st_updates:"Updates", st_update:"Check for updates",
    st_up_ok:"✓ You're up to date", ota_sin_firma:"Unsigned update: not installed", st_up_applying:"⬇️ Updating to v{v}… the app will reload itself in a few seconds", st_up_apk:"⬇️ App {v} available · downloading, the installer will open",
    st_widget_hint:"📱 Widget: long-press the home screen → Widgets → Fuvy. Shows this month's spend and what's left.",
    st_news:"What's new", st_news_row:"See what's new",
    st_feedback:"Send feedback or a bug", st_shared:"Household & shared expenses",
    st_telemetry:"Send diagnostics and usage", st_telemetry_hint:"Errors and screens used, never amounts or merchants. Turn it off and nothing is sent.",
    st_account:"Your account", st_privacy:"Privacy & data", st_delete_acc:"Delete my account",
    st_delete_acc_sub:"All your cloud data will be deleted (expenses, accounts, investments…). This can't be undone.",
    st_delete_acc_ok:"Yes, delete everything", st_delete_acc_pwd:"Confirm with your password",
    st_delete_acc_pwd_sub:"For security, enter your Fuvy account password.",
    st_delete_acc_done:"✓ Account deleted · data removed",
    st_delete_acc_members:"✕ You share your portfolio with someone else. Stop sharing it before deleting the account.",
    st_sync_conflict:"⚠ Another device saved changes first: reloaded from the cloud",
    wn_title:"What's new", wn_current:"your version",
    wn_older:"See {n} older versions",
    wn_fb_title:"💬 Anything to share?", wn_fb_hint:"Suggestions or bugs: they're saved and sent with your version.",
    wn_fb_ph:"Write your suggestion or the bug you saw…", wn_fb_send:"Send", wn_fb_sent:"✓ Saved and sent", wn_fb_offline:"✓ Saved to your notes (couldn't send; it stays stored)",
    av_title:"Report a problem", av_kw:"bug error report reports suggestion idea",
    av_hint:"It arrives with your version. Choose what's wrong and add details if you like.", av_hint_mov:"It is sent with this transaction's details. Choose what's wrong and add details if you like.",
    av_hint_sin:"It is sent without the transaction's details: the portfolio belongs to someone else.",
    av_que:"What's wrong?", av_falta:"A transaction is missing", av_sobra:"There's one too many", av_repetido:"It's duplicated", av_importe:"Wrong amount", av_ajeno:"Data that isn't mine", av_carga:"It doesn't load", av_idea:"An idea", av_otra:"Something else",
    av_ph:"Add details if you like…", av_sent:"✓ Sent", av_saved:"Saved. It will be sent as soon as possible.", av_full:"Couldn't save it: this phone is out of space.",
    av_mine:"Your reports", av_st_wait:"Waiting to be sent", av_st_sent:"Sent", av_st_fixed:"Fixed in version {v}", av_ask:"Does it work now?", av_yes:"Yes", av_no:"No", av_va:"Works for you", av_no_va:"Still failing for you",
    av_r_dato:"We need one detail. Which bank is it?", av_r_sabido:"We already know: others have told us too.", av_r_ayuda:"This is explained in the help section.", av_r_apuntada:"Noted. If more people ask for it, we'll look into it.", av_r_no:"We're not going to do it for now.", av_r_banco:"Your bank isn't responding right now. Try again later.", av_r_borrar:"You can delete your account and data in Settings.", av_r_fuera:"Here we only handle app problems and ideas.", av_otro:"Other", av_abrir_ayuda:"Open help", av_ir_ajustes:"Go to Settings",
    wn_yours:"Your notes", wn_close:"Got it!",
    st_trnotif:"A notification for each logged expense", st_trnotif_hint:"Budget alerts still arrive",
    st_tring:"Log my purchases automatically", st_tring_hint:"Trade Republic and Google Wallet on this phone", st_tring_on:"✓ Done · your Trade Republic card purchases will come in on their own into this account", st_tring_off:"Trade Republic logging turned off", st_tring_nornd:"✕ This browser can't generate a secure key · not enabling it (better than a guessable one)", st_ios_shortcut:"iPhone Shortcut", st_ios_copy_url:"Copy Shortcut URL", st_ios_copied:"URL copied", st_ios_hint:"Paste it into the iPhone Shortcut so your Apple Pay purchases are logged automatically. It's personal: don't share it.",
    st_banksync_notif:"Sync when a bank notification arrives", st_banksync_notif_hint:"At most every 12 h",
    th_green:"Green", th_dark:"Dark", th_light:"Light", th_blue:"Blue", th_cyber:"Cyberpunk", cur_eur:"€ Euro", cur_usd:"$ Dollar", cur_gbp:"£ Pound", cur_chf:"CHF Swiss franc",
    rp_saved:"Report saved to Downloads",
    rp_saved_notif:"{f} · Tap to open", rp_saved_app:"Report saved. Tap the notification to open it.", rp_need_apk:"To save the report, update the app.", ios_au_bio_on:"Enable Face ID, Touch ID or passcode",ios_au_bio_off:"Disable Face ID, Touch ID or passcode",ios_au_bio_en:"Lock enabled",ios_au_bio_dis:"Lock disabled",ios_lk_unlockbtn:"Unlock",ios_lk_nocode:"Set up a device passcode to unlock.",ios_bio_need:"Set up a device passcode to enable the lock.",ios_tr_unavailable:"Direct connection to Trade Republic is unavailable on iOS.",ios_bill:"Bill",ios_instalment:"Instalment",ios_export:"Export my data",ios_shared:"File shared",ios_share_error:"Could not share the file.",rp_share:"Share",
    gl_contribute_title:"Add to {name}", gl_contribute_from:"Which bank does it come from?", gl_contribute_save:"Add {x}",
    v4_set_a11y:"Accessibility",
    st_textsize:"Text size",
    ts_small:"Normal", ts_normal:"Large", ts_big:"Extra large", ts_huge:"Huge",
    st_reduce_motion:"Reduce motion",
    st_contrast:"More contrast",
    st_theme_season:"Seasonal decor", st_theme_season_hint:"Seasonal colors and a soft background touch.",
    th_none:"None", th_mundial:"World Cup 🇪🇸", th_halloween:"Halloween 🎃", th_navidad:"Christmas 🎄", th_verano:"Summer ☀️", th_invierno:"Winter ❄️", th_pascua:"Easter 🐣", th_otono:"Autumn 🍂", th_primavera:"Spring 🌸",
    st_cur_compare_empty:"No exchange rates yet. Check your connection and tap retry.",
    st_cur_compare_retry:"Retry",
    st_cur_convert:"Currency converter",
    st_cur_convert_from:"From this currency",
    st_cur_convert_to:"To this currency",
    st_cur_convert_swap:"Swap",
    st_cur_convert_hint:"ECB reference rates. The result uses today's rate.",
    st_cur_convert_search_ph:"🔎 Search currency…", st_cur_convert_search_none:"No currency with that name.",
    currency_hint:"How amounts show across the app. You pick the currency separately when logging.",
    fx_unconverted:"Not converted", fx_total_incomplete:"Incomplete total: exchange rates are missing. Unconverted amounts are not included in euros.",
    cur_czk:"Czech koruna", cur_hkd:"Hong Kong dollar", cur_huf:"Hungarian forint", cur_idr:"Indonesian rupiah", cur_ils:"Israeli shekel", cur_isk:"Icelandic krona", cur_krw:"South Korean won", cur_myr:"Malaysian ringgit", cur_nzd:"New Zealand dollar", cur_php:"Philippine peso", cur_ron:"Romanian leu", cur_sgd:"Singapore dollar", cur_thb:"Thai baht", cur_zar:"South African rand",
    fx_waiting:"⏳ Fetching the exchange rate…", fx_no_rate:"✕ No exchange rate for that currency. Try again online.",
    ap_cur_lbl:"Expense currency", 
    cur_jpy:"¥ Yen", cur_cad:"C$ Canadian dollar", cur_aud:"A$ Australian dollar", cur_cny:"¥ Yuan", cur_mxn:"$ Mexican peso", cur_sek:"kr Swedish krona", cur_nok:"kr Norwegian krone", cur_dkk:"kr Danish krone", cur_pln:"zł Złoty", cur_brl:"R$ Real", cur_inr:"₹ Rupee", cur_try:"₺ Turkish lira",
  },
  ca:{
    tr_monthly_title:"Inversió mensual", tr_monthly_question:"És la teva aportació mensual?", tr_monthly_semantic:"Les pròximes del mateix pla, compte i import, a principi de mes, es reconeixeran soles.", tr_monthly_confirm:"Confirma la inversió", tr_monthly_done:"Aportació confirmada.", tr_monthly_error:"Potser no s'ha desat. Torna-ho a provar.",
    f_incomeown_action:"És un traspàs entre els meus comptes",f_incomeown_income:"Compta com a ingrés",f_incomeown_income_hint:"Només canvia aquesta entrada. La sortida es canvia a la seva fitxa.",f_incomeown_peer:"Marca també la sortida de {amount} a {bank}",f_incomeown_done:"Entrada marcada com a traspàs.",f_incomeown_income_done:"L’entrada compta com a ingrés.",f_incomeown_partial:"Entrada desada. Potser la sortida no. Torna-ho a provar.",
    f_source_pending:"Desant el canvi…",f_source_unconfirmed:"Potser no s'ha desat",
    f_source_save_error:"Potser no s'ha desat. Torna-ho a provar.",f_source_refresh:"Actualitza els moviments",
    f_owntransfer_title:"Ho vas enviar a un altre compte teu?", f_owntransfer_sub:"Han entrat {amount} a {bank}. Si són els teus mateixos diners, aquesta sortida no comptarà com a despesa.", f_owntransfer_yes:"Sí, són els meus diners", f_owntransfer_no:"No, és un pagament", f_owntransfer_pending:"Desant la teva resposta…", f_owntransfer_done:"Traspàs confirmat. Ja no compta com a despesa.", f_owntransfer_rejected:"Desat. No t'ho tornarem a preguntar.", f_owntransfer_error:"Potser no s'ha desat. Torna-ho a provar.",
    mode_change_reopen:"Tanca i torna a obrir l’app per acabar el canvi de mode.",
    beta_review_intro:"Revisa els canvis nous. Aprovar una tanda no la publica; l’entrega es comprova a part.",
    notes_unavailable:"No s’han pogut comprovar les novetats. Connecta i torna-ho a provar.",
    beta_notes_unavailable:"Comprovacions sense confirmar. Connecta i torna a obrir per carregar les d’aquesta versió.", beta_android_app:"app Android", beta_approved_pending:"Aprovada. No cal que l’aprovis de nou; falta confirmar-ne l’entrega.", beta_delivery_pending:"Pendent de publicar: {x}.", beta_delivery_unknown:"Entrega sense confirmar: {x}.",
    // Archivo109 ca: una función retirada no acredita entrega vigente.
    beta_historical_absent:"Referència històrica: aquesta funció ja no és a l’app. Es conserva la decisió anterior; no acredita cap entrega ni cal tornar-la a provar.", beta_historical_no_verdict:"Decisió anterior sense confirmar.", beta_historical_failed:"✗ Fallada desada", beta_historical_ok:"✓ Resultat desat: va bé", beta_historical_na:"— Resultat desat: no es va poder provar", beta_historical_note:"Comentari desat", beta_historical_note_missing:"El comentari anterior no està disponible aquí.",
    beta_historical_rejected:"⛔ Rebutjada", beta_historical_approved:"✅ Aprovada",
    beta_historical_no_active:"No hi ha comprovacions actives pendents. Les referències històriques conserven les decisions desades.", beta_historical_reset_locked:"Reiniciar conserva les decisions històriques i no les pot esborrar.",
    // Archivo109 ca: fin de la referencia.
    beta_revoked:"↺ Veredicte retirat", beta_server:"servidor", beta_revision_changed:"El codi ha canviat ({x}). El resultat anterior queda a l’historial; aquesta revisió necessita proves noves.", beta_reset_verdicts:"Per començar de zero, retira abans cada veredicte amb «Canviar d’opinió».",
    log_private:"[dada privada omesa]",

    help_create_cash:"Crear l’efectiu",
    help_cue_balance_miss:"No trobo aquest compte a la teva cartera.",
    help_cue_balance_many:"Tens {n} comptes a {bank}: mira’ls a Cartera.",
    help_cue_balance:"A {bank} tens {x}.",
    help_banks:"Falten moviments del banc",
    help_banks_body:"Obre Els meus bancs i reconnecta si apareix un avís.\nPrem Actualitzar una vegada.\nRevisa el mes i el banc a Despeses; per a mesos anteriors usa Importar històric.",
    help_cash:"Gastar en efectiu",
    help_cash_body:"Crea Efectiu a Cartera si encara no existeix.\nObre Apuntar en efectiu i indica la compra i l'import.\nDesa amb Efectiu seleccionat; el caixer no compta com a compra.",
    help_categories:"Corregir una categoria",
    help_categories_body:"Obre el moviment a Despeses.\nTria la categoria correcta.\nDesa i revisa els suggeriments futurs abans d'acceptar-los.",
    help_debts:"Préstecs i quotes",
    help_debts_body:"Obre Pla → Deutes.\nAfegeix el préstec amb el saldo i la quota.\nVincula cada càrrec una sola vegada.",
    help_goals:"Estalviar per a una meta",
    help_goals_body:"Obre Pla → Metes.\nCrea la meta i indica l'objectiu i la data.\nRevisa l'estalvi mensual que hi assignes.",
    help_history:"Importar històric",
    help_history_body:"Obre Importar històric.\nTria el banc i el període.\nRevisa cada moviment abans d'importar-lo.",
    help_intro:"Escriu o dicta què vols fer.",
    help_limited:"Has arribat al límit temporal de consultes. Les guies continuen disponibles.",
    help_open_accounts:"Obrir comptes",
    help_open_banks:"Obrir Els meus bancs",
    help_open_cash:"Apuntar en efectiu",
    help_open_debts:"Obrir Deutes",
    help_open_expenses:"Obrir Despeses",
    help_open_goals:"Obrir Metes",
    help_open_history:"Obrir Importar històric",
    help_open_receipts:"Obrir Rebuts",
    help_placeholder:"Pots dictar-ho amb el micro del teclat",
    help_question:"En què necessites ajuda?",
    help_receipts:"Rebuts del mes",
    help_receipts_body:"Obre Pla → Rebuts.\nRevisa el que queda pendent i el que ja s'ha cobrat.\nSi falta un càrrec antic, usa Importar històric i no l'apuntis dues vegades.",
    help_send:"Preguntar",
    help_show_settings:"Obre Configuració",
    help_title:"Pregunta’m",
    help_globito:"Pregunta’m el que vulguis",
    help_cue_cash:"Treure del caixer no és gastar. El que apuntes és el que compres després.",
    help_cue_cash_add:"L’efectiu s’afegeix a Cartera → Comptes. Després apuntes les compres des d’Apuntar.",
    help_cue_goals:"Si apartes diners per a una compra, crea una Meta a Pla.",
    help_cue_debts:"Si ja pages quotes d’un préstec, revisa-les a Deutes.",
    help_cue_banks:"Primer comprova la connexió a Els meus bancs i prem Actualitzar.",
    help_cue_history:"Per a mesos anteriors, fes servir Importar històric i revisa cada moviment.",
    help_cue_categories:"Obre el moviment a Despeses i canvia la categoria; Fuvy la recordarà.",
    help_cue_receipts:"A Rebuts veus el pendent del mes i el que ja s’ha cobrat.",
    help_cue_budget_left:"Et queden {x} de {b} al pressupost actual.",
    help_remote_try:"Provar amb més ajuda",
    help_remote_status_on:"OpenAI només s’usa si la guia local no basta i tu demanes més ajuda. No canvia la resta de respostes.",
    help_consent_no:"No, gràcies",
    help_consent_yes:"Sí",
    help_consent_body:"Fuvy enviarà a OpenAI només la pregunta que has escrit. Mai no envia saldos ni moviments. Pots revocar aquest permís a Configuració.",
    help_consent_title:"Vols usar OpenAI per entendre aquesta pregunta?",
    help_remote_setting:"Més ajuda amb OpenAI (només dubtes difícils)",
    help_remote_setting_hint:"Només s'envia la pregunta escrita, mai les teves xifres.",
    help_cue_goals_simple:"Metes està amagat al mode senzill. T’ho ensenyo a Configuració.",
    help_cue_next_bills_amount:"Et queden rebuts per {x} aquest mes.",
    help_cue_next_bills_one:"Et queda 1 rebut per {x} aquest mes.",
    help_cue_end_unknown:"Encara no puc calcular com acabaràs el mes.",
    help_cue_budget_over:"T’has passat {x} del pressupost actual.",
    help_cue_budget_none:"Encara no hi ha pressupost. Pots veure la despesa a Despeses.",
    help_cue_next_bills:"Et queden {n} rebuts per {x} aquest mes.",
    help_cue_next_bills_none:"No veig rebuts pendents aquest mes.",
    help_cue_budget_unknown:"Pressupost que et queda: {x}, perquè hi ha un import que no puc llegir.",
    help_cue_next_bills_unknown:"Rebuts pendents aquest mes: {n}. Total: {x}, perquè hi ha un import que no puc llegir.",
    help_cue_end_ok:"Amb el que falta per pagar, a {bank} acabaries el mes amb uns {x}.",
    help_cue_end_warn:"Compte: amb el que falta per pagar, {bank} acabaria en {x}.",
    help_cue_clarify:"Quin d’aquests temes busques?",
    help_maybe:"Crec que busques això:",
    help_secret:"No escriguis números de compte ni claus. Pregunta sense aquestes dades.",
    help_steps_show:"Pas a pas ▾",
    help_steps_hide:"Pas a pas ▴",
    help_try_again:"Tornar-ho a provar",
    help_unavailable:"OpenAI no ha pogut respondre ara. L’ajuda local continua disponible.",
    help_unknown:"No ho tinc clar. Tria un tema o explica què volies fer.",
    tq_abriendo:"Obrint…", rp_otra:"Ha canviat la cartera. Torna a crear la imatge.",
    help_wait:"Cercant una guia…",
    ch_calc:"Calculat al teu mòbil amb els teus moviments", ch_mirando:"Mirant els teus moviments…", ch_falla:"No ho he pogut calcular. Torna-ho a provar.", ch_miro:"Miro els teus moviments",
    ch_que:"Què vols saber?", ch_escribe:"Escriu o dicta", ch_mas:"Més ajuda", ch_hoy:"avui",
    ch_q_dinero:"En què se me'n van els diners?", ch_q_llego:"Arribo a final de mes?", ch_q_semana:"Què em cobren aquesta setmana?", ch_d_titulo:"Les teves despeses",
    ch_d_vacio:"Encara no hi ha despeses apuntades, així que no et puc dir en què se te'n van.", ch_d_vacio_sub:"Encara sense despeses",
    ch_d_ult:"El teu últim mes amb despeses", ch_d_sin:"Sense moviments d'aquell mes", ch_d_curso:"Aquest mes, fins al dia {d}", ch_d_medias:"Mes a mitges, no el comparo", ch_d_base:"Des d'aquí comparo", ch_d_enero:"Així va començar l'any", ch_l_ultimo:"Per a l'últim dia", ch_l_apartado:"Els {x} de rebuts que falten ja estan apartats.", ch_manana:"demà", ch_s_el:"{d}", ch_s_num:"Dos,Tres,Quatre,Cinc,Sis,Set,Vuit,Nou,Deu",
    ch_d_mas:"{x} més respecte a {m}", ch_d_menos:"{x} menys respecte a {m}", ch_d_igual:"Igual respecte a {m}", ch_l_titulo:"El que et queda",
    ch_l_pasado:"T'has passat", ch_l_limite:"D'un límit de {x}.", ch_l_sin:"No ho sé: no tens posat un límit de despesa.", ch_l_sin_sub:"Posa'l a Inici i et dic quant pots gastar al dia.",
    ch_l_est_no:"No hi arribes", ch_l_no:"No: ja t'has passat {x} del teu límit.", ch_l_todo:"Tens tot el límit apartat: no queda res per gastar.", ch_l_cero:"Has gastat just el teu límit: ja no et queda res.", ch_l_acaba:"El teu cicle s'acaba ja. Això és el que et queda.",
    ch_l_si:"Sí, si gastes {x} al dia.", ch_l_ojo:"Pel teu límit sí, gastant {x} al dia com a molt.", ch_l_rojo:"Compte: {bank} acabaria en números vermells.", ch_l_justo:"Just: hi arribes si gastes {x} al dia com a molt.", ch_l_ritmo:"A aquest ritme, no. Per arribar-hi, {x} al dia com a molt.", ch_l_dia:"Queda un dia.",
    ch_l_dias:"Queden {n} dies.", ch_l_hasta:"{x} al dia fins al {d}", ch_l_si_gastas:"En començar el dia, si gastes {x}", ch_s_titulo:"Propers 7 dies",
    ch_s_lado:"del {a} al {b}", ch_s_est0:"Res a la vista", ch_s_est1:"Un càrrec fins {d}", ch_s_est:"{n} càrrecs fins {d}",
    ch_s_uno:"Un càrrec d'aquí a {d}: {x}.", ch_s_van:"{n} càrrecs d'aquí a {d}: {x} en total.", ch_s_nada:"Res d'aquí a {d}.", ch_s_sin:"No ho sé: encara no tens rebuts ni quotes apuntats.",
    ch_s_sin_sub:"Apunta'ls a Pla i t'aviso del que ve.", ch_s_tarde1:"A part, un ja s'hauria d'haver cobrat. És a Pla.", ch_s_tarde:"A part, {n} ja s'haurien d'haver cobrat. Són a Pla.", ch_s_sindia1:"Un no té dia posat i no el compto.",
    ch_s_sindia:"{n} no tenen dia posat i no els compto.",

    beta_group:"Revisió", beta_collapse:"Plegar", beta_expand:"Desplegar",
    tab_dash:"Inici", tab_gastos:"Despeses", tab_plan:"Pla", tab_cartera:"Cartera", tab_inv:"Inversions", tab_patri:"Patrimoni", tab_compartido:"Compartit",
    tab_logros:"Assoliments",
    v4_hola:"Hola, {n}", v4_hola_anon:"Hola",
    v4_money_total:"Els teus diners en total", v4_of_month:"del mes",
    // INC-0810 ca: patrimonio de ahora.
    v4_hist_empty:"El teu històric comença avui", v4_net_first_acc:"Afegeix el teu primer compte", v4_net_unknown:"El total actual no està disponible.",
    v42_net_info_title:"Com es calcula", v42_net_chart:"Evolució del patrimoni",
    v42_net_i_flows:"Un traspàs resta sense entrada igual en un altre compte propi en tres dies, enllaç a broker o aportació periòdica coincident. El caixer resta patrimoni sense compte o butxaca d'efectiu.",
    v42_this_month:"Aquest mes", v42_remaining:"Et queden", v42_cycle_under_one:"<1\u00a0%",
    v42_net_missing:"Encara no hi ha gràfica: les dades comencen avui. Demà ja apareixerà.", v42_net_falta:"Falta el saldo de {bank}.", v42_net_falta_n:"{n} bancs", v42_net_bien:"Afegeix el teu pis o el teu cotxe", v42_net_nobien:"No en tinc",
    v42_net_i_accounts:"Comptes", v42_net_i_accounts_v:"moviments reals des de {day}", v42_net_i_accounts_later:" (algun des de més tard)",
    v42_net_i_kept_inv:"Inversions", v42_net_i_kept_assets:"Béns", v42_net_i_kept_manual:"Comptes manuals", v42_net_i_and:" i ", v42_net_i_kept_v:"valor conegut mantingut", v42_net_i_bridge:"Des del {day}", v42_net_i_bridge_v:"{what}: sense dades fins avui, la línia va recta",
    v42_net_i_debts:"Deutes", v42_net_i_debts_est:"segons les seves quotes", v42_net_i_debts_kept:"saldo actual mantingut", v42_net_i_debts_mixed:"segons les seves quotes; algun, saldo actual", v42_net_i_debts_norate:"; les quotes sense tipus d'interès es compten senceres com a capital", v42_net_i_debts_badrate:"; un tipus d'interès que no quadra amb la quota s'ignora", v42_net_i_ok:"Entesos", v42_net_i_share:"Comptes compartits", v42_net_i_share_v:"només la teva part del saldo i dels seus moviments", v42_net_i_share_legacy:"; els antics de {bank}, com vas dir a la fitxa del compte", v42_net_i_share_unsplit:"; els moviments antics de {bank} no diuen de quin compte van sortir i compten sencers",
    v42_range_1m:"1M", v42_range_3m:"3M", v42_range_6m:"6M", v42_range_1y:"1A", v42_range_all:"Tot",
    v42_net_cmp_up:"{x} més que {when}", v42_net_cmp_down:"{x} menys que {when}", v42_net_cmp_same:"Igual que {when}", v42_net_cmp_none:"Encara sense dades per comparar", v42_net_tap:"Toca per veure’ls",
    v42_net_when_1:"el mes passat", v42_net_when_n:"fa {n} mesos", v42_net_when_12:"fa un any", v42_net_i_cmp:"Comparació", v42_net_i_cmp_1m:"davant del mateix dia del mes passat", v42_net_i_cmp_n:"davant del mateix dia de fa {n} mesos", v42_net_i_cmp_12:"davant del mateix dia de fa un any", v42_net_i_cmp_all:"des del principi",
    v42_this_cycle:"Aquest cicle", v42_cycle_over:"T'has passat {x}", v42_cycle_start:"Cicle acabat de començar", v42_cycle_comfort:"Vas sobrat", v42_cycle_good:"Vas bé", v42_cycle_tight:"Vas justet", v42_cycle_slow:"Toca frenar una mica", v42_cycle_of:"lliures de {x}", v42_cycle_excess_of:"de més · límit {x}", v42_cycle_daily:"{x} al dia", v42_cycle_day:"durant 1 dia", v42_cycle_days:"durant {n} dies",
    // INC-0810 ca: fin del patrimonio de ahora.
    v4_nobud_t:"Posa-li un pressupost", v4_nobud_p:"Sense un límit al mes no es pot saber quant et queda.", v4_nobud_cta:"Posa-li un pressupost", v4_noup_row:"Els teus rebuts sortiran aquí", v4_recent_first:"Apunta la primera despesa", v4_noup_cta:"Connecta el teu banc", v4_nogoal_t:"Posa't un objectiu d'estalvi",
    v4_upcoming:"Pròxims càrrecs", v4_upcoming_in:"Al {mes}", v4_upcoming_in_v:"A l'{mes}", 
    v4_payment_pending:"Per confirmar",
    v4_payment_pending_hint:"No suma en el que queda per pagar.",
    v4_payment_mixed_hint:"Els traspassos no sumen en el que queda per pagar.",
    v4_payment_all_except_one:"Tot pagat, excepte {n} càrrec per confirmar.", v4_payment_all_except:"Tot pagat, excepte {n} càrrecs per confirmar.",
    v4_plan_transfers:"Traspassos previstos", f_link_unconfirmed:"{name} · sense confirmar",
    v4_charge_actual:"Càrrec {x}", v4_charge_expected:"Previst {x}",
    v4_your_goals:"Les teves metes", v4_recent:"Últims moviments",     v4_all:"Veure-ho tot ›", v4_plan_title:"El teu pla del mes", v4_plan_recibos:"Rebuts", v4_plan_deudas:"Deutes", v4_plan_metas:"Metes",
    v4_plan_left:"Queda per pagar al {month}",
    v4_plan_state_ok_h:"Aquest mes va bé", v4_plan_state_warn_h:"Compte aquest mes", v4_plan_state_bad_h:"Aquest mes es queda curt",
    v4_plan_state_ok:"Rebuts que surten de {bank}: {left}. El dia {day} et quedarien {min}, sense comptar les teves compres.",
    v4_plan_state_warn:"Vas just. Rebuts que surten de {bank}: {left}. El dia {day} et quedarien {min}, sense comptar les teves compres.", v4_plan_state_ok_noday:"Rebuts que surten de {bank}: {left}. Et quedarien {min}, sense comptar les teves compres.", v4_plan_state_warn_noday:"Vas just. Rebuts que surten de {bank}: {left}. Et quedarien {min}, sense comptar les teves compres.", v4_plan_state_left:"Et queden {left} de rebuts.",
    v4_plan_state_all_paid:"Ja has pagat tots els rebuts d'aquest mes; tens {x} a {bank}.",
    v4_plan_state_all_paid_nobank:"Ja has pagat tots els rebuts d'aquest mes.",
    v4_plan_state_none:"Encara no hi ha rebuts aquest mes.",
    v4_plan_biggest:"El càrrec més gran: {name} · {amount}",
    v4_aun_saldra:"El que encara sortirà", v4_aun_saldra_empty:"Res per pagar aquest mes.",
    v4_aun_entrara:"El que encara entrarà",
    v4_paid_fold:"Ja has pagat {n} rebuts · {amount}", v4_paid_fold_one:"Ja has pagat 1 rebut · {amount}",
    v4s_plan_left_title:"El que et queda per pagar", v4s_change_bills:"Canviar els meus rebuts",
    v4s_row_from:"surt de {bank}", v4s_row_debt:"la quota de {name}", v4s_row_income:"t'entra a {bank}", v4s_row_to:"traspàs a {bank}", v4s_row_invest:"per invertir a {bank}",
    pr6_por_pagar:"Per pagar", pr6_ojo_ocultar:"Amagar imports", pr6_ojo_ver:"Mostrar imports",
    v4_ver_mas:"Mostra'n més · {n}", v4_ver_menos:"Mostra'n menys",
    pr6_revisar:"Per revisar", pr6_ya_pagados:"Ja pagats", pr6_todos:"Tots", pr6_ver_los:"Mostra'ls tots ({n})",
    pr6_count:"{n} rebuts", pr6_count_one:"1 rebut", pr6_count_week:"{n} aquesta setmana", pr6_all_paid:"Tot pagat", pr6_nada:"Res per pagar aquest mes",
    pr6_llega:"En tens prou", pr6_falta:"Falten {x}", pr6_no_llegado:"No ha arribat",
    pr6_hoy:"avui", pr6_manana:"demà", pr6_en_dias:"d'aquí a {n} dies", pr6_tocaba_ayer:"tocava ahir", pr6_tocaba:"tocava fa {n} dies",
    pr6_cargo_de:"càrrec de {bank}", pr6_se_cobra:"Es cobra el {d} · {bank}", pr6_se_cobra_v:"Es cobra l'{d} · {bank}", pr6_este_ano:"Aquest any {x}",
    pr6_ya_pagado_btn:"Ja està pagat", pr6_no_es_este:"No és aquest rebut", pr6_es_este:"Sí, és aquest", pr6_ya_llego:"Ja ha arribat: és aquest càrrec", pr6_editar:"Edita",
    pr6_cual_cargo:"Quin és el càrrec?", pr6_con_cual:"Amb quin es va pagar?", pr6_buscar_cargo:"Cerca per nom o import",
    pr6_otros_cargos:"Altres càrrecs de {bank}", pr6_menos_cargos:"Menys càrrecs", pr6_sin_cargos:"Sense càrrecs de {bank} aquest mes", pr6_pend_banco:"Pendent del banc · el podràs triar quan es confirmi",pr6_pend_tocar:"Pendent del banc · toca'l per donar-lo per pagat",pr6_sin_resultados:"Res amb «{q}»",
    pr6_aun_no:"Encara no s'ha cobrat", pr6_marcar_a_mano:"Ho vaig pagar d'una altra manera", pr6_a_mano:"Marcat a mà", pr6_a_mano_sub:"marcat a mà", pr6_a_mano_toast:"{name} marcat a mà", pr6_desmarcar:"Desmarca", pr6_a_pagados_toast:"{name} passa a Ja pagats", pr6_undo_cambio:"No s'ha pogut desfer: ha canviat mentrestant", pr6_pagado_toast:"{name} pagat", pr6_vuelve_toast:"{name} torna a Per pagar", pr6_revisar_toast:"{name} passa a Per revisar", pr6_sin_cargo:"Sense càrrec del banc", pr6_link_fail:"No s'ha unit el càrrec. Torna-ho a provar.",
    pr6_fantasma:"Fa {n} mesos que no es cobra", pr6_ha_subido:"Ha pujat {x}", pr6_esperabas:"Esperaves {x}",
    pr6_nota_late:"Tocava el {d} i no ha arribat", pr6_nota_diff:"Ha cobrat {x} · esperaves {y}", pr6_nota_up:"Abans {x}",
    pr6_solo_mes:"Només aquest mes", pr6_desde_ahora:"A partir d'ara", pr6_actualizar:"Actualitza el preu", pr6_sigue:"Segueix actiu",
    pr6_ya_no:"Ja no el tinc", pr6_seguro_borrar:"Segur? Esborra", pr6_baja:"Com donar-te de baixa de {name}",
    pr6_manana_btn:"Recorda-m'ho demà", pr6_manana_toast:"{name}: t'ho recordo demà",
    pr6_pausar:"Pausa", pr6_hasta:"Fins a {m}", pr6_reanudar:"Reprèn", pr6_pausado_hasta:"pausat fins a {m}", pr6_este_mes_no:"aquest mes no",
    pr6_pausado_toast:"{name} pausat fins a {m}", pr6_pausa_mes_toast:"{name}: aquest mes no", pr6_reanudado_toast:"{name} reprès",
    pr6_precio_toast:"{name}: ara {x}",
    pr6_llega_t:"En tens prou?", pr6_te_faltan:"et falten", pr6_justo:"el més just, el {d}", pr6_justo_hoy:"el més just, avui", pr6_justo_sin:"el més just",
    pr6_tienes_hoy:"Tens avui", pr6_faltan_recibos:"Rebuts que falten", pr6_parte_otros:"Part d'altres", pr6_dia_n:"{name} · dia {d}",
    pr6_pasa:"Passa {x} a {bank} abans del {d}", pr6_pasa_hoy:"Passa {x} a {bank} avui", pr6_pasa_sin:"Passa {x} a {bank}",
    pr6_enlazado_x:"Unit · {x}", pr6_enlazado:"Unit", pr6_enlazado_d:"Unit al càrrec del {d}", pr6_ver_deuda:"Mostra-ho a Deutes", pr6_deuda_mas:"El banc va cobrar {x} més que la quota.", pr6_deuda_menos:"El banc va cobrar {x} menys que la quota.", pr6_parcial:"Pagat {a} de {b}", pr6_parcial_falta:"en falten {c}", pr6_es_cuota:"Sí, és la quota", pr6_cuota_a:"Canvia la quota a {x}", pr6_cuota_a_t:"Vols canviar la quota a {x}?", pr6_cuota_a_s:"Canvia el total o el termini del deute.", pr6_cuota_a_ok:"Canvia", pr6_deuda_sin_dia:"La quota no té dia de càrrec.", pr6_deuda_sin_banco:"Encara no és a l'extracte del banc.",
    pr6_de_una_vez:"D'un cop", pr6_a_plazos:"A terminis", pr6_meses_n:"{n} mesos", pr6_meses:"Mesos", pr6_meses_min:"De 2 a 120 mesos", pr6_entrada:"Entrada", pr6_entrada_x:"Entrada {x}", pr6_cuota_hasta:"Sense interessos, fins a {d}", pr6_al_mes:"{x}/mes", pr6_plazos_que:"Què compres?", pr6_crear_deuda:"Crear el deute", pr6_colchon:"Coixí després de la despesa", pr6_colchon_de:"{bank} · mín. {x}",
    pr6_si_gasto:"I si gasto…?", pr6_importe:"Import", pr6_si_llega:"N'hi ha prou · et queden {x}", pr6_no_llega:"No n'hi ha prou · falten {x}",
    pr6_entra_en:"entra a {bank}", pr6_dia:"dia {d}", pr6_dia_menos:"Un dia abans", pr6_dia_mas:"Un dia després",
    pr6_sin_restar:"Pagat, encara sense restar del saldo", pr6_ya_restado:"Sense cobrar, ja restat del saldo", pr6_fresh_now:"saldo d'ara", pr6_fresh_min:"saldo de fa {n} min", pr6_fresh_h:"saldo de fa {n} h", pr6_fresh_ayer:"saldo d'ahir", pr6_fresh_d:"saldo de fa {n} dies", pr6_fresh_fecha:"saldo del {x}",
    // Pla › Rebuts v6, tanda 6: resum del mes tancat, vista del mes següent i primer ús.
    pr6c_titulo:"{mes} tancat", pr6c_total:"{x} en rebuts", pr6c_vs:"{d} respecte a {mes}", pr6c_vs_sin_datos:"Respecte a {mes}: sense dades {largo}", pr6c_vs_sin_recibos:"Respecte a {mes}: sense rebuts {largo}", pr6c_igual:"igual que {mes}",
    pr6c_sube:"{name}, més que {mes}", pr6c_subio:"{name} ha pujat", pr6c_bajo:"{name} ha baixat", pr6c_no_llegaron:"Rebuts que no han arribat", pr6c_cerrar:"Tanca el resum",
    pr6_se_van:"Previst · {month}", pr6_nada_sig:"Res previst per a {month}",
    pr6_onb_n:"{n} càrrecs que es repeteixen", pr6_onb_1:"1 càrrec que es repeteix", pr6_onb_en:"a {x}", pr6_onb_vacio:"Encara no tens rebuts", pr6_empezar:"Comença", pr6_add_vacio:"Afegeix un rebut",
    pr6_imp_t:"{n} de {m} són rebuts", pr6_imp_quitar:"Treu-los tots", pr6_imp_marcar:"Marca'ls tots", pr6_imp_add:"Afegeix {n} rebuts", pr6_imp_add1:"Afegeix 1 rebut", pr6_imp_ninguno:"Cap",
    pr6_imp_toast:"{n} rebuts afegits", pr6_imp_toast1:"1 rebut afegit",
    // Pla › Rebuts v6, tanda 4: afegir i editar per passos (SPEC §7).
    rp4_t_name:"Quin rebut és?", rp4_name_ph:"Netflix, llum, lloguer…", rp4_visto:"Vist al teu banc", rp4_dia:"dia", rp4_dup:"Ja tens «{name}»", rp4_dup_dia:"{x} el dia {d}", rp4_dup_ver:"Obre'l", pr6_cuota:"quota",
    rp4_t_amount:"Quant és?", rp4_variable:"Canvia cada mes", rp4_t_when:"Quan es cobra?", rp4_once:"Només una vegada", rp4_split:"En diversos pagaments",
    rp4_otro_pago:"Un altre pagament", rp4_quitar_pago:"Treu aquest pagament", rp4_dia_menos:"Un dia abans", rp4_dia_mas:"Un dia després", rp4_dia_n:"dia {d}",
    rp4_importe_pago:"Import del pagament {n}", rp4_t_account:"De quin compte surt?", rp4_t_sum:"Tot bé?", rp4_t_edit:"Edita el rebut",
    rp4_r_name:"Nom", rp4_r_amount:"Import", rp4_r_day:"Dia", rp4_r_date:"Data", rp4_r_pays:"Pagaments", rp4_r_account:"Compte",
    rp4_en_pagos:"{x} en {n} pagaments", rp4_una_vez:"una sola vegada", rp4_solo_mes:"Només {m}", rp4_scope:"Quan s'aplica", rp4_mes_cobra:"Aquest mes es cobra {x}", rp4_mes_pagado:"{m} ja està pagat",
    rp4_next:"Següent", rp4_add:"Afegeix el rebut", rp4_listo:"Fet", rp4_guardar:"Desa", rp4_cerrar:"Tanca",
    rp4_saved:"{name} actualitzat", rp4_saved_mes:"{name}: només aquest mes", rp4_baja_antes:"Abans, dona't de baixa de {name}",
    rp4_s_luz:"Llum", rp4_s_agua:"Aigua", rp4_s_gas:"Gas", rp4_s_internet:"Internet", rp4_s_movil:"Mòbil", rp4_s_alquiler:"Lloguer",
    rp4_s_seguro:"Assegurança", rp4_s_gimnasio:"Gimnàs", rp4_s_netflix:"Netflix", rp4_s_spotify:"Spotify", rp4_s_hacienda:"Hisenda", rp4_s_comunidad:"Comunitat",
    v4_gastos_title:"Les teves despeses",
    v4_gastos_cat_limit:"límit {x}",
    g_cat_budget_title:"Límit a {cat}", g_cat_budget_sub:"Orientatiu: no canvia el pressupost. Buit o 0 = sense límit.",
    g_cat_budget_clear:"Treu el límit",
    v4_cartera_title:"La teva cartera", v4_cuentas:"Els teus comptes", v4_connect_accounts:"Connectar comptes", v4_inversiones:"Les teves inversions", v4_inv_positions:"{n} posicions", v4_inv_position:"1 posició",
    v4_sync_banks:"Sincronitza els bancs", v4_sync_banks_done:"✓ Bancs sincronitzats",
    v4_sync_broker_ok:"📈 {b} al dia", v4_sync_broker_sin_efectivo:"{b}: efectiu no llegit, es conserva l'anterior", v4_sync_brokers_ok:"📈 Brokers al dia", v4_sync_broker_exp:"⚠ {b}: sessió caducada · reconnecta a Configuració → Bancs", v4_tr_inv_exp:"⚠ Inversions de Trade Republic: sessió caducada", v4_tr_bk_exp:"⚠ Compte de Trade Republic: cal reconnectar-lo",
    ap_bank:"Banc", ap_bank_none:"Sense banc", ap_date:"Data",
    cal_today:"Avui", cal_prev:"Mes anterior", cal_next:"Mes següent",
    bk_soon_sub:"El banc demana renovar el permís cada pocs mesos. Si caduca, el saldo i els moviments deixen d’actualitzar-se.", bk_soon_cta:"Renova el permís de {bank}",
    bk_issue:"{bank} necessita el teu permís", bk_issue_sub:"El permís de lectura ha caducat (obligatori cada pocs mesos): el saldo pot estar desfasat. Un toc i llest.",
    bk_issue_cta:"Reconnecta {bank}",
    bk_notif_title:"Un banc necessita que el reconnectis",
    bk_notif_one:"{bank} demana permís altra vegada · toca per veure l'avís",
    bk_notif_noacct:"{bank} està enllaçat però sense comptes · toca per veure l'avís",
    bk_notif_n:"{n} bancs necessiten que els reconnectis · toca per veure'ls",
    bk_tr_notif_title:"Inversions de Trade Republic desconnectades",
    bk_tr_notif_body:"La sessió ha caducat · toca per veure l'avís a Cartera",
    bk_issue_pending:"{bank} es va quedar a mig connectar", bk_issue_pending_sub:"Vas començar a connectar-lo però el banc no va arribar a donar el permís, així que no porta ni saldo ni moviments. Torna-ho a provar des d'aquí.", bk_notif_pending:"{bank} no va arribar a connectar-se · toca per acabar",
    bk_issue_corto:"{bank} s'ha desconnectat", bk_issue_corto_sub:"La renovació no va arribar a acabar: no porta saldo ni moviments fins que el reconnectis.", bk_noren:"No s'ha renovat. Continua funcionant fins al dia {x}",
    bk_issue_noacct:"{bank} està connectat a mitges", bk_issue_noacct_sub:"L'enllaç existeix però el banc no dóna cap compte. Torna a connectar-lo i tria els comptes que vulguis veure.",
    bs_dead:"Sessió caducada", bs_cta:"Reconnecta", bs_aria:"{broker}: sessió caducada, darrera dada {x}. Reconnecta",
    bs_aria_0:"{broker}: sessió caducada. Reconnecta", bk_mi_notif_title:"MyInvestor està desconnectat",
    bk_tr_ob:"Trade Republic (banc): permís caducat",
    bk_tr_ob_noacct:"Trade Republic (banc): no retorna cap compte",
    bk_tr_ob_sub:"Connexió de banc: porta les compres amb targeta. No afecta les posicions ni l'efectiu.",
    bk_tr_ob_cta:"Renovar el permís del banc",
    bk_tr_ob_btn:"Renova",
    ini_bank_issue_many:"{n} bancs necessiten atenció", ini_bank_issue_cta:"Revisa", ses_cerrada:"S'ha tancat la teva sessió", ses_cerrada_bancos:"Torna a entrar i els teus bancs tornen.", ses_entrar:"Entra",
    v4_acc_locked:"El saldo dels comptes connectats el porta el banc sol; el nom i el rol sí que els pots canviar.",
    v4_sel_partial:"Seleccionat", v4_edit_goods:"Edita els béns",
    goods_add:"Afegeix un bé", goods_name:"Nom del bé", goods_value:"Valor en euros", goods_home:"Habitatge", goods_car:"Vehicle", goods_invalid:"Escriu un nom i un valor vàlid, amb fins a dos decimals.", goods_delete:"Esborra el bé", goods_delete_q:"Vols esborrar {name}?", goods_delete_sub:"Deixarà de comptar en el patrimoni. No s'esborren comptes ni moviments.",
    v4_debts_foot_a:"Deutes", v4_debts_foot_b:"ja descomptats",
    v4_apuntar:"Apuntar", v4_gasto:"Despesa", v4_ingreso:"Ingrés", 
    v4_apuntar_need:"Posa un import 🙂", v4_apuntar_ok:"✓ Despesa apuntada", v4_apuntar_ok_in:"✓ Ingrés apuntat",
    v4_back:"Tornar",
    v4_debts_ends:"acabes el {d}", v4_amort_now:"Amortitza ara",
    v4_debt_party_1:"🎉 {name}: ÚLTIMA quota aquest mes ({x})!", v4_debt_party_sub:"Després, {x}/mes lliures per a tu.",
    v4_goals_hero:"Estalviat en metes", v4_goal_new:"Nova meta d'estalvi",
    v4_set_profile_sync:"sincronitzat ✓", v4_set_profile_local:"en aquest dispositiu",
    v4_set_appear:"Aparença", v4_set_easy:"Per començar fàcil",
    v4_set_money:"Diners",
    v4_set_g_look:"Com es veu", v4_set_g_money:"Diners i bancs", v4_set_g_data:"Dades", v4_set_g_account:"Compte i privadesa",
    v4_set_tour:"Veure el tutorial",
   hv_copied:"Valors copiats", hv_copy_fail:"No s’han pogut copiar",
    v4_moved_cat:"Mogut a {cat}", v4_cuota_confirmada:"Confirmada com a quota de {name}", 
    v4_exp_del:"Esborra", v4_exp_del_q:"Vols esborrar «{name}»?", v4_exp_del_sub:"El podràs recuperar durant 5 segons.",
    f_amount_aria:"Import", f_concept_ph:"Afegeix el concepte", f_cat:"Categoria",
    f_cat_all:"Totes ›", f_kb_done:"Fet", f_cat_all_title:"Totes les categories", f_meta_cash:"Efectiu", 
    f_cta_add:"Apuntar {x}", f_cta_add_in:"Apuntar ingrés de {x}", f_autosaved:"Desat ✓", f_del:"Esborra la despesa", f_del_in:"Esborra l'ingrés",
    f_note_row:"Nota", f_debt_row:"És la quota d'un deute", f_no:"No",
    f_adj_recibo:"Rebut", f_adj_deuda:"Deute", f_adj_meta:"Meta", f_adj_retirada:"Retirada",
    f_receipt_row:"Paga un rebut", f_receipt_hint:"Tria el rebut que paga aquest càrrec. Pots desfer-ho.",
    f_receipt_none:"Cap rebut per pagar d'aquell mes encaixa amb aquest càrrec.", f_receipt_diag:"Copia les dades per demanar ajuda",
    f_receipt_confirm:"Confirma el pagament de {name}", f_receipt_confirm_sub:"Càrrec: {merchant} · {amount} · {bank} · {date}. Previst: {expected} · {planned}. Confirma només si paga el rebut sencer, encara que canviï l'import; si és només una part, cancel·la. Comptarà al Pla, no al pressupost.",
    f_receipt_yes:"Confirma el pagament complet", f_receipt_unlink:"Treu del rebut",
    f_receipt_cede:"Substitueix el càrrec de {merchant} del {date}.",
    f_receipt_possible_same:"Pot ser el mateix càrrec que {name} del {date}", f_receipt_other_payment:"És un altre pagament",
    f_recibo_marca:"És el càrrec del teu rebut «{name}»: ja compta al Pla i aquí no suma.", f_recibo_quiza:"Sembla el càrrec del teu rebut «{name}» i aquí no suma. Si no ho és, digues-ho i comptarà.", f_recibo_no:"No és aquest rebut", f_recibo_si:"Sí, és aquest rebut",
    f_locked_toast:"El banc fixa l'import, el compte i si entren o surten diners. La categoria sí que es pot corregir aquí.",
    f_withdraw_action:"És una retirada d'efectiu",
    f_withdraw_title:"És una retirada d'efectiu?",
    f_withdraw_sub:"Aquests {x} passaran a Traspàs i no comptaran com a despesa. El teu efectiu no canvia.",
    f_withdraw_ok:"Marca com a traspàs",
    f_withdraw_pending:"Desant la retirada…",
    f_withdraw_done:"Traspàs: no compta com a despesa.",f_traspaso_derivado:"Traspàs entre els teus comptes: no compta.",f_traspaso_no:"No és un traspàs",f_dividendo:"Dividend reinvertit: va entrar i sortir el mateix import. No compta.",f_dividendo_no:"No és un dividend",f_dividendo_sigue:"Torna a comptar a {cat}", f_dividendo_si:"És un dividend reinvertit?",
    f_tarjeta_q:"És el pagament de la teva targeta?", f_tarjeta_sub:"Les compres amb targeta ja compten una a una.", f_tarjeta_si:"Sí, és el pagament", f_tarjeta_no:"No és això",
    f_tarjeta_seguro:"És el pagament de la teva targeta: no suma, perquè les seves compres ja compten. Si porta interessos, tampoc no es compten.",
    f_withdraw_unconfirmed:"Potser no s'ha desat",
    f_withdraw_error:"Potser no s'ha desat. Actualitza els moviments i torna-ho a provar.",
    f_withdraw_cash_limit:"Això no suma al teu efectiu. Apunta-ho a mà a Cartera.",
    f_withdraw_receipt_blocked:"Aquest càrrec paga un rebut. Primer toca «Treu del rebut».",
    f_withdraw_receipt_pending:"Espera que es desi la retirada.",
    f_withdraw_receipt_undone:"Retirada desada. S'ha tret del rebut, que torna a estar per pagar.",
    f_fx_eq:"= {x} amb el canvi del {date}", f_undo_deleted:"Despesa esborrada", f_undo:"Desfés",
    v4_exp_note:"Concepte", v4_exp_note_ph:"De què era (ex. sopar de dissabte)",
    v4_budget_sheet:"El teu pressupost del mes", v4_budget_sheet_h:"Només el dia a dia: súper, bars, capricis. Els rebuts van a part.",
    v4_budget_usar:"Fes servir {x}", v4_budget_sug_s:"Sous {x}", v4_budget_sug_r:"rebuts {x}", v4_budget_sug_d:"deutes {x}",
    desp_t:"T'he guardat {x}", desp_s:"Et sobren amb rebuts, deutes, metes i estalvi ja apartats", desp_mas:"Ja descomptats els {x} de més", desp_tapa:"Puc tapar {x}", desp_falta:"Continuaràs {x} per sobre", desp_justo:"Et quedes just al límit", desp_usar:"Fes-los servir", desp_guardo:"Aquesta me la guardo:\nés per als teus rebuts", desp_linea:"Amb el del rebost", desp_hecho:"{x} més per gastar", desp_tapado:"{x} tapats",
    st_mode_hint:"El Pla només amb rebuts: sense deutes ni metes.",
    settings:"Configuració", language:"Idioma", theme:"Tema de color", currency:"Moneda en pantalla",
    save:"Desa", backup:"Còpia de seguretat", st_imports:"Importacions",
    st_export_data:"Descarrega les meves dades", st_export_data_row:"Descarrega les meves dades",
    st_export_data_hint:"Genera un fitxer JSON amb la teva cartera, despeses, deutes, metes i llar. Sense contrasenyes ni tokens.",
    st_export_data_confirm:"Es descarregarà un fitxer JSON amb totes les teves dades de l'app (comptes, despeses, deutes, metes, llar…). No inclou contrasenyes ni tokens de sessió.",
    st_export_data_ok:"⬇️ Descarregar", st_export_data_done:"✓ Còpia descarregada",
    st_exp_nosave:"Aquest dispositiu no ha pogut desar els últims moviments. Podrien faltar en reobrir l'app.",
    eb_title:"Alguna cosa ha fallat", eb_msg:"L'app ha tingut un error en dibuixar. Les teves dades estan segures. Descarrega una còpia per si de cas i recarrega.", eb_export:"⬇️ Descarrega còpia de seguretat", eb_export_fail:"No s'ha pogut descarregar la còpia. Recarrega i torna-ho a provar.", err_generic:"No ha sortit bé. Torna-ho a provar.", err_offline:"Sense connexió. Torna-ho a provar.", err_login:"Correu o contrasenya incorrectes.", err_pass:"Contrasenya incorrecta.", err_registered:"Aquest correu ja té compte.", err_unconfirmed:"Confirma el correu abans d'entrar.", err_signup_off:"Les altes estan tancades de moment.", err_ratelimit:"Massa intents. Espera uns minuts i torna-ho a provar.", err_captcha:"No s'ha pogut comprovar que no ets un robot. Torna-ho a provar.", err_cloud_off:"Núvol no disponible.", err_cloud_format:"El núvol porta dades estranyes: es queden les d'aquest mòbil.", err_cloud_pull:"No s'ha pogut portar el del núvol. El d'aquest mòbil continua aquí.", au_bio_need:"Configura primer l'empremta o el bloqueig de pantalla del mòbil.", au_bio_nosupport:"Aquest dispositiu no permet fer servir l'empremta aquí.", pr_no_tickers:"Cap inversió té preu automàtic.", pr_login:"Inicia la sessió per actualitzar preus.", pr_updating:"Actualitzant preus…", pr_none:"No han arribat preus. Torna-ho a provar més tard.", nav_aria:"Navegació", eb_reload:"🔄 Recarrega l'app",
    off_pill:"📴 Sense connexió · es desa en aquest dispositiu",
    upd_ready:"✨ Nova versió · toca per actualitzar",
    upd_downloading:"⬇️ Baixant versió nova…",
    upd_notif:"Hi ha una actualització (v{v}) a punt. Toca per instal·lar-la.",
    upd_notif_web:"Hi ha una versió nova de l'app. Toca el botó de dalt per actualitzar.",
    upd_notif_apk:"Hi ha una app nova (v{v}). Toca el botó de dalt per instal·lar-la.",
    apk_ready:"⬇️ App {v} a punt · toca per instal·lar", apk_downloading:"Baixant l'actualització… s'obrirà l'instal·lador", apk_perm:"Permet «instal·lar apps desconegudes» a Fuvy i torna a tocar el botó",
    apk_why_noapp:"Instal·lar l'app només es pot des de l'app d'Android", apk_why_oldapk:"L'app que tens instal·lada no sap actualitzar-se sola: instal·la l'última a mà un cop",
    apk_why_manifest:"El canal {ch} no diu quina app hi ha publicada", apk_why_noinfo:"No es pot llegir quina versió de l'app tens instal·lada", apk_why_play:"Les actualitzacions de l'app arriben per Google Play",
    apk_why_state:"app: el canal {ch} ofereix la {want}, tens la {have}", apk_ch_beta:"proves", apk_ch_stable:"estable",
    ob_signup:"Crea un compte nou",
    st_notifs:"Notificacions", st_simple_lbl:"Mode senzill",
    st_search_ph:"Cerca als ajustos…", st_search_none:"Res amb aquest nom. Prova amb «tema», «banc», «còpia»…",
    st_updates:"Actualitzacions", st_update:"Cerca actualització",
    st_up_ok:"✓ Estàs a l'última", ota_sin_firma:"Actualització sense signatura: no s'instal·la", st_up_applying:"⬇️ Actualitzant a la v{v}… l'app es recarrega sola en uns segons", st_up_apk:"⬇️ App {v} disponible · baixant, s'obrirà l'instal·lador",
    st_widget_hint:"📱 Widget: mantén premut l'escriptori → Widgets → Fuvy. Veuràs la despesa del mes i el que et queda.",
    st_news:"Novetats", st_news_row:"Veure novetats",
    st_feedback:"Envia un suggeriment o error", st_shared:"Llar i despeses compartides",
    st_telemetry:"Enviar diagnòstic i ús", st_telemetry_hint:"Errors i pantalles usades, sense imports ni comerços. Apaga-ho i no s'envia res.",
    st_account:"El teu compte", st_privacy:"Privacitat i dades", st_delete_acc:"Esborrar el meu compte",
    st_delete_acc_sub:"S'esborraran totes les teves dades al núvol (despeses, comptes, inversions…). No es pot desfer.",
    st_delete_acc_ok:"Sí, esborrar tot", st_delete_acc_pwd:"Confirma amb la contrasenya",
    st_delete_acc_pwd_sub:"Per seguretat, escriu la contrasenya del teu compte de Fuvy.",
    st_delete_acc_done:"✓ Compte esborrat · dades eliminades",
    st_delete_acc_members:"✕ Comparteixes la teva cartera amb una altra persona. Deixa de compartir-la abans d'esborrar el compte.",
    st_sync_conflict:"⚠ Un altre dispositiu ha desat canvis abans: s'ha recarregat des del núvol",
    wn_title:"Novetats", wn_current:"la teva versió",
    wn_older:"Veure {n} versions anteriors",
    wn_fb_title:"💬 Alguna cosa a dir?", wn_fb_hint:"Suggeriments o errors: queden desats i arriben amb la teva versió.",
    wn_fb_ph:"Escriu el suggeriment o l'error que has vist…", wn_fb_send:"Envia", wn_fb_sent:"✓ Apuntat i enviat", wn_fb_offline:"✓ Apuntat a les teves notes (no s'ha pogut enviar; queda desat)",
    av_title:"Explica un problema", av_kw:"error avís avisos suggeriment idea",
    av_hint:"Arriba amb la teva versió. Tria què passa i, si vols, explica-ho.", av_hint_mov:"S'envia amb les dades d'aquest moviment. Tria què passa i, si vols, explica-ho.",
    av_hint_sin:"S'envia sense les dades del moviment: la cartera és d'una altra persona.",
    av_que:"Què passa?", av_falta:"Falta un moviment", av_sobra:"Sobra un moviment", av_repetido:"Està repetit", av_importe:"Import malament", av_ajeno:"Dades que no són meves", av_carga:"No carrega", av_idea:"Una idea", av_otra:"Una altra cosa",
    av_ph:"Explica-ho si vols…", av_sent:"✓ Enviat", av_saved:"Desat. S'enviarà tan aviat com es pugui.", av_full:"No s'ha pogut desar: no queda espai en aquest mòbil.",
    av_mine:"Els teus avisos", av_st_wait:"Pendent d'enviar", av_st_sent:"Enviat", av_st_fixed:"Arreglat a la versió {v}", av_ask:"Ja et va?", av_yes:"Sí", av_no:"No", av_va:"Et va", av_no_va:"Et continua fallant",
    av_r_dato:"Ens falta una dada. Amb quin banc et passa?", av_r_sabido:"Ja ho sabem: ens ho ha explicat més gent.", av_r_ayuda:"Això està explicat a l'ajuda.", av_r_apuntada:"Apuntada. Si la demana més gent, l'estudiarem.", av_r_no:"De moment no la farem.", av_r_banco:"Ara mateix el teu banc no respon. Prova-ho més tard.", av_r_borrar:"Pots esborrar el teu compte i les teves dades des d'Ajustos.", av_r_fuera:"Aquí només mirem errors i idees de l'app.", av_otro:"Altre", av_abrir_ayuda:"Obre l'ajuda", av_ir_ajustes:"Ves a Ajustos",
    wn_yours:"Els teus apunts", wn_close:"Entesos!",
    st_trnotif:"Un avís per cada despesa apuntada", st_trnotif_hint:"Els de pressupost arriben igual",
    st_tring:"Apuntar les meves compres soles", st_tring_hint:"Trade Republic i Google Wallet d'aquest mòbil", st_tring_on:"✓ Fet · les teves compres amb la targeta de Trade Republic entraran soles en aquest compte", st_tring_off:"Apuntat de Trade Republic desactivat", st_tring_nornd:"✕ Aquest navegador no pot generar una clau segura · no s'activa (millor això que una clau endevinable)", st_ios_shortcut:"Drecera d'iPhone", st_ios_copy_url:"Copiar URL de la drecera", st_ios_copied:"URL copiada", st_ios_hint:"Enganxa-la a la drecera d'iPhone perquè les teves compres amb Apple Pay s'apuntin soles. És personal: no la comparteixis.",
    st_banksync_notif:"Sincronitzar quan arribi un avís del banc", st_banksync_notif_hint:"Com a màxim cada 12 h",
    th_green:"Verd", th_dark:"Fosc", th_light:"Clar", th_blue:"Blau", th_cyber:"Cyberpunk", cur_eur:"€ Euro", cur_usd:"$ Dòlar", cur_gbp:"£ Lliura", cur_chf:"CHF Franc suís",
    rp_saved:"Informe desat a Baixades",
    rp_saved_notif:"{f} · Toca per obrir-lo", rp_saved_app:"Informe desat. Toca l'avís per obrir-lo.", rp_need_apk:"Per desar l'informe, actualitza l'app.", ios_au_bio_on:"Activa Face ID, Touch ID o el codi",ios_au_bio_off:"Desactiva Face ID, Touch ID o el codi",ios_au_bio_en:"Bloqueig activat",ios_au_bio_dis:"Bloqueig desactivat",ios_lk_unlockbtn:"Desbloqueja",ios_lk_nocode:"Posa un codi al dispositiu per desbloquejar.",ios_bio_need:"Configura un codi al dispositiu per activar el bloqueig.",ios_tr_unavailable:"La connexió directa amb Trade Republic no està disponible a iOS.",ios_bill:"Rebut",ios_instalment:"Quota",ios_export:"Exporta les meves dades",ios_shared:"Fitxer compartit",ios_share_error:"No s’ha pogut compartir el fitxer.",rp_share:"Compartir",
    gl_contribute_title:"Aporta a {name}", gl_contribute_from:"De quin banc surt?", gl_contribute_save:"Aporta {x}",
    v4_set_a11y:"Accessibilitat",
    st_textsize:"Mida de la lletra",
    ts_small:"Normal", ts_normal:"Gran", ts_big:"Molt gran", ts_huge:"Enorme",
    st_reduce_motion:"Reduir animacions",
    st_contrast:"Més contrast",
    st_theme_season:"Decoració de temporada", st_theme_season_hint:"Colors i un detall suau de fons segons l'estació.",
    th_none:"Cap", th_mundial:"Mundial 🇪🇸", th_halloween:"Halloween 🎃", th_navidad:"Nadal 🎄", th_verano:"Estiu ☀️", th_invierno:"Hivern ❄️", th_pascua:"Pasqua 🐣", th_otono:"Tardor 🍂", th_primavera:"Primavera 🌸",
    st_cur_compare_empty:"Encara no hi ha tipus de canvi. Comprova la connexió i prem reintentar.",
    st_cur_compare_retry:"Reintentar",
    st_cur_convert:"Convertidor de monedes",
    st_cur_convert_from:"D'aquesta moneda",
    st_cur_convert_to:"A aquesta moneda",
    st_cur_convert_swap:"Intercanviar",
    st_cur_convert_hint:"Tipus del BCE (referència). El resultat usa el canvi del dia.",
    st_cur_convert_search_ph:"🔎 Cerca una moneda…", st_cur_convert_search_none:"Cap moneda amb aquest nom.",
    currency_hint:"Com es veuen els imports a tota l'app. En apuntar tries la moneda a part.",
    fx_unconverted:"Sense conversió", fx_total_incomplete:"Total incomplet: falten tipus de canvi. Els imports sense convertir no s’inclouen en euros.",
    cur_czk:"Corona txeca", cur_hkd:"Dòlar de Hong Kong", cur_huf:"Fòrint hongarès", cur_idr:"Rupia indonèsia", cur_ils:"Xéquel israelià", cur_isk:"Corona islandesa", cur_krw:"Won sud-coreà", cur_myr:"Ringgit malaisi", cur_nzd:"Dòlar neozelandès", cur_php:"Peso filipí", cur_ron:"Leu romanès", cur_sgd:"Dòlar de Singapur", cur_thb:"Baht tailandès", cur_zar:"Rand sud-africà",
    fx_waiting:"⏳ Portant el tipus de canvi…", fx_no_rate:"✕ Sense tipus de canvi per a aquesta moneda. Prova amb connexió.",
    ap_cur_lbl:"Moneda de l'apunt", 
    cur_jpy:"¥ Ien", cur_cad:"C$ Dòlar canadenc", cur_aud:"A$ Dòlar australià", cur_cny:"¥ Iuan", cur_mxn:"$ Peso mexicà", cur_sek:"kr Corona sueca", cur_nok:"kr Corona noruega", cur_dkk:"kr Corona danesa", cur_pln:"zł Złoty", cur_brl:"R$ Real", cur_inr:"₹ Rúpia", cur_try:"₺ Lira turca",
  },
};
// Modo Sencillo: además de ocultar pestañas/widgets, suaviza la JERGA en las etiquetas clave
// (para gente que no ha crecido con apps: "Patrimonio neto" → "Tu dinero en total").
let SIMPLEMODE = false;   // lo fija App en cada render desde settings.simpleMode
const LANG_SIMPLE = {
  es:{ d_networth:"Tu dinero en total", d_assets:"Lo que tienes", tab_dash:"Inicio" },
  en:{ d_networth:"All your money",     d_assets:"What you have", tab_dash:"Home" },
  ca:{ d_networth:"Els teus diners en total", d_assets:"El que tens", tab_dash:"Inici" },
};
const t = (k)=>{
  if(SIMPLEMODE){ const v=(LANG_SIMPLE[CURLANG]&&LANG_SIMPLE[CURLANG][k])!=null?LANG_SIMPLE[CURLANG][k]:LANG_SIMPLE.es[k]; if(v!=null) return v; }
  return (LANG[CURLANG] && LANG[CURLANG][k]) || LANG.es[k] || (_langViejo?"":k);
};
// textos con variables: tf("key",{name:"x"}) reemplaza {name} en la traducción
function tf(k,vals){ let s=t(k); if(vals) for(const v in vals) s=s.split("{"+v+"}").join(vals[v]); return s; }
/* Los diccionarios viven en public/i18n/*.json (build): en/ca desde la 4.19.103 y es desde
   recorte-lang (12/12), que eran ~124 KiB del index. El bundle solo guarda de es las claves de
   la pantalla de error (ES_INLINE en scripts/i18n-bundle.mjs) y el build pone LANG_ES_PARCIAL a
   true. Antes del primer paint hay que tener es (es el respaldo de t() para todo) y luego el
   idioma pedido; el SW precachea los tres, así que sin red se sirven de la caché. Si aun así
   falla, se devuelve null y se monta igual: mejor claves crudas que la pantalla en blanco, y al
   volver la red App reintenta (11-app-main). Idempotente. */
var LANG_ES_PARCIAL=false;
/* La página es de una versión y los textos guardados, de otra o ninguno (`_mcMedias`, 12-boot). Los viejos valen, que no se
   ejecutan; el que no tengan sale en blanco y no con su clave. Al completarse la actualización se cambian (`langPackNuevos`). */
var _langViejo=false;
var _langPackLoads={};
function langPackUrl(lang){
  try{
    var base=document.querySelector("base");
    if(base&&base.href) return new URL("i18n/"+lang+".json", base.href).href;
  }catch(e){}
  try{ return new URL("i18n/"+lang+".json", document.baseURI||location.href).href; }catch(e2){}
  return "i18n/"+lang+".json";
}
function langPackReady(lang){
  if(LANG_ES_PARCIAL) return false;
  if(!lang || lang==="es") return true;
  var bag=LANG[lang];
  return !!(bag && Object.keys(bag).length>0);
}
function loadLangPack(lang){
  if(_langPackLoads[lang]) return _langPackLoads[lang];
  _langPackLoads[lang]=fetch(langPackUrl(lang),{credentials:"same-origin"})
    .then(function(r){ if(!r||!r.ok) throw new Error("i18n HTTP "+(r&&r.status)); return r.json(); })
    .then(function(dict){
      if(!dict || typeof dict!=="object") throw new Error("i18n vacío");
      LANG[lang]=Object.assign(LANG[lang]||{}, dict);
      if(lang==="es") LANG_ES_PARCIAL=false;
      _langViejo=!!window.mcSello&&dict._v!=="mc:"+mcSello;
      return lang;
    })
    .catch(function(e){
      _langPackLoads[lang]=null;
      if(window.mcSello) _langViejo=true;
      try{ console.warn("i18n", lang, mcLogCode(e)); }catch(err){}
      return null;
    });
  return _langPackLoads[lang];
}
// La versión acaba de completarse: los textos de la otra se cambian por los suyos y App repinta, sin recargar.
function langPackNuevos(){
  if(!_langViejo) return;
  var ls=Object.keys(_langPackLoads);
  _langPackLoads={};
  Promise.all(ls.map(loadLangPack)).then(function(){ window.dispatchEvent(new Event("mc-idioma")); });
}
/* Promesa con el idioma ya usable, o null si no se pudo cargar (sin es, null aunque se pida
   en/ca: sin respaldo, cualquier clave que falte en ellos saldría cruda). */
function ensureLangPack(lang){
  lang=lang||"es";
  if(langPackReady(lang)) return Promise.resolve(lang);
  var es=LANG_ES_PARCIAL ? loadLangPack("es") : Promise.resolve("es");
  return es.then(function(okEs){
    if(!okEs) return null;
    if(lang==="es" || langPackReady(lang)) return lang;
    return loadLangPack(lang);
  });
}
// Solo para el primer arranque. La precarga y la cartera nueva deben pedir el
// mismo idioma aunque la red falle o se cierre el alta a medias (13/12/2026).
function idiomaDelMovil(){
  try{
    const lg=String(navigator.language||(navigator.languages||[])[0]||"").toLowerCase().split(/[-_]/)[0];
    if(lg==="ca"||lg==="en") return lg;
  }catch(e){}
  return "es";
}
/** Idioma guardado antes de montar React (sin pasar por loadState entero). */
function peekSavedLang(){
  try{
    var k=(typeof localStorage!=="undefined" && localStorage.getItem("_mcSandbox")==="1")
      ? "micartera_sandbox" : "micartera_v3";
    var raw=localStorage.getItem(k);
    if(!raw) return idiomaDelMovil();
    var s=JSON.parse(raw);
    var lg=s&&s.settings&&s.settings.lang;
    return (lg==="en"||lg==="ca"||lg==="es") ? lg : "es";
  }catch(e){ return "es"; }
}
/* Tour guiado + ayuda contextual + accesibilidad (UX para no-técnicos).
   LOS TEXTOS QUE LA 4.26.330 Y LA CANDIDATA 14 AÚN USAN (25/12/2026): `tour_*` y `v4_set_tour`. Si la web se cierra antes de acabar de
   bajar esta versión, vuelve su portada, pero su service worker ya ha pisado i18n/*.json con los de aquí: el recorrido viejo enseñaba
   «tour_1». Aquí no los lee nadie. Se quitan cuando en producción ya no mande ninguna de las dos. */
Object.assign(LANG.es,{
  tour_1:"💰 Aquí ves tu dinero de un vistazo: cuánto tienes en total y cómo va el mes.",
  tour_settings:"👉 En Inicio, desliza de izquierda a derecha para abrir Ajustes — da igual a qué altura.",
  tour_2:"🧾 «{gastos}» es solo el día a día (súper, bares, ropa…). Filtra por mes, categoría o banco. Los recibos NO van aquí.",
  tour_3:"➕ El botón + del centro apunta un gasto o un ingreso al momento, sin ir a ninguna pestaña.",
  tour_4:"📅 «{plan}» junta recibos, deudas y metas. En Recibos ves lo pendiente y lo ya pagado; Gestionar abre el detalle.",
  tour_planswipe:"🔀 En «{plan}», con la lista arriba del todo, desliza hacia abajo para pasar entre Recibos, Deudas y Metas.",
  tour_5:"💼 «{cartera}» es tu patrimonio: cuentas, inversiones y bienes. Las herramientas de inversión están un toque más abajo.",
  tour_6:"👤 Toca el círculo de arriba para abrir tu perfil.",
  tour_pulldown:"⬇️ En Inicio, desliza hacia abajo para abrir tu perfil (y otra vez para cerrarlo).",
  tour_7:"👆 Desliza entre pestañas con el dedo. ¡Ya estás listo!",
  tour_next:"Siguiente", tour_skip:"Saltar", tour_done:"¡Listo!",
  h_ok:"Entendido",
  ru_interest:"Interés anual (%)",
  ru_interest_hint:"TR paga un {p}% anual el día 1; la app lo suma al cerrar cada mes.",
  h_ru:"Round up: tu banco redondea cada compra con tarjeta al euro y lo invierte. Saveback: un % de regalo por pagar con ella.",
});
Object.assign(LANG.en,{
  tour_1:"💰 Here's your money at a glance: how much you have in total and how the month is going.",
  tour_settings:"👉 On Home, swipe left-to-right to open Settings — height doesn't matter.",
  tour_2:"🧾 “{gastos}” is day-to-day only (groceries, bars, clothes…). Filter by month, category or bank. Bills do NOT go here.",
  tour_3:"➕ The + button in the centre logs an expense or income right away — no need to open a tab.",
  tour_4:"📅 “{plan}” brings together bills, debts and goals. In Bills you see what's due and what's paid; Manage opens the detail.",
  tour_planswipe:"🔀 In “{plan}”, with the list at the very top, swipe down to move between Bills, Debts and Goals.",
  tour_5:"💼 “{cartera}” is your net worth: accounts, investments and assets. Investment tools are one tap below.",
  tour_6:"👤 Tap the circle up top to open your profile.",
  tour_pulldown:"⬇️ On Home, swipe down to open your profile (and again to close it).",
  tour_7:"👆 Swipe between tabs with your finger. You're all set!",
  tour_next:"Next", tour_skip:"Skip", tour_done:"Done!",
  h_ok:"Got it",
  ru_interest:"Annual interest (%)",
  ru_interest_hint:"TR pays {p}% p.a. on the 1st; the app adds it at each month close.",
  h_ru:"Round up: your bank rounds each card purchase up to the euro and invests it. Saveback: a % reward for paying by card.",
});
Object.assign(LANG.ca,{
  tour_1:"💰 Aquí veus els teus diners d'un cop d'ull: quant tens en total i com va el mes.",
  tour_settings:"👉 A Inici, llisca d'esquerra a dreta per obrir Configuració — tant se val a quina alçada.",
  tour_2:"🧾 «{gastos}» és només el dia a dia (súper, bars, roba…). Filtra per mes, categoria o banc. Els rebuts NO van aquí.",
  tour_3:"➕ El botó + del centre apunta una despesa o un ingrés al moment, sense anar a cap pestanya.",
  tour_4:"📅 «{plan}» junta rebuts, deutes i metes. A Rebuts veus el pendent i el ja pagat; Gestionar obre el detall.",
  tour_planswipe:"🔀 A «{plan}», amb la llista a dalt de tot, llisca cap avall per passar entre Rebuts, Deutes i Metes.",
  tour_5:"💼 «{cartera}» és el teu patrimoni: comptes, inversions i béns. Les eines d'inversió són un toc més avall.",
  tour_6:"👤 Toca el cercle de dalt per obrir el teu perfil.",
  tour_pulldown:"⬇️ A Inici, llisca cap avall per obrir el teu perfil (i una altra vegada per tancar-lo).",
  tour_7:"👆 Llisca entre pestanyes amb el dit. Ja estàs a punt!",
  tour_next:"Següent", tour_skip:"Omet", tour_done:"Fet!",
  h_ok:"Entesos",
  ru_interest:"Interès anual (%)",
  ru_interest_hint:"TR paga un {p}% anual el dia 1; l'app el suma en tancar cada mes.",
  h_ru:"Round up: el teu banc arrodoneix cada compra amb targeta a l'euro i ho inverteix. Saveback: un % de regal per pagar-hi.",
});
// Cartera sin vincular el banco.
Object.assign(LANG.es,{
  ac_add_manual:"Añadir cuenta manual", ac_choose_bank:"Elige tu banco", ac_bank_have:"ya la tienes", ac_manual_amount:"Saldo actual (€)", ac_manual_name:"Nombre de la cuenta (opcional)",
  ac_manual_help:"Apunta el saldo de hoy sin conectar tu banco. Podrás actualizarlo en la ficha de la cuenta.",
  ac_manual_bad:"Escribe un saldo válido, con dos decimales como máximo."
});
Object.assign(LANG.en,{
  ac_add_manual:"Add manual account", ac_choose_bank:"Choose your bank", ac_bank_have:"already added", ac_manual_amount:"Current balance (€)", ac_manual_name:"Account name (optional)",
  ac_manual_help:"Enter today’s balance without connecting your bank. You can update it in the account details.",
  ac_manual_bad:"Enter a valid balance, with up to two decimal places."
});
Object.assign(LANG.ca,{
  ac_add_manual:"Afegir compte manual", ac_choose_bank:"Tria el teu banc", ac_bank_have:"ja la tens", ac_manual_amount:"Saldo actual (€)", ac_manual_name:"Nom del compte (opcional)",
  ac_manual_help:"Anota el saldo d’avui sense connectar el banc. El podràs actualitzar a la fitxa del compte.",
  ac_manual_bad:"Escriu un saldo vàlid, amb dos decimals com a màxim."
});
Object.assign(LANG.es,{
  ac_bills_to:"¿Pasar los recibos sin banco a {bank}?", ac_bills_review:"Revisar recibos",
  ac_bills_apply:"Pasar a {bank}", ac_bills_role:"Esta cuenta se usará para recibos.",
  ac_bills_info:"Elige qué recibos asignar en la app. Tu saldo actual se mantiene."
});
Object.assign(LANG.en,{
  ac_bills_to:"Move bills with no bank to {bank}?", ac_bills_review:"Review bills",
  ac_bills_apply:"Move to {bank}", ac_bills_role:"This account will be used for bills.",
  ac_bills_info:"Choose which bills to assign in the app. Your current balance will stay the same."
});
Object.assign(LANG.ca,{
  ac_bills_to:"Vols passar els rebuts sense banc a {bank}?", ac_bills_review:"Revisar rebuts",
  ac_bills_apply:"Passar a {bank}", ac_bills_role:"Aquest compte s’utilitzarà per als rebuts.",
  ac_bills_info:"Tria quins rebuts vols assignar a l’aplicació. El saldo actual es manté."
});
/* Roles de cuenta + import OB + informe mensual */
Object.assign(LANG.es,{
  pt_ficha_saldo:"Saldo", pt_ficha_banco:"Saldo del banco", pt_ficha_quitar:"Quitar esta cuenta", pt_ficha_sync:"Última sincronización: {x}", ac_share_q:"Parte mía", ac_share_all:"Cuenta entera en tu patrimonio", ac_share_counts:"En tu patrimonio cuentan {x}", ac_share_change:"Cambiar", ac_share_title:"¿Qué parte de esta cuenta es tuya?", ac_share_sub:"En porcentaje, de 0 a 100. Solo cambia tu patrimonio: los gastos y el presupuesto siguen igual.", ac_share_ok:"Guardar", ac_share_bad:"Pon un número entre 0 y 100", ac_share_joint_hint:"Parece una cuenta con dos titulares. Si solo la mitad es tuya, pon 50 % y tu patrimonio contará solo tu parte.", pt_share_meta:"{n} % tuyo", ac_legacy_q:"{bank} tiene {n} movimientos antiguos que no dicen de qué cuenta salieron. ¿Son todos de esta cuenta?", ac_legacy_sub:"Se aplica a los {n} a la vez, también a los más grandes. Solo cambia tu patrimonio y su gráfica; puedes deshacerlo aquí mismo.", ac_legacy_yes:"Sí, son de esta cuenta", ac_legacy_no:"No, son de otra cuenta", ac_legacy_later:"Preguntar después", ac_legacy_decide:"Decidir", ac_legacy_undo:"Deshacer", ac_legacy_done_yes:"Los movimientos antiguos de {bank} sin cuenta cuentan como de esta cuenta.", ac_legacy_done_no:"Los movimientos antiguos de {bank} sin cuenta cuentan como de otra cuenta.", ac_legacy_done_other:"Los movimientos antiguos de {bank} sin cuenta los asignaste a otra cuenta.",
  ac_rename:"Renombrar", ac_manual_sub:"{bank} · la llevas a mano", ac_synced_sub:"{bank} · se actualiza sola", ac_balance_today:"SALDO DE HOY",
  ac_delta_month:"↑ {x} este mes", ac_delta_month_down:"↓ {x} este mes", ac_delta_since:"↑ {x} desde el {d}", ac_delta_since_down:"↓ {x} desde el {d}", ac_eom:"a fin de mes: {x}", ac_spark_from:"hace 14 días", ac_spark_to:"hoy", ac_spark_new:"gráfico desde hoy",
  ac_fix_balance:"✏️ Corregir saldo", ac_connect:"🔗 Conectar banco", ac_sync_now:"↻ Sincronizar ahora", ac_reconnect:"⚠ Reconectar", ac_role_q:"¿Para qué la usas?",
  ac_role_fijos:"Para los recibos", ac_role_fijos_d:"De aquí salen la luz, el móvil y el alquiler.", ac_role_diario:"Para el día a día", ac_role_diario_d:"Con esta pagas el súper y los bares.", ac_role_inversion:"Para inversiones", ac_role_inversion_d:"Desde aquí inviertes. Puedes sumarle recibos y día a día.", ac_last_movs:"Lo último de esta cuenta", ac_last_bank:"Lo último de {bank}", ac_see_all:"Ver todo ›", ac_change_sign:"Cambiar signo",
  st_stale:"datos del {day}",
  rl_fijos:"Recibos", rl_diario:"Diario", rl_inversion:"Inversiones",
  ob_imported:"🏦 {n} compras con tarjeta añadidas a Gastos",
  rp_btn:"📸 Informe del mes (imagen)", rp_spent:"Gastado este mes", rp_of_budget:"de {b} de presupuesto ({p}%)",
  rp_top:"Top categorías", rp_networth:"Patrimonio", rp_footer:"hecho con Fuvy",
  mr_title:"Así acabó {mes}",
  mr_budget_missing:"Presupuesto de este mes no guardado", mr_budget_none:"Este mes no tenía presupuesto", mr_budget_invalid:"Presupuesto de este mes no disponible",
  mr_share:"📸 Crear imagen del informe", mr_later:"Descartar",
  mr_top:"Más gasto: {cat} ({x})", mr_saved:"Ahorraste {x}", mr_over:"Gastaste {x} más de lo que entró",
  hh_title:"Hogar compartido", hh_intro:"Cada uno ve el patrimonio conjunto, sin mezclar datos privados.",
  hh_need_cloud:"Inicia sesión para crear o unirte a un hogar.", hh_need_login:"Inicia sesión para usar el hogar compartido.",
  hh_create:"Crear hogar", hh_join:"Unirme con código", hh_name_ph:"Nombre (ej. Casa Avila)", hh_code_ph:"Código de invitación",
  hh_create_go:"Crear y obtener código", hh_join_go:"Unirme", hh_default_name:"Mi hogar",
  hh_created:"✓ Hogar creado · comparte el código", hh_joined:"✓ Te has unido al hogar", hh_code_short:"Escribe el código completo",
  hh_code_bad:"Código no encontrado", hh_code_wait:"Demasiados intentos seguidos · espera unos minutos", hh_code_show:"Código invitación: {c}", hh_fused_net:"Patrimonio del hogar", hh_falta:"Falta algún saldo.",
  hh_members_n:"{n} miembros con vista publicada", hh_members_one:"1 miembro con vista publicada", hh_publish:"Actualizar mi vista en el hogar", hh_pub_ok:"✓ Vista publicada",
  hh_pub_busy:"Publicando…", hh_pub_hint:"Los demás solo ven lo que publicas; nunca editan tus datos.",
  hh_updated:"Actualizado", hh_leave:"Salir", hh_leave_q:"¿Salir del hogar?", hh_leave_sub:"Tu vista dejará de mostrarse. Tus datos locales no se borran.",
  hh_leave_ok:"Sí, salir", hh_left:"Has salido del hogar",
  hh_rls_fix:"No se ha podido guardar en el hogar. Prueba más tarde.",
  hh_spent_m:"Gastado este mes", hh_fixed_m:"Recibos /mes", hh_cats:"Gastos del hogar por categoría",
  hh_fixed_top:"Sus recibos principales",
  hh_regen:"Regenerar código", hh_regen_q:"¿Regenerar el código?", hh_regen_sub:"El código de ahora dejará de valer.",
  hh_regen_ok:"✓ Código nuevo", hh_code_old:"Este código es antiguo: regenéralo.", hh_code_until:"hasta el {d}",
  hh_members:"Miembros", hh_member:"Miembro", hh_kick:"Quitar", hh_kick_q:"¿Quitar a {name} del hogar?",
  hh_kick_sub:"Su vista dejará de verse aquí. Sus datos no se borran.", hh_kick_ok:"Sí, quitar", hh_kicked:"Miembro quitado",
  hh_kick_no:"Aún no se puede quitar a nadie. Prueba más tarde.",
  rc_title:"Recibo gordo cerca", rc_body:"{name}: {x} el día {d}",
  rc_title_tmrw:"Mañana toca recibo", rc_body_tmrw:"{name}: mañana se cobran {x}. Si algo no cuadra, aún estás a tiempo.",
  rc_body_tmrw_enough:"{name}: mañana se cobran {x}. Mínimo previsto este mes en {bank}: {saldo}.",
  rc_body_tmrw_short:"{name}: mañana se cobran {x}. Mínimo previsto este mes en {bank}: {saldo}.",
  bn_50:"🟢 Mitad del presupuesto del mes: llevas {x} de {b}",
  bn_80:"⚠️ 80% del presupuesto usado: {x} de {b}",
  bn_95:"🔶 ¡95%! Casi agotado el presupuesto: {x} de {b}",
  bn_100:"🚨 Presupuesto del mes agotado: {x} de {b}",
});
Object.assign(LANG.en,{
  pt_ficha_saldo:"Balance", pt_ficha_banco:"Bank balance", pt_ficha_quitar:"Remove this account", pt_ficha_sync:"Last sync: {x}", ac_share_q:"My share", ac_share_all:"Counts in full in your net worth", ac_share_counts:"{x} count in your net worth", ac_share_change:"Change", ac_share_title:"How much of this account is yours?", ac_share_sub:"As a percentage, 0 to 100. Only your net worth changes: spending and budget stay the same.", ac_share_ok:"Save", ac_share_bad:"Enter a number from 0 to 100", ac_share_joint_hint:"This looks like an account with two holders. If only half is yours, set 50 % and your net worth will count only your share.", pt_share_meta:"{n} % yours", ac_legacy_q:"{bank} has {n} older movements that don't say which account they came from. Are they all from this account?", ac_legacy_sub:"It applies to all {n} at once, the biggest ones included. Only your net worth and its chart change; you can undo it right here.", ac_legacy_yes:"Yes, they're from this account", ac_legacy_no:"No, they're from another account", ac_legacy_later:"Ask me later", ac_legacy_decide:"Decide", ac_legacy_undo:"Undo", ac_legacy_done_yes:"Older {bank} movements with no account count as this account's.", ac_legacy_done_no:"Older {bank} movements with no account count as another account's.", ac_legacy_done_other:"You assigned older {bank} movements with no account to another account.",
  ac_rename:"Rename", ac_manual_sub:"{bank} · you keep it by hand", ac_synced_sub:"{bank} · updates itself", ac_balance_today:"BALANCE TODAY",
  ac_delta_month:"↑ {x} this month", ac_delta_month_down:"↓ {x} this month", ac_delta_since:"↑ {x} since day {d}", ac_delta_since_down:"↓ {x} since day {d}", ac_eom:"end of month: {x}", ac_spark_from:"14 days ago", ac_spark_to:"today", ac_spark_new:"chart from today",
  ac_fix_balance:"✏️ Fix balance", ac_connect:"🔗 Connect bank", ac_sync_now:"↻ Sync now", ac_reconnect:"⚠ Reconnect", ac_role_q:"What do you use it for?",
  ac_role_fijos:"For the bills", ac_role_fijos_d:"Power, phone and rent come out of here.", ac_role_diario:"For day to day", ac_role_diario_d:"This is the card you pay groceries and bars with.", ac_role_inversion:"For investing", ac_role_inversion_d:"You invest from here. Bills and day to day can go along.", ac_last_movs:"Latest from this account", ac_last_bank:"Latest from {bank}", ac_see_all:"See all ›", ac_change_sign:"Change sign",
  st_stale:"data from {day}",
  rl_fijos:"Bills", rl_diario:"Daily", rl_inversion:"Investing",
  ob_imported:"🏦 {n} card purchases added to Spending",
  rp_btn:"📸 Month report (image)", rp_spent:"Spent this month", rp_of_budget:"of {b} budget ({p}%)",
  rp_top:"Top categories", rp_networth:"Net worth", rp_footer:"made with Fuvy",
  mr_title:"How {mes} ended",
  mr_budget_missing:"This month's budget was not saved", mr_budget_none:"No budget was set for this month", mr_budget_invalid:"This month's budget is unavailable",
  mr_share:"📸 Create report image", mr_later:"Dismiss",
  mr_top:"Top spend: {cat} ({x})", mr_saved:"You saved {x}", mr_over:"You spent {x} more than came in",
  hh_title:"Shared household", hh_intro:"Everyone sees the combined net worth, without mixing private data.",
  hh_need_cloud:"Sign in to create or join a household.", hh_need_login:"Sign in to use shared household.",
  hh_create:"Create household", hh_join:"Join with code", hh_name_ph:"Name (e.g. Home)", hh_code_ph:"Invite code",
  hh_create_go:"Create & get code", hh_join_go:"Join", hh_default_name:"My household",
  hh_created:"✓ Household created · share the code", hh_joined:"✓ You joined the household", hh_code_short:"Enter the full code",
  hh_code_bad:"Code not found", hh_code_wait:"Too many attempts in a row · wait a few minutes", hh_code_show:"Invite code: {c}", hh_fused_net:"Household net worth", hh_falta:"A balance is missing.",
  hh_members_n:"{n} members published", hh_members_one:"1 member published", hh_publish:"Update my household view", hh_pub_ok:"✓ View published",
  hh_pub_busy:"Publishing…", hh_pub_hint:"Others only see what you publish; they never edit your data.",
  hh_updated:"Updated", hh_leave:"Leave", hh_leave_q:"Leave household?", hh_leave_sub:"Your view will disappear. Local data stays yours.",
  hh_leave_ok:"Yes, leave", hh_left:"You left the household",
  hh_rls_fix:"Couldn't save to the household. Try again later.",
  hh_spent_m:"Spent this month", hh_fixed_m:"Bills /mo", hh_cats:"Household spending by category",
  hh_fixed_top:"Their main bills",
  hh_regen:"New code", hh_regen_q:"Make a new code?", hh_regen_sub:"The current code will stop working.",
  hh_regen_ok:"✓ New code", hh_code_old:"This code is old: make a new one.", hh_code_until:"until {d}",
  hh_members:"Members", hh_member:"Member", hh_kick:"Remove", hh_kick_q:"Remove {name} from the household?",
  hh_kick_sub:"Their view will no longer show here. Their data isn't deleted.", hh_kick_ok:"Yes, remove", hh_kicked:"Member removed",
  hh_kick_no:"Removing members isn't available yet. Try again later.",
  rc_title:"Big bill coming", rc_body:"{name}: {x} on day {d}",
  rc_title_tmrw:"Bill due tomorrow", rc_body_tmrw:"{name}: {x} will be charged tomorrow. If something's off, there's still time.",
  rc_body_tmrw_enough:"{name}: {x} will be charged tomorrow. Lowest projected balance this month at {bank}: {saldo}.",
  rc_body_tmrw_short:"{name}: {x} will be charged tomorrow. Lowest projected balance this month at {bank}: {saldo}.",
  bn_50:"🟢 Half the monthly budget: {x} of {b}",
  bn_80:"⚠️ 80% of the budget used: {x} of {b}",
  bn_95:"🔶 95%! Budget nearly gone: {x} of {b}",
  bn_100:"🚨 Monthly budget spent: {x} of {b}",
});
Object.assign(LANG.ca,{
  pt_ficha_saldo:"Saldo", pt_ficha_banco:"Saldo del banc", pt_ficha_quitar:"Treure aquest compte", pt_ficha_sync:"Ultima sincronitzacio: {x}", ac_share_q:"Part meva", ac_share_all:"Compta sencer al teu patrimoni", ac_share_counts:"Al teu patrimoni hi compten {x}", ac_share_change:"Canviar", ac_share_title:"Quina part d'aquest compte és teva?", ac_share_sub:"En percentatge, de 0 a 100. Només canvia el teu patrimoni: les despeses i el pressupost queden igual.", ac_share_ok:"Desa", ac_share_bad:"Posa un número entre 0 i 100", ac_share_joint_hint:"Sembla un compte amb dos titulars. Si només la meitat és teva, posa 50 % i el teu patrimoni comptarà només la teva part.", pt_share_meta:"{n} % teu", ac_legacy_q:"{bank} té {n} moviments antics que no diuen de quin compte van sortir. Són tots d'aquest compte?", ac_legacy_sub:"S'aplica als {n} alhora, també als més grans. Només canvia el teu patrimoni i la seva gràfica; ho pots desfer aquí mateix.", ac_legacy_yes:"Sí, són d'aquest compte", ac_legacy_no:"No, són d'un altre compte", ac_legacy_later:"Pregunta-m'ho després", ac_legacy_decide:"Decidir", ac_legacy_undo:"Desfer", ac_legacy_done_yes:"Els moviments antics de {bank} sense compte compten com d'aquest compte.", ac_legacy_done_no:"Els moviments antics de {bank} sense compte compten com d'un altre compte.", ac_legacy_done_other:"Els moviments antics de {bank} sense compte els vas assignar a un altre compte.",
  ac_rename:"Reanomenar", ac_manual_sub:"{bank} · la portes a mà", ac_synced_sub:"{bank} · s'actualitza sola", ac_balance_today:"SALDO D'AVUI",
  ac_delta_month:"↑ {x} aquest mes", ac_delta_month_down:"↓ {x} aquest mes", ac_delta_since:"↑ {x} des del dia {d}", ac_delta_since_down:"↓ {x} des del dia {d}", ac_eom:"a final de mes: {x}", ac_spark_from:"fa 14 dies", ac_spark_to:"avui", ac_spark_new:"gràfic des d'avui",
  ac_fix_balance:"✏️ Corregir saldo", ac_connect:"🔗 Connectar banc", ac_sync_now:"↻ Sincronitzar ara", ac_reconnect:"⚠ Reconnectar", ac_role_q:"Per a què la fas servir?",
  ac_role_fijos:"Per als rebuts", ac_role_fijos_d:"D'aquí surten la llum, el mòbil i el lloguer.", ac_role_diario:"Per al dia a dia", ac_role_diario_d:"Amb aquesta pagues el súper i els bars.", ac_role_inversion:"Per a inversions", ac_role_inversion_d:"Des d'aquí inverteixes. Hi pots sumar rebuts i dia a dia.", ac_last_movs:"L'últim d'aquest compte", ac_last_bank:"L'últim de {bank}", ac_see_all:"Veure-ho tot ›", ac_change_sign:"Canviar el signe",
  st_stale:"dades del {day}",
  rl_fijos:"Rebuts", rl_diario:"Diari", rl_inversion:"Inversions",
  ob_imported:"🏦 {n} compres amb targeta afegides a Despeses",
  rp_btn:"📸 Informe del mes (imatge)", rp_spent:"Gastat aquest mes", rp_of_budget:"de {b} de pressupost ({p}%)",
  rp_top:"Top categories", rp_networth:"Patrimoni", rp_footer:"fet amb Fuvy",
  mr_title:"Així va acabar {mes}",
  mr_budget_missing:"Pressupost d'aquest mes no desat", mr_budget_none:"Aquest mes no tenia pressupost", mr_budget_invalid:"Pressupost d'aquest mes no disponible",
  mr_share:"📸 Crear imatge de l'informe", mr_later:"Descartar",
  mr_top:"Més despesa: {cat} ({x})", mr_saved:"Has estalviat {x}", mr_over:"Has gastat {x} més del que va entrar",
  hh_title:"Llar compartida", hh_intro:"Cadascú veu el patrimoni conjunt, sense barrejar dades privades.",
  hh_need_cloud:"Inicia sessió per crear o unir-te a una llar.", hh_need_login:"Inicia sessió per usar la llar compartida.",
  hh_create:"Crear llar", hh_join:"Unir-me amb codi", hh_name_ph:"Nom (ex. Casa)", hh_code_ph:"Codi d'invitació",
  hh_create_go:"Crear i obtenir codi", hh_join_go:"Unir-me", hh_default_name:"La meva llar",
  hh_created:"✓ Llar creada · comparteix el codi", hh_joined:"✓ T'has unit a la llar", hh_code_short:"Escriu el codi complet",
  hh_code_bad:"Codi no trobat", hh_code_wait:"Massa intents seguits · espera uns minuts", hh_code_show:"Codi invitació: {c}", hh_fused_net:"Patrimoni de la llar", hh_falta:"Falta algun saldo.",
  hh_members_n:"{n} membres amb vista publicada", hh_members_one:"1 membre amb vista publicada", hh_publish:"Actualitzar la meva vista", hh_pub_ok:"✓ Vista publicada",
  hh_pub_busy:"Publicant…", hh_pub_hint:"Els altres només veuen el que publiques; mai editen les teves dades.",
  hh_updated:"Actualitzat", hh_leave:"Sortir", hh_leave_q:"Sortir de la llar?", hh_leave_sub:"La teva vista deixarà de mostrar-se. Les dades locals no s'esborren.",
  hh_leave_ok:"Sí, sortir", hh_left:"Has sortit de la llar",
  hh_rls_fix:"No s'ha pogut desar a la llar. Torna-ho a provar més tard.",
  hh_spent_m:"Gastat aquest mes", hh_fixed_m:"Rebuts /mes", hh_cats:"Despeses de la llar per categoria",
  hh_fixed_top:"Els seus rebuts principals",
  hh_regen:"Regenerar codi", hh_regen_q:"Regenerar el codi?", hh_regen_sub:"El codi d'ara deixarà de valer.",
  hh_regen_ok:"✓ Codi nou", hh_code_old:"Aquest codi és antic: regenera'l.", hh_code_until:"fins al {d}",
  hh_members:"Membres", hh_member:"Membre", hh_kick:"Treure", hh_kick_q:"Treure {name} de la llar?",
  hh_kick_sub:"La seva vista deixarà de veure's aquí. Les seves dades no s'esborren.", hh_kick_ok:"Sí, treure", hh_kicked:"Membre tret",
  hh_kick_no:"Encara no es pot treure ningú. Torna-ho a provar més tard.",
  rc_title:"Rebut gros a prop", rc_body:"{name}: {x} el dia {d}",
  rc_title_tmrw:"Demà toca rebut", rc_body_tmrw:"{name}: demà es cobren {x}. Si alguna cosa no quadra, encara ets a temps.",
  rc_body_tmrw_enough:"{name}: demà es cobren {x}. Saldo mínim previst aquest mes a {bank}: {saldo}.",
  rc_body_tmrw_short:"{name}: demà es cobren {x}. Saldo mínim previst aquest mes a {bank}: {saldo}.",
  bn_50:"🟢 Meitat del pressupost del mes: portes {x} de {b}",
  bn_80:"⚠️ 80% del pressupost usat: {x} de {b}",
  bn_95:"🔶 95%! Pressupost gairebé esgotat: {x} de {b}",
  bn_100:"🚨 Pressupost del mes esgotat: {x} de {b}",
});
// --- Órdenes de «Pregúntame» (#938). Las usa src/lazy; las que frenan acaban diciendo que no se ha tocado nada. ---
Object.assign(LANG.es,{
  as_p_cargo:"Cargo",
  as_p_antes:"Ahora está en",
  as_p_recibo:"Recibo",
  as_p_deuda:"Deuda",
  as_p_deuda_txt:"{deuda} · cuota de {cuota}",
  as_p_categoria:"Categoría",
  as_p_gastado:"Presupuesto",
  as_p_deja_de_contar:"{x} dejan de contar como gasto",
  as_p_vuelve_a_contar:"{x} vuelven a contar como gasto",
  as_p_aprende:"Se recuerda",
  as_p_aprende_txt:"{comercio} irá a {cat}",
  as_p_aprende_cuota:"{comercio} es la cuota de {deuda}",
  as_p_tambien:"También cambia",
  as_p_hermano:"1 cargo más de {comercio} que está en Otros",
  as_p_hermanos:"{n} cargos más de {comercio} que están en Otros",
  as_p_ojo:"Ojo",
  as_p_posible_repetido:"Se parece al pago de {recibo} del {dia}",
  as_cual:"¿Cuál de estos?",
  as_que_cargo:"Dime el importe o el día del cargo. No he tocado nada.",
  as_no_cargo:"No encuentro ese cargo. No he tocado nada.",
  as_no_recibo:"No tienes un recibo así con ese importe. No he tocado nada.",
  as_no_destino:"No sé a qué recibo, deuda o categoría te refieres. No he tocado nada.",
  as_no_palabra:"No he entendido «{x}». No he tocado nada.",
  as_no_fecha:"No entiendo ese día o importe. No he tocado nada.",
  as_una:"Pídemelo de uno en uno. No he tocado nada.",
  as_demasiados:"Hay {n} posibles. Dime también el día o el importe exacto. No he tocado nada.",
  as_negacion:"Vale, no toco nada.",
  as_fuera:"Aún no sé hacer eso. No he tocado nada.",
  as_crear:"Se crea en su pantalla.",
  as_ha_cambiado:"Esto ha cambiado mientras lo mirabas. No he tocado nada.",
  as_vetado:"Dijiste que {cargo} no es de {recibo}. Se cambia en la ficha del cargo. No he tocado nada.",
  as_ya_enlazado:"{cargo} ya está en {recibo}.",
  as_recibo_ya_pagado:"{recibo} ya está pagado ese mes con otro cargo. No he tocado nada.",
  as_no_admite:"{cargo} no se puede enlazar con {recibo}. No he tocado nada.",
  as_es_cuota:"{cargo} ya es la cuota de una deuda. No he tocado nada.",
  as_ya_cuota:"{cargo} ya es cuota de {deuda}.",
  as_cuota_no:"{deuda} no tiene una cuota sin cargo cerca de ese día. No he tocado nada.",
  as_es_de_recibo:"{cargo} ya es de un recibo. No he tocado nada.",
  as_es_de_meta:"{cargo} ya va a una meta. No he tocado nada.",
  as_ya_categoria:"{cargo} ya está en {cat}.",
  as_cat_no:"A {cat} no se puede pasar desde aquí. No he tocado nada.",
  as_cat_neutra:"{cargo} no cuenta como gasto; cámbialo en su ficha. No he tocado nada.",
  as_ya_traspaso:"{cargo} ya es un traspaso.",
  as_traspaso_sin_pareja:"No encuentro la entrada de {cargo} en otra cuenta tuya. No he tocado nada.",
  as_efectivo_no:"{cargo} no se puede marcar como retirada. No he tocado nada.",
  as_buscar_nada:"No encuentro movimientos así.",
  as_buscar_sale:"{n} movimientos. Salen {sale}.",
  as_buscar_entra:"{n} movimientos. Entran {entra}.",
  as_buscar_ambas:"{n} movimientos. Salen {sale} y entran {entra}.",
  as_porque_cuenta:"{cargo} cuenta como gasto del mes en que se cobró: salió de {banco}, que es de gasto diario.",
  as_porque_cuenta_mano:"{cargo} cuenta porque lo apuntaste como gasto.",
  as_porque_recibo:"{cargo} no suma en Gastos: es el recibo {recibo}, que ya cuenta en el Plan.",
  as_porque_deuda:"{cargo} no suma en Gastos: es la cuota de {deuda}, que ya cuenta en el Plan.",
  as_porque_meta:"{cargo} no es gasto: va a una meta.",
  as_porque_neutra:"{cargo} no es gasto: es {cat}, dinero que cambia de sitio.",
  as_porque_otrobanco:"{cargo} no suma: {banco} no es un banco de gasto diario.",
  as_porque_posible:"{cargo} no cuenta: parece repetido.",
  as_porque_ingreso:"{cargo} es un ingreso.",
  as_hago:"¿Hago esto?",
  as_hecho:"Hecho.",
  as_deshecho:"Deshecho.",
  as_tarjeta:"Confírmalo en la tarjeta.",
});
Object.assign(LANG.en,{
  as_p_cargo:"Charge",
  as_p_antes:"Now linked to",
  as_p_recibo:"Bill",
  as_p_deuda:"Debt",
  as_p_deuda_txt:"{deuda} · instalment of {cuota}",
  as_p_categoria:"Category",
  as_p_gastado:"Budget",
  as_p_deja_de_contar:"{x} no longer count as spending",
  as_p_vuelve_a_contar:"{x} count as spending again",
  as_p_aprende:"Remembered",
  as_p_aprende_txt:"{comercio} will go to {cat}",
  as_p_aprende_cuota:"{comercio} is the {deuda} instalment",
  as_p_tambien:"Also changes",
  as_p_hermano:"1 more {comercio} charge now in Other",
  as_p_hermanos:"{n} more {comercio} charges now in Other",
  as_p_ojo:"Careful",
  as_p_posible_repetido:"Looks like the {recibo} payment on {dia}",
  as_cual:"Which one?",
  as_que_cargo:"Tell me the amount or date of the charge. Nothing changed.",
  as_no_cargo:"I can't find that charge. Nothing changed.",
  as_no_recibo:"No such bill with that amount. Nothing changed.",
  as_no_destino:"I don't know which bill, debt or category you mean. Nothing changed.",
  as_no_palabra:"I didn't understand \"{x}\". Nothing changed.",
  as_no_fecha:"I don't understand that date or amount. Nothing changed.",
  as_una:"One at a time, please. Nothing changed.",
  as_demasiados:"{n} possible matches. Add the date or exact amount. Nothing changed.",
  as_negacion:"OK, nothing changed.",
  as_fuera:"I can't do that yet. Nothing changed.",
  as_crear:"You create it on its own screen.",
  as_ha_cambiado:"This changed while you were looking. Nothing changed.",
  as_vetado:"You said {cargo} isn't {recibo}. Change it in the charge details. Nothing changed.",
  as_ya_enlazado:"{cargo} is already linked to {recibo}.",
  as_recibo_ya_pagado:"{recibo} is already paid that month by another charge. Nothing changed.",
  as_no_admite:"{cargo} can't be linked to {recibo}. Nothing changed.",
  as_es_cuota:"{cargo} is already a debt instalment. Nothing changed.",
  as_ya_cuota:"{cargo} is already a {deuda} instalment.",
  as_cuota_no:"{deuda} has no unmatched instalment near that date. Nothing changed.",
  as_es_de_recibo:"{cargo} already belongs to a bill. Nothing changed.",
  as_es_de_meta:"{cargo} already goes to a goal. Nothing changed.",
  as_ya_categoria:"{cargo} is already in {cat}.",
  as_cat_no:"You can't move it to {cat} from here. Nothing changed.",
  as_cat_neutra:"{cargo} isn't spending; change it in its details. Nothing changed.",
  as_ya_traspaso:"{cargo} is already a transfer.",
  as_traspaso_sin_pareja:"I can't find {cargo} arriving in another of your accounts. Nothing changed.",
  as_efectivo_no:"{cargo} can't be marked as a withdrawal. Nothing changed.",
  as_buscar_nada:"No matching transactions.",
  as_buscar_sale:"{n} transactions. {sale} out.",
  as_buscar_entra:"{n} transactions. {entra} in.",
  as_buscar_ambas:"{n} transactions. {sale} out, {entra} in.",
  as_porque_cuenta:"{cargo} counts as spending in the month it was charged: it left {banco}, an everyday account.",
  as_porque_cuenta_mano:"{cargo} counts because you added it as spending.",
  as_porque_recibo:"{cargo} isn't added to Spending: it's the {recibo} bill, already in your Plan.",
  as_porque_deuda:"{cargo} isn't added to Spending: it's the {deuda} instalment, already in your Plan.",
  as_porque_meta:"{cargo} isn't spending: it goes to a goal.",
  as_porque_neutra:"{cargo} isn't spending: it's {cat}, money changing place.",
  as_porque_otrobanco:"{cargo} isn't added: {banco} isn't an everyday bank.",
  as_porque_posible:"{cargo} doesn't count: it looks like a duplicate.",
  as_porque_ingreso:"{cargo} is income.",
  as_hago:"Shall I do this?",
  as_hecho:"Done.",
  as_deshecho:"Undone.",
  as_tarjeta:"Confirm it on the card.",
});
Object.assign(LANG.ca,{
  as_p_cargo:"Càrrec",
  as_p_antes:"Ara és a",
  as_p_recibo:"Rebut",
  as_p_deuda:"Deute",
  as_p_deuda_txt:"{deuda} · quota de {cuota}",
  as_p_categoria:"Categoria",
  as_p_gastado:"Pressupost",
  as_p_deja_de_contar:"{x} deixen de comptar com a despesa",
  as_p_vuelve_a_contar:"{x} tornen a comptar com a despesa",
  as_p_aprende:"Es recorda",
  as_p_aprende_txt:"{comercio} anirà a {cat}",
  as_p_aprende_cuota:"{comercio} és la quota de {deuda}",
  as_p_tambien:"També canvia",
  as_p_hermano:"1 càrrec més de {comercio} que és a Altres",
  as_p_hermanos:"{n} càrrecs més de {comercio} que són a Altres",
  as_p_ojo:"Compte",
  as_p_posible_repetido:"S'assembla al pagament de {recibo} del {dia}",
  as_cual:"Quin d'aquests?",
  as_que_cargo:"Digue'm l'import o el dia del càrrec. No he tocat res.",
  as_no_cargo:"No trobo aquest càrrec. No he tocat res.",
  as_no_recibo:"No tens cap rebut així amb aquest import. No he tocat res.",
  as_no_destino:"No sé a quin rebut, deute o categoria et refereixes. No he tocat res.",
  as_no_palabra:"No he entès «{x}». No he tocat res.",
  as_no_fecha:"No entenc aquest dia o import. No he tocat res.",
  as_una:"Demana-m'ho d'un en un. No he tocat res.",
  as_demasiados:"N'hi ha {n} de possibles. Digue'm també el dia o l'import exacte. No he tocat res.",
  as_negacion:"D'acord, no toco res.",
  as_fuera:"Encara no ho sé fer. No he tocat res.",
  as_crear:"Es crea a la seva pantalla.",
  as_ha_cambiado:"Això ha canviat mentre ho miraves. No he tocat res.",
  as_vetado:"Vas dir que {cargo} no és de {recibo}. Es canvia a la fitxa del càrrec. No he tocat res.",
  as_ya_enlazado:"{cargo} ja és a {recibo}.",
  as_recibo_ya_pagado:"{recibo} ja està pagat aquell mes amb un altre càrrec. No he tocat res.",
  as_no_admite:"{cargo} no es pot enllaçar amb {recibo}. No he tocat res.",
  as_es_cuota:"{cargo} ja és la quota d'un deute. No he tocat res.",
  as_ya_cuota:"{cargo} ja és quota de {deuda}.",
  as_cuota_no:"{deuda} no té cap quota sense càrrec a prop d'aquell dia. No he tocat res.",
  as_es_de_recibo:"{cargo} ja és d'un rebut. No he tocat res.",
  as_es_de_meta:"{cargo} ja va a un objectiu. No he tocat res.",
  as_ya_categoria:"{cargo} ja és a {cat}.",
  as_cat_no:"A {cat} no es pot passar des d'aquí. No he tocat res.",
  as_cat_neutra:"{cargo} no compta com a despesa; canvia'l a la seva fitxa. No he tocat res.",
  as_ya_traspaso:"{cargo} ja és un traspàs.",
  as_traspaso_sin_pareja:"No trobo l'entrada de {cargo} en un altre compte teu. No he tocat res.",
  as_efectivo_no:"{cargo} no es pot marcar com a retirada. No he tocat res.",
  as_buscar_nada:"No trobo moviments així.",
  as_buscar_sale:"{n} moviments. Surten {sale}.",
  as_buscar_entra:"{n} moviments. Entren {entra}.",
  as_buscar_ambas:"{n} moviments. Surten {sale} i entren {entra}.",
  as_porque_cuenta:"{cargo} compta com a despesa del mes en què es va cobrar: va sortir de {banco}, que és de despesa diària.",
  as_porque_cuenta_mano:"{cargo} compta perquè el vas apuntar com a despesa.",
  as_porque_recibo:"{cargo} no suma a Despeses: és el rebut {recibo}, que ja compta al Pla.",
  as_porque_deuda:"{cargo} no suma a Despeses: és la quota de {deuda}, que ja compta al Pla.",
  as_porque_meta:"{cargo} no és despesa: va a un objectiu.",
  as_porque_neutra:"{cargo} no és despesa: és {cat}, diners que canvien de lloc.",
  as_porque_otrobanco:"{cargo} no suma: {banco} no és un banc de despesa diària.",
  as_porque_posible:"{cargo} no compta: sembla repetit.",
  as_porque_ingreso:"{cargo} és un ingrés.",
  as_hago:"Faig això?",
  as_hecho:"Fet.",
  as_deshecho:"Desfet.",
  as_tarjeta:"Confirma-ho a la targeta.",
});
// --- Tus recibos v4.1 (§2, pantalla hija de Gestionar). Sin «fijo», «flujo», «conciliación» ni «traspaso»:
//     el que lo lee no lleva finanzas. Los _one existen porque «De 1 recibos» se lee roto. ---
Object.assign(LANG.es,{
  gb_title:"Tus recibos", gb_hero_label:"Se te van cada mes",
  
  gb_search:"Buscar un recibo",
  
  
  gb_g_debt:"Cuotas de deuda", 
  gb_g_in:"Lo que entra y lo que mueves", gb_g_in_sub:"Nómina y pasos entre tus cuentas",
  
  gb_locked:"Se cambia en Deudas", gb_step_what:"¿Qué es?",
  gb_step_how_much:"¿Cuánto?", gb_step_how_often:"¿Cada cuánto?", gb_months_q:"¿En qué meses?", gb_step_monthyear:"¿Qué mes?",
  gb_step_when:"¿Qué día?", gb_step_account:"¿De qué cuenta sale?", gb_when_first:"Primer día hábil", gb_when_last:"Último día hábil",
  gb_freq_m:"Cada mes", gb_freq_2m:"Cada dos meses", 
  gb_freq_3m:"Cada tres meses", gb_freq_6m:"Cada seis meses", 
  gb_freq_y:"Una vez al año", 
  gb_preview_each:"Se cobrarán {each} en {months} ({total} al año): {x} al mes repartidos.",
  gb_preview_nomonth:"Serán {x} al mes repartidos ({total} al año). Falta elegir en qué mes se cobra.",
  gb_preview_m:"Serán {x} cada mes.", 
  gb_del:"Borrar este recibo", gb_removed:"Recibo borrado", gb_undo_changed:"No se ha deshecho nada porque hay cambios posteriores.", gb_undo_partial:"Hay cambios posteriores que no se han deshecho.", gb_remove_changed:"No se ha borrado el recibo. Vuelve a intentarlo.", gb_undo_sync_error:"Guardado. En tus otros móviles el cargo puede verse sin actualizar.",
  gb_bill_locked_amt:"Este recibo cambia de importe según el mes: cámbialo en cada mes.",
  gb_when_day:"Un día concreto", gb_save_ok:"Guardado", gb_saved_fixed:"Recibo añadido", gb_saved_oneoff:"Cargo puntual añadido", gb_saved_income:"Ingreso añadido", gb_saved_transfer:"Traspaso añadido", gb_next:"Siguiente", gb_flow_income:"Lo que cobras", gb_flow_move:"Traspaso entre tus cuentas", gb_month:"Mes", gb_year:"Año", gb_add_btn:"Añadir",
});
Object.assign(LANG.en,{
  gb_title:"Your bills", gb_hero_label:"Goes out every month",
  
  gb_search:"Search a bill",
  
  
  gb_g_debt:"Debt instalments", 
  gb_g_in:"What comes in and what you move",
  gb_g_in_sub:"Salary and transfers between accounts", 
  gb_locked:"Changed in Debts", 
  gb_step_what:"What is it?", gb_step_how_much:"How much?", gb_step_how_often:"How often?", gb_months_q:"In which months?",
  gb_step_monthyear:"Which month?", gb_step_when:"Which day?", gb_step_account:"Which account does it come out of?", gb_when_first:"First working day",
  gb_when_last:"Last working day", gb_freq_m:"Every month", gb_freq_2m:"Every two months",
  gb_freq_3m:"Every three months", 
  gb_freq_6m:"Every six months", gb_freq_y:"Once a year",
  gb_preview_each:"{each} will be charged in {months} ({total} a year): {x} a month spread out.",
  gb_preview_nomonth:"That's {x} a month spread out ({total} a year). Pick the month it's charged in.", gb_preview_m:"That's {x} every month.", 
  
  gb_del:"Delete this bill", gb_removed:"Bill deleted", gb_undo_changed:"Nothing was undone because there are later changes.", gb_undo_partial:"There are later changes that have not been undone.", gb_remove_changed:"The bill wasn't deleted. Try again.", gb_undo_sync_error:"Saved. Your other phones may not show the charge updated.",
  gb_bill_locked_amt:"This bill's amount changes by month: change it in each month.",
  gb_when_day:"A chosen day", gb_save_ok:"Saved", gb_saved_fixed:"Bill added", gb_saved_oneoff:"One-off charge added", gb_saved_income:"Income added", gb_saved_transfer:"Transfer added", gb_next:"Next", gb_flow_income:"What you get paid", gb_flow_move:"Transfer between your accounts", gb_month:"Month", gb_year:"Year", gb_add_btn:"Add",
});
Object.assign(LANG.ca,{
  gb_title:"Els teus rebuts", gb_hero_label:"Se't van cada mes",
  
  gb_search:"Cerca un rebut",
  
  
  gb_g_debt:"Quotes de deute", 
  gb_g_in:"El que entra i el que mous",
  gb_g_in_sub:"Nòmina i traspassos entre comptes", 
  gb_locked:"Es canvia a Deutes",
  gb_step_what:"Què és?", gb_step_how_much:"Quant?", gb_step_how_often:"Cada quant?", gb_months_q:"En quins mesos?",
  gb_step_monthyear:"Quin mes?", gb_step_when:"Quin dia?", gb_step_account:"De quin compte surt?", gb_when_first:"Primer dia feiner",
  gb_when_last:"Últim dia feiner", gb_freq_m:"Cada mes", gb_freq_2m:"Cada dos mesos",
  gb_freq_3m:"Cada tres mesos", 
  gb_freq_6m:"Cada sis mesos", gb_freq_y:"Un cop l'any",
  gb_preview_each:"Es cobraran {each} a {months} ({total} l'any): {x} al mes repartits.",
  gb_preview_nomonth:"Seran {x} al mes repartits ({total} l'any). Falta triar en quin mes es cobra.", gb_preview_m:"Seran {x} cada mes.", 
  
  gb_del:"Esborra aquest rebut",
  gb_removed:"Rebut esborrat", gb_undo_changed:"No s’ha desfet res perquè hi ha canvis posteriors.", gb_undo_partial:"Hi ha canvis posteriors que no s’han desfet.", gb_remove_changed:"No s'ha esborrat el rebut. Torna-ho a provar.", gb_undo_sync_error:"Desat. Als altres mòbils el càrrec pot no estar actualitzat.", gb_bill_locked_amt:"L'import d'aquest rebut canvia segons el mes: canvia'l a cada mes.",
  gb_when_day:"Un dia concret", gb_save_ok:"Desat", gb_saved_fixed:"Rebut afegit", gb_saved_oneoff:"Càrrec puntual afegit", gb_saved_income:"Ingrés afegit", gb_saved_transfer:"Traspàs afegit", gb_next:"Següent", gb_flow_income:"El que cobres", gb_flow_move:"Traspàs entre els teus comptes", gb_month:"Mes", gb_year:"Any", gb_add_btn:"Afegeix",
});
/* Importador CSV del bróker (Inversiones) */
Object.assign(LANG.es,{
  bi_title:"Importar del bróker (CSV)", bi_sub:"pone tus posiciones al día con el extracto",
  bi_hint:"Sube el CSV de tu bróker o pega el texto. Se procesa en tu móvil, no se sube.",
  bi_file:"📄 Elegir CSV (puedes marcar varios)", bi_paste_ph:"…o pega aquí el contenido del CSV", bi_analyze:"Analizar",
  bi_err:"No he podido leer el CSV (¿formato raro?). Pega unas líneas y dime qué columnas tiene.",
  bi_err_pnl:"Ese es el «Extracto de Pérdidas y Ganancias»: solo trae lo que YA vendiste, no lo que tienes. Necesito el «Extracto de cuenta» (el de arriba del todo en Documentos). Ojo: alguno se llama «trading-account-statement» pero por dentro es el de P&G.",
  bi_err_fiat:"✓ De este extracto sale lo que pagaste por el oro y la plata, y ya está guardado. Falta el de Materias primas (las onzas): súbelo ahora, aunque ya lo hubieras subido.",
  met_xau:"Oro (XAU)", met_xag:"Plata (XAG)", met_xpt:"Platino (XPT)", met_xpd:"Paladio (XPD)", bi_oz:"onzas",
  bi_metal_hint:"🥇 Este extracto solo trae onzas. Para saber lo que pagaste, sube también el de tu cuenta en euros de Revolut o escribe abajo el coste total.",
  bi_metal_auto:"🥇 El coste sale de tu extracto de la cuenta en €: cada conversión a metal se casa con los euros que pusiste ese mismo momento. Si no te cuadra con tu app de Revolut, escribe abajo el coste total y manda el tuyo.",
  bi_metal_cost_ph:"Coste en € (opcional, para ver el %)",
  bi_summary:"{n} posiciones detectadas · {from} → {to}", bi_skipped:"{n} filas no reconocidas (ignoradas)",
  bi_notouch:"— no tocar —", bi_shares:"particip.", bi_ops:"{n} operaciones",
  bi_buys:"{n} compras", bi_sells:"{n} ventas", bi_splits:"{n} splits/traspasos",
  bi_unmatched_hint:"⚠ Las posiciones sin pareja clara se quedan en «no tocar»: elige tú a cuál corresponden (o crear nueva). Cuadra participaciones y coste contra la app de Revolut antes de aplicar — solo se toca lo que mapees.",
  bi_cash_info:"ℹ Detectados {int} de intereses y {div} de dividendos en el extracto. La app no los suma sola: si quieres cuadrar el efectivo, re-ancla el saldo de la cuenta.",
  bi_usd_hint:"Los importes del CSV se leen en €. Cuidado al mapear a posiciones en $ (marcadas).",
  bi_apply:"Aplicar a {n} posiciones", bi_apply_hint:"Al aplicar: participaciones y coste se re-anclan al extracto (verdad del bróker) y el valor se recalcula con el último precio conocido. Justo después, los precios en vivo se actualizan solos por ticker.",
  bi_done:"✓ {n} posiciones re-ancladas con el extracto",
  /* Importar una hoja de cálculo con gastos (petición 2026-07-28: la hoja de su madre). */
  ih_title:"Importar una hoja de gastos",
  ih_intro:"Sube tu Excel, Word o PDF de gastos. Te propongo qué es cada columna y lo corriges.",
  ih_steps:["Vale un Excel (.xlsx), un CSV, un Word (.docx) o un PDF con texto (no una foto escaneada). Si tu fichero es .xls o .doc antiguo, ábrelo y haz «Guardar como» → .xlsx o .docx.","Que haya una columna con la fecha, otra con el concepto y otra con el importe. Lo demás es opcional.","Lo miras antes de guardar: te enseño lo que entra y lo que ya tenías apuntado."],
  ih_pick:"Elegir el fichero",
  ih_leyendo:"Leyendo…",
  ih_privacidad:"El fichero se lee en tu móvil. No se sube a ningún sitio.",
  ih_err_xls:"Ese es un formato antiguo de Office (.xls o .doc) y no lo sé leer. Ábrelo y haz «Guardar como» → .xlsx o .docx (o descárgalo como CSV).",
  ih_err_zip:"No parece un Excel o Word válido. Prueba a abrirlo y volver a guardarlo como .xlsx o .docx.",
  ih_err_vacio:"He abierto el fichero pero no he encontrado ninguna fila con datos.",
  ih_err_leer:"No he podido leer el fichero. Si puedes, guárdalo como CSV y prueba otra vez.",
  ih_err_pdf_imagen:"Este PDF parece una imagen escaneada (no lleva texto dentro) y no lo sé leer. Si puedes, pásalo a Excel, Word o CSV, o apunta los datos a mano.",
  ih_err_pdf_filas:"He leído texto de este PDF pero no encuentro filas con fecha e importe reconocibles. Prueba a pasarlo a Excel, Word o CSV.",
  ih_leidas:"{n} filas leídas. Dime qué es cada columna:",
  ih_c_fecha:"Fecha", ih_c_concepto:"Concepto", ih_c_importe:"Importe", ih_c_categoria:"Categoría", ih_c_banco:"Cuenta o tarjeta",
  ih_sin:"— no la tengo —",
  ih_signo:"¿Qué hay en la columna del importe?",
  ih_signo_gastos:"Todo son gastos", ih_signo_auto:"Gastos e ingresos mezclados",
  ih_signo_hint:"Si en tu hoja los ingresos van con un menos delante (o en negativo), elige «gastos e ingresos mezclados» y los separo yo.",
  ih_faltan:"Me faltan la fecha, el concepto o el importe: sin esas tres no puedo apuntar nada.",
  ih_ver:"Ver qué va a entrar",
  ih_entran:"entran nuevos", ih_repes:"ya los tenías",
  ih_malas:"{n} filas no las he podido leer (sin fecha o sin importe) y se quedan fuera.",
  ih_y_mas:"…y {n} más",
  ih_y_mas_dup:"…y {n} repetidos más",
  ih_dup_hint:"Los repetidos se descartan solos: son apuntes con el mismo día, el mismo importe y el mismo concepto que algo que ya tenías. Tu histórico no se toca.",
  ih_guardar:"Guardar los {n} nuevos",
  ih_nada:"No hay nada nuevo que guardar",
  ih_volver:"‹ Cambiar las columnas",
  ih_hojas_intro:"Ese fichero trae {n} hojas con datos. ¿Cuál quieres traer?",
  ih_hojas_filas:"{n} filas",
  ih_ok:"✓ {n} gastos importados",
  ih_fin_t:"¡Listo!",
  ih_fin_s:"{n} gastos nuevos en tu histórico. Ya los ves en Gastos, y cuentan en tus totales.",
  ih_fin_ok:"Ver mis gastos",
  bi_rev_title:"Importar de Revolut (CSV)", bi_rev_steps_btn:"Cómo exportar el CSV de Revolut",
  bi_rev_steps:["Abre la app de Revolut → pestaña «Invest».","«More» (Más) → «Documents» (Documentos).","«Cuenta de corretaje» → «Extracto de cuenta». NO cojas el de «Pérdidas y Ganancias»: ese solo trae lo que ya vendiste.","¿Tienes oro o plata? Vuelve atrás y repite con «Materias primas» → «Extracto de cuenta». Van en un extracto APARTE: sin él, tus metales no entran.","¿Y saber cuánto ganas con ellos? Hace falta un TERCERO: el extracto de tu cuenta NORMAL de Revolut (la de euros, fuera de Invest). Ahí están los € que pusiste en cada conversión; el de Materias primas solo trae onzas.","Formato «Excel», desde la apertura de la cuenta hasta hoy → «Get statement».","En el móvil ábrelo con Google Sheets → «Hacer una copia» y descárgalo como CSV (o guárdalo/compártelo y súbelo aquí).","Súbelos abajo todos a la vez, o de uno en uno: los voy juntando. Se procesa en tu móvil, no se sube a ningún sitio."],
});
Object.assign(LANG.en,{
  bi_title:"Import from broker (CSV)", bi_sub:"updates your positions from the statement",
  bi_hint:"Upload your broker's CSV or paste the text. It's processed on your phone, never uploaded.",
  bi_file:"📄 Choose CSV (you can pick several)", bi_paste_ph:"…or paste the CSV content here", bi_analyze:"Analyse",
  bi_err:"Couldn't read the CSV (odd format?). Paste a few lines and tell me its columns.",
  bi_err_pnl:"That's the «Profit and Loss statement»: it only lists what you ALREADY sold, not what you hold. I need the «Account statement» (the top one under Documents). Careful: one of them is named «trading-account-statement» but is a P&L inside.",
  bi_err_fiat:"✓ This statement holds what you paid for your gold and silver, and it's saved. Still missing the Commodities one (the ounces): upload it now, even if you did before.",
  met_xau:"Gold (XAU)", met_xag:"Silver (XAG)", met_xpt:"Platinum (XPT)", met_xpd:"Palladium (XPD)", bi_oz:"oz",
  bi_metal_hint:"🥇 This statement only has ounces. To know what you paid, also upload your Revolut euro account statement or type the total cost below.",
  bi_metal_auto:"🥇 The cost comes from your € account statement: each conversion to metal is matched with the euros you put in at that exact moment. If it doesn't square with your Revolut app, type the total cost below and yours wins.",
  bi_metal_cost_ph:"Cost in € (optional, to see the %)",
  bi_summary:"{n} positions detected · {from} → {to}", bi_skipped:"{n} unrecognised rows (ignored)",
  bi_notouch:"— don't touch —", bi_shares:"shares", bi_ops:"{n} trades",
  bi_buys:"{n} buys", bi_sells:"{n} sells", bi_splits:"{n} splits/transfers",
  bi_unmatched_hint:"⚠ Positions without a clear match stay on «don't touch»: pick where each one goes (or create new). Square shares and cost against your Revolut app before applying — only what you map gets touched.",
  bi_cash_info:"ℹ Found {int} of interest and {div} of dividends in the statement. The app doesn't add them automatically: to square the cash, re-anchor the account balance.",
  bi_usd_hint:"CSV amounts are read as €. Careful mapping to $ positions (marked).",
  bi_apply:"Apply to {n} positions", bi_apply_hint:"On apply: shares and cost are re-anchored to the statement (broker truth) and value is rescaled to the last known price. Right after, live prices refresh automatically by ticker.",
  bi_done:"✓ {n} positions re-anchored to the statement",
  ih_title:"Import a spending sheet",
  ih_intro:"Upload your expenses spreadsheet, Word file or PDF. I'll guess each column and you correct it.",
  ih_steps:["Excel (.xlsx), CSV, Word (.docx) or a PDF with real text (not a scanned photo) all work. If yours is an old .xls or .doc, open it and «Save as» → .xlsx or .docx.","You need a column with the date, one with the description and one with the amount. The rest is optional.","You check it before saving: I show you what's coming in and what you already had."],
  ih_pick:"Choose the file",
  ih_leyendo:"Reading…",
  ih_privacidad:"The file is read on your phone. It is never uploaded anywhere.",
  ih_err_xls:"That's an old Office format (.xls or .doc) and I can't read it. Open it and «Save as» → .xlsx or .docx (or download it as CSV).",
  ih_err_zip:"That doesn't look like a valid Excel or Word file. Try opening it and saving it again as .xlsx or .docx.",
  ih_err_vacio:"I opened the file but found no rows with data in it.",
  ih_err_leer:"I couldn't read the file. If you can, save it as CSV and try again.",
  ih_err_pdf_imagen:"This PDF looks like a scanned image (it has no text inside) and I can't read it. If you can, convert it to Excel, Word or CSV, or enter the data by hand.",
  ih_err_pdf_filas:"I read text from this PDF but couldn't find rows with a recognisable date and amount. Try converting it to Excel, Word or CSV.",
  ih_leidas:"{n} rows read. Tell me what each column is:",
  ih_c_fecha:"Date", ih_c_concepto:"Description", ih_c_importe:"Amount", ih_c_categoria:"Category", ih_c_banco:"Account or card",
  ih_sin:"— I don't have it —",
  ih_signo:"What's in the amount column?",
  ih_signo_gastos:"All expenses", ih_signo_auto:"Expenses and income mixed",
  ih_signo_hint:"If income comes with a minus sign (or as a negative) in your sheet, pick «expenses and income mixed» and I'll split them.",
  ih_faltan:"I'm missing the date, the description or the amount: without those three I can't record anything.",
  ih_ver:"See what's coming in",
  ih_entran:"new ones", ih_repes:"already had",
  ih_malas:"{n} rows I couldn't read (no date or no amount) and they stay out.",
  ih_y_mas:"…and {n} more",
  ih_y_mas_dup:"…and {n} more duplicates",
  ih_dup_hint:"Duplicates are dropped on their own: same day, same amount and same description as something you already had. Your history is not touched.",
  ih_guardar:"Save the {n} new ones",
  ih_nada:"Nothing new to save",
  ih_volver:"‹ Change the columns",
  ih_hojas_intro:"That file has {n} sheets with data. Which one do you want to bring in?",
  ih_hojas_filas:"{n} rows",
  ih_ok:"✓ {n} expenses imported",
  ih_fin_t:"All done!",
  ih_fin_s:"{n} new expenses in your history. You can see them in Expenses, and they count towards your totals.",
  ih_fin_ok:"See my expenses",
  bi_rev_title:"Import from Revolut (CSV)", bi_rev_steps_btn:"How to export the Revolut CSV",
  bi_rev_steps:["Open the Revolut app → «Invest» tab.","«More» → «Documents».","«Brokerage account» → «Account statement». Do NOT take the «Profit and Loss» one: it only lists what you already sold.","Got gold or silver? Go back and repeat with «Commodities» → «Account statement». They live in a SEPARATE statement: without it your metals don't come in.","And to know how much you're making on them? A THIRD one is needed: the statement of your NORMAL Revolut account (the euro one, outside Invest). That's where the € you put into each conversion live; the Commodities one only carries ounces.","Format «Excel», from account opening to today → «Get statement».","On the phone open it with Google Sheets → «Make a copy» and download as CSV (or save/share it and upload here).","Upload them all at once below, or one at a time: I keep merging them. Processed on your phone, never uploaded."],
});
Object.assign(LANG.ca,{
  bi_title:"Importa del broker (CSV)", bi_sub:"posa al dia les teves posicions amb l'extracte",
  bi_hint:"Puja el CSV del teu broker o enganxa el text. Es processa al mòbil, no es puja.",
  bi_file:"📄 Tria CSV (en pots marcar diversos)", bi_paste_ph:"…o enganxa aquí el contingut del CSV", bi_analyze:"Analitza",
  bi_err:"No he pogut llegir el CSV (format estrany?). Enganxa unes línies i digue'm quines columnes té.",
  bi_err_pnl:"Aquest és l'«Extracte de Pèrdues i Guanys»: només porta el que JA has venut, no el que tens. Necessito l'«Extracte de compte» (el de dalt de tot a Documents). Compte: algun es diu «trading-account-statement» però per dins és el de P&G.",
  bi_err_fiat:"✓ D'aquest extracte surt el que vas pagar per l'or i la plata, i ja està desat. Falta el de Matèries primeres (les unces): puja'l ara, encara que ja l'haguessis pujat.",
  met_xau:"Or (XAU)", met_xag:"Plata (XAG)", met_xpt:"Platí (XPT)", met_xpd:"Pal·ladi (XPD)", bi_oz:"unces",
  bi_metal_hint:"🥇 Aquest extracte només porta unces. Per saber el que vas pagar, puja també el del teu compte en euros de Revolut o escriu a sota el cost total.",
  bi_metal_auto:"🥇 El cost surt del teu extracte del compte en €: cada conversió a metall es casa amb els euros que hi vas posar en aquell mateix moment. Si no et quadra amb la teva app de Revolut, escriu a sota el cost total i mana el teu.",
  bi_metal_cost_ph:"Cost en € (opcional, per veure el %)",
  bi_summary:"{n} posicions detectades · {from} → {to}", bi_skipped:"{n} files no reconegudes (ignorades)",
  bi_notouch:"— no tocar —", bi_shares:"particip.", bi_ops:"{n} operacions",
  bi_buys:"{n} compres", bi_sells:"{n} vendes", bi_splits:"{n} splits/traspassos",
  bi_unmatched_hint:"⚠ Les posicions sense parella clara es queden a «no tocar»: tria tu a quina corresponen (o crear-ne una de nova). Quadra participacions i cost amb l'app de Revolut abans d'aplicar — només es toca el que mapegis.",
  bi_cash_info:"ℹ Detectats {int} d'interessos i {div} de dividends a l'extracte. L'app no els suma sola: per quadrar l'efectiu, re-ancora el saldo del compte.",
  bi_usd_hint:"Els imports del CSV es llegeixen en €. Compte en mapar a posicions en $ (marcades).",
  bi_apply:"Aplica a {n} posicions", bi_apply_hint:"En aplicar: participacions i cost es re-ancoren a l'extracte (veritat del broker) i el valor es recalcula amb l'últim preu conegut. Just després, els preus en viu s'actualitzen sols per ticker.",
  bi_done:"✓ {n} posicions re-ancorades amb l'extracte",
  ih_title:"Importar un full de despeses",
  ih_intro:"Puja el teu Excel, Word o PDF de despeses. Et proposo què és cada columna i ho corregeixes.",
  ih_steps:["Serveix un Excel (.xlsx), un CSV, un Word (.docx) o un PDF amb text (no una foto escanejada). Si el teu fitxer és .xls o .doc antic, obre'l i fes «Anomena i desa» → .xlsx o .docx.","Cal una columna amb la data, una altra amb el concepte i una altra amb l'import. La resta és opcional.","Ho mires abans de desar: t'ensenyo el que entra i el que ja tenies apuntat."],
  ih_pick:"Triar el fitxer",
  ih_leyendo:"Llegint…",
  ih_privacidad:"El fitxer es llegeix al teu mòbil. No es puja enlloc.",
  ih_err_xls:"Aquest és un format antic d'Office (.xls o .doc) i no el sé llegir. Obre'l i fes «Anomena i desa» → .xlsx o .docx (o baixa'l com a CSV).",
  ih_err_zip:"No sembla un Excel o Word vàlid. Prova d'obrir-lo i tornar-lo a desar com a .xlsx o .docx.",
  ih_err_vacio:"He obert el fitxer però no hi he trobat cap fila amb dades.",
  ih_err_leer:"No he pogut llegir el fitxer. Si pots, desa'l com a CSV i torna-ho a provar.",
  ih_err_pdf_imagen:"Aquest PDF sembla una imatge escanejada (no porta text a dins) i no el sé llegir. Si pots, passa'l a Excel, Word o CSV, o apunta les dades a mà.",
  ih_err_pdf_filas:"He llegit text d'aquest PDF però no trobo files amb data i import reconeixibles. Prova de passar-lo a Excel, Word o CSV.",
  ih_leidas:"{n} files llegides. Digues-me què és cada columna:",
  ih_c_fecha:"Data", ih_c_concepto:"Concepte", ih_c_importe:"Import", ih_c_categoria:"Categoria", ih_c_banco:"Compte o targeta",
  ih_sin:"— no la tinc —",
  ih_signo:"Què hi ha a la columna de l'import?",
  ih_signo_gastos:"Tot són despeses", ih_signo_auto:"Despeses i ingressos barrejats",
  ih_signo_hint:"Si al teu full els ingressos porten un menys al davant (o en negatiu), tria «despeses i ingressos barrejats» i els separo jo.",
  ih_faltan:"Em falten la data, el concepte o l'import: sense aquests tres no puc apuntar res.",
  ih_ver:"Veure què entrarà",
  ih_entran:"entren nous", ih_repes:"ja els tenies",
  ih_malas:"{n} files no les he pogut llegir (sense data o sense import) i es queden fora.",
  ih_y_mas:"…i {n} més",
  ih_y_mas_dup:"…i {n} repetits més",
  ih_dup_hint:"Els repetits es descarten sols: són apunts amb el mateix dia, el mateix import i el mateix concepte que alguna cosa que ja tenies. El teu històric no es toca.",
  ih_guardar:"Desar els {n} nous",
  ih_nada:"No hi ha res nou per desar",
  ih_volver:"‹ Canviar les columnes",
  ih_hojas_intro:"Aquest fitxer porta {n} fulls amb dades. Quin vols portar?",
  ih_hojas_filas:"{n} files",
  ih_ok:"✓ {n} despeses importades",
  ih_fin_t:"Fet!",
  ih_fin_s:"{n} despeses noves al teu històric. Ja les veus a Despeses, i compten als teus totals.",
  ih_fin_ok:"Veure les meves despeses",
  bi_rev_title:"Importa de Revolut (CSV)", bi_rev_steps_btn:"Com exportar el CSV de Revolut",
  bi_rev_steps:["Obre l'app de Revolut → pestanya «Invest».","«More» (Més) → «Documents».","«Compte de corretatge» → «Extracte de compte». NO agafis el de «Pèrdues i Guanys»: aquell només porta el que ja has venut.","Tens or o plata? Torna enrere i repeteix amb «Matèries primeres» → «Extracte de compte». Van en un extracte A PART: sense ell, els teus metalls no entren.","I saber quant hi guanyes? Cal un TERCER: l'extracte del teu compte NORMAL de Revolut (el d'euros, fora d'Invest). Allà hi ha els € que vas posar a cada conversió; el de Matèries primeres només porta unces.","Format «Excel», des de l'obertura del compte fins avui → «Get statement».","Al mòbil obre'l amb Google Sheets → «Fes una còpia» i descarrega'l com a CSV (o desa'l/comparteix-lo i puja'l aquí).","Puja'ls a sota tots alhora, o d'un en un: els vaig ajuntant. Es processa al teu mòbil, no es puja enlloc."],
});
/* Brókers por conexión: IBKR (Flex) y Kraken (solo lectura), 19/11. Una línea útil por texto.
   Los `bx_e_*` son los códigos cerrados del servidor: nunca se enseña el texto del bróker. */
Object.assign(LANG.es,{
  bx_connect:"Conectar", bx_reconnect:"Volver a conectar", bx_connecting:"Conectando…", bx_connect_title:"Conectar {x}",
  bx_steps_btn:"Cómo conseguirlos", bx_open:"Abrir {x}", bx_safe:"Solo lectura. Se guarda cifrado y puedes quitarlo cuando quieras.",
  bx_ibkr_need:"Necesitas dos datos de IBKR: un token y el Query ID de una consulta. Se sacan una vez, desde el navegador.", bx_ibkr_a:"Token", bx_ibkr_b:"Query ID",
  bx_ibkr_steps:["Entra en IBKR desde el navegador y ve a «Rendimiento e informes» → «Consultas Flex» (Performance & Reports → Flex Queries).","En «Consulta Flex de actividad» (Activity Flex Query) toca «+», ponle un nombre y marca «Posiciones abiertas» (Open Positions) y «Informe de efectivo» (Cash Report).","Abajo, formato XML y periodo «Último día hábil» (Last Business Day). Toca «Continuar» y «Crear».","Copia el Query ID de tu consulta: es un número que sale en sus detalles.","En «Configuración del servicio web Flex» (Flex Web Service Configuration), actívalo y toca «Generar nuevo token»: caducidad 1 año y la IP en blanco. Copia el token."],
  bx_kraken_need:"Necesitas dos datos de Kraken: la clave API y la clave privada.", bx_kraken_a:"Clave API", bx_kraken_b:"Clave privada (Private key)",
  bx_kraken_steps:["Entra en Kraken y ve a «Configuración» → «API» → «Crear clave API».","Marca solo «Consultar fondos» (Query Funds). No marques nada más y deja la IP en blanco.","Toca «Generar clave» y copia la clave API y la clave privada."],
  bx_ph_paste:"Pega aquí", bx_ph_token:"Pega aquí el token", bx_ph_query:"Por ejemplo 123456",
  bx_sub_on:"al día · {x}", bx_sub_exp:"hay que volver a conectar",
  bx_sub_exp_at:"caducada · datos del {x}", bx_sub_stale:"sin actualizar desde {x}", bx_tok_soon:"el token caduca en {n} días", bx_tok_1:"el token caduca mañana", bx_tok_gone:"token caducado · datos del {x}",
  bx_new_one:"1 posición nueva en {x}", bx_new_n:"{n} posiciones nuevas en {x}",
  bx_review_one:"Revisar la nueva", bx_review_n:"Revisar las {n} nuevas",
  bx_first:"Revisa la primera lectura antes de que toque tu cartera.", bx_first_btn:"Revisar",
  bx_sync:"Actualizar", bx_syncing:"Actualizando…", bx_done:"✓ {x} al día",
  bx_remove:"Desconectar", bx_remove_q:"¿Desconectar {x}?", bx_remove_sub:"Tus posiciones se quedan. Borra también la clave en {x}.",
  bx_gone_title:"Ya no están en {x}", bx_cash:"Efectivo en el bróker: {x}. Por ahora no suma a tu patrimonio.", bx_review_done:"Listo", bx_value:"Valor según {x}, con su fecha.",
  bf_w_staked:"{x}: incluye lo que tienes en staking", bf_w_noprice:"{x}: sin precio en euros, no entra",
  bf_cost_api_nocost:"Coste: el bróker no lo da",
  bx_e_flex_1012:"El token ha caducado: genera otro en IBKR.", bx_e_flex_1015:"El token no es válido.",
  bx_e_flex_1013:"El token tiene restricción de IP: déjala en blanco.", bx_e_flex_1014:"Esa query no existe o no es «Activity».",
  bx_e_flex_1018:"Demasiadas peticiones a IBKR: prueba en un minuto.", bx_e_flex_1019:"IBKR va lento: prueba en un minuto.",
  bx_e_flex_1025:"IBKR ha bloqueado el token: genera otro.", bx_e_flex_temp:"IBKR no responde: prueba en un rato.",
  bx_e_flex_no_positions:"A la query le falta «Open Positions».", bx_e_flex_bad:"IBKR no ha devuelto el informe: revisa que la query sea XML.",
  bx_e_kraken_perm:"Esta clave puede operar o retirar dinero. Crea una que solo pueda consultar.", bx_e_kraken_no_funds:"Marca «Consultar fondos» en la clave.",
  bx_e_kraken_ip:"Quita la restricción de IP de la clave.", bx_e_kraken_otp:"Quita la verificación en dos pasos de la clave.",
  bx_e_kraken_key:"Clave o clave privada incorrecta.", bx_e_kraken_nonce:"Kraken ha rechazado la petición: prueba otra vez.",
  bx_e_kraken_rate:"Demasiadas peticiones a Kraken: prueba en un minuto.", bx_e_kraken_temp:"Kraken no responde: prueba en un rato.",
  bx_e_kraken_bad:"Kraken ha respondido algo inesperado: prueba en un rato.",
  bx_e_no_key:"Ahora no se puede guardar de forma segura. Prueba más tarde.", bx_e_rate:"Demasiados intentos: espera unos minutos.", bx_e_datos_no_disponibles:"Ahora no se puede saber de quién es la cartera. Prueba en un rato.",
  bx_degiro_need:"Entra con tu usuario y contraseña de DEGIRO. Va del móvil a DEGIRO, sin pasar por nosotros.", bx_degiro_steps:["Usuario y contraseña: los de la web de DEGIRO.","Código: el de tu app de autenticación, si DEGIRO te lo pide.","Clave de la app de códigos (opcional): la que te dio DEGIRO al activar el 2FA. Con ella y «Recordar», el móvil vuelve a entrar solo."], bx_degiro_a:"Usuario", bx_degiro_b:"Contraseña", bx_degiro_c:"Código de 6 cifras (si lo pide)", bx_degiro_d:"Clave de tu app de códigos (opcional)", bx_degiro_rem:"Recordar en este móvil para no volver a entrar", bx_degiro_safe:"Solo lectura. Si eliges recordar, se guarda cifrado solo en este móvil.",
  bx_e_dg_totp:"DEGIRO pide el código de 6 cifras.", bx_e_dg_inapp:"DEGIRO pide aprobarlo en su app. Usa el código de 6 cifras.", bx_e_dg_rejected:"DEGIRO no acepta ese usuario o contraseña.", bx_e_dg_captcha:"DEGIRO pide una comprobación. Entra una vez en su web y vuelve a probar.", bx_e_dg_input:"Revisa los datos: el código son 6 cifras.", bx_e_dg_net:"No se ha podido hablar con DEGIRO. Prueba en un rato.",
  bx_e_expired:"Hay que volver a conectar.", bx_e_not_linked:"No está conectado.", bx_e_error:"No se ha podido. Prueba en un rato."
});
Object.assign(LANG.en,{
  bx_connect:"Connect", bx_reconnect:"Reconnect", bx_connecting:"Connecting…", bx_connect_title:"Connect {x}",
  bx_steps_btn:"How to get them", bx_open:"Open {x}", bx_safe:"Read-only. Stored encrypted; remove it whenever you like.",
  bx_ibkr_need:"You need two things from IBKR: a token and a query's Query ID. You get them once, from the browser.", bx_ibkr_a:"Token", bx_ibkr_b:"Query ID",
  bx_ibkr_steps:["Log in to IBKR in the browser and go to «Performance & Reports» → «Flex Queries».","Under «Activity Flex Query» tap «+», give it a name and tick «Open Positions» and «Cash Report».","Below, format XML and period «Last Business Day». Tap «Continue» and «Create».","Copy your query's Query ID: a number shown in its details.","In «Flex Web Service Configuration», enable it and tap «Generate New Token»: expiry 1 year, IP blank. Copy the token."],
  bx_kraken_need:"You need two things from Kraken: the API key and the private key.", bx_kraken_a:"API key", bx_kraken_b:"Private key",
  bx_kraken_steps:["Log in to Kraken and go to «Settings» → «API» → «Create API key».","Tick only «Query Funds». Nothing else, and leave the IP blank.","Tap «Generate key» and copy the API key and the private key."],
  bx_ph_paste:"Paste here", bx_ph_token:"Paste the token here", bx_ph_query:"For example 123456",
  bx_sub_on:"up to date · {x}", bx_sub_exp:"needs reconnecting",
  bx_sub_exp_at:"expired · data from {x}", bx_sub_stale:"not updated since {x}", bx_tok_soon:"the token expires in {n} days", bx_tok_1:"the token expires tomorrow", bx_tok_gone:"token expired · data from {x}",
  bx_new_one:"1 new position at {x}", bx_new_n:"{n} new positions at {x}",
  bx_review_one:"Review the new one", bx_review_n:"Review the {n} new ones",
  bx_first:"Review the first read before it touches your portfolio.", bx_first_btn:"Review",
  bx_sync:"Update", bx_syncing:"Updating…", bx_done:"✓ {x} up to date",
  bx_remove:"Disconnect", bx_remove_q:"Disconnect {x}?", bx_remove_sub:"Your positions stay. Delete the key at {x} too.",
  bx_gone_title:"No longer at {x}", bx_cash:"Cash at the broker: {x}. It doesn't count towards your net worth for now.", bx_review_done:"Done", bx_value:"Value as reported by {x}, with its date.",
  bf_w_staked:"{x}: includes what you have staked", bf_w_noprice:"{x}: no euro price, not imported",
  bf_cost_api_nocost:"Cost: the broker doesn't give it",
  bx_e_flex_1012:"The token has expired: generate a new one in IBKR.", bx_e_flex_1015:"The token isn't valid.",
  bx_e_flex_1013:"The token is IP-restricted: leave the IP blank.", bx_e_flex_1014:"That query doesn't exist or isn't «Activity».",
  bx_e_flex_1018:"Too many requests to IBKR: try in a minute.", bx_e_flex_1019:"IBKR is slow: try in a minute.",
  bx_e_flex_1025:"IBKR has blocked the token: generate a new one.", bx_e_flex_temp:"IBKR isn't responding: try later.",
  bx_e_flex_no_positions:"The query is missing «Open Positions».", bx_e_flex_bad:"IBKR didn't return the report: check the query is XML.",
  bx_e_kraken_perm:"This key can trade or withdraw money. Create one that can only query.", bx_e_kraken_no_funds:"Tick «Query Funds» on the key.",
  bx_e_kraken_ip:"Remove the key's IP restriction.", bx_e_kraken_otp:"Remove the key's two-factor check.",
  bx_e_kraken_key:"Wrong API key or private key.", bx_e_kraken_nonce:"Kraken rejected the request: try again.",
  bx_e_kraken_rate:"Too many requests to Kraken: try in a minute.", bx_e_kraken_temp:"Kraken isn't responding: try later.",
  bx_e_kraken_bad:"Kraken replied something unexpected: try later.",
  bx_e_no_key:"It can't be stored safely right now. Try later.", bx_e_rate:"Too many attempts: wait a few minutes.", bx_e_datos_no_disponibles:"We can't tell whose portfolio this is right now. Try again in a while.",
  bx_degiro_need:"Sign in with your DEGIRO username and password. It goes from your phone to DEGIRO, not through us.", bx_degiro_steps:["Username and password: the ones for the DEGIRO website.","Code: from your authenticator app, if DEGIRO asks.","Authenticator key (optional): the one DEGIRO gave you when enabling 2FA. With it and «Remember», the phone signs in again by itself."], bx_degiro_a:"Username", bx_degiro_b:"Password", bx_degiro_c:"6-digit code (if asked)", bx_degiro_d:"Authenticator key (optional)", bx_degiro_rem:"Remember on this phone so I don't sign in again", bx_degiro_safe:"Read-only. If you choose remember, it is stored encrypted on this phone only.",
  bx_e_dg_totp:"DEGIRO asks for the 6-digit code.", bx_e_dg_inapp:"DEGIRO wants approval in its app. Use the 6-digit code.", bx_e_dg_rejected:"DEGIRO does not accept that username or password.", bx_e_dg_captcha:"DEGIRO wants a check. Sign in once on its website and try again.", bx_e_dg_input:"Check the details: the code is 6 digits.", bx_e_dg_net:"Couldn't reach DEGIRO. Try later.",
  bx_e_expired:"It needs reconnecting.", bx_e_not_linked:"Not connected.", bx_e_error:"That didn't work. Try later."
});
Object.assign(LANG.ca,{
  bx_connect:"Connectar", bx_reconnect:"Tornar a connectar", bx_connecting:"Connectant…", bx_connect_title:"Connectar {x}",
  bx_steps_btn:"Com aconseguir-los", bx_open:"Obrir {x}", bx_safe:"Només lectura. Es desa xifrat i el pots treure quan vulguis.",
  bx_ibkr_need:"Necessites dues dades d'IBKR: un token i el Query ID d'una consulta. Es treuen un cop, des del navegador.", bx_ibkr_a:"Token", bx_ibkr_b:"Query ID",
  bx_ibkr_steps:["Entra a IBKR des del navegador i ves a «Rendiment i informes» → «Consultes Flex» (Performance & Reports → Flex Queries).","A «Consulta Flex d'activitat» (Activity Flex Query) toca «+», posa-li un nom i marca «Posicions obertes» (Open Positions) i «Informe d'efectiu» (Cash Report).","A sota, format XML i període «Últim dia hàbil» (Last Business Day). Toca «Continuar» i «Crear».","Copia el Query ID de la teva consulta: és un número que surt als seus detalls.","A «Configuració del servei web Flex» (Flex Web Service Configuration), activa'l i toca «Generar un token nou»: caducitat 1 any i la IP en blanc. Copia el token."],
  bx_kraken_need:"Necessites dues dades de Kraken: la clau API i la clau privada.", bx_kraken_a:"Clau API", bx_kraken_b:"Clau privada (Private key)",
  bx_kraken_steps:["Entra a Kraken i ves a «Configuració» → «API» → «Crear clau API».","Marca només «Consultar fons» (Query Funds). No marquis res més i deixa la IP en blanc.","Toca «Generar clau» i copia la clau API i la clau privada."],
  bx_ph_paste:"Enganxa aquí", bx_ph_token:"Enganxa aquí el token", bx_ph_query:"Per exemple 123456",
  bx_sub_on:"al dia · {x}", bx_sub_exp:"cal tornar a connectar",
  bx_sub_exp_at:"caducada · dades del {x}", bx_sub_stale:"sense actualitzar des del {x}", bx_tok_soon:"el token caduca d'aquí a {n} dies", bx_tok_1:"el token caduca demà", bx_tok_gone:"token caducat · dades del {x}",
  bx_new_one:"1 posició nova a {x}", bx_new_n:"{n} posicions noves a {x}",
  bx_review_one:"Revisar la nova", bx_review_n:"Revisar les {n} noves",
  bx_first:"Revisa la primera lectura abans que toqui la teva cartera.", bx_first_btn:"Revisar",
  bx_sync:"Actualitzar", bx_syncing:"Actualitzant…", bx_done:"✓ {x} al dia",
  bx_remove:"Desconnectar", bx_remove_q:"Desconnectar {x}?", bx_remove_sub:"Les teves posicions es queden. Esborra també la clau a {x}.",
  bx_gone_title:"Ja no són a {x}", bx_cash:"Efectiu al broker: {x}. De moment no suma al teu patrimoni.", bx_review_done:"Fet", bx_value:"Valor segons {x}, amb la seva data.",
  bf_w_staked:"{x}: inclou el que tens en staking", bf_w_noprice:"{x}: sense preu en euros, no entra",
  bf_cost_api_nocost:"Cost: el broker no el dona",
  bx_e_flex_1012:"El token ha caducat: genera'n un altre a IBKR.", bx_e_flex_1015:"El token no és vàlid.",
  bx_e_flex_1013:"El token té restricció d'IP: deixa-la en blanc.", bx_e_flex_1014:"Aquesta query no existeix o no és «Activity».",
  bx_e_flex_1018:"Massa peticions a IBKR: prova d'aquí a un minut.", bx_e_flex_1019:"IBKR va lent: prova d'aquí a un minut.",
  bx_e_flex_1025:"IBKR ha bloquejat el token: genera'n un altre.", bx_e_flex_temp:"IBKR no respon: prova-ho d'aquí a una estona.",
  bx_e_flex_no_positions:"A la query li falta «Open Positions».", bx_e_flex_bad:"IBKR no ha tornat l'informe: revisa que la query sigui XML.",
  bx_e_kraken_perm:"Aquesta clau pot operar o retirar diners. Crea'n una que només pugui consultar.", bx_e_kraken_no_funds:"Marca «Consultar fons» a la clau.",
  bx_e_kraken_ip:"Treu la restricció d'IP de la clau.", bx_e_kraken_otp:"Treu la verificació en dos passos de la clau.",
  bx_e_kraken_key:"Clau o clau privada incorrecta.", bx_e_kraken_nonce:"Kraken ha rebutjat la petició: torna-ho a provar.",
  bx_e_kraken_rate:"Massa peticions a Kraken: prova d'aquí a un minut.", bx_e_kraken_temp:"Kraken no respon: prova-ho d'aquí a una estona.",
  bx_e_kraken_bad:"Kraken ha respost una cosa inesperada: prova-ho d'aquí a una estona.",
  bx_e_no_key:"Ara no es pot desar de forma segura. Prova-ho més tard.", bx_e_rate:"Massa intents: espera uns minuts.", bx_e_datos_no_disponibles:"Ara no es pot saber de qui és la cartera. Prova-ho d'aquí a una estona.",
  bx_degiro_need:"Entra amb el teu usuari i contrasenya de DEGIRO. Va del mòbil a DEGIRO, sense passar per nosaltres.", bx_degiro_steps:["Usuari i contrasenya: els de la web de DEGIRO.","Codi: el de la teva app d'autenticació, si DEGIRO te'l demana.","Clau de l'app de codis (opcional): la que et va donar DEGIRO en activar el 2FA. Amb ella i «Recordar», el mòbil torna a entrar sol."], bx_degiro_a:"Usuari", bx_degiro_b:"Contrasenya", bx_degiro_c:"Codi de 6 xifres (si el demana)", bx_degiro_d:"Clau de la teva app de codis (opcional)", bx_degiro_rem:"Recordar en aquest mòbil per no tornar a entrar", bx_degiro_safe:"Només lectura. Si tries recordar, es desa xifrat només en aquest mòbil.",
  bx_e_dg_totp:"DEGIRO demana el codi de 6 xifres.", bx_e_dg_inapp:"DEGIRO demana aprovar-ho a la seva app. Fes servir el codi de 6 xifres.", bx_e_dg_rejected:"DEGIRO no accepta aquest usuari o contrasenya.", bx_e_dg_captcha:"DEGIRO demana una comprovació. Entra un cop a la seva web i torna a provar.", bx_e_dg_input:"Revisa les dades: el codi són 6 xifres.", bx_e_dg_net:"No s'ha pogut parlar amb DEGIRO. Prova-ho d'aquí a una estona.",
  bx_e_expired:"Cal tornar a connectar.", bx_e_not_linked:"No està connectat.", bx_e_error:"No s'ha pogut. Prova-ho d'aquí a una estona."
});
/* Vista previa de lo que trae un bróker (DEGIRO, IBKR, Kraken) antes de tocar la cartera. Nacieron para los ficheros
   del 18/11; hoy la usa la conexión, y los pasos de «exporta el CSV» se fueron con las tarjetas de fichero. */
Object.assign(LANG.es,{
  bf_err_other:"Este fichero es de {x}. {x} se conecta con tu cuenta en Mis bancos, sin ficheros.",
  bf_unmatched:"Sin pareja por ISIN o ticker: elige tú.", bf_create_all:"Crear las {n} nuevas", bf_create_one:"Crear la nueva",
  bf_cost_need_tx:"Coste: falta Transacciones.csv", bf_cost_tx_missing:"Coste: no está en Transacciones",
  bf_cost_tx_mismatch:"Coste: las operaciones no cuadran con lo que tienes", bf_cost_tx_partial:"Coste: faltan importes en alguna compra",
  bf_cost_no_cost:"Coste: no viene en el fichero", bf_cost_fx_today:"Coste en su moneda; en € al cambio de hoy",
  bf_gone_title:"Ya no están en el fichero", bf_gone_mark:"Marcar",
  bf_w_check:"⚠ {x}: cantidad × precio no cuadra con el valor", bf_w_deriv:"Derivados: {n}, no se importan",
  bf_w_short:"Posiciones cortas: {n}, no se importan", bf_w_total:"⚠ El total en {x} no cuadra con la suma", bf_w_nocur:"⚠ {x}: sin moneda", bf_w_accounts:"Suma de {n} cuentas", bf_w_mixcur:"⚠ {x}: en dos monedas, no se importa",
  bf_cash:"Efectivo en el fichero: {x} (no se toca)",
  bf_value_file:"Sin precio en vivo: el valor es el del fichero, con su fecha.",
  iv_file_on:"{date} · {x}", iv_file_gone:"ya no está", iv_gone_out:"{n} fuera del total",
  bi_summary_one:"1 posición detectada · {from} → {to}", bi_apply_one:"Aplicar a 1 posición", bi_done_one:"✓ 1 posición re-anclada con el extracto"
});
Object.assign(LANG.en,{
  bf_err_other:"This file is from {x}. {x} connects with your account in My banks, no files needed.",
  bf_unmatched:"No match by ISIN or ticker: you choose.", bf_create_all:"Create the {n} new ones", bf_create_one:"Create the new one",
  bf_cost_need_tx:"Cost: Transactions.csv missing", bf_cost_tx_missing:"Cost: not in Transactions",
  bf_cost_tx_mismatch:"Cost: trades don't match what you hold", bf_cost_tx_partial:"Cost: amounts missing in a purchase",
  bf_cost_no_cost:"Cost: not in the file", bf_cost_fx_today:"Cost in its currency; in € at today's rate",
  bf_gone_title:"No longer in the file", bf_gone_mark:"Mark",
  bf_w_check:"⚠ {x}: quantity × price doesn't match the value", bf_w_deriv:"Derivatives: {n}, not imported",
  bf_w_short:"Short positions: {n}, not imported", bf_w_total:"⚠ The {x} total doesn't match the sum", bf_w_nocur:"⚠ {x}: no currency", bf_w_accounts:"Sum of {n} accounts", bf_w_mixcur:"⚠ {x}: in two currencies, not imported",
  bf_cash:"Cash in the file: {x} (left untouched)",
  bf_value_file:"No live price: the value is the file's, with its date.",
  iv_file_on:"{date} · {x}", iv_file_gone:"no longer held", iv_gone_out:"{n} left out of the total",
  bi_summary_one:"1 position detected · {from} → {to}", bi_apply_one:"Apply to 1 position", bi_done_one:"✓ 1 position re-anchored to the statement"
});
Object.assign(LANG.ca,{
  bf_err_other:"Aquest fitxer és de {x}. {x} es connecta amb el teu compte a Els meus bancs, sense fitxers.",
  bf_unmatched:"Sense parella per ISIN o ticker: tria tu.", bf_create_all:"Crea les {n} noves", bf_create_one:"Crea la nova",
  bf_cost_need_tx:"Cost: falta Transaccions.csv", bf_cost_tx_missing:"Cost: no és a Transaccions",
  bf_cost_tx_mismatch:"Cost: les operacions no quadren amb el que tens", bf_cost_tx_partial:"Cost: falten imports en alguna compra",
  bf_cost_no_cost:"Cost: no ve al fitxer", bf_cost_fx_today:"Cost en la seva moneda; en € al canvi d'avui",
  bf_gone_title:"Ja no són al fitxer", bf_gone_mark:"Marcar",
  bf_w_check:"⚠ {x}: quantitat × preu no quadra amb el valor", bf_w_deriv:"Derivats: {n}, no s'importen",
  bf_w_short:"Posicions curtes: {n}, no s'importen", bf_w_total:"⚠ El total en {x} no quadra amb la suma", bf_w_nocur:"⚠ {x}: sense moneda", bf_w_accounts:"Suma de {n} comptes", bf_w_mixcur:"⚠ {x}: en dues monedes, no s'importa",
  bf_cash:"Efectiu al fitxer: {x} (no es toca)",
  bf_value_file:"Sense preu en viu: el valor és el del fitxer, amb la seva data.",
  iv_file_on:"{date} · {x}", iv_file_gone:"ja no hi és", iv_gone_out:"{n} fora del total",
  bi_summary_one:"1 posició detectada · {from} → {to}", bi_apply_one:"Aplica a 1 posició", bi_done_one:"✓ 1 posició re-ancorada amb l'extracte"
});
/* Sincronización Trade Republic (beta · nativa en Android) */
Object.assign(LANG.es,{
  tr_hint:"Solo lectura · conexión no oficial.",
  tr_web_only:"Esta conexión funciona dentro de la app de Android (necesita un navegador real para el acceso seguro de TR). Ábrelo desde la app del móvil.",
  trs_title:"No estoy recibiendo tus notificaciones de Trade Republic", trs_cta:"Revisar", trs_close:"Cerrar aviso",
  trs_sub_lost:"{n} compras de Trade Republic han llegado por el banco y no por su aviso.", trs_sub_quiet:"Hace {n} días que no llega ningún aviso de Trade Republic, y antes llegaban casi a diario.",
  trs_fix:"Android puede haber apagado el lector: desactiva y vuelve a activar Fuvy en Acceso a notificaciones, y quítale la optimización de batería.",
  na_toast:"⚠ El apunte automático de gastos está desactivado — actívalo en Ajustes",
  nc_title:"Leer tus notificaciones", nc_reads_h:"Qué lee", nc_reads:"Los avisos de pago de Trade Republic, Google Wallet, MyInvestor y tus bancos.", nc_why_h:"Para qué", nc_why:"Con cuenta, apuntar tus gastos solos y actualizar el banco cuando avisa.", nc_out_h:"Qué sale del móvil", nc_out:"Solo el texto de los avisos de pago, y solo si tienes cuenta: va a tu cuenta. El resto no sale del móvil.", nc_ok:"Aceptar", nc_no:"Ahora no",
  nt_access:"Acceso a notificaciones", nt_fix:"Activar", nt_on:"Activo", nt_off:"Sin permiso", nt_restricted_q:"¿Android no te deja?", nt_sec_read:"Lo que lee", nt_sec_tell:"Al apuntar un gasto",
  na_restricted:"Ajustes de Android › Aplicaciones › Fuvy › ⋮ › «Permitir ajustes restringidos», y vuelve a probar.",
  tr_phone_ph:"Teléfono (+34…)", tr_pin_ph:"PIN de Trade Republic",
  tr_connect:"Conectar", tr_connecting:"Conectando…",
  tr_code_intro:"Mete el código de 4 dígitos que te ha llegado a la app de Trade Republic (o por SMS).",
  tr_code_ph:"Código de 4 dígitos", tr_verify:"Verificar", tr_verifying:"Verificando…",
  tr_sync:"Sincronizar ahora", tr_syncing:"Trayendo posiciones…",
  tr_connected:"✓ Conectado a Trade Republic",
  tr_disconnect:"Quitar",
  tr_preview:"{n} posiciones traídas de Trade Republic. Revisa el mapeo y aplica:",
  tr_cash:"Efectivo en TR: {x} · al aplicar se actualiza también tu cuenta TR",
  g_edited:"✓ Gasto corregido",
  pt_name_ph:"Nombre (ej. Personal)",
  pt_acc_del_q:"¿Quitar esta cuenta del patrimonio?", pt_acc_del_yes:"Sí, quitar", pt_acc_del_no:"Cancelar", 
  ef_create_btn:"+ Efectivo", v4_cartera_mas:"Efectivo, bienes o inversiones",
  ef_create_title:"¿Cuánto llevas en efectivo?",
  ef_create_sub:"Cuenta el dinero de la cartera. Se suma al patrimonio y puedes gastar desde ella.",
  ef_create_ok:"Crear efectivo",
  ef_create_done:"✓ Efectivo añadido",
  ef_cajero_btn:"Saqué del cajero",
  ef_cajero_bank:"¿De qué banco?",
  ef_cajero_bank_sub:"Elige la cuenta de la que salió el dinero.",
  ef_cajero_next:"Siguiente",
  ef_cajero_title:"¿Cuánto sacaste?",
  ef_cajero_sub:"De {bank} al efectivo. El patrimonio no cambia.",
  ef_cajero_ok:"Anotar",
  ef_cajero_done:"✓ Saque apuntado",
  ef_in_btn:"Entró efectivo",
  ef_in_title:"¿Cuánto ha entrado?",
  ef_in_sub:"Propina, te lo devolvieron, te lo dieron… Solo sube el sobre.",
  ef_in_ok:"Sumar",
  ef_in_done:"✓ Efectivo sumado",
  ef_need_bank:"Necesitas otra cuenta para anotar de dónde salió.",
  ef_neg_warn:"El sobre queda en negativo ({x}). ¿Olvidaste apuntar un saque del cajero?",

  
  
  tr_createnew:"+ Crear como posición nueva", tr_apply:"Aplicar a {n} posiciones", tr_apply_hint:"Participaciones, valor y coste se ajustan a lo que dice Trade Republic ahora.",
  tr_done:"✓ {n} posiciones actualizadas desde Trade Republic",
  tr_err:"No se pudo conectar con Trade Republic. Revisa teléfono/PIN o el código, e inténtalo otra vez.",
  tr_expired_re:"Tu sesión de Trade Republic caducó. Vuelve a conectar: el teléfono ya está puesto, solo falta el PIN.",
  tr_err_update:"Trade Republic ha cambiado su inicio de sesión. Actualiza la app para volver a conectar.",
  tr_va:"Te llegará un aviso de Trade Republic: ábrelo y aprueba.", tr_bk_va:"Te llegará un aviso de Trade Republic: apruébalo y vuelve al navegador.",
  tr_notif_va:"Cuando apruebes en Trade Republic, toca para volver a Fuvy.",
  tr_push_intro:"Abre la app de Trade Republic y aprueba el inicio de sesión.",
  tr_push_waiting:"Esperando la aprobación…", tr_push_retry:"Ya lo he aprobado",
  tr_push_pending:"Aún no llega la aprobación. Apruébalo en la app de Trade Republic y pulsa el botón.",
  tr_open_app:"Abrir Trade Republic", tr_notif_ok:"Trade Republic conectado. Toca para volver a Fuvy.",
  tr_push_expired:"La aprobación caducó. Vuelve a conectar.",
  tr_auth_intro:"Mete el código de tu app autenticadora.",
  mi_expired:"Tu sesión de MyInvestor caducó y no se pudo renovar sola. Vuelve a entrar (usuario recordado): contraseña y, si lo pide, el código SMS.",
  mi_hint:"Login con tu usuario de MyInvestor · la contraseña no se guarda en ningún servidor.",
  mi_remember:"Recordar en este móvil para reconectar solo (cifrado, no sale del móvil)",
  mi_forget:"Olvidar la clave guardada",
  mi_relogin_verify:"MyInvestor pide verificarte. Entra a mano una vez.",
  mi_need_login:"Para conectar MyInvestor primero inicia sesión en Fuvy.",
  mi_user_ph:"Usuario / DNI de MyInvestor", mi_pass_ph:"Contraseña de MyInvestor",
  mi_connect:"Conectar", mi_connecting:"Conectando…", 
  mi_otp_intro:"MyInvestor te ha mandado un código por SMS. Escríbelo aquí:", mi_otp_ph:"Código SMS", mi_verify:"Verificar", mi_verifying:"Verificando…",
  mi_recaptcha:"🛡 El anti-bot de MyInvestor pide captcha ahora mismo y la app no puede resolverlo. No insistas seguido (alarga el bloqueo): espera unas horas y reintenta desde el WiFi de casa. Suele desbloquearse solo.",
  mi_solving_captcha:"🛡 Resolviendo el captcha de MyInvestor…",
  mi_rc_key_hint:"Avanzado: para que la app intente resolver el captcha sola, pega aquí el «site key» de reCAPTCHA de MyInvestor. Cómo sacarlo: en el PC entra a la web de MyInvestor, abre las herramientas de desarrollador (F12) → pestaña Red, filtra «recaptcha», y copia el valor «render=6L…» (empieza por 6L).",
  mi_rc_key_saved:"✓ Site key guardado · al conectar, la app intentará resolver el captcha sola.",
  mi_rc_fail_gen:"🛡 No se pudo resolver el captcha en la app. Espera unas horas y reintenta desde el WiFi de casa.",
  mi_rc_rejected:"🛡 MyInvestor rechazó el captcha. Espera unas horas y reintenta desde el WiFi de casa.",
  mi_rc_badge_note:"Protegido por reCAPTCHA · aplican la privacidad y los términos de Google.",
  mi_sync:"Sincronizar posiciones", mi_syncing:"Sincronizando…", mi_disconnect:"Quitar",
  mi_preview:"{n} posiciones encontradas. Elige a cuál de tus posiciones va cada una:",
  mi_apply:"Aplicar a {n} posiciones", mi_done:"✓ {n} posiciones actualizadas desde MyInvestor",
  mi_err:"No se pudo conectar con MyInvestor. Revisa usuario/contraseña o el código, e inténtalo otra vez.",
});
Object.assign(LANG.en,{
  tr_hint:"Read-only · unofficial connection.",
  tr_web_only:"This connection runs inside the Android app (it needs a real browser for TR's secure login). Open it from the mobile app.",
  trs_title:"I’m not getting your Trade Republic notifications", trs_cta:"Check", trs_close:"Dismiss",
  trs_sub_lost:"{n} Trade Republic purchases came in through the bank instead of their notification.", trs_sub_quiet:"No Trade Republic notification for {n} days, and they used to arrive almost daily.",
  trs_fix:"Android may have switched the reader off: turn Fuvy off and on again in Notification access, and remove its battery optimization.",
  na_toast:"⚠ Automatic expense capture is off — enable it in Settings",
  nc_title:"Read your notifications", nc_reads_h:"What it reads", nc_reads:"Payment alerts from Trade Republic, Google Wallet, MyInvestor and your banks.", nc_why_h:"Why", nc_why:"With an account, to log your expenses automatically and refresh your bank when it alerts you.", nc_out_h:"What leaves your phone", nc_out:"Only the text of payment alerts, and only if you have an account: it goes to your account. Nothing else leaves your phone.", nc_ok:"Accept", nc_no:"Not now",
  nt_access:"Notification access", nt_fix:"Turn on", nt_on:"On", nt_off:"No access", nt_restricted_q:"Android won’t let you?", nt_sec_read:"What it reads", nt_sec_tell:"When an expense is logged",
  na_restricted:"Android Settings › Apps › Fuvy › ⋮ › “Allow restricted settings”, then try again.",
  tr_phone_ph:"Phone (+34…)", tr_pin_ph:"Trade Republic PIN",
  tr_connect:"Connect", tr_connecting:"Connecting…",
  tr_code_intro:"Enter the 4-digit code sent to your Trade Republic app (or by SMS).",
  tr_code_ph:"4-digit code", tr_verify:"Verify", tr_verifying:"Verifying…",
  tr_sync:"Sync now", tr_syncing:"Pulling positions…",
  tr_connected:"✓ Connected to Trade Republic",
  tr_disconnect:"Remove",
  tr_preview:"{n} positions pulled from Trade Republic. Check the mapping and apply:",
  tr_cash:"Cash in TR: {x} · applying also updates your TR account",
  g_edited:"✓ Expense fixed",
  pt_name_ph:"Name (e.g. Personal)",
  pt_acc_del_q:"Remove this account from net worth?", pt_acc_del_yes:"Yes, remove", pt_acc_del_no:"Cancel", 
  ef_create_btn:"+ Cash", v4_cartera_mas:"Cash, property or investments",
  ef_create_title:"How much cash do you have?",
  ef_create_sub:"Count the notes in your wallet. It adds to net worth and you can spend from it.",
  ef_create_ok:"Add cash",
  ef_create_done:"✓ Cash added",
  ef_cajero_btn:"ATM withdrawal",
  ef_cajero_bank:"Which bank?",
  ef_cajero_bank_sub:"Pick the account the cash came from.",
  ef_cajero_next:"Next",
  ef_cajero_title:"How much did you withdraw?",
  ef_cajero_sub:"From {bank} to cash. Net worth stays the same.",
  ef_cajero_ok:"Log it",
  ef_cajero_done:"✓ Withdrawal logged",
  ef_in_btn:"Cash came in",
  ef_in_title:"How much came in?",
  ef_in_sub:"Tip, change returned, someone paid you… Only raises the envelope.",
  ef_in_ok:"Add",
  ef_in_done:"✓ Cash added",
  ef_need_bank:"You need another account to say where it came from.",
  ef_neg_warn:"The envelope goes negative ({x}). Did you forget to log an ATM withdrawal?",

  
  
  tr_createnew:"+ Create as a new position", tr_apply:"Apply to {n} positions", tr_apply_hint:"Shares, value and cost are set to what Trade Republic says now.",
  mi_expired:"Your MyInvestor session expired and couldn't renew itself. Sign in again (username remembered): password and, if asked, the SMS code.",
  mi_hint:"Log in with your MyInvestor user · the password is never stored on any server.",
  mi_remember:"Remember on this phone to reconnect by itself (encrypted, never leaves the phone)",
  mi_forget:"Forget the saved password",
  mi_relogin_verify:"MyInvestor wants to verify you. Sign in by hand once.",
  mi_need_login:"To connect MyInvestor, first sign in to Fuvy.",
  mi_user_ph:"MyInvestor username / ID", mi_pass_ph:"MyInvestor password",
  mi_connect:"Connect", mi_connecting:"Connecting…", 
  mi_otp_intro:"MyInvestor texted you a code. Type it here:", mi_otp_ph:"SMS code", mi_verify:"Verify", mi_verifying:"Verifying…",
  mi_recaptcha:"🛡 MyInvestor's anti-bot is demanding a captcha and the app can't solve it. Don't retry repeatedly (it extends the block): wait a few hours and retry from your home WiFi. It usually clears on its own.",
  mi_solving_captcha:"🛡 Solving MyInvestor's captcha…",
  mi_rc_key_hint:"Advanced: to let the app try to solve the captcha itself, paste MyInvestor's reCAPTCHA «site key» here. How to get it: on your computer open MyInvestor's website, open dev tools (F12) → Network tab, filter «recaptcha», and copy the «render=6L…» value (starts with 6L).",
  mi_rc_key_saved:"✓ Site key saved · on connect, the app will try to solve the captcha itself.",
  mi_rc_fail_gen:"🛡 The captcha couldn't be solved in the app. Wait a few hours and retry from your home WiFi.",
  mi_rc_rejected:"🛡 MyInvestor rejected the captcha. Wait a few hours and retry from your home WiFi.",
  mi_rc_badge_note:"Protected by reCAPTCHA · Google's privacy policy and terms apply.",
  mi_sync:"Sync positions", mi_syncing:"Syncing…", mi_disconnect:"Remove",
  mi_preview:"{n} positions found. Choose which of your positions each maps to:",
  mi_apply:"Apply to {n} positions", mi_done:"✓ {n} positions updated from MyInvestor",
  mi_err:"Couldn't connect to MyInvestor. Check username/password or the code, and try again.",
  tr_done:"✓ {n} positions updated from Trade Republic",
  tr_err:"Couldn't connect to Trade Republic. Check phone/PIN or the code, and try again.",
  tr_expired_re:"Your Trade Republic session expired. Reconnect: your phone is already filled in, just enter the PIN.",
  tr_err_update:"Trade Republic changed how it signs in. Update the app to reconnect.",
  tr_va:"You'll get a Trade Republic notification: open it and approve.", tr_bk_va:"You'll get a Trade Republic notification: approve it and come back to the browser.",
  tr_notif_va:"Once you approve in Trade Republic, tap to go back to Fuvy.",
  tr_push_intro:"Open the Trade Republic app and approve the sign-in.",
  tr_push_waiting:"Waiting for approval…", tr_push_retry:"I've approved it",
  tr_push_pending:"The approval hasn't arrived yet. Approve it in the Trade Republic app and tap the button.",
  tr_open_app:"Open Trade Republic", tr_notif_ok:"Trade Republic connected. Tap to go back to Fuvy.",
  tr_push_expired:"The approval expired. Connect again.",
  tr_auth_intro:"Enter the code from your authenticator app.",
});
Object.assign(LANG.ca,{
  tr_hint:"Només lectura · connexió no oficial.",
  tr_web_only:"Aquesta connexió funciona dins l'app d'Android (necessita un navegador real per a l'accés segur de TR). Obre-ho des de l'app del mòbil.",
  trs_title:"No estic rebent les teves notificacions de Trade Republic", trs_cta:"Revisar", trs_close:"Tancar avís",
  trs_sub_lost:"{n} compres de Trade Republic han arribat pel banc i no pel seu avís.", trs_sub_quiet:"Fa {n} dies que no arriba cap avís de Trade Republic, i abans arribaven gairebé cada dia.",
  trs_fix:"Android pot haver apagat el lector: desactiva i torna a activar Fuvy a Accés a notificacions, i treu-li l'optimització de bateria.",
  na_toast:"⚠ L'apunt automàtic de despeses està desactivat — activa'l a Configuració",
  nc_title:"Llegir les teves notificacions", nc_reads_h:"Què llegeix", nc_reads:"Els avisos de pagament de Trade Republic, Google Wallet, MyInvestor i els teus bancs.", nc_why_h:"Per a què", nc_why:"Amb compte, apuntar les teves despeses soles i actualitzar el banc quan avisa.", nc_out_h:"Què surt del mòbil", nc_out:"Només el text dels avisos de pagament, i només si tens compte: va al teu compte. La resta no surt del mòbil.", nc_ok:"Acceptar", nc_no:"Ara no",
  nt_access:"Accés a notificacions", nt_fix:"Activar", nt_on:"Actiu", nt_off:"Sense permís", nt_restricted_q:"Android no et deixa?", nt_sec_read:"El que llegeix", nt_sec_tell:"En apuntar una despesa",
  na_restricted:"Configuració d'Android › Aplicacions › Fuvy › ⋮ › «Permet configuracions restringides», i torna-ho a provar.",
  tr_phone_ph:"Telèfon (+34…)", tr_pin_ph:"PIN de Trade Republic",
  tr_connect:"Connecta", tr_connecting:"Connectant…",
  tr_code_intro:"Posa el codi de 4 dígits que t'ha arribat a l'app de Trade Republic (o per SMS).",
  tr_code_ph:"Codi de 4 dígits", tr_verify:"Verifica", tr_verifying:"Verificant…",
  tr_sync:"Sincronitza ara", tr_syncing:"Portant posicions…",
  tr_connected:"✓ Connectat a Trade Republic",
  tr_disconnect:"Treu",
  tr_preview:"{n} posicions portades de Trade Republic. Revisa el mapatge i aplica:",
  tr_cash:"Efectiu a TR: {x} · en aplicar s'actualitza també el teu compte TR",
  g_edited:"✓ Despesa corregida",
  pt_name_ph:"Nom (ex. Personal)",
  pt_acc_del_q:"Treure aquest compte del patrimoni?", pt_acc_del_yes:"Sí, treu", pt_acc_del_no:"Cancel·la", 
  ef_create_btn:"+ Efectiu", v4_cartera_mas:"Efectiu, béns o inversions",
  ef_create_title:"Quant portes en efectiu?",
  ef_create_sub:"Compta els bitllets de la cartera. Suma al patrimoni i pots gastar-ne.",
  ef_create_ok:"Crear efectiu",
  ef_create_done:"✓ Efectiu afegit",
  ef_cajero_btn:"He tret del caixer",
  ef_cajero_bank:"De quin banc?",
  ef_cajero_bank_sub:"Tria el compte d'on ha sortit els diners.",
  ef_cajero_next:"Següent",
  ef_cajero_title:"Quant has tret?",
  ef_cajero_sub:"De {bank} a l'efectiu. El patrimoni no canvia.",
  ef_cajero_ok:"Anotar",
  ef_cajero_done:"✓ Extracció apuntada",
  ef_in_btn:"Ha entrat efectiu",
  ef_in_title:"Quant ha entrat?",
  ef_in_sub:"Propina, te'l van tornar, te'l van donar… Només puja el sobre.",
  ef_in_ok:"Sumar",
  ef_in_done:"✓ Efectiu sumat",
  ef_need_bank:"Cal un altre compte per dir d'on ha sortit.",
  ef_neg_warn:"El sobre queda en negatiu ({x}). Has oblidat apuntar una extracció?",

  
  
  tr_createnew:"+ Crea com a posició nova", tr_apply:"Aplica a {n} posicions", tr_apply_hint:"Participacions, valor i cost s'ajusten al que diu Trade Republic ara.",
  mi_expired:"La teva sessió de MyInvestor ha caducat i no s'ha pogut renovar sola. Torna a entrar (usuari recordat): contrasenya i, si el demana, el codi SMS.",
  mi_hint:"Login amb el teu usuari de MyInvestor · la contrasenya no es desa a cap servidor.",
  mi_remember:"Recorda-ho en aquest mòbil per reconnectar sol (xifrat, no surt del mòbil)",
  mi_forget:"Oblida la contrasenya desada",
  mi_relogin_verify:"MyInvestor demana verificar-te. Entra a mà una vegada.",
  mi_need_login:"Per connectar MyInvestor primer inicia sessió a Fuvy.",
  mi_user_ph:"Usuari / DNI de MyInvestor", mi_pass_ph:"Contrasenya de MyInvestor",
  mi_connect:"Connecta", mi_connecting:"Connectant…", 
  mi_otp_intro:"MyInvestor t'ha enviat un codi per SMS. Escriu-lo aquí:", mi_otp_ph:"Codi SMS", mi_verify:"Verifica", mi_verifying:"Verificant…",
  mi_recaptcha:"🛡 L'anti-bot de MyInvestor demana captcha ara mateix i l'app no pot resoldre'l. No insisteixis seguit (allarga el bloqueig): espera unes hores i torna-ho a provar des del WiFi de casa. Sol desbloquejar-se sol.",
  mi_solving_captcha:"🛡 Resolent el captcha de MyInvestor…",
  mi_rc_key_hint:"Avançat: perquè l'app intenti resoldre el captcha sola, enganxa aquí el «site key» de reCAPTCHA de MyInvestor. Com treure'l: al PC entra al web de MyInvestor, obre les eines de desenvolupador (F12) → pestanya Xarxa, filtra «recaptcha» i copia el valor «render=6L…» (comença per 6L).",
  mi_rc_key_saved:"✓ Site key desat · en connectar, l'app intentarà resoldre el captcha sola.",
  mi_rc_fail_gen:"🛡 No s'ha pogut resoldre el captcha a l'app. Espera unes hores i torna-ho a provar des del WiFi de casa.",
  mi_rc_rejected:"🛡 MyInvestor ha rebutjat el captcha. Espera unes hores i torna-ho a provar des del WiFi de casa.",
  mi_rc_badge_note:"Protegit per reCAPTCHA · s'apliquen la privadesa i els termes de Google.",
  mi_sync:"Sincronitza posicions", mi_syncing:"Sincronitzant…", mi_disconnect:"Treu",
  mi_preview:"{n} posicions trobades. Tria a quina de les teves posicions va cada una:",
  mi_apply:"Aplica a {n} posicions", mi_done:"✓ {n} posicions actualitzades des de MyInvestor",
  mi_err:"No s'ha pogut connectar amb MyInvestor. Revisa usuari/contrasenya o el codi, i torna-ho a provar.",
  tr_done:"✓ {n} posicions actualitzades des de Trade Republic",
  tr_err:"No s'ha pogut connectar amb Trade Republic. Revisa telèfon/PIN o el codi, i torna-ho a provar.",
  tr_expired_re:"La teva sessió de Trade Republic ha caducat. Torna a connectar: el telèfon ja està posat, només falta el PIN.",
  tr_err_update:"Trade Republic ha canviat el seu inici de sessió. Actualitza l'app per tornar a connectar.",
  tr_va:"T'arribarà un avís de Trade Republic: obre'l i aprova.", tr_bk_va:"T'arribarà un avís de Trade Republic: aprova'l i torna al navegador.",
  tr_notif_va:"Quan ho aprovis a Trade Republic, toca per tornar a Fuvy.",
  tr_push_intro:"Obre l'app de Trade Republic i aprova l'inici de sessió.",
  tr_push_waiting:"Esperant l'aprovació…", tr_push_retry:"Ja l'he aprovat",
  tr_push_pending:"Encara no arriba l'aprovació. Aprova-ho a l'app de Trade Republic i prem el botó.",
  tr_open_app:"Obre Trade Republic", tr_notif_ok:"Trade Republic connectat. Toca per tornar a Fuvy.",
  tr_push_expired:"L'aprovació ha caducat. Torna a connectar.",
  tr_auth_intro:"Posa el codi de la teva app autenticadora.",
});
// meses traducidos (largos y cortos)
/* Gastos v5 (20/10/2026, docs/design/gastos-v5/SPEC.md): la cifra viva y su línea, las filas
   grises y el periodo en Filtros. En minúscula a propósito: la línea de estado sigue a la cifra
   como una frase («gastado en octubre · 139 € por encima»). */
Object.assign(LANG.es,{gv5_spent_in:"gastado en {mes}", gv5_net_in:"balance de {mes}",
  gv5_hasta_dia:"hasta el {d}", gv5_hasta:"hasta el {d}",
  gv5_closed:"{mes} · cerrado", gv5_over:"{x} por encima", gv5_under:"{x} por debajo",
  gv5_more:"{x} más que en {mes}", gv5_less:"{x} menos que en {mes}", gv5_same:"igual que en {mes}",
  gv5_more_sd:"{x} más que en {mes} a estas alturas", gv5_less_sd:"{x} menos que en {mes} a estas alturas", gv5_same_sd:"igual que en {mes} a estas alturas",
  gv5_cycle:"en tu ciclo", gv5_all:"todo el histórico",
  gv5_no_cuentan:"{x} · no cuentan", gv5_no_cuenta:"{x} · no cuenta", gv5_traspasos:"Traspasos", gv5_plan_open:"Abrir en Plan · {x}", gv5_end:"Hasta aquí: {d}",
  gv5_net_sub:"entran {i} − salen {g}", gv5_net_sub_ciclo:"entran otros {i} − salen {g}", gv5_han_entrado:"Han entrado {x}", gv5_favor:"a tu favor", gv5_meses:"Meses", gv5_periodo:"Periodo", gv5_p_months:"Meses", gv5_p_range:"Rango"});
Object.assign(LANG.en,{gv5_spent_in:"spent in {mes}", gv5_net_in:"balance for {mes}",
  gv5_hasta_dia:"through day {d}", gv5_hasta:"through {d}",
  gv5_closed:"{mes} · closed", gv5_over:"{x} over", gv5_under:"{x} under",
  gv5_more:"{x} more than in {mes}", gv5_less:"{x} less than in {mes}", gv5_same:"same as in {mes}",
  gv5_more_sd:"{x} more than {mes} at this point", gv5_less_sd:"{x} less than {mes} at this point", gv5_same_sd:"same as {mes} at this point",
  gv5_cycle:"in your cycle", gv5_all:"all history",
  gv5_no_cuentan:"{x} · don't count", gv5_no_cuenta:"{x} · doesn't count", gv5_traspasos:"Transfers", gv5_plan_open:"Open in Plan · {x}", gv5_end:"That's everything: {d}",
  gv5_net_sub:"in {i} − out {g}", gv5_net_sub_ciclo:"other income {i} − out {g}", gv5_han_entrado:"{x} came in", gv5_favor:"in your favour", gv5_meses:"Months", gv5_periodo:"Period", gv5_p_months:"Months", gv5_p_range:"Range"});
Object.assign(LANG.ca,{gv5_spent_in:"gastat al {mes}", gv5_net_in:"balanç al {mes}",
  gv5_hasta_dia:"fins al dia {d}", gv5_hasta:"fins al {d}",
  gv5_closed:"{mes} · tancat", gv5_over:"{x} per sobre", gv5_under:"{x} per sota",
  gv5_more:"{x} més que al {mes}", gv5_less:"{x} menys que al {mes}", gv5_same:"igual que al {mes}",
  gv5_more_sd:"{x} més que al {mes} a aquestes alçades", gv5_less_sd:"{x} menys que al {mes} a aquestes alçades", gv5_same_sd:"igual que al {mes} a aquestes alçades",
  gv5_cycle:"al teu cicle", gv5_all:"tot l'historial",
  gv5_no_cuentan:"{x} · no compten", gv5_no_cuenta:"{x} · no compta", gv5_traspasos:"Traspassos", gv5_plan_open:"Obre al Pla · {x}", gv5_end:"Fins aquí: {d}",
  gv5_net_sub:"entren {i} − surten {g}", gv5_net_sub_ciclo:"entren altres {i} − surten {g}", gv5_han_entrado:"Han entrat {x}", gv5_favor:"a favor teu", gv5_meses:"Mesos", gv5_periodo:"Període", gv5_p_months:"Mesos", gv5_p_range:"Rang"});
// «Es aportación a la meta X» en la ficha de un gasto y su fila gris de Metas (24/10/2026).
Object.assign(LANG.es,{f_meta_row:"Es aportación a una meta", f_meta_hint:"Elige la meta: no contará como gasto y sumará a lo ahorrado.",
  f_meta_quitar:"No es una aportación", f_meta_otra:"Ya cuenta como cuota o recibo: no puede ir también a una meta.",
  f_meta_ninguna:"No tienes metas abiertas. Crea una en Plan → Metas.",
  f_meta_confirm_t:"¿Es aportación a «{name}»?", f_meta_confirm_sub:"{x} dejan de contar en el gasto del mes y la meta pasa de {a} a {b}.",
  f_meta_confirm_doble:"Si ya lo sumaste a la meta, no lo marques: contaría dos veces.", f_meta_confirm_ok:"Sí, es para la meta",
  f_meta_ok:"Aportación a «{name}»: ya no cuenta como gasto", f_meta_off:"Vuelve a contar como gasto",
  g_meta_de:"Meta: {name}", g_meta_borrada:"Meta borrada", gl_from_gastos:"{x} en gastos marcados",
  gl_delete_linked:"Tiene gastos marcados. Quítales antes la marca en su ficha.",
  gl_vuelve:"«{name}» sigue en tus metas: se ha usado desde otro móvil.",
  gl_choque:"Cambiaste metas o reservas en dos móviles a la vez. Se queda lo del otro: revísalas.",
  gl_entraron:"Pusiste {x} y entraron {y} de reservas: hay {z}", gl_entraron_mas:"Entraron {y} más de reservas: hay {z}", gl_hay:"Han cambiado las reservas de «{name}»: hay {z}",
  gl_junta:"«{name}» se cambió en dos móviles a la vez y se juntaron los dos cambios. Ahora hay {z}: revísala.",
  gl_otro_total:"El total se cambió después en otro móvil: revísalo.",
  gl_copia_aporte:"Aportaste {x} y no se sumaron: otro móvil la cambió a la vez.", gl_copia_sumar:"Sumar {x}", gl_copia_no:"No sumar",
  gl_copia_duda:"Aportaste {x} y otro móvil la cambió después: mira si están contados.",
  gl_copia_total:"Habías puesto {x} y otro móvil lo cambió.", gl_copia_dos:"Se queda en {y}. Si faltan las reservas, serían {x}.", gl_copia_ok:"Entendido"});
Object.assign(LANG.en,{f_meta_row:"It's a goal contribution", f_meta_hint:"Choose the goal: it won't count as spending and adds to your savings.",
  f_meta_quitar:"Not a contribution", f_meta_otra:"It already counts as an instalment or bill, so it can't go to a goal.",
  f_meta_ninguna:"You have no open goals. Create one in Plan → Goals.",
  f_meta_confirm_t:"Is it a contribution to “{name}”?", f_meta_confirm_sub:"{x} stop counting towards this month's spending and the goal goes from {a} to {b}.",
  f_meta_confirm_doble:"If you already added it to the goal, don't mark it: it would count twice.", f_meta_confirm_ok:"Yes, it's for the goal",
  f_meta_ok:"Contribution to “{name}”: no longer counts as spending", f_meta_off:"Counts as spending again",
  g_meta_de:"Goal: {name}", g_meta_borrada:"Deleted goal", gl_from_gastos:"{x} in marked expenses",
  gl_delete_linked:"It has marked expenses. Unmark them first in their details.",
  gl_vuelve:"“{name}” is still in your goals: it was used from another phone.",
  gl_choque:"You changed goals or set-asides on two phones at once. The other phone's version stays: check them.",
  gl_entraron:"You set {x} and {y} came in from set-asides: there's {z}", gl_entraron_mas:"{y} more came in from set-asides: there's {z}", gl_hay:"The set-asides for “{name}” have changed: there's {z}",
  gl_junta:"“{name}” was changed on two phones at once and both changes were combined. There's now {z}: check it.",
  gl_otro_total:"The total was changed later on another phone: check it.",
  gl_copia_aporte:"You added {x} but it wasn't counted: another phone changed it at the same time.", gl_copia_sumar:"Add {x}", gl_copia_no:"Don't add",
  gl_copia_duda:"You added {x} and another phone changed it later: check whether it's counted.",
  gl_copia_total:"You had set {x} and another phone changed it.", gl_copia_dos:"It stays at {y}. If the set-asides are missing, it would be {x}.", gl_copia_ok:"Got it"});
Object.assign(LANG.ca,{f_meta_row:"És una aportació a una meta", f_meta_hint:"Tria la meta: no comptarà com a despesa i sumarà a l'estalviat.",
  f_meta_quitar:"No és una aportació", f_meta_otra:"Ja compta com a quota o rebut: no pot anar també a una meta.",
  f_meta_ninguna:"No tens metes obertes. Crea'n una a Pla → Metes.",
  f_meta_confirm_t:"És una aportació a «{name}»?", f_meta_confirm_sub:"{x} deixen de comptar a la despesa del mes i la meta passa de {a} a {b}.",
  f_meta_confirm_doble:"Si ja el vas sumar a la meta, no el marquis: comptaria dues vegades.", f_meta_confirm_ok:"Sí, és per a la meta",
  f_meta_ok:"Aportació a «{name}»: ja no compta com a despesa", f_meta_off:"Torna a comptar com a despesa",
  g_meta_de:"Meta: {name}", g_meta_borrada:"Meta esborrada", gl_from_gastos:"{x} en despeses marcades",
  gl_delete_linked:"Té despeses marcades. Treu-los abans la marca a la seva fitxa.",
  gl_vuelve:"«{name}» continua a les teves metes: s'ha fet servir des d'un altre mòbil.",
  gl_choque:"Has canviat metes o reserves en dos mòbils alhora. Es queda el de l'altre: revisa-les.",
  gl_entraron:"Has posat {x} i han entrat {y} de reserves: hi ha {z}", gl_entraron_mas:"Han entrat {y} més de reserves: hi ha {z}", gl_hay:"Han canviat les reserves de «{name}»: hi ha {z}",
  gl_junta:"«{name}» s'ha canviat en dos mòbils alhora i s'han ajuntat els dos canvis. Ara hi ha {z}: revisa-la.",
  gl_otro_total:"El total s'ha canviat després en un altre mòbil: revisa'l.",
  gl_copia_aporte:"Has aportat {x} i no s'han sumat: un altre mòbil la va canviar alhora.", gl_copia_sumar:"Suma {x}", gl_copia_no:"No sumar",
  gl_copia_duda:"Has aportat {x} i un altre mòbil la va canviar després: mira si hi són comptats.",
  gl_copia_total:"Havies posat {x} i un altre mòbil ho va canviar.", gl_copia_dos:"Es queda en {y}. Si hi falten les reserves, serien {x}.", gl_copia_ok:"Entesos"});
// Fila gris de Inversiones en Gastos v5 (25/10/2026): aportaciones y compras a brókers, que ya no
// cuentan en el gasto. El enlace lleva a Cartera hasta que exista la pestaña de inversiones.
Object.assign(LANG.es,{gv5_cartera_open:"Abrir en Cartera", g_inv_dest:"Inversión: {name}"});
Object.assign(LANG.en,{gv5_cartera_open:"Open in Portfolio", g_inv_dest:"Investment: {name}"});
Object.assign(LANG.ca,{gv5_cartera_open:"Obre a Cartera", g_inv_dest:"Inversió: {name}"});
// Round up / Saveback de TR (16/11/2026): la pista cuando aún no tienen posición, y la fila del ajuste.
Object.assign(LANG.es,{rw_pick:"Elige su posición en Cartera", rw_ru:"Round up", rw_sb:"Saveback"});
Object.assign(LANG.en,{rw_pick:"Pick its position in Portfolio", rw_ru:"Round up", rw_sb:"Saveback"});
Object.assign(LANG.ca,{rw_pick:"Tria'n la posició a Cartera", rw_ru:"Round up", rw_sb:"Saveback"});
// Gastos v5, tanda 2: secciones (Movimientos / Categorías / Suscripciones) y sus cabeceras.
Object.assign(LANG.es,{gv5_secciones:"Secciones de Gastos", gv5_sec_movs:"Movimientos", gv5_sec_cats:"Categorías", gv5_sec_subs:"Suscripciones",
  gv5_subs_globo:"{n} por revisar", gv5_cats_pre:"{period} por categoría",
  gv5_cats_vacio:"Aún no hay gastos que cuenten en este periodo."});
Object.assign(LANG.en,{gv5_secciones:"Spending sections", gv5_sec_movs:"Transactions", gv5_sec_cats:"Categories", gv5_sec_subs:"Subscriptions",
  gv5_subs_globo:"{n} to review", gv5_cats_pre:"{period} by category",
  gv5_cats_vacio:"No spending that counts in this period yet."});
Object.assign(LANG.ca,{gv5_secciones:"Seccions de Despeses", gv5_sec_movs:"Moviments", gv5_sec_cats:"Categories", gv5_sec_subs:"Subscripcions",
  gv5_subs_globo:"{n} per revisar", gv5_cats_pre:"{period} per categoria",
  gv5_cats_vacio:"Encara no hi ha despeses que comptin en aquest període."});
// Gastos v5, tanda 3: tocar una categoría filtra (píldora) y el límite va por pulsación larga o el chip.
Object.assign(LANG.es,{gv5_fil_n:"{n} movimientos", gv5_fil_n1:"1 movimiento", gv5_fil_quitar:"Quitar el filtro de {x}",
  gv5_fil_lim_poner:"Poner límite", gv5_fil_lim:"Límite {x}", gv5_fil_quedan:"quedan {x}", gv5_fil_pasado:"{x} de más"});
// Gastos v5, tanda 4: Suscripciones como bandeja con su ficha (SPEC §6.1, §6.3 y §6.4).
Object.assign(LANG.es,{cs_titulo:"Suscripciones", cs_aria:"Calendario de suscripciones", cs_mes_ant:"Mes anterior", cs_mes_sig:"Mes siguiente", cs_porpagar:"por pagar en {m}", cs_pagado:"pagado en {m}",
  cs_proximas:"Próximas", cs_pagadas:"Pagadas", cs_pagada:"pagada", cs_aparte:"cargo aparte", cs_revisar:"Por revisar", cs_vacon:"va con {x}", cs_yava:"Ya va con {x}", cs_dos:"La pagas dos veces", cs_sinrecibo:"¿En qué recibo viene?",
  cs_vacia:"Sin suscripciones", cs_anade:"Añadir una incluida en otra", cs_cual:"¿Cuáles tienes incluidas?", cs_dentro:"Va dentro de…", cs_elige:"Elegir dónde va incluida", cs_dia:"día {d}",
  cs_inc_q:"¿{x} te incluye alguna?", cs_mas:"Más", cs_ninguna:"No, ninguna", cs_llama:"¿Cómo se llama?", cs_nombre:"Cambiar el nombre", cs_s_van:"{n} van con {y}", cs_s_ning:"{x} no incluye ninguna", cs_s_nom:"Ahora es {x}",
  cs_que:"¿Qué es?", cs_q_sub:"Suscripción", cs_q_sub_d:"opcional", cs_q_rec:"Recibo", cs_q_rec_d:"obligatorio", cs_q_no:"Gasto suelto", cs_q_no_d:"no se repite",
  cs_misma:"¿Es la misma que «{x}»?", cs_misma_si:"Sí, la misma", cs_misma_no:"No, son dos", cs_distintas:"Son distintas", cs_esrecibo:"Es un recibo",
  cs_baja_plan:"También se borra de tus recibos y cambia lo que cuenta el Plan. Los meses cerrados no cambian.",
  cs_s_va:"{x} va con {y}", cs_s_quitada:"{x}, quitada", cs_s_sinpar:"{x} ya no va en un recibo", cs_s_sub:"{x}, en Suscripciones", cs_s_rec:"{x}, en Recibos", cs_s_no:"{x}, gasto suelto", cs_s_baja:"{x}, de baja", cs_s_solo:"{x}, solo con {y}", cs_s_misma:"Es la misma",
  cs_l_hoy:"Hoy", cs_l_pag:"Pagada", cs_l_dentro:"Viene en un recibo", cs_essub:"Es una suscripción"});
Object.assign(LANG.es,{gv5_sub_info:"Suscripciones detectadas",
  gv5_sub_cadasem:"Cada semana",
  gv5_sub_vuelve:"Ha vuelto a cobrar después de darla de baja",
  gv5_sub_baja:"Ya la he dado de baja", gv5_sub_baja_q:"¿Ya has dado de baja «{n}»?",
  gv5_sub_baja_si:"Sí, ya la he dado de baja"});
Object.assign(LANG.en,{gv5_fil_n:"{n} transactions", gv5_fil_n1:"1 transaction", gv5_fil_quitar:"Remove the {x} filter",
  gv5_fil_lim_poner:"Set limit", gv5_fil_lim:"Limit {x}", gv5_fil_quedan:"{x} left", gv5_fil_pasado:"{x} over"});
Object.assign(LANG.en,{cs_titulo:"Subscriptions", cs_aria:"Subscriptions calendar", cs_mes_ant:"Previous month", cs_mes_sig:"Next month", cs_porpagar:"to pay in {m}", cs_pagado:"paid in {m}",
  cs_proximas:"Coming up", cs_pagadas:"Paid", cs_pagada:"paid", cs_aparte:"separate charge", cs_revisar:"To review", cs_vacon:"comes with {x}", cs_yava:"It already comes with {x}", cs_dos:"You're paying for it twice", cs_sinrecibo:"Which bill includes it?",
  cs_vacia:"No subscriptions", cs_anade:"Add one included in another", cs_cual:"Which ones are included?", cs_dentro:"Included in…", cs_elige:"Choose what includes it", cs_dia:"day {d}",
  cs_inc_q:"Does {x} include any?", cs_mas:"More", cs_ninguna:"No, none", cs_llama:"What is it called?", cs_nombre:"Change the name", cs_s_van:"{n} come with {y}", cs_s_ning:"{x} includes none", cs_s_nom:"Now it's {x}",
  cs_que:"What is it?", cs_q_sub:"Subscription", cs_q_sub_d:"optional", cs_q_rec:"Bill", cs_q_rec_d:"a must", cs_q_no:"One-off", cs_q_no_d:"doesn't repeat",
  cs_misma:"Is it the same as “{x}”?", cs_misma_si:"Yes, the same", cs_misma_no:"No, there are two", cs_distintas:"They're different", cs_esrecibo:"It's a bill",
  cs_baja_plan:"It's also deleted from your bills and changes what the Plan counts. Closed months don't change.",
  cs_s_va:"{x} comes with {y}", cs_s_quitada:"{x}, removed", cs_s_sinpar:"{x} no longer comes with a bill", cs_s_sub:"{x}, in Subscriptions", cs_s_rec:"{x}, in Bills", cs_s_no:"{x}, one-off", cs_s_baja:"{x}, cancelled", cs_s_solo:"{x}, only with {y}", cs_s_misma:"It's the same one",
  cs_l_hoy:"Today", cs_l_pag:"Paid", cs_l_dentro:"Comes with a bill", cs_essub:"It's a subscription"});
Object.assign(LANG.en,{gv5_sub_info:"Detected subscriptions",
  gv5_sub_cadasem:"Every week",
  gv5_sub_vuelve:"It charged again after you cancelled it",
  gv5_sub_baja:"I've cancelled it", gv5_sub_baja_q:"Have you cancelled “{n}”?",
  gv5_sub_baja_si:"Yes, I've cancelled it"});
Object.assign(LANG.ca,{gv5_fil_n:"{n} moviments", gv5_fil_n1:"1 moviment", gv5_fil_quitar:"Treu el filtre de {x}",
  gv5_fil_lim_poner:"Posa un límit", gv5_fil_lim:"Límit {x}", gv5_fil_quedan:"en queden {x}", gv5_fil_pasado:"{x} de més"});
Object.assign(LANG.ca,{cs_titulo:"Subscripcions", cs_aria:"Calendari de subscripcions", cs_mes_ant:"Mes anterior", cs_mes_sig:"Mes següent", cs_porpagar:"per pagar · {m}", cs_pagado:"pagat · {m}",
  cs_proximas:"Properes", cs_pagadas:"Pagades", cs_pagada:"pagada", cs_aparte:"càrrec a part", cs_revisar:"Per revisar", cs_vacon:"va amb {x}", cs_yava:"Ja va amb {x}", cs_dos:"La pagues dues vegades", cs_sinrecibo:"En quin rebut ve?",
  cs_vacia:"Sense subscripcions", cs_anade:"Afegeix inclosa en una altra", cs_cual:"Quines tens incloses?", cs_dentro:"Va dins de…", cs_elige:"Tria on va inclosa", cs_dia:"dia {d}",
  cs_inc_q:"{x} te n'inclou alguna?", cs_mas:"Més", cs_ninguna:"No, cap", cs_llama:"Com es diu?", cs_nombre:"Canvia el nom", cs_s_van:"{n} van amb {y}", cs_s_ning:"{x} no n'inclou cap", cs_s_nom:"Ara és {x}",
  cs_que:"Què és?", cs_q_sub:"Subscripció", cs_q_sub_d:"opcional", cs_q_rec:"Rebut", cs_q_rec_d:"obligatori", cs_q_no:"Despesa solta", cs_q_no_d:"no es repeteix",
  cs_misma:"És la mateixa que «{x}»?", cs_misma_si:"Sí, la mateixa", cs_misma_no:"No, en són dues", cs_distintas:"Són diferents", cs_esrecibo:"És un rebut",
  cs_baja_plan:"També s'esborra dels teus rebuts i canvia el que compta el Pla. Els mesos tancats no canvien.",
  cs_s_va:"{x} va amb {y}", cs_s_quitada:"{x}, treta", cs_s_sinpar:"{x} ja no va en un rebut", cs_s_sub:"{x}, a Subscripcions", cs_s_rec:"{x}, a Rebuts", cs_s_no:"{x}, despesa solta", cs_s_baja:"{x}, de baixa", cs_s_solo:"{x}, només amb {y}", cs_s_misma:"És la mateixa",
  cs_l_hoy:"Avui", cs_l_pag:"Pagada", cs_l_dentro:"Ve en un rebut", cs_essub:"És una subscripció"});
Object.assign(LANG.ca,{gv5_sub_info:"Subscripcions detectades",
  gv5_sub_cadasem:"Cada setmana",
  gv5_sub_vuelve:"Ha tornat a cobrar després de donar-la de baixa",
  gv5_sub_baja:"Ja l'he donada de baixa", gv5_sub_baja_q:"Ja has donat de baixa «{n}»?",
  gv5_sub_baja_si:"Sí, ja l'he donada de baixa"});
// Chat de la ardilla: «Ver cuáles han subido», la baja y el aviso si vuelven a cobrar (src/lazy/chat-bajas*.js).
Object.assign(LANG.es,{cb_ver:"Ver cuáles han subido", cb_ver_s:"Ver suscripciones que han subido", cb_m1:"Sube {n}", cb_m2:"Suben {n}", cb_mn:"Suben {n} suscripciones", cb_vigilo:"Ver lo que vigilo", cb_nums:"dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez", cb_t1:"Esta ha subido", cb_tn:"Estas {n} han subido", cb_sub1:"Es {x} más al mes. Márcala si la quieres quitar.", cb_sub:"Son {x} más al mes. Marca las que quieras quitar.", cb_fila:"de {a} a **{b}**{p}, desde {m}", cb_p_semana:" a la semana", cb_p_anio:" al año", cb_p_cada:" cada {n} meses",cb_p_dos:" cada dos meses", cb_p_vez:" cada vez", cb_p_parte:" (tu parte)", cb_quitar:"Quitar {n} y ahorrar {x} al mes", cb_nada:"Marca las que quieras quitar", cb_nada1:"Márcala si la quieres quitar", cb_calc:"Calculado en tu móvil con tus movimientos", cb_b1:"La baja la das tú", cb_bn:"Las bajas las das tú", cb_bsub:"El banco solo me deja mirar. Te llevo a la página y luego vigilo.", cb_bsub_no:"El banco solo me deja mirar. Dala de baja y luego vigilo.", cb_mes:"{x} al mes", cb_abre:"Abrir su página de baja", cb_web:"La baja se da desde su web, en tu cuenta.", cb_aviso:"Te aviso si veo un cobro parecido", cb_l0:"Listo, sin avisos", cb_l1:"Listo, vigila una", cb_ln:"Listo, vigila {n}", cb_lt:"Listo, vigila las {n}", cb_yo:"Yo vigilo", cb_sin:"Sin avisos", cb_en:"{n} en vigilancia", cb_c1:"{x}. Te aviso si veo un cobro parecido.", cb_cn:"{x}. Te aviso si veo cobros parecidos.", cb_c0:"{x}. No miraré si te vuelven a cobrar.", cb_y:" y ", cb_vt:"Lo que vigilo", cb_vsub:"Quita la marca y dejo de avisarte.", cb_vdesde:"desde el {d}", cb_av_t:"Te han vuelto a cobrar", cb_av_b:"{n} te ha vuelto a cobrar: {x}.", cb_av_t2:"Mira este cobro", cb_av_d:"Hay un cobro de {x} que se parece al de {n}. No sé si es la que diste de baja.", cb_av_h:"{n} cobró {x} el mismo día en que la marcaste. Mira si fue antes de darla de baja.", cb_sinaviso:"El banco no dice qué comercio es, así que no puedo avisarte si vuelve a cobrar.", cb_bsub_sv:"El banco solo me deja mirar. Dala de baja en su web."});
Object.assign(LANG.en,{cb_ver:"See which went up", cb_ver_s:"See subscriptions that went up", cb_m1:"{n} goes up", cb_m2:"{n} go up", cb_mn:"Subscriptions going up: {n}", cb_vigilo:"See what I'm watching", cb_nums:"two|three|four|five|six|seven|eight|nine|ten", cb_t1:"This one went up", cb_tn:"These {n} went up", cb_sub1:"That's {x} more a month. Tick it if you want to drop it.", cb_sub:"That's {x} more a month. Tick the ones you want to drop.", cb_fila:"from {a} to **{b}**{p}, since {m}", cb_p_semana:" a week", cb_p_anio:" a year", cb_p_cada:" every {n} months",cb_p_dos:" every two months", cb_p_vez:" each time", cb_p_parte:" (your share)", cb_quitar:"Drop {n} and save {x} a month", cb_nada:"Tick the ones you want to drop", cb_nada1:"Tick it if you want to drop it", cb_calc:"Worked out on your phone from your transactions", cb_b1:"You cancel it yourself", cb_bn:"You cancel them yourself", cb_bsub:"The bank only lets me look. I'll take you to the page and then keep watch.", cb_bsub_no:"The bank only lets me look. Cancel it and then I'll keep watch.", cb_mes:"{x} a month", cb_abre:"Open its cancellation page", cb_web:"You cancel it on their website, in your account.", cb_aviso:"I'll let you know if I see a similar charge", cb_l0:"Done, no alerts", cb_l1:"Done, watch one", cb_ln:"Done, watch {n}", cb_lt:"Done, watch all {n}", cb_yo:"I'm watching", cb_sin:"No alerts", cb_en:"{n} being watched", cb_c1:"{x}. I'll let you know if I see a similar charge.", cb_cn:"{x}. I'll let you know if I see similar charges.", cb_c0:"{x}. I won't check if they charge you again.", cb_y:" and ", cb_vt:"What I'm watching", cb_vsub:"Untick it and I'll stop alerting you.", cb_vdesde:"since {d}", cb_av_t:"You've been charged again", cb_av_b:"{n} has charged you again: {x}.", cb_av_t2:"Check this charge", cb_av_d:"There's a charge of {x} that looks like {n}. I can't tell if it's the one you cancelled.", cb_av_h:"{n} charged {x} the same day you ticked it. Check whether that was before you cancelled.", cb_sinaviso:"The bank doesn't say which shop this is, so I can't tell you if it charges again.", cb_bsub_sv:"The bank only lets me look. Cancel it on their website."});
Object.assign(LANG.ca,{cb_ver:"Veure quines han pujat", cb_ver_s:"Veure subscripcions que han pujat", cb_m1:"Puja {n}", cb_m2:"Pugen {n}", cb_mn:"Pugen {n} subscripcions", cb_vigilo:"Veure el que vigilo", cb_nums:"dues|tres|quatre|cinc|sis|set|vuit|nou|deu", cb_t1:"Aquesta ha pujat", cb_tn:"Aquestes {n} han pujat", cb_sub1:"És {x} més al mes. Marca-la si la vols treure.", cb_sub:"Són {x} més al mes. Marca les que vulguis treure.", cb_fila:"de {a} a **{b}**{p}, des de {m}", cb_p_semana:" a la setmana", cb_p_anio:" a l'any", cb_p_cada:" cada {n} mesos",cb_p_dos:" cada dos mesos", cb_p_vez:" cada vegada", cb_p_parte:" (la teva part)", cb_quitar:"Treure'n {n} i estalviar {x} al mes", cb_nada:"Marca les que vulguis treure", cb_nada1:"Marca-la si la vols treure", cb_calc:"Calculat al teu mòbil amb els teus moviments", cb_b1:"La baixa la dones tu", cb_bn:"Les baixes les dones tu", cb_bsub:"El banc només em deixa mirar. Et porto a la pàgina i després vigilo.", cb_bsub_no:"El banc només em deixa mirar. Dona-la de baixa i després vigilo.", cb_mes:"{x} al mes", cb_abre:"Obrir la seva pàgina de baixa", cb_web:"La baixa es dona des del seu web, al teu compte.", cb_aviso:"T'aviso si veig un cobrament semblant", cb_l0:"Fet, sense avisos", cb_l1:"Fet, vigila'n una", cb_ln:"Fet, vigila'n {n}", cb_lt:"Fet, vigila totes {n}", cb_yo:"Jo vigilo", cb_sin:"Sense avisos", cb_en:"{n} en vigilància", cb_c1:"{x}. T'aviso si veig un cobrament semblant.", cb_cn:"{x}. T'aviso si veig cobraments semblants.", cb_c0:"{x}. No miraré si et tornen a cobrar.", cb_y:" i ", cb_vt:"El que vigilo", cb_vsub:"Treu la marca i deixo d'avisar-te.", cb_vdesde:"des del {d}", cb_av_t:"T'han tornat a cobrar", cb_av_b:"{n} t'ha tornat a cobrar: {x}.", cb_av_t2:"Mira aquest cobrament", cb_av_d:"Hi ha un cobrament de {x} que s'assembla al de {n}. No sé si és la que vas donar de baixa.", cb_av_h:"{n} va cobrar {x} el mateix dia que la vas marcar. Mira si va ser abans de donar-la de baixa.", cb_sinaviso:"El banc no diu quin comerç és, així que no puc avisar-te si torna a cobrar.", cb_bsub_sv:"El banc només em deixa mirar. Dona-la de baixa al seu web."});
// Chat de la ardilla: qué hacer con lo que se ahorra (src/lazy/chat-mover.js).
Object.assign(LANG.es,{cm_meta:"A una meta", cm_desp:"A la despensa", cm_vivir:"Nada, para vivir", cm_que:"Son **{x}** al mes. ¿Qué hacemos con ellos?", cm_tu:"Tú eliges cuánto tiempo", cm_idea:"Buena idea. Mueve el dedo y mira cuánto juntas.", cm_nueva:"Meta nueva", cm_en:"En {n} meses, {x}", cm_en1:"En 1 mes, {x}", cm_nota:"Es un plan: el dinero lo apartas tú, yo no lo muevo.", cm_crear:"Crear la meta", cm_hecho:"Hecho", cm_creada:"Meta creada", cm_vig1:"Y vigilo una suscripción por ti.", cm_vign:"Y vigilo {n} suscripciones por ti.", cm_inicio:"Volver a Inicio", cm_globo:"Meta nueva: {x} al mes", cm_fuera:"Deshecho", cm_fuera_m:"Deshecho: la meta ya no está.", cm_cambio:"Esa meta ha cambiado desde que la creaste y no la he tocado. Si no la quieres, bórrala en Plan.", cm_cuenta:"Esto era de otra cartera. No he cambiado nada.", cm_menos:"Hecho. Gastarás {x} menos al mes.", cm_queda:"Se quedan en tu cuenta mientras no los gastes. Tu límite no cambia.", cm_vida:"Hecho. Son **{x}** más al mes para lo que quieras."});
Object.assign(LANG.en,{cm_meta:"Towards a goal", cm_desp:"To the stash", cm_vivir:"Nothing, just living", cm_que:"That's **{x}** a month. What shall we do with it?", cm_tu:"You choose how long", cm_idea:"Good idea. Move your finger and see how much you gather.", cm_nueva:"New goal", cm_en:"In {n} months, {x}", cm_en1:"In 1 month, {x}", cm_nota:"It's a plan: you set the money aside, I don't move it.", cm_crear:"Create the goal", cm_hecho:"Done", cm_creada:"Goal created", cm_vig1:"And I'm watching one subscription for you.", cm_vign:"And I'm watching {n} subscriptions for you.", cm_inicio:"Back to Home", cm_globo:"New goal: {x} a month", cm_fuera:"Undone", cm_fuera_m:"Undone: the goal is gone.", cm_cambio:"That goal has changed since you created it, so I left it alone. If you don't want it, delete it in Plan.", cm_cuenta:"This was for another portfolio. I haven't changed anything.", cm_menos:"Done. You'll spend {x} less a month.", cm_queda:"It stays in your account as long as you don't spend it. Your limit doesn't change.", cm_vida:"Done. That's **{x}** more a month for whatever you like."});
Object.assign(LANG.ca,{cm_meta:"A una meta", cm_desp:"Al rebost", cm_vivir:"Res, per viure", cm_que:"Són **{x}** al mes. Què en fem?", cm_tu:"Tu tries quant de temps", cm_idea:"Bona idea. Mou el dit i mira quant ajuntes.", cm_nueva:"Meta nova", cm_en:"En {n} mesos, {x}", cm_en1:"En 1 mes, {x}", cm_nota:"És un pla: els diners els apartes tu, jo no els moc.", cm_crear:"Crear la meta", cm_hecho:"Fet", cm_creada:"Meta creada", cm_vig1:"I vigilo una subscripció per tu.", cm_vign:"I vigilo {n} subscripcions per tu.", cm_inicio:"Tornar a Inici", cm_globo:"Meta nova: {x} al mes", cm_fuera:"Desfet", cm_fuera_m:"Desfet: la meta ja no hi és.", cm_cambio:"Aquesta meta ha canviat des que la vas crear i no l'he tocada. Si no la vols, esborra-la a Pla.", cm_cuenta:"Això era d'una altra cartera. No he canviat res.", cm_menos:"Fet. Gastaràs {x} menys al mes.", cm_queda:"Es queden al teu compte mentre no els gastis. El teu límit no canvia.", cm_vida:"Fet. Són **{x}** més al mes per al que vulguis."});
// Gastos v5, tanda 5: hoja de Filtros definitiva (SPEC §7) y adiós a «Actualizar gastos».
Object.assign(LANG.es,{gv5_fil_reset:"Restablecer", gv5_fil_todas:"Las {n}", gv5_fil_ver:"Ver {x}",
  gv5_fil_nube:"Los gastos nuevos llegan solos al abrir la app o volver a ella. No consulta tus bancos.",
  gv5_fil_local:"Ves los gastos de este móvil. No consulta tus bancos."});
Object.assign(LANG.en,{gv5_fil_reset:"Reset", gv5_fil_todas:"All {n}", gv5_fil_ver:"See {x}",
  gv5_fil_nube:"New expenses arrive when you open or return to the app. Your banks aren't contacted.",
  gv5_fil_local:"You see the expenses on this phone. Your banks aren't contacted."});
Object.assign(LANG.ca,{gv5_fil_reset:"Restableix", gv5_fil_todas:"Les {n}", gv5_fil_ver:"Mostra {x}",
  gv5_fil_nube:"Les despeses noves arriben soles en obrir l'app o tornar-hi. No consulta els teus bancs.",
  gv5_fil_local:"Veus les despeses d'aquest mòbil. No consulta els teus bancs."});
// Gastos v5, tanda 6: fila de ciclos en Mi ciclo.
Object.assign(LANG.es,{gv5_ciclos:"Ciclos", gv5_ciclo_rango:"{d1} – {d2}"});
Object.assign(LANG.en,{gv5_ciclos:"Cycles", gv5_ciclo_rango:"{d1} – {d2}"});
Object.assign(LANG.ca,{gv5_ciclos:"Cicles", gv5_ciclo_rango:"{d1} – {d2}"});
const MON_I18N = {
  es:{ long:["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"], short:["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"] },
  en:{ long:["January","February","March","April","May","June","July","August","September","October","November","December"], short:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"] },
  ca:{ long:["gener","febrer","març","abril","maig","juny","juliol","agost","setembre","octubre","novembre","desembre"], short:["Gen","Feb","Mar","Abr","Mai","Jun","Jul","Ago","Set","Oct","Nov","Des"] },
};
const monthLong  = (i)=> ((MON_I18N[CURLANG]||MON_I18N.es).long[i])||"";
const monthShort = (i)=> ((MON_I18N[CURLANG]||MON_I18N.es).short[i])||"";
const LOCALE = { es:"es-ES", en:"en-GB", ca:"ca-ES" };
const loc = ()=> LOCALE[CURLANG] || "es-ES";

/* --- Diccionario: pestaña RESUMEN (Dashboard) --- */
Object.assign(LANG.es,{
  d_networth:"Patrimonio neto", d_assets:"Activos", 
  d_liquid:"Liquidez", d_invest:"Inversiones", d_goods:"Bienes",
  d_saving:"Ahorro", 
  done:"Listo ✓", drag_hint:"mantén pulsada una tarjeta para moverla",
  // Gastos
  g_cycle:"Mi ciclo", g_all:"Todo", g_custom:"Rango…", g_allcats:"Todas",
  // Por qué un movimiento no se come el presupuesto (2026-08-17). Van en la línea pequeña de la
  // fila, así que cortos; el filtro usa los mismos cajones con nombre largo (g_bk_*).
  g_dividendo:"Dividendo reinvertido", g_skip_neutra:"no es un gasto", g_skip_otrobanco:"no es del día a día",
  g_skip_posible:"tócalo: ¿mismo o distinto?", g_skip_deuda:"ya cuenta en el Plan", g_skip_tarjeta:"Pago de tarjeta", g_tarjeta_quiza:"¿Pago de tarjeta?", g_recibo_de:"Recibo: {name}", g_recibo_quiza:"¿Recibo: {name}?", g_filters_debts:"Cuotas",
  g_dup_title:"¿Es el mismo movimiento?",
  g_dup_sub:"El banco lo mandó otra vez sin nombre. Si es el mismo, se borra el que no tiene nombre; si no, cuentan los dos.",
  g_dup_same:"Es el mismo",
  g_dup_diff:"Son distintos",
  g_bk_cuenta:"Día a día", g_bk_ingreso:"Ingresos",
  g_bk_neutra:"Inversión y traspasos", g_bk_otrobanco:"De otros bancos",
  g_bk_title:"Qué contar",
  g_allbanks:"Todos los bancos", g_bank_manual:"A mano",
  g_filters:"Filtros",
  g_filters_search:"Buscar categoría…", g_filters_cats:"Categorías", g_filters_banks:"bancos",
  g_filters_clear:"Limpiar",
  g_cycle_from:"Del {d} (cobro de {x}) a hoy",
  g_cycle_budget_hint:"Empieza con tu nómina. Lo que entre después sube lo que puedes gastar; los traspasos, no.",
  g_cycle_filter_hint:"Va de tu última nómina a hoy. No cambia el presupuesto.",
  g_cycle_help_show:"Ayuda", g_cycle_help_hide:"Ocultar",
  g_cycle_none_t:"No encuentro tu nómina",
  g_cycle_fallback:"El presupuesto va del día 1 a fin de mes.",
  g_cycle_none:"Apunta tu nómina como 💰 ingreso y escribe «Nómina» en el concepto.",
  g_search:"Buscar comercio o categoría…",
  st_gview:"Total de Gastos", st_gview_split:"Gastos e ingresos", st_gview_split_d:"Gastos en grande; ingresos y balance debajo.", st_gview_net:"Balance", st_gview_net_d:"El balance en grande; gastos e ingresos debajo. Verde si te sobra, rojo si no.", st_budget_cycle:"Ciclo de cobro",
  sv_title:"Aportación mensual", sv_note:"Solo es un plan: no mueve dinero.", sv_saved:"Aportación guardada", sv_name_aria:"Concepto de la aportación", sv_amount_aria:"Importe al mes", sv_bank_aria:"Banco o bróker", sv_del_aria:"Quitar esta aportación", sv_add:"Añadir aportación", sv_name_ph:"Concepto (ej. MSCI World)", sv_add_short:"Añadir",
  g_syncing:"Sincronizando…",
  g_lastsync:"Última actualización: {d}", g_nosync:"Sin actualizar todavía",
  ap_pay_card:"Tarjeta", ap_pay_cash:"Efectivo", ap_pay_transfer:"Bizum/transf.", ap_pay_aria:"Forma de pago",
  g_empty_t:"No hay gastos aquí", g_empty_d:"Cambia el filtro o apunta uno.", g_empty_new_d:"Aquí saldrán tus gastos.", g_empty_add:"Apuntar un gasto", g_loadmore:"Cargando más…",
  g_empty_period_t:"Aún no hay gastos en este periodo", g_empty_period_d:"Saldrán cuando apuntes alguno.",
  g_today:"Hoy", g_yesterday:"Ayer", g_invalid:"Pon un importe válido",
  sub_none:"Sin concretar", sub_t:"Subcategoría", sub_ver_todo:"Ver todos", sub_cafe:"Cafeterías", sub_restaurante:"Restaurantes", sub_delivery:"Comida a domicilio", sub_farmacia:"Farmacia y medicinas", cat_sinonimos:"@bares:bar comer cenar comida cena almuerzo merienda tapa tapas cana canas cerveza cervezas vermut aperitivo refresco pincho pintxos tasca;@super:supermercado compra alimentacion comida mercado fruteria carniceria;@salud:sanidad seguro medico podologo podologa podologia pies plantillas callos parafarmacia cremas vitaminas tiritas;@gasolina:gasoil diesel combustible repostar;@transporte:metro bus tren abono;@parking:aparcar garaje;@ropa:vestir;@pelu:pelo corte;@regalos:cumpleanos reyes navidad;@hijos:ninos nino colegio;@mascotas:perro gato;@viajes:vacaciones;@tabaco:cigarrillos;@vivienda:casa piso;@telefonia:movil wifi;@otros:varios;@ingreso:cobro sueldo;cafe:cafe cafes desayuno desayunos merienda cortado bolleria;restaurante:comer cenar cena menu almuerzo;delivery:glovo pedido;comida_rapida:hamburguesa kebab pizza;copas:discoteca cubata fiesta;farmacia:medicina medicinas medicamento medicamentos pastillas receta jarabe;dentista:dientes muelas ortodoncia empaste;optica:gafas lentillas;medico:doctor doctora consulta hospital clinica especialista;fisio:fisioterapeuta masaje espalda;psicologo:psicologo psicologa terapia;analisis:sangre analitica radiografia;taller:mecanico reparacion averia;itv:inspeccion;ruedas:neumaticos;electrodomesticos:nevera lavadora;jardin:plantas;envios:correos paquete;electronica:movil ordenador;gimnasio:gym;veterinario:perro gato vacuna;pienso:comida perro gato;alojamiento:hotel apartamento;vuelos:avion billete;alquiler_vivienda:casa piso;comunidad:vecinos;movil:telefono;fibra:internet wifi;streaming_video:netflix series peliculas;musica:spotify;juguetes:juguete;bebe:panales;guarderia:escuela infantil;publico:metro bus autobus tren;calzado:zapatos zapatillas;nomina:sueldo salario;flores:ramo", sub_dentista:"Dentista", sub_optica:"Óptica", sub_medico:"Médico", sub_taller:"Taller", sub_itv:"ITV", sub_lavado:"Lavado", sub_ruedas:"Ruedas", sub_muebles:"Muebles", sub_reformas:"Reformas", sub_limpieza:"Limpieza", sub_conciertos:"Conciertos", sub_museos:"Museos", sub_parques:"Parques y atracciones", sub_feria:"Feria", sub_electronica:"Electrónica", sub_libros:"Libros", sub_online:"Compras online", sub_veterinario:"Veterinario", sub_pienso:"Comida y arena", sub_alojamiento:"Alojamiento", sub_vuelos:"Vuelos", sub_actividades:"Actividades", sub_gimnasio:"Gimnasio", sub_equipamiento:"Equipamiento", sub_seg_coche:"Coche", sub_seg_hogar:"Hogar", sub_seg_salud:"Salud", sub_seg_vida:"Vida", sub_cursos:"Cursos", sub_material:"Material", sub_comida_rapida:"Comida rápida", sub_copas:"Copas y noche", sub_fisio:"Fisioterapia", sub_psicologo:"Psicología", sub_analisis:"Análisis y pruebas", sub_podologia:"Podología", sub_parafarmacia:"Parafarmacia", sub_bares_tapas:"Bares y tapas", sub_recambios:"Recambios", sub_renting:"Renting", sub_bricolaje:"Bricolaje", sub_jardin:"Jardín y plantas", sub_electrodomesticos:"Electrodomésticos", sub_mudanza:"Mudanza", sub_tintoreria:"Tintorería", sub_envios:"Envíos", sub_teatro:"Teatro y espectáculos", sub_hobbies:"Hobbies y juegos", sub_cosmetica:"Perfumería y cosmética", sub_segunda_mano:"Segunda mano", sub_grandes_almacenes:"Grandes almacenes y bazares", sub_peluqueria_canina:"Peluquería canina", sub_guarderia_canina:"Guardería y adiestramiento", sub_tren_larga:"Tren de larga distancia", sub_ferry_crucero:"Ferry y crucero", sub_alquiler_coche:"Alquiler de coche", sub_clases:"Clases", sub_inscripciones:"Carreras e inscripciones", sub_esqui:"Esquí y nieve", sub_seg_decesos:"Decesos", sub_seg_mascota:"Mascota", sub_colegio:"Colegio", sub_universidad:"Universidad y máster", sub_idiomas:"Idiomas", sub_autoescuela:"Autoescuela", sub_alquiler_vivienda:"Alquiler", sub_hipoteca:"Hipoteca", sub_comunidad:"Comunidad de vecinos", sub_trastero:"Trastero", sub_movil:"Móvil", sub_fibra:"Fibra e internet", sub_fijo:"Teléfono fijo", sub_streaming_video:"Series y películas", sub_musica:"Música y audiolibros", sub_nube:"Nube", sub_software:"Software y apps", sub_prensa:"Prensa y revistas", sub_deporte_tv:"Deporte en TV", sub_loterias:"Loterías", sub_once:"ONCE", sub_apuestas:"Apuestas deportivas", sub_casino:"Casino, bingo y póker", sub_estanco:"Estanco", sub_vapeo:"Vapeo", sub_guarderia:"Guardería", sub_comedor:"Comedor y cuota escolar", sub_extraescolares:"Extraescolares y campamentos", sub_juguetes:"Juguetes", sub_bebe:"Bebé", sub_canguro:"Canguro", sub_ong:"ONG", sub_iglesia:"Iglesia", sub_micromecenazgo:"Micromecenazgo", sub_cuota_reta:"Cuota de autónomos", sub_gestoria:"Gestoría", sub_coworking:"Coworking", sub_material_trabajo:"Material de trabajo", sub_col_prof:"Colegio profesional", sub_cuota_prestamo:"Cuota de préstamo", sub_financiacion:"Pago aplazado", sub_tarjeta_credito:"Tarjeta revolving", sub_intereses_deuda:"Intereses y demoras", sub_publico:"Transporte público", sub_sharing:"Bici y patinete compartidos", sub_carga_ev:"Carga eléctrica", sub_carsharing:"Coche compartido", sub_ropa_adulto:"Ropa", sub_calzado:"Calzado", sub_ropa_deporte:"Ropa deportiva", sub_complementos:"Bolsos y complementos", sub_alarma:"Alarma", sub_irpf:"IRPF y Hacienda", sub_ibi:"IBI y tributos locales", sub_notaria:"Notaría y registros", sub_barberia:"Barbería", sub_estetica:"Estética y uñas", sub_depilacion:"Depilación", sub_mantenimiento:"Mantenimiento de cuenta", sub_tarjeta:"Cuota de tarjeta", sub_descubierto:"Descubierto y devoluciones", sub_cajero:"Cajero ajeno", sub_broker:"Bróker", sub_cripto_fee:"Cripto", sub_divisa:"Cambio de divisa", sub_flores:"Flores", sub_celebraciones:"Celebraciones y bodas", sub_nomina:"Nómina", sub_pension:"Pensión", sub_paro:"Paro y prestaciones", sub_ayudas:"Ayudas y becas", sub_alquiler_cobrado:"Alquiler cobrado", sub_devolucion_hacienda:"Devolución de Hacienda", sub_venta_2mano:"Venta de segunda mano", sub_bizum_recibido:"Bizum recibido", sub_reembolso:"Devolución de una compra", sub_intereses_cobrados:"Intereses cobrados", sub_dividendos:"Dividendos", sub_facturas:"Facturas cobradas", sub_premios:"Premios", sub_regalo_recibido:"Regalos recibidos", sub_gastos_empresa:"Dietas y gastos de empresa",
  cat_super:"Supermercado", cat_pan:"Panadería", cat_bares:"Bares y restaurantes", cat_cine:"Cine", cat_padel:"Pádel", cat_heladeria:"Heladería", cat_ia:"Inteligencia artificial", cat_ocio:"Ocio", cat_gaming:"Videojuegos", cat_viajes:"Viajes", cat_transporte:"Transporte", cat_gasolina:"Gasolina", cat_taxi:"Taxi", cat_multas:"Multas", cat_zona_azul:"Zona azul", cat_peajes:"Peajes", cat_coche:"Coche", cat_parking:"Parking", cat_agua:"Agua", cat_luz:"Luz", cat_gas:"Gas", cat_tasas:"Impuestos y multas", cat_recibos:"Recibos", cat_compras:"Compras", cat_educacion:"Educación", cat_salud:"Salud", cat_pelu:"Peluquería", cat_belleza:"Belleza", sub_unas:"Uñas", sub_estetica_facial:"Estética facial", sub_depilacion_laser:"Depilación láser", sub_perfumeria:"Perfumería", sub_spa:"Spa y masajes", cat_mascotas:"Mascotas", cat_hogar:"Hogar", cat_regalos:"Regalos", cat_joyeria:"Joyería", cat_ropa:"Ropa y calzado", cat_seguros:"Seguros", cat_deporte:"Deporte", cat_comisiones:"Comisiones bancarias", cat_vivienda:"Vivienda", cat_telefonia:"Teléfono e internet", cat_suscripciones:"Suscripciones", cat_juego:"Lotería y apuestas", cat_tabaco:"Tabaco y vapeo", cat_hijos:"Hijos", cat_donaciones:"ONG y donaciones", cat_autonomo:"Trabajo y autónomo", cat_bizum:"Bizum", cat_otros:"Otros", cat_ingreso:"Ingreso", cat_inversion:"Inversión", cat_traspaso:"Traspaso", cat_deudas:"Cuota", cat_hogar_aporte:"Aportación pareja",
  // Fijos
  af_floor:"Colchón mínimo de {bank}", af_floor_ph:"sin tope",
  af_fin_margin_ok:"La cuota te cabe: te quedarían {x} libres al mes", af_fin_margin_tight:"Justo: la cuota se lleva más de la mitad de lo que te queda libre ({x}/mes)",
  af_fin_margin_no:"No te cabe: al mes te quedan libres {x}", af_fin_margin_none:"Apunta tu nómina en Plan para saber si la cuota te cabe.",
  af_fin_create:"Crear la deuda · {x}/mes", af_fin_created:"Deuda creada · la verás en Plan → Deudas",
  fj_debt_tag:"cuota de deuda",
  fj_income_tag:"ingreso", fj_transfer_tag:"traspaso",
  fj_permonth:"{x}/mes", fj_edit:"Editar", fj_save:"Guardar", fj_fixed:"Recibo",
  fj_day:"día", 
  ask_ok:"Aceptar", ask_all:"Todo · {x}",
  fj_cancel:"Cancelar", 
  fj_amort:"amortiza/mes", 
  
  fj_income:"Ingreso", fj_transfer:"Traspaso", 
});
Object.assign(LANG.en,{
  d_networth:"Net worth", d_assets:"Assets", 
  d_liquid:"Cash", d_invest:"Investments", d_goods:"Property",
  d_saving:"Saving", 
  done:"Done ✓", drag_hint:"press and hold a card to move it",
  g_cycle:"My cycle", g_all:"All", g_custom:"Range…", g_allcats:"All",
  g_dividendo:"Reinvested dividend", g_skip_neutra:"not spending", g_skip_otrobanco:"not day-to-day",
  g_skip_posible:"tap: same or different?", g_skip_deuda:"already in your Plan", g_skip_tarjeta:"Card bill", g_tarjeta_quiza:"Card bill?", g_recibo_de:"Bill: {name}", g_recibo_quiza:"Bill: {name}?", g_filters_debts:"Instalments",
  g_dup_title:"Is this the same transaction?",
  g_dup_sub:"The bank sent it again with no name. If it's the same, the one with no name is deleted; if not, both count.",
  g_dup_same:"Same one",
  g_dup_diff:"They are different",
  g_bk_cuenta:"Day to day", g_bk_ingreso:"Income",
  g_bk_neutra:"Investing and transfers", g_bk_otrobanco:"From other banks",
  g_bk_title:"What to count",
  g_allbanks:"All banks", g_bank_manual:"Manual",
  g_filters:"Filters",
  g_filters_search:"Search category…", g_filters_cats:"Categories", g_filters_banks:"banks",
  g_filters_clear:"Clear",
  g_cycle_from:"From {d} (payday, {x}) to today",
  g_cycle_budget_hint:"Starts with your salary. Money in after that raises what you can spend; transfers don't.",
  g_cycle_filter_hint:"From your last salary to today. It doesn't change the budget.",
  g_cycle_help_show:"Help", g_cycle_help_hide:"Hide",
  g_cycle_none_t:"Can't find your salary",
  g_cycle_fallback:"The budget runs from the 1st to the end of the month.",
  g_cycle_none:"Add your salary as a 💰 income and write “Salary” in its description.",
  g_search:"Search merchant or category…",
  st_gview:"Spending total", st_gview_split:"Spending & income", st_gview_split_d:"Spending up front; income and balance below.", st_gview_net:"Balance", st_gview_net_d:"Balance up front; spending and income below. Green if money's left, red if not.", st_budget_cycle:"Pay cycle",
  sv_title:"Monthly contribution", sv_note:"Just a plan: it doesn't move money.", sv_saved:"Contribution saved", sv_name_aria:"Contribution name", sv_amount_aria:"Amount per month", sv_bank_aria:"Bank or broker", sv_del_aria:"Remove this contribution", sv_add:"Add contribution", sv_name_ph:"Name (e.g. MSCI World)", sv_add_short:"Add",
  g_syncing:"Syncing…",
  g_lastsync:"Last update: {d}", g_nosync:"Not updated yet",
  ap_pay_card:"Card", ap_pay_cash:"Cash", ap_pay_transfer:"Bizum/transfer", ap_pay_aria:"Payment method",
  g_empty_t:"No expenses here", g_empty_d:"Change the filter or add one.", g_empty_new_d:"Your expenses will show up here.", g_empty_add:"Add an expense", g_loadmore:"Loading more…",
  g_empty_period_t:"No expenses yet this period", g_empty_period_d:"They'll show up when you add one.",
  g_today:"Today", g_yesterday:"Yesterday", g_invalid:"Enter a valid amount",
  sub_none:"Unspecified", sub_t:"Subcategory", sub_ver_todo:"See all", sub_cafe:"Cafés", sub_restaurante:"Restaurants", sub_delivery:"Food delivery", sub_farmacia:"Pharmacy & medicines", cat_sinonimos:"@bares:bar eat dinner lunch food tapas pub beer beers drink snack vermouth;@super:supermarket shopping food market;@salud:healthcare medical podiatrist podiatry chiropodist feet foot insoles parapharmacy creams vitamins plasters;@gasolina:petrol gas diesel fuel;@transporte:underground bus train;@parking:garage;@ropa:clothing;@pelu:hair haircut;@regalos:birthday christmas presents;@hijos:kids school;@mascotas:dog cat;@viajes:holidays trip;@tabaco:cigarettes;@vivienda:house flat;@telefonia:mobile wifi;@otros:misc;@ingreso:salary wage;cafe:cafe coffee coffees breakfast breakfasts tea pastry;restaurante:eat dinner lunch meal;delivery:takeaway order;comida_rapida:burger kebab pizza;copas:club cocktail party;farmacia:medicine medicines medication pills prescription chemist drugstore;dentista:teeth tooth braces;optica:glasses lenses;medico:gp clinic hospital specialist;fisio:physio massage back;psicologo:psychologist psychology;analisis:blood xray;taller:mechanic repair;itv:inspection;ruedas:tires;electrodomesticos:fridge washing;jardin:flowers;envios:mail package;electronica:phone computer;gimnasio:fitness;veterinario:dog cat vaccine;pienso:dog cat;alojamiento:hotel apartment;vuelos:plane ticket;alquiler_vivienda:house flat;comunidad:neighbours;movil:phone;fibra:internet wifi;streaming_video:netflix series films;musica:spotify;juguetes:toy;bebe:nappies diapers;guarderia:daycare;publico:underground bus train;calzado:shoes trainers;nomina:salary wage payroll;flores:bouquet", sub_dentista:"Dentist", sub_optica:"Optician", sub_medico:"Doctor", sub_taller:"Garage", sub_itv:"MOT", sub_lavado:"Car wash", sub_ruedas:"Tyres", sub_muebles:"Furniture", sub_reformas:"Renovations", sub_limpieza:"Cleaning", sub_conciertos:"Concerts", sub_museos:"Museums", sub_parques:"Theme parks", sub_feria:"Funfairs", sub_electronica:"Electronics", sub_libros:"Books", sub_online:"Online shopping", sub_veterinario:"Vet", sub_pienso:"Food and litter", sub_alojamiento:"Lodging", sub_vuelos:"Flights", sub_actividades:"Activities", sub_gimnasio:"Gym", sub_equipamiento:"Gear", sub_seg_coche:"Car", sub_seg_hogar:"Home", sub_seg_salud:"Health", sub_seg_vida:"Life", sub_cursos:"Courses", sub_material:"Supplies", sub_comida_rapida:"Fast food", sub_copas:"Drinks & nightlife", sub_fisio:"Physiotherapy", sub_psicologo:"Therapy", sub_analisis:"Tests & scans", sub_podologia:"Podiatry", sub_parafarmacia:"Parapharmacy", sub_bares_tapas:"Bars & tapas", sub_recambios:"Parts & accessories", sub_renting:"Leasing", sub_bricolaje:"DIY & hardware", sub_jardin:"Garden & plants", sub_electrodomesticos:"Appliances", sub_mudanza:"Moving", sub_tintoreria:"Dry cleaning", sub_envios:"Parcels & post", sub_teatro:"Theatre & shows", sub_hobbies:"Hobbies & games", sub_cosmetica:"Beauty & cosmetics", sub_segunda_mano:"Second hand", sub_grandes_almacenes:"Department & variety stores", sub_peluqueria_canina:"Pet grooming", sub_guarderia_canina:"Pet sitting & training", sub_tren_larga:"Long-distance train", sub_ferry_crucero:"Ferry & cruise", sub_alquiler_coche:"Car rental", sub_clases:"Classes", sub_inscripciones:"Races & entries", sub_esqui:"Ski & snow", sub_seg_decesos:"Funeral", sub_seg_mascota:"Pet", sub_colegio:"School", sub_universidad:"University & master's", sub_idiomas:"Languages", sub_autoescuela:"Driving school", sub_alquiler_vivienda:"Rent", sub_hipoteca:"Mortgage", sub_comunidad:"Building fees", sub_trastero:"Storage unit", sub_movil:"Mobile", sub_fibra:"Broadband", sub_fijo:"Landline", sub_streaming_video:"Video streaming", sub_musica:"Music & audiobooks", sub_nube:"Cloud storage", sub_software:"Software & apps", sub_prensa:"News & magazines", sub_deporte_tv:"Sports TV", sub_loterias:"Lottery", sub_once:"ONCE", sub_apuestas:"Sports betting", sub_casino:"Casino, bingo & poker", sub_estanco:"Tobacconist", sub_vapeo:"Vaping", sub_guarderia:"Nursery", sub_comedor:"School meals & fees", sub_extraescolares:"After-school & camps", sub_juguetes:"Toys", sub_bebe:"Baby", sub_canguro:"Babysitting", sub_ong:"Charities", sub_iglesia:"Church", sub_micromecenazgo:"Crowdfunding", sub_cuota_reta:"Self-employed fee", sub_gestoria:"Accountant", sub_coworking:"Coworking", sub_material_trabajo:"Work supplies", sub_col_prof:"Professional body", sub_cuota_prestamo:"Loan payment", sub_financiacion:"Buy now, pay later", sub_tarjeta_credito:"Revolving card", sub_intereses_deuda:"Interest & late fees", sub_publico:"Public transport", sub_sharing:"Bike & scooter sharing", sub_carga_ev:"EV charging", sub_carsharing:"Car sharing", sub_ropa_adulto:"Clothes", sub_calzado:"Shoes", sub_ropa_deporte:"Sportswear", sub_complementos:"Bags & accessories", sub_alarma:"Alarm", sub_irpf:"Income tax", sub_ibi:"Local taxes", sub_notaria:"Notary & registries", sub_barberia:"Barber", sub_estetica:"Beauty & nails", sub_depilacion:"Hair removal", sub_mantenimiento:"Account fee", sub_tarjeta:"Card fee", sub_descubierto:"Overdraft & returns", sub_cajero:"ATM fee", sub_broker:"Broker fee", sub_cripto_fee:"Crypto fee", sub_divisa:"FX fee", sub_flores:"Flowers", sub_celebraciones:"Celebrations & weddings", sub_nomina:"Salary", sub_pension:"Pension", sub_paro:"Unemployment & benefits", sub_ayudas:"Grants & aid", sub_alquiler_cobrado:"Rent received", sub_devolucion_hacienda:"Tax refund", sub_venta_2mano:"Second-hand sales", sub_bizum_recibido:"Bizum received", sub_reembolso:"Purchase refund", sub_intereses_cobrados:"Interest received", sub_dividendos:"Dividends", sub_facturas:"Invoices paid", sub_premios:"Winnings", sub_regalo_recibido:"Gifts received", sub_gastos_empresa:"Work expenses refund",
  cat_super:"Groceries", cat_pan:"Bakery", cat_bares:"Bars & restaurants", cat_cine:"Cinema", cat_padel:"Padel", cat_heladeria:"Ice cream", cat_ia:"Artificial intelligence", cat_ocio:"Leisure", cat_gaming:"Games", cat_viajes:"Travel", cat_transporte:"Transport", cat_gasolina:"Fuel", cat_taxi:"Taxi", cat_multas:"Fines", cat_zona_azul:"Blue zone", cat_peajes:"Tolls", cat_coche:"Car", cat_parking:"Parking", cat_agua:"Water", cat_luz:"Power", cat_gas:"Gas", cat_tasas:"Taxes & fines", cat_recibos:"Bills", cat_compras:"Shopping", cat_educacion:"Education", cat_salud:"Health", cat_pelu:"Hair & beauty", cat_belleza:"Beauty", sub_unas:"Nails", sub_estetica_facial:"Facial care", sub_depilacion_laser:"Laser hair removal", sub_perfumeria:"Perfume", sub_spa:"Spa & massage", cat_mascotas:"Pets", cat_hogar:"Home", cat_regalos:"Gifts", cat_joyeria:"Jewellery", cat_ropa:"Clothing & shoes", cat_seguros:"Insurance", cat_deporte:"Sport", cat_comisiones:"Bank fees", cat_vivienda:"Housing", cat_telefonia:"Phone & internet", cat_suscripciones:"Subscriptions", cat_juego:"Lottery & betting", cat_tabaco:"Tobacco & vaping", cat_hijos:"Children", cat_donaciones:"Charity & donations", cat_autonomo:"Work & self-employed", cat_bizum:"Bizum", cat_otros:"Other", cat_ingreso:"Income", cat_inversion:"Investment", cat_traspaso:"Transfer", cat_deudas:"Debt payment", cat_hogar_aporte:"Partner contribution",
  af_floor:"{bank} safety floor", af_floor_ph:"no floor",
  af_fin_margin_ok:"The instalment fits: you'd have {x} left a month", af_fin_margin_tight:"Tight: the instalment takes over half of what you have left ({x}/mo)",
  af_fin_margin_no:"It doesn't fit: you have {x} left a month", af_fin_margin_none:"Add your salary in Plan to see if the instalment fits.",
  af_fin_create:"Create the debt · {x}/mo", af_fin_created:"Debt created · see Plan → Debts",
  fj_debt_tag:"debt payment",
  fj_income_tag:"income", fj_transfer_tag:"transfer",
  fj_permonth:"{x}/mo", fj_edit:"Edit", fj_save:"Save", fj_fixed:"Bill",
  fj_day:"day", 
  ask_ok:"OK", ask_all:"All · {x}",
  fj_cancel:"Cancel", 
  fj_amort:"pays off/mo", 
  
  fj_income:"Income", fj_transfer:"Transfer", 
});
Object.assign(LANG.ca,{
  d_networth:"Patrimoni net", d_assets:"Actius", 
  d_liquid:"Liquiditat", d_invest:"Inversions", d_goods:"Béns",
  d_saving:"Estalvi", 
  done:"Fet ✓", drag_hint:"mantén premuda una targeta per moure-la",
  g_cycle:"El meu cicle", g_all:"Tot", g_custom:"Rang…", g_allcats:"Totes",
  g_dividendo:"Dividend reinvertit", g_skip_neutra:"no és una despesa", g_skip_otrobanco:"no és del dia a dia",
  g_skip_posible:"toca'l: mateix o diferent?", g_skip_deuda:"ja compta al Pla", g_skip_tarjeta:"Pagament de targeta", g_tarjeta_quiza:"Pagament de targeta?", g_recibo_de:"Rebut: {name}", g_recibo_quiza:"Rebut: {name}?", g_filters_debts:"Quotes",
  g_dup_title:"És el mateix moviment?",
  g_dup_sub:"El banc l'ha enviat un altre cop sense nom. Si és el mateix, s'esborra el que no té nom; si no, compten tots dos.",
  g_dup_same:"És el mateix",
  g_dup_diff:"Són diferents",
  g_bk_cuenta:"Dia a dia", g_bk_ingreso:"Ingressos",
  g_bk_neutra:"Inversió i traspassos", g_bk_otrobanco:"D'altres bancs",
  g_bk_title:"Què comptar",
  g_allbanks:"Tots els bancs", g_bank_manual:"A mà",
  g_filters:"Filtres",
  g_filters_search:"Cerca categoria…", g_filters_cats:"Categories", g_filters_banks:"bancs",
  g_filters_clear:"Netejar",
  g_cycle_from:"Del {d} (cobrament de {x}) a avui",
  g_cycle_budget_hint:"Comença amb la nòmina. El que entri després apuja el que pots gastar; els traspassos, no.",
  g_cycle_filter_hint:"Va de l'última nòmina a avui. No canvia el pressupost.",
  g_cycle_help_show:"Ajuda", g_cycle_help_hide:"Amaga",
  g_cycle_none_t:"No trobo la teva nòmina",
  g_cycle_fallback:"El pressupost va del dia 1 a final de mes.",
  g_cycle_none:"Apunta la nòmina com a 💰 ingrés i escriu «Nòmina» al concepte.",
  g_search:"Cerca comerç o categoria…",
  st_gview:"Total de Despeses", st_gview_split:"Despeses i ingressos", st_gview_split_d:"Despeses en gran; ingressos i balanç a sota.", st_gview_net:"Balanç", st_gview_net_d:"El balanç en gran; despeses i ingressos a sota. Verd si en sobra, vermell si no.", st_budget_cycle:"Cicle de cobrament",
  sv_title:"Aportació mensual", sv_note:"Només és un pla: no mou diners.", sv_saved:"Aportació desada", sv_name_aria:"Concepte de l’aportació", sv_amount_aria:"Import al mes", sv_bank_aria:"Banc o broker", sv_del_aria:"Treu aquesta aportació", sv_add:"Afegeix aportació", sv_name_ph:"Concepte (p. ex. MSCI World)", sv_add_short:"Afegeix",
  g_syncing:"Sincronitzant…",
  g_lastsync:"Última actualització: {d}", g_nosync:"Encara sense actualitzar",
  ap_pay_card:"Targeta", ap_pay_cash:"Efectiu", ap_pay_transfer:"Bizum/transf.", ap_pay_aria:"Forma de pagament",
  g_empty_t:"No hi ha despeses aquí", g_empty_d:"Canvia el filtre o apunta'n una.", g_empty_new_d:"Aquí sortiran les teves despeses.", g_empty_add:"Apunta una despesa", g_loadmore:"Carregant més…",
  g_empty_period_t:"Encara no hi ha despeses en aquest període", g_empty_period_d:"Sortiran quan n'apuntis alguna.",
  g_today:"Avui", g_yesterday:"Ahir", g_invalid:"Posa un import vàlid",
  sub_none:"Sense concretar", sub_t:"Subcategoria", sub_ver_todo:"Mostra-ho tot", sub_cafe:"Cafeteries", sub_restaurante:"Restaurants", sub_delivery:"Menjar a domicili", sub_farmacia:"Farmàcia i medicines", cat_sinonimos:"@bares:bar menjar sopar dinar berenar tapa tapes canya canyes cervesa cerveses vermut aperitiu refresc pintxos taverna;@super:supermercat compra alimentacio menjar mercat fruiteria carnisseria;@salud:sanitat podoleg podologa podologia peus plantilles parafarmacia cremes vitamines tiretes;@gasolina:gasoil diesel combustible benzina;@transporte:metro bus tren abonament;@parking:aparcar garatge;@ropa:vestir;@pelu:cabell tallar;@regalos:aniversari reis nadal;@hijos:nens nen escola;@mascotas:gos gat;@viajes:vacances;@tabaco:cigarrets;@vivienda:casa pis;@telefonia:mobil wifi;@otros:diversos;@ingreso:cobrament sou;cafe:cafe cafes esmorzar esmorzars berenar tallat pastes;restaurante:menjar dinar sopar menu;delivery:glovo comanda;comida_rapida:hamburguesa kebab pizza;copas:discoteca cubata festa;farmacia:medicina medicament medicaments pastilles recepta xarop;dentista:dents queixals ortodoncia;optica:ulleres lentilles;medico:doctor doctora consulta hospital clinica especialista;fisio:fisioterapeuta massatge esquena;psicologo:psicoleg psicologa terapia;analisis:sang analitica radiografia;taller:mecanic reparacio avaria;itv:inspeccio;ruedas:pneumatics;electrodomesticos:nevera rentadora;jardin:plantes;envios:correus paquet;electronica:mobil ordinador;gimnasio:gym;veterinario:gos gat vacuna;pienso:gos gat;alojamiento:hotel apartament;vuelos:avio bitllet;alquiler_vivienda:casa pis;comunidad:veins;movil:telefon;fibra:internet wifi;streaming_video:netflix series pellicules;musica:spotify;juguetes:joguina;bebe:bolquers;guarderia:escola bressol;publico:metro bus autobus tren;calzado:sabates;nomina:sou salari;flores:ram", sub_dentista:"Dentista", sub_optica:"Òptica", sub_medico:"Metge", sub_taller:"Taller", sub_itv:"ITV", sub_lavado:"Rentat", sub_ruedas:"Rodes", sub_muebles:"Mobles", sub_reformas:"Reformes", sub_limpieza:"Neteja", sub_conciertos:"Concerts", sub_museos:"Museus", sub_parques:"Parcs i atraccions", sub_feria:"Fira", sub_electronica:"Electrònica", sub_libros:"Llibres", sub_online:"Compres en línia", sub_veterinario:"Veterinari", sub_pienso:"Menjar i sorra", sub_alojamiento:"Allotjament", sub_vuelos:"Vols", sub_actividades:"Activitats", sub_gimnasio:"Gimnàs", sub_equipamiento:"Equipament", sub_seg_coche:"Cotxe", sub_seg_hogar:"Llar", sub_seg_salud:"Salut", sub_seg_vida:"Vida", sub_cursos:"Cursos", sub_material:"Material", sub_comida_rapida:"Menjar ràpid", sub_copas:"Copes i nit", sub_fisio:"Fisioteràpia", sub_psicologo:"Psicologia", sub_analisis:"Anàlisis i proves", sub_podologia:"Podologia", sub_parafarmacia:"Parafarmàcia", sub_bares_tapas:"Bars i tapes", sub_recambios:"Recanvis", sub_renting:"Rènting", sub_bricolaje:"Bricolatge", sub_jardin:"Jardí i plantes", sub_electrodomesticos:"Electrodomèstics", sub_mudanza:"Mudança", sub_tintoreria:"Tintoreria", sub_envios:"Enviaments", sub_teatro:"Teatre i espectacles", sub_hobbies:"Aficions i jocs", sub_cosmetica:"Perfumeria i cosmètica", sub_segunda_mano:"Segona mà", sub_grandes_almacenes:"Grans magatzems i basars", sub_peluqueria_canina:"Perruqueria canina", sub_guarderia_canina:"Residència i ensinistrament", sub_tren_larga:"Tren de llarga distància", sub_ferry_crucero:"Ferri i creuer", sub_alquiler_coche:"Lloguer de cotxe", sub_clases:"Classes", sub_inscripciones:"Curses i inscripcions", sub_esqui:"Esquí i neu", sub_seg_decesos:"Decessos", sub_seg_mascota:"Mascota", sub_colegio:"Escola", sub_universidad:"Universitat i màster", sub_idiomas:"Idiomes", sub_autoescuela:"Autoescola", sub_alquiler_vivienda:"Lloguer", sub_hipoteca:"Hipoteca", sub_comunidad:"Comunitat de veïns", sub_trastero:"Traster", sub_movil:"Mòbil", sub_fibra:"Fibra i internet", sub_fijo:"Telèfon fix", sub_streaming_video:"Sèries i pel·lícules", sub_musica:"Música i audiollibres", sub_nube:"Núvol", sub_software:"Programari i apps", sub_prensa:"Premsa i revistes", sub_deporte_tv:"Esport a la TV", sub_loterias:"Loteries", sub_once:"ONCE", sub_apuestas:"Apostes esportives", sub_casino:"Casino, bingo i pòquer", sub_estanco:"Estanc", sub_vapeo:"Vapeig", sub_guarderia:"Escola bressol", sub_comedor:"Menjador i quota escolar", sub_extraescolares:"Extraescolars i casals", sub_juguetes:"Joguines", sub_bebe:"Nadó", sub_canguro:"Cangur", sub_ong:"ONG", sub_iglesia:"Església", sub_micromecenazgo:"Micromecenatge", sub_cuota_reta:"Quota d'autònoms", sub_gestoria:"Gestoria", sub_coworking:"Coworking", sub_material_trabajo:"Material de feina", sub_col_prof:"Col·legi professional", sub_cuota_prestamo:"Quota de préstec", sub_financiacion:"Pagament ajornat", sub_tarjeta_credito:"Targeta revolving", sub_intereses_deuda:"Interessos i demores", sub_publico:"Transport públic", sub_sharing:"Bici i patinet compartits", sub_carga_ev:"Càrrega elèctrica", sub_carsharing:"Cotxe compartit", sub_ropa_adulto:"Roba", sub_calzado:"Calçat", sub_ropa_deporte:"Roba esportiva", sub_complementos:"Bosses i complements", sub_alarma:"Alarma", sub_irpf:"IRPF i Hisenda", sub_ibi:"IBI i tributs locals", sub_notaria:"Notaria i registres", sub_barberia:"Barberia", sub_estetica:"Estètica i ungles", sub_depilacion:"Depilació", sub_mantenimiento:"Manteniment de compte", sub_tarjeta:"Quota de targeta", sub_descubierto:"Descobert i devolucions", sub_cajero:"Caixer d'altres", sub_broker:"Broker", sub_cripto_fee:"Cripto", sub_divisa:"Canvi de divisa", sub_flores:"Flors", sub_celebraciones:"Celebracions i casaments", sub_nomina:"Nòmina", sub_pension:"Pensió", sub_paro:"Atur i prestacions", sub_ayudas:"Ajuts i beques", sub_alquiler_cobrado:"Lloguer cobrat", sub_devolucion_hacienda:"Devolució d'Hisenda", sub_venta_2mano:"Venda de segona mà", sub_bizum_recibido:"Bizum rebut", sub_reembolso:"Devolució d'una compra", sub_intereses_cobrados:"Interessos cobrats", sub_dividendos:"Dividends", sub_facturas:"Factures cobrades", sub_premios:"Premis", sub_regalo_recibido:"Regals rebuts", sub_gastos_empresa:"Dietes i despeses d'empresa",
  cat_super:"Supermercat", cat_pan:"Fleca", cat_bares:"Bars i restaurants", cat_cine:"Cinema", cat_padel:"Pàdel", cat_heladeria:"Gelateria", cat_ia:"Intel·ligència artificial", cat_ocio:"Oci", cat_gaming:"Videojocs", cat_viajes:"Viatges", cat_transporte:"Transport", cat_gasolina:"Benzina", cat_taxi:"Taxi", cat_multas:"Multes", cat_zona_azul:"Zona blava", cat_peajes:"Peatges", cat_coche:"Cotxe", cat_parking:"Pàrquing", cat_agua:"Aigua", cat_luz:"Llum", cat_gas:"Gas", cat_tasas:"Impostos i multes", cat_recibos:"Rebuts", cat_compras:"Compres", cat_educacion:"Educació", cat_salud:"Salut", cat_pelu:"Perruqueria", cat_belleza:"Bellesa", sub_unas:"Ungles", sub_estetica_facial:"Estètica facial", sub_depilacion_laser:"Depilació làser", sub_perfumeria:"Perfumeria", sub_spa:"Spa i massatges", cat_mascotas:"Mascotes", cat_hogar:"Llar", cat_regalos:"Regals", cat_joyeria:"Joieria", cat_ropa:"Roba i calçat", cat_seguros:"Assegurances", cat_deporte:"Esport", cat_comisiones:"Comissions bancàries", cat_vivienda:"Habitatge", cat_telefonia:"Telèfon i internet", cat_suscripciones:"Subscripcions", cat_juego:"Loteria i apostes", cat_tabaco:"Tabac i vapeig", cat_hijos:"Fills", cat_donaciones:"ONG i donacions", cat_autonomo:"Feina i autònom", cat_bizum:"Bizum", cat_otros:"Altres", cat_ingreso:"Ingrés", cat_inversion:"Inversió", cat_traspaso:"Traspàs", cat_deudas:"Quota de deute", cat_hogar_aporte:"Aportació parella",
  af_floor:"Coixí mínim de {bank}", af_floor_ph:"sense límit",
  af_fin_margin_ok:"La quota t'hi cap: et quedarien {x} lliures al mes", af_fin_margin_tight:"Just: la quota s'emporta més de la meitat del que et queda lliure ({x}/mes)",
  af_fin_margin_no:"No t'hi cap: al mes et queden lliures {x}", af_fin_margin_none:"Apunta la teva nòmina a Pla per saber si la quota t'hi cap.",
  af_fin_create:"Crear el deute · {x}/mes", af_fin_created:"Deute creat · el veuràs a Pla → Deutes",
  fj_debt_tag:"quota de deute",
  fj_income_tag:"ingrés", fj_transfer_tag:"traspàs",
  fj_permonth:"{x}/mes", fj_edit:"Edita", fj_save:"Desa", fj_fixed:"Rebut",
  fj_day:"dia", 
  ask_ok:"D'acord", ask_all:"Tot · {x}",
  fj_cancel:"Cancel·la", 
  fj_amort:"amortitza/mes", 
  
  fj_income:"Ingrés", fj_transfer:"Traspàs", 
});

/* --- Diccionario: Inversiones, Proyección, Patrimonio, Deudas y login --- */
Object.assign(LANG.es,{
  inv_save:"Guardar", inv_cancel:"Cancelar",
  inv_proj:"Proyección de tu ahorro", inv_proj_sub:"Interés compuesto",
  inv_sold_part:"Vendí parte →", inv_value:"Valor", inv_invested:"Invertido", inv_sell_prompt:"¿Qué % de «{name}» has vendido?",
  inv_sell_sub:"Pon el porcentaje (30 = un 30 %). Se ajustan valor, coste y participaciones, y el líquido se apunta como vendido.",
  inv_delete:"Borrar", inv_delete_confirm:"¿Borrar «{name}» de tu cartera?", inv_delete_sub:"Esto no toca tu bróker: solo la quita de la app.",
  ru_title:"Round up y Saveback", ru_sub_on:"Round up ×{m}", ru_sub_off:"desactivado",
  ru_title_simple:"Round up y regalo por pagar", ru_sub_simple:"cada compra suma un poquito a tu inversión",
  ru_hint_simple:"Redondea cada compra al euro e invierte la diferencia, más el 1 % que devuelve TR.",
  ru_mult:"Multiplicador del Round up", ru_off:"No", ru_dest:"Inversión destino", ru_pick:"Elige una inversión…",
  ru_saveback:"Saveback del 1 %",
  ru_month_ru:"Round up este mes", ru_month_sb:"Saveback este mes", ru_total:"Aportado en total",
  ru_plan:"Aporte periódico a inversión", ru_plan_amt:"Cada mes (€)", ru_plan_hint:"{x}/mes salen de tu efectivo de TR y compran {inv} (tu plan de ahorro). Así tu saldo de TR cuadra sin tocar nada.", 
  ru_sub_dest:"Round up → {name}", ru_vacio:"Vacío = automático",
  type_acciones:"Acciones", type_etf:"ETF", type_fondo:"Fondo indexado", type_materias:"Materias primas",
  pj_projvalue:"Valor proyectado", pj_contrib:"Tu contribución", pj_monthly:"Contribución mensual", pj_rate:"Interés anual %", pj_years:"Años",
  pj_gain:"Ganancia estimada en {y} años", pj_hint:"Sobre lo ya invertido ({x}). La banda es ±2% sobre el interés. Estimación, no garantía.",
  pt_ob_extra:"Cuenta", pt_ob_badge:"del banco", pt_ob_stale:"sin actualizar", pt_ob_joint:"Conjunta", pt_ob_saving:"Ahorro", pt_ob_current:"Corriente",
  pt_goods:"Bienes", 
  
  db_pending:"Pendiente", db_delete:"Borrar esta deuda", db_delete_short:"Borrar", db_savechanges:"Guardar cambios",
  db_concept:"Ej.: financiación del móvil", db_add:"Añadir deuda", rpt_d_vacio:"Sin deudas", db_newdebt:"Nueva deuda", db_addedmanual:"Añadida manualmente",
  db_months_ph:"Plazo (meses)",
  db_balloon_tag:"(pago final)", db_balloon_line:"Pago final: {x}", db_down_line:"Entrada: {x}",
  db_err_amount:"⚠ Escribe el importe total de la deuda", db_err_quota:"⚠ Pon la cuota al mes o el plazo en meses", db_err_paid:"⚠ Ya has pagado todas las cuotas del plazo. Revisa el plazo.", db_added:"✓ Deuda añadida",
  db_amortize:"Amortizar", db_amortize_prompt:"¿Cuánto amortizas de «{name}»?", db_amortize_sub:"Debes {x}. Lo que pongas lo baja y acorta el plazo; la cuota no cambia.", db_amortized:"✓ Amortizado {x} · pendiente {y}", db_amortize_changed:"La deuda ha cambiado. Vuelve a intentarlo.", db_amortize_save_first:"Guarda antes los cambios.", db_amortize_full:"🎉 ¡Deuda terminada!",
  db_est_zero:"Según tus cuotas ya no debes nada. ¿La ha cerrado el banco?", db_settle_q:"¿«{name}» ya está pagada?", db_settle_sub:"Confirma que ya no debes nada. Tus movimientos no cambian.", db_settle_ok:"Sí, terminada", db_settled:"✓ Terminada. Si la archivas, conserva sus pagos.",
  db_archive:"Archivar deuda", db_archived:"Deuda archivada", db_archive_title:"Deudas archivadas ({n})", db_archive_hint:"Siguen aquí con todos sus pagos.", db_unarchive:"Volver a mostrar", db_delete_q:"¿Borrar «{name}»?", db_delete_sub:"Solo puedes borrar una deuda sin gastos marcados.", db_delete_linked:"Tiene gastos marcados y no se puede borrar. Archívala cuando termines de pagarla.",
  da_title:"¿Cuándo amortizar?", da_sub:"Prueba un importe y mira qué ahorras",
  da_rate:"Interés anual (TIN %)", da_rate_hint:"Pon el interés para ver cuánto ahorras amortizando (0 si no tiene).",
  da_amount:"¿Cuánto amortizarías?",
  da_cut:"Te quitas {n} cuotas: acabarías en {d} en vez de {d0}.",
  da_nocut:"Con ese importe no te quitas ninguna cuota entera; baja la última.",
  da_saved:"≈ {x} menos de intereses de aquí al final.",
  da_saved_yr:"≈ {x} menos de intereses al año.",
  da_wait:"Cada mes de espera te cuesta unos {x} en intereses.",
  da_rate0:"Al 0 % no ahorras nada adelantando pagos{p}.",
  da_rate0_cash:" (tu dinero en la cuenta te da un {b}%)",
  db_amortize_cut:"Te quitas {n} cuotas.",
  lk_unlock:"Desbloquea para continuar", lk_failed:"No se pudo verificar. Inténtalo de nuevo.", lk_unlockbtn:"Desbloquear con huella", lk_cant:"No puedo desbloquear",
  lk_escape:"¿Quitar el candado de huella?", lk_escape_sub:"Solo en este dispositivo. Podrás volver a activarlo desde tu cuenta.", lk_escape_ok:"Quitar el candado",
  au_account:"Tu cuenta", au_bio_off:"Desactivar desbloqueo con huella", au_bio_on:"Activar desbloqueo con huella", au_nobio:"Este dispositivo/navegador no soporta huella.",
  au_signout:"Cerrar sesión", au_close:"Cerrar", au_signin:"Iniciar sesión", au_signup:"Crear cuenta", au_email:"Email", au_pass:"Contraseña", au_enter:"Entrar",
  au_toup:"¿No tienes cuenta? Crear una", au_toin:"¿Ya tienes cuenta? Inicia sesión", au_cancel:"Cancelar",
  err_samepass:"Esa ya era tu contraseña. Pon una distinta.", au_newpass_later:"Tu contraseña no ha cambiado. Te la volveremos a pedir al abrir Fuvy.", au_roto_title:"Este enlace no ha funcionado", au_roto_sub:"Puede que haya caducado o que ya se haya usado. Pide otro aquí.",
  au_forgot:"¿Olvidaste tu contraseña?", au_reset_title:"Recuperar contraseña", au_reset_send:"Enviar email de recuperación", au_reset_sent:"📩 Si el email existe, te hemos enviado un enlace para cambiarla.", au_need_email:"Pon tu email", au_newpass_title:"Nueva contraseña", au_newpass_save:"Guardar contraseña", au_pass_changed:"✓ Contraseña actualizada", au_pass_short:"Mínimo 6 caracteres", au_back:"← Volver",
  au_need:"Pon email y contraseña", au_signedin:"✓ Sesión iniciada", au_created:"✓ Cuenta creada", au_mail_title:"Revisa tu correo", au_mail_sub:"Te hemos mandado un enlace a {x}. Púlsalo para activar la cuenta y luego entra con tu contraseña. Si no llega, mira en spam.", au_mail_ok:"Entendido", au_mail_other:"Usar otro correo", au_signedout:"Sesión cerrada", au_bio_dis:"Huella desactivada", au_bio_en:"✓ Huella activada",
  bk_auto_title:"Copias automáticas", bk_auto_hint:"Una copia al día, 30 días en la nube. Abrirlas no cambia tu cartera.", bk_auto_none:"Aún no hay copias guardadas.",
});
Object.assign(LANG.en,{
  inv_save:"Save", inv_cancel:"Cancel",
  inv_proj:"Your savings projection", inv_proj_sub:"Compound interest",
  inv_sold_part:"Sold part →", inv_value:"Value", inv_invested:"Invested", inv_sell_prompt:"What % of “{name}” did you sell?",
  inv_sell_sub:"Enter the percentage (30 = 30 %). Value, cost and shares are adjusted, and the proceeds are logged as sold.",
  inv_delete:"Delete", inv_delete_confirm:"Delete “{name}” from your portfolio?", inv_delete_sub:"This doesn't touch your broker: it only removes it from the app.",
  ru_title:"Round up and Saveback", ru_sub_on:"Round up ×{m}", ru_sub_off:"off",
  ru_title_simple:"Round up and card reward", ru_sub_simple:"each purchase adds a little to your investing",
  ru_hint_simple:"Rounds each purchase up to the euro and invests the change, plus TR's 1% back.",
  ru_mult:"Round up multiplier", ru_off:"Off", ru_dest:"Target investment", ru_pick:"Pick an investment…",
  ru_saveback:"1% Saveback",
  ru_month_ru:"Round up this month", ru_month_sb:"Saveback this month", ru_total:"Total contributed",
  ru_plan:"Recurring investment", ru_plan_amt:"Each month (€)", ru_plan_hint:"{x}/mo leave your TR cash and buy {inv} (your savings plan). This keeps your TR balance right with no manual tweaks.", 
  ru_sub_dest:"Round up → {name}", ru_vacio:"Empty = automatic",
  type_acciones:"Stocks", type_etf:"ETF", type_fondo:"Index fund", type_materias:"Commodities",
  pj_projvalue:"Projected value", pj_contrib:"Your contribution", pj_monthly:"Monthly contribution", pj_rate:"Annual interest %", pj_years:"Years",
  pj_gain:"Estimated gain in {y} years", pj_hint:"On what's already invested ({x}). The band is ±2% on the rate. Estimate, not a guarantee.",
  pt_ob_extra:"Account", pt_ob_badge:"from bank", pt_ob_stale:"not updated", pt_ob_joint:"Joint account", pt_ob_saving:"Savings", pt_ob_current:"Current account",
  pt_goods:"Property", 
  
  db_pending:"Outstanding", db_delete:"Delete this debt", db_delete_short:"Delete", db_savechanges:"Save changes",
  db_concept:"E.g. phone financing", db_add:"Add debt", rpt_d_vacio:"No debts", db_newdebt:"New debt", db_addedmanual:"Added manually",
  db_months_ph:"Term (months)",
  db_balloon_tag:"(final payment)", db_balloon_line:"Final payment: {x}", db_down_line:"Down payment: {x}",
  db_err_amount:"⚠ Enter the total debt amount", db_err_quota:"⚠ Set the monthly instalment or the term in months", db_err_paid:"⚠ You've already paid every instalment in the term. Check the term.", db_added:"✓ Debt added",
  db_amortize:"Pay down", db_amortize_prompt:"How much of “{name}” do you pay down?", db_amortize_sub:"You owe {x}. What you enter lowers it and shortens the term; same instalment.", db_amortized:"✓ Paid down {x} · outstanding {y}", db_amortize_changed:"The debt has changed. Try again.", db_amortize_save_first:"Save your changes first.", db_amortize_full:"🎉 Debt paid off!",
  db_est_zero:"By your instalments you owe nothing. Has the bank closed it?", db_settle_q:"Have you paid off “{name}”?", db_settle_sub:"Confirm you owe nothing more. Your transactions don't change.", db_settle_ok:"Yes, paid off", db_settled:"✓ Paid off. If you archive it, its payments are kept.",
  db_archive:"Archive debt", db_archived:"Debt archived", db_archive_title:"Archived debts ({n})", db_archive_hint:"They're still here with all their payments.", db_unarchive:"Show again", db_delete_q:"Delete “{name}”?", db_delete_sub:"You can only delete a debt with no marked expenses.", db_delete_linked:"It has marked expenses and can't be deleted. Archive it once you finish paying it off.",
  da_title:"When to pay down?", da_sub:"Try an amount and see what you save",
  da_rate:"Annual interest (nominal %)", da_rate_hint:"Add the interest rate to see what paying down saves (0 if none).",
  da_amount:"How much would you pay down?",
  da_cut:"You'd drop {n} instalments: done by {d} instead of {d0}.",
  da_nocut:"That amount doesn't drop a whole instalment; it lowers the last one.",
  da_saved:"≈ {x} less interest between now and the end.",
  da_saved_yr:"≈ {x} less interest per year.",
  da_wait:"Each month you wait costs about {x} in interest.",
  da_rate0:"At 0% paying early saves nothing{p}.",
  da_rate0_cash:" (your money in the account earns {b}%)",
  db_amortize_cut:"You drop {n} instalments.",
  lk_unlock:"Unlock to continue", lk_failed:"Couldn't verify. Try again.", lk_unlockbtn:"Unlock with fingerprint", lk_cant:"I can't unlock",
  lk_escape:"Remove the fingerprint lock?", lk_escape_sub:"On this device only. You can re-enable it from your account.", lk_escape_ok:"Remove lock",
  au_account:"Your account", au_bio_off:"Turn off fingerprint unlock", au_bio_on:"Turn on fingerprint unlock", au_nobio:"This device/browser doesn't support fingerprint.",
  au_signout:"Sign out", au_close:"Close", au_signin:"Sign in", au_signup:"Create account", au_email:"Email", au_pass:"Password", au_enter:"Enter",
  au_toup:"No account? Create one", au_toin:"Already have an account? Sign in", au_cancel:"Cancel",
  err_samepass:"That was already your password. Choose a different one.", au_newpass_later:"Your password hasn't changed. We'll ask again next time you open Fuvy.", au_roto_title:"This link didn't work", au_roto_sub:"It may have expired or already been used. Request a new one here.",
  au_forgot:"Forgot your password?", au_reset_title:"Reset password", au_reset_send:"Send recovery email", au_reset_sent:"📩 If the email exists, we've sent you a link to change it.", au_need_email:"Enter your email", au_newpass_title:"New password", au_newpass_save:"Save password", au_pass_changed:"✓ Password updated", au_pass_short:"At least 6 characters", au_back:"← Back",
  au_need:"Enter email and password", au_signedin:"✓ Signed in", au_created:"✓ Account created", au_mail_title:"Check your email", au_mail_sub:"We've sent a link to {x}. Tap it to activate your account, then sign in with your password. If it doesn't arrive, check spam.", au_mail_ok:"Got it", au_mail_other:"Use another email", au_signedout:"Signed out", au_bio_dis:"Fingerprint off", au_bio_en:"✓ Fingerprint on",
  bk_auto_title:"Automatic backups", bk_auto_hint:"One backup a day, kept 30 days in the cloud. Opening them doesn't change your portfolio.", bk_auto_none:"No backups saved yet.",
});
Object.assign(LANG.ca,{
  inv_save:"Desa", inv_cancel:"Cancel·la",
  inv_proj:"Projecció del teu estalvi", inv_proj_sub:"Interès compost",
  inv_sold_part:"He venut part →", inv_value:"Valor", inv_invested:"Invertit", inv_sell_prompt:"Quin % de «{name}» has venut?",
  inv_sell_sub:"Posa el percentatge (30 = un 30 %). S'ajusten valor, cost i participacions, i el líquid s'apunta com a venut.",
  inv_delete:"Esborra", inv_delete_confirm:"Esborrar «{name}» de la teva cartera?", inv_delete_sub:"Això no toca el teu broker: només la treu de l'app.",
  ru_title:"Round up i Saveback", ru_sub_on:"Round up ×{m}", ru_sub_off:"desactivat",
  ru_title_simple:"Round up i regal per pagar", ru_sub_simple:"cada compra suma una miqueta a la teva inversió",
  ru_hint_simple:"Arrodoneix cada compra a l'euro i inverteix la diferència, més l'1 % que torna TR.",
  ru_mult:"Multiplicador del Round up", ru_off:"No", ru_dest:"Inversió destí", ru_pick:"Tria una inversió…",
  ru_saveback:"Saveback de l'1 %",
  ru_month_ru:"Round up aquest mes", ru_month_sb:"Saveback aquest mes", ru_total:"Aportat en total",
  ru_plan:"Aportació periòdica a inversió", ru_plan_amt:"Cada mes (€)", ru_plan_hint:"{x}/mes surten del teu efectiu de TR i compren {inv} (el teu pla d'estalvi). Així el teu saldo de TR quadra sense tocar res.", 
  ru_sub_dest:"Round up → {name}", ru_vacio:"Buit = automàtic",
  type_acciones:"Accions", type_etf:"ETF", type_fondo:"Fons indexat", type_materias:"Matèries primeres",
  pj_projvalue:"Valor projectat", pj_contrib:"La teva contribució", pj_monthly:"Contribució mensual", pj_rate:"Interès anual %", pj_years:"Anys",
  pj_gain:"Guany estimat en {y} anys", pj_hint:"Sobre el ja invertit ({x}). La banda és ±2% sobre l'interès. Estimació, no garantia.",
  pt_ob_extra:"Compte", pt_ob_badge:"del banc", pt_ob_stale:"sense actualitzar", pt_ob_joint:"Conjunta", pt_ob_saving:"Estalvi", pt_ob_current:"Corrent",
  pt_goods:"Béns", 
  
  db_pending:"Pendent", db_delete:"Esborra aquest deute", db_delete_short:"Esborra", db_savechanges:"Desa els canvis",
  db_concept:"Ex.: finançament del mòbil", db_add:"Afegeix deute", rpt_d_vacio:"Sense deutes", db_newdebt:"Nou deute", db_addedmanual:"Afegida manualment",
  db_months_ph:"Termini (mesos)",
  db_balloon_tag:"(pagament final)", db_balloon_line:"Pagament final: {x}", db_down_line:"Entrada: {x}",
  db_err_amount:"⚠ Escriu l'import total del deute", db_err_quota:"⚠ Posa la quota al mes o el termini en mesos", db_err_paid:"⚠ Ja has pagat totes les quotes del termini. Revisa el termini.", db_added:"✓ Deute afegit",
  db_amortize:"Amortitza", db_amortize_prompt:"Quant amortitzes de «{name}»?", db_amortize_sub:"Deus {x}. El que posis ho rebaixa i escurça el termini; la quota no canvia.", db_amortized:"✓ Amortitzat {x} · pendent {y}", db_amortize_changed:"El deute ha canviat. Torna-ho a provar.", db_amortize_save_first:"Desa abans els canvis.", db_amortize_full:"🎉 Deute acabat!",
  db_est_zero:"Segons les quotes no deus res. L'ha tancat el banc?", db_settle_q:"«{name}» ja està pagat?", db_settle_sub:"Confirma que ja no deus res. Els teus moviments no canvien.", db_settle_ok:"Sí, acabat", db_settled:"✓ Acabat. Si l'arxives, conserva els pagaments.",
  db_archive:"Arxiva el deute", db_archived:"Deute arxivat", db_archive_title:"Deutes arxivats ({n})", db_archive_hint:"Continuen aquí amb tots els pagaments.", db_unarchive:"Torna'l a mostrar", db_delete_q:"Vols esborrar «{name}»?", db_delete_sub:"Només pots esborrar un deute sense despeses marcades.", db_delete_linked:"Té despeses marcades i no es pot esborrar. Arxiva'l quan acabis de pagar-lo.",
  da_title:"Quan amortitzar?", da_sub:"Prova un import i mira què estalvies",
  da_rate:"Interès anual (TIN %)", da_rate_hint:"Posa l'interès per veure quant estalvies amortitzant (0 si no en té).",
  da_amount:"Quant amortitzaries?",
  da_cut:"Et treus {n} quotes: acabaries el {d} en comptes del {d0}.",
  da_nocut:"Amb aquest import no et treus cap quota sencera; baixa l'última.",
  da_saved:"≈ {x} menys d'interessos d'aquí al final.",
  da_saved_yr:"≈ {x} menys d'interessos l'any.",
  da_wait:"Cada mes d'espera et costa uns {x} en interessos.",
  da_rate0:"Al 0 % no estalvies res avançant pagaments{p}.",
  da_rate0_cash:" (els teus diners al compte et donen un {b}%)",
  db_amortize_cut:"Et treus {n} quotes.",
  lk_unlock:"Desbloqueja per continuar", lk_failed:"No s'ha pogut verificar. Torna-ho a provar.", lk_unlockbtn:"Desbloqueja amb empremta", lk_cant:"No puc desbloquejar",
  lk_escape:"Treure el bloqueig d'empremta?", lk_escape_sub:"Només en aquest dispositiu. Podràs tornar a activar-lo des del teu compte.", lk_escape_ok:"Treu el bloqueig",
  au_account:"El teu compte", au_bio_off:"Desactiva el desbloqueig amb empremta", au_bio_on:"Activa el desbloqueig amb empremta", au_nobio:"Aquest dispositiu/navegador no admet empremta.",
  au_signout:"Tanca la sessió", au_close:"Tanca", au_signin:"Inicia sessió", au_signup:"Crea un compte", au_email:"Email", au_pass:"Contrasenya", au_enter:"Entra",
  au_toup:"No tens compte? Crea'n un", au_toin:"Ja tens compte? Inicia sessió", au_cancel:"Cancel·la",
  err_samepass:"Aquesta ja era la teva contrasenya. Posa'n una de diferent.", au_newpass_later:"La contrasenya no ha canviat. Te la tornarem a demanar en obrir Fuvy.", au_roto_title:"Aquest enllaç no ha funcionat", au_roto_sub:"Pot ser que hagi caducat o que ja s'hagi fet servir. Demana'n un altre aquí.",
  au_forgot:"Has oblidat la contrasenya?", au_reset_title:"Recupera la contrasenya", au_reset_send:"Envia email de recuperació", au_reset_sent:"📩 Si l'email existeix, t'hem enviat un enllaç per canviar-la.", au_need_email:"Posa el teu email", au_newpass_title:"Nova contrasenya", au_newpass_save:"Desa la contrasenya", au_pass_changed:"✓ Contrasenya actualitzada", au_pass_short:"Mínim 6 caràcters", au_back:"← Torna",
  au_need:"Posa email i contrasenya", au_signedin:"✓ Sessió iniciada", au_created:"✓ Compte creat", au_mail_title:"Revisa el correu", au_mail_sub:"T'hem enviat un enllaç a {x}. Prem-lo per activar el compte i després entra amb la contrasenya. Si no arriba, mira a l'spam.", au_mail_ok:"Entesos", au_mail_other:"Fes servir un altre correu", au_signedout:"Sessió tancada", au_bio_dis:"Empremta desactivada", au_bio_en:"✓ Empremta activada",
  bk_auto_title:"Còpies automàtiques", bk_auto_hint:"Una còpia al dia, 30 dies al núvol. Obrir-les no canvia la cartera.", bk_auto_none:"Encara no hi ha còpies desades.",
});

/* ---- Metas de ahorro (#15) ---- */
Object.assign(LANG.es,{
  tab_logros:"Logros",
  
  gl_create:"Crear meta", gl_cancel:"Cancelar",
  gl_name_ph:"Ej.: vacaciones", gl_deadline_none:"Sin fecha",
  gl_newdefault:"Mi meta", gl_kind_emergencia:"Colchón", gl_kind_libertad:"Libertad",
  ah_mas:"Más datos", ah_debes:"Lo que debes", ah_cuota:"Cuota al mes", ah_dia_cobro:"Día de cobro", ah_plazo:"Plazo", ah_meses:"meses", ah_entrada:"Entrada", ah_pago_final:"Pago final", ah_pagadas:"Ya pagadas", ah_objetivo:"Objetivo", ah_ya_ahorrado:"Ya ahorrado", ah_al_mes:"Al mes", ah_fecha:"Fecha límite", ah_icono:"Elegir icono",
  gl_contribute:"Aportar",
  gl_save:"Guardar cambios", gl_delete:"Borrar meta", gl_of:"de",
  gl_eta:"A tu ritmo ({x}/mes) la cumples en {when} 🟢",
  gl_eta_ok:"Vas bien 🟢 · faltan {x}", gl_eta_behind:"Necesitas {x}/mes para llegar a tiempo 🟠",
  gl_eta_reached:"🎉 ¡Conseguida!", gl_eta_overdue:"La fecha ya pasó 🟠 · ajústala",
  gl_celebrate:"🎉 ¡Meta «{name}» cumplida!",
  gm_levelup:"🎉 ¡Subiste al nivel {n}!", gm_badge_new:"🏅 Logro: {x}",
  gm_b_first_goal:"1ª meta cumplida", gm_b_first_underbudget:"1er mes bajo presupuesto", gm_b_first_reto:"1er reto completado", gm_b_streak_3:"Racha de 3 meses",
  gm_b_save_100:"100 € ahorrado", gm_b_save_500:"500 € ahorrado", gm_b_save_1000:"1.000 € ahorrado", gm_b_save_5000:"5.000 € ahorrado",
  sh_newdefault:"Grupo", sh_newgroup:"Nuevo grupo compartido", sh_groups_title:"Gastos a medias (viajes, eventos)", sh_name_ph:"Nombre (ej. Crucero)", sh_you:"Tú", sh_other_ph:"Otra persona (ej. Pareja)", sh_create:"Crear grupo", sh_cancel:"Cancelar",
  sh_empty_t:"Aún no hay grupos", sh_empty_d:"Crea un grupo para repartir gastos de un viaje, piso o evento con otras personas.",
  cv_title:"Aportación fija del hogar", cv_activar:"Aportación fija del hogar", cv_persona_ph:"Quién la pone", cv_texto_ph:"Texto de la transferencia (concepto u ordenante)", cv_cats:"Gastos sueltos que son del hogar", cv_save:"Guardar", cv_saved:"Guardado", cv_mes_title:"Hogar este mes", cv_gastos:"Gastos del hogar", cv_aporte:"Aportación", cv_aporte_de:"Pone {n}", cv_esperado:"{x} esperados, aún no ha llegado", cv_falta:"Faltan {x} por llegar", cv_coste:"Te cuesta a ti", cv_sobra:"Te sobran", cv_cubre:"Cubre el {p} %", cv_fuera:"Este mes no hay convivencia", cv_ajustes:"Ajustes", cv_cut_btn:"Recibos a medias", cv_cut_title:"Pasar recibos a medias al hogar", cv_cut_hint:"Desde el {desde} cuentan enteros y son del hogar. Lo de antes no cambia.", cv_cut_none:"No hay nada a medias", cv_cut_apply:"Aplicar", cv_cut_done:"Hecho. Se puede deshacer", cv_undo:"Deshacer", cv_undo_done:"Deshecho", cv_duda_q:"¿Es la aportación del hogar?", cv_duda_q_imp:"¿Es la aportación del hogar? Trae otro importe", cv_duda_si:"Sí, es la aportación", cv_duda_no:"No", cv_duda_si_done:"Apuntada como aportación del hogar", cv_prever:"Prever en Plan", cv_prever_quitar:"Quitar de Plan", cv_prever_done:"La aportación ya cuenta en el saldo previsto", cv_prever_off:"Quitada de Plan", cv_flujo_de:"Aportación hogar · {n}", cv_banco:"Banco donde entra", cv_copia_err:"No se pudo guardar la copia en la nube. ¿Cortar igualmente? Se puede deshacer", cv_copia_ok:"Copia guardada. Hecho, se puede deshacer", cv_grupo_cerrado:"Cerrado desde el {desde}: solo queda saldar lo pendiente", sh_people:"personas", sh_people_h:"Personas", sh_addperson_ph:"Añadir persona", sh_balances:"Quién debe a quién", sh_settled:"Todo saldado 🎉", sh_settled_short:"saldado", sh_pending:"{n} pago(s) pendiente(s)",
  sh_expenses:"Gastos del grupo", sh_noexp:"Aún no hay gastos. Añade el primero.", sh_paidby:"Pagó {who}", sh_addexp:"Añadir gasto", sh_exp:"Gasto", sh_exp_ph:"Concepto (ej. Cena)", sh_split:"¿Entre quién se reparte?",
  sh_back:"Grupos", sh_delgroup:"Borrar grupo", sh_delgroup_q:"¿Borrar este grupo y sus gastos?",
  gl_empty_t:"Aún no tienes metas", gl_first:"Crear mi primera meta", gl_empty_d:"Crea tu primera meta de ahorro y mira cómo se acerca cada mes.",
  // INC-0410 es: los avisos del alta y el estado del reparto también deben invalidar su revisión.
  rr_detect_t:"💰 Ingreso detectado: {x}", rr_detect_sub:"Recibido el {d}. Según tus reglas, este es el reparto:",
  rr_remainder:"Y te quedan {x} para gasto diario, sin tocar.",
  rr_apply:"Aplicar reparto", rr_dismiss:"Ahora no",
  rr_applied_ok:"✓ Reparto aplicado a tus metas",
  // INC-0410 es: límite para no invalidar textos ajenos al alta de reglas.
});
Object.assign(LANG.en,{
  tab_logros:"Achievements",
  
  gl_create:"Create goal", gl_cancel:"Cancel",
  gl_name_ph:"E.g. holidays", gl_deadline_none:"No date",
  gl_newdefault:"My goal", gl_kind_emergencia:"Safety net", gl_kind_libertad:"Freedom",
  ah_mas:"More details", ah_debes:"What you owe", ah_cuota:"Monthly instalment", ah_dia_cobro:"Payment day", ah_plazo:"Term", ah_meses:"months", ah_entrada:"Down payment", ah_pago_final:"Final payment", ah_pagadas:"Already paid", ah_objetivo:"Goal", ah_ya_ahorrado:"Already saved", ah_al_mes:"Per month", ah_fecha:"Deadline", ah_icono:"Choose icon",
  gl_contribute:"Add",
  gl_save:"Save changes", gl_delete:"Delete goal", gl_of:"of",
  gl_eta:"At your pace ({x}/mo) you'll hit it in {when} 🟢",
  gl_eta_ok:"On track 🟢 · {x} to go", gl_eta_behind:"You need {x}/mo to make it in time 🟠",
  gl_eta_reached:"🎉 Reached!", gl_eta_overdue:"Deadline has passed 🟠 · adjust it",
  gl_celebrate:"🎉 Goal “{name}” reached!",
  gm_levelup:"🎉 You reached level {n}!", gm_badge_new:"🏅 Achievement: {x}",
  gm_b_first_goal:"1st goal reached", gm_b_first_underbudget:"1st month under budget", gm_b_first_reto:"1st challenge done", gm_b_streak_3:"3-month streak",
  gm_b_save_100:"€100 saved", gm_b_save_500:"€500 saved", gm_b_save_1000:"€1,000 saved", gm_b_save_5000:"€5,000 saved",
  sh_newdefault:"Group", sh_newgroup:"New shared group", sh_groups_title:"Split expenses (trips, events)", sh_name_ph:"Name (e.g. Cruise)", sh_you:"You", sh_other_ph:"Other person (e.g. Partner)", sh_create:"Create group", sh_cancel:"Cancel",
  sh_empty_t:"No groups yet", sh_empty_d:"Create a group to split trip, flat or event expenses with others.",
  cv_title:"Fixed household contribution", cv_activar:"Fixed household contribution", cv_persona_ph:"Who pays it", cv_texto_ph:"Transfer text (reference or sender)", cv_cats:"One-off expenses that are household", cv_save:"Save", cv_saved:"Saved", cv_mes_title:"Household this month", cv_gastos:"Household expenses", cv_aporte:"Contribution", cv_aporte_de:"{n} pays", cv_esperado:"{x} expected, not in yet", cv_falta:"{x} still to come", cv_coste:"Your real cost", cv_sobra:"Left over", cv_cubre:"Covers {p} %", cv_fuera:"No shared home this month", cv_ajustes:"Settings", cv_cut_btn:"Split bills", cv_cut_title:"Move split bills to the household", cv_cut_hint:"From {desde} they count in full and belong to the household. Earlier months stay the same.", cv_cut_none:"Nothing is split", cv_cut_apply:"Apply", cv_cut_done:"Done. You can undo it", cv_undo:"Undo", cv_undo_done:"Undone", cv_duda_q:"Is this the household contribution?", cv_duda_q_imp:"Is this the household contribution? The amount differs", cv_duda_si:"Yes, it is", cv_duda_no:"No", cv_duda_si_done:"Marked as household contribution", cv_prever:"Plan for it", cv_prever_quitar:"Remove from Plan", cv_prever_done:"The contribution now counts in the projected balance", cv_prever_off:"Removed from Plan", cv_flujo_de:"Household contribution · {n}", cv_banco:"Bank it arrives in", cv_copia_err:"Could not save the cloud backup. Split anyway? You can undo it", cv_copia_ok:"Backup saved. Done, you can undo it", cv_grupo_cerrado:"Closed since {desde}: only the pending balance is left", sh_people:"people", sh_people_h:"People", sh_addperson_ph:"Add person", sh_balances:"Who owes whom", sh_settled:"All settled 🎉", sh_settled_short:"settled", sh_pending:"{n} payment(s) pending",
  sh_expenses:"Group expenses", sh_noexp:"No expenses yet. Add the first one.", sh_paidby:"Paid by {who}", sh_addexp:"Add expense", sh_exp:"Expense", sh_exp_ph:"What (e.g. Dinner)", sh_split:"Split between whom?",
  sh_back:"Groups", sh_delgroup:"Delete group", sh_delgroup_q:"Delete this group and its expenses?",
  gl_empty_t:"No goals yet", gl_first:"Create my first goal", gl_empty_d:"Create your first savings goal and watch it get closer each month.",
  // INC-0410 en: los avisos del alta y el estado del reparto también deben invalidar su revisión.
  rr_detect_t:"💰 Income detected: {x}", rr_detect_sub:"Received on {d}. Based on your rules, here's the split:",
  rr_remainder:"And {x} is left for daily spending, untouched.",
  rr_apply:"Apply split", rr_dismiss:"Not now",
  rr_applied_ok:"✓ Split applied to your goals",
  // INC-0410 en: límite para no invalidar textos ajenos al alta de reglas.
});
Object.assign(LANG.ca,{
  tab_logros:"Assoliments",
  
  gl_create:"Crea una meta", gl_cancel:"Cancel·la",
  gl_name_ph:"Ex.: vacances", gl_deadline_none:"Sense data",
  gl_newdefault:"La meva meta", gl_kind_emergencia:"Coixí", gl_kind_libertad:"Llibertat",
  ah_mas:"Més dades", ah_debes:"El que deus", ah_cuota:"Quota al mes", ah_dia_cobro:"Dia de cobrament", ah_plazo:"Termini", ah_meses:"mesos", ah_entrada:"Entrada", ah_pago_final:"Pagament final", ah_pagadas:"Ja pagades", ah_objetivo:"Objectiu", ah_ya_ahorrado:"Ja estalviat", ah_al_mes:"Al mes", ah_fecha:"Data límit", ah_icono:"Tria una icona",
  gl_contribute:"Aporta",
  gl_save:"Desa els canvis", gl_delete:"Esborra la meta", gl_of:"de",
  gl_eta:"Al teu ritme ({x}/mes) l'assoleixes el {when} 🟢",
  gl_eta_ok:"Vas bé 🟢 · falten {x}", gl_eta_behind:"Necessites {x}/mes per arribar a temps 🟠",
  gl_eta_reached:"🎉 Assolit!", gl_eta_overdue:"La data ja ha passat 🟠 · ajusta-la",
  gl_celebrate:"🎉 Meta «{name}» assolida!",
  gm_levelup:"🎉 Has pujat al nivell {n}!", gm_badge_new:"🏅 Assoliment: {x}",
  gm_b_first_goal:"1a meta assolida", gm_b_first_underbudget:"1r mes sota pressupost", gm_b_first_reto:"1r repte completat", gm_b_streak_3:"Ratxa de 3 mesos",
  gm_b_save_100:"100 € estalviats", gm_b_save_500:"500 € estalviats", gm_b_save_1000:"1.000 € estalviats", gm_b_save_5000:"5.000 € estalviats",
  sh_newdefault:"Grup", sh_newgroup:"Nou grup compartit", sh_groups_title:"Despeses a mitges (viatges, esdeveniments)", sh_name_ph:"Nom (ex. Creuer)", sh_you:"Tu", sh_other_ph:"Altra persona (ex. Parella)", sh_create:"Crea grup", sh_cancel:"Cancel·la",
  sh_empty_t:"Encara no hi ha grups", sh_empty_d:"Crea un grup per repartir despeses d'un viatge, pis o esdeveniment amb altres persones.",
  cv_title:"Aportació fixa de la llar", cv_activar:"Aportació fixa de la llar", cv_persona_ph:"Qui la posa", cv_texto_ph:"Text de la transferència (concepte o ordenant)", cv_cats:"Despeses soltes que són de la llar", cv_save:"Desa", cv_saved:"Desat", cv_mes_title:"Llar aquest mes", cv_gastos:"Despeses de la llar", cv_aporte:"Aportació", cv_aporte_de:"Posa {n}", cv_esperado:"{x} esperats, encara no ha arribat", cv_falta:"Falten {x} per arribar", cv_coste:"Et costa a tu", cv_sobra:"Et sobren", cv_cubre:"Cobreix el {p} %", cv_fuera:"Aquest mes no hi ha convivència", cv_ajustes:"Ajustos", cv_cut_btn:"Rebuts a mitges", cv_cut_title:"Passar rebuts a mitges a la llar", cv_cut_hint:"Des del {desde} compten sencers i són de la llar. El d'abans no canvia.", cv_cut_none:"No hi ha res a mitges", cv_cut_apply:"Aplica", cv_cut_done:"Fet. Es pot desfer", cv_undo:"Desfés", cv_undo_done:"Desfet", cv_duda_q:"És l'aportació de la llar?", cv_duda_q_imp:"És l'aportació de la llar? Porta un altre import", cv_duda_si:"Sí, és l'aportació", cv_duda_no:"No", cv_duda_si_done:"Anotada com a aportació de la llar", cv_prever:"Preveu-la al Pla", cv_prever_quitar:"Treu-la del Pla", cv_prever_done:"L'aportació ja compta al saldo previst", cv_prever_off:"Treta del Pla", cv_flujo_de:"Aportació llar · {n}", cv_banco:"Banc on entra", cv_copia_err:"No s'ha pogut desar la còpia al núvol. Tallar igualment? Es pot desfer", cv_copia_ok:"Còpia desada. Fet, es pot desfer", cv_grupo_cerrado:"Tancat des del {desde}: només queda saldar el pendent", sh_people:"persones", sh_people_h:"Persones", sh_addperson_ph:"Afegeix persona", sh_balances:"Qui deu a qui", sh_settled:"Tot saldat 🎉", sh_settled_short:"saldat", sh_pending:"{n} pagament(s) pendent(s)",
  sh_expenses:"Despeses del grup", sh_noexp:"Encara no hi ha despeses. Afegeix la primera.", sh_paidby:"Va pagar {who}", sh_addexp:"Afegeix despesa", sh_exp:"Despesa", sh_exp_ph:"Concepte (ex. Sopar)", sh_split:"Entre qui es reparteix?",
  sh_back:"Grups", sh_delgroup:"Esborra grup", sh_delgroup_q:"Esborrar aquest grup i les seves despeses?",
  gl_empty_t:"Encara no tens metes", gl_first:"Crea la meva primera meta", gl_empty_d:"Crea la teva primera meta d'estalvi i mira com s'acosta cada mes.",
  // INC-0410 ca: los avisos del alta y el estado del reparto también deben invalidar su revisión.
  rr_detect_t:"💰 Ingrés detectat: {x}", rr_detect_sub:"Rebut el {d}. Segons les teves regles, aquest és el repartiment:",
  rr_remainder:"I et queden {x} per a despesa diària, sense tocar.",
  rr_apply:"Aplica el repartiment", rr_dismiss:"Ara no",
  rr_applied_ok:"✓ Repartiment aplicat a les teves metes",
  // INC-0410 ca: límite para no invalidar textos ajenos al alta de reglas.
});
// --- Open Banking (Capa 2: el saldo real del banco) ---
Object.assign(LANG.es,{
  bank_section:"Bancos",
  bkp_t:"Conectar CaixaBank", bkp_sub:"Si entras por su app, la vuelta sale bloqueada. Hay que entrar por la web.",
  bkp_pc:"Desde un ordenador", bkp_pc_p:"Se conecta sin tocar nada: abre Fuvy allí y conéctalo.",
  bkp_movil:"En este móvil", bkp_1:"En los ajustes del móvil, busca la app de CaixaBank. En «Abrir de forma predeterminada», elige «En el navegador». Si solo hay un interruptor de abrir enlaces, apágalo.",
  bkp_2:"En tu navegador, abre caixabank.es y marca «Sitio para ordenador», al final del menú.",
  bkp_3:"Vuelve aquí, toca «Abrir el banco» y entra en la web con tu usuario y tu clave.",
  bkp_4:"Al firmar, abre tú la app de CaixaBank, firma y vuelve tú a la pestaña. No uses el enlace de la app.",
  bkp_fin:"Al terminar", bkp_fin_p:"Vuelve a poner «En la aplicación» y quita «Sitio para ordenador».",
  bkp_iphone:"En este iPhone", bkp_iphone_p:"Puedes probar a pedir el sitio para ordenador en el menú del navegador. Aún no lo hemos comprobado.",
  bkp_ok:"Abrir el banco", bkp_no:"Ahora no",
  bank_connect:"Conectar mi banco", bank_connecting:"Abriendo tu banco…",
  bank_connected:"Banco conectado ✓", bank_error:"No se pudo conectar el banco",
  bank_error_invalid:"Ese permiso ya se usó o caducó · vuelve a pulsar Reconectar y termina solo esa autorización",
  bank_error_busy:"Ya hay una autorización en marcha · termínala antes de abrir otra",
  bank_error_cartera:"La cartera ha cambiado · vuelve a pulsar en la que quieras conectar",
  bank_rate_limit:"Demasiados intentos. Prueba en un rato.",
  // SEC-01 (4.23.0): códigos cortos del bank-callback. El detalle crudo se queda en el servidor.
  bank_err_eb:"El banco rechazó la autorización · vuelve a intentarlo",
  bank_err_sin_code:"Faltó el código del banco · vuelve a pulsar Conectar y termina solo esa autorización",
  bank_err_state:"La autorización no cuadra · vuelve a pulsar Conectar desde la app",
  bank_err_sin_cuenta:"El banco no devolvió ninguna cuenta · revisa en el banco y vuelve a conectar",
  /* Antes esto era el aviso de un BLOQUEO. Desde el 2026-08-01 TR sí se puede conectar aquí y las
     dos integraciones conviven, así que el texto explica el reparto en vez de cerrar la puerta. */
  bp_tr_ob:"suma tus movimientos (el saldo lo sigue dando el bróker)",
  bank_syncfail:"No pude leer el saldo ahora. No reconectes: vuelve a intentarlo más tarde", bank_sync_sin_nube:"No he podido bajar tus datos de la nube, así que no he mirado el banco (para no repetir movimientos). Prueba en un momento", bank_none:"No tienes ningún banco conectado", bank_sync_ya:"Ya se están leyendo tus bancos", bank_sync_cola:"Actualizar queda en cola hasta que termine esta lectura", bank_auto_leyendo:"Leyendo {bank}…", bank_auto_leyendo_general:"Leyendo tus bancos…", bank_auto_actualizado:"{bank}: actualizado a las {hora}",
  bank_syncsoft:"{bank}: el banco no respondió ahora. No hace falta reconectar; inténtalo más tarde",
  // Resultado de «↻ Sincronizar bancos» (2026-07-26). Antes salía «🏦 CaixaBank: 1.234,56 €»:
  // un número suelto sin decir qué había pasado, que además solo enseñaba el PRIMER banco aunque
  // sincronizaras tres, y que llegaba acompañado de un segundo aviso con los movimientos nuevos.
  // Ahora es un solo mensaje y dice qué ha pasado.
  bank_upd_one:"✓ {bank} al día · {x}", bank_upd_puente:"✓ {bank} al día · su saldo llega con el bróker", bank_upd_puente_de:"✓ {bank}: saldo del bróker, leído {x}", bank_upd_sin_saldo:"{bank}: saldo no leído, el banco no lo ha dado", bank_upd_no_leido:"{bank}: no leído, el banco no ha respondido",
  bank_upd_mov1:"1 movimiento nuevo", bank_upd_movn:"{n} movimientos nuevos",
  sync_result_title:"Resultado de la sincronización", sync_result_close:"Cerrar",
  bank_expired_re:"permiso caducado · reconéctate",
  bank_nolink:"esta cuenta no ha llegado del banco. Vuelve a conectar.",
  bank_reconnect:"Reconectar",
  bank_pending:"Pendiente de autorizar en el banco",
  bank_neversync:"Aún sin sincronizar",
});
Object.assign(LANG.en,{
  bank_section:"Banks",
  bkp_t:"Connect CaixaBank", bkp_sub:"If you sign in through its app, coming back is blocked. You need to sign in on the web.",
  bkp_pc:"From a computer", bkp_pc_p:"It connects with nothing to change: open Fuvy there and connect it.",
  bkp_movil:"On this phone", bkp_1:"In your phone’s settings, find the CaixaBank app. Under “Open by default”, choose “In your browser”. If there’s only a switch for opening links, turn it off.",
  bkp_2:"In your browser, open caixabank.es and tick “Desktop site”, at the end of the menu.",
  bkp_3:"Come back here, tap “Open the bank” and sign in on the web with your username and password.",
  bkp_4:"When it’s time to sign, open the CaixaBank app yourself, sign and switch back to the tab yourself. Don’t use the app’s link.",
  bkp_fin:"When you’re done", bkp_fin_p:"Set “In the app” again and untick “Desktop site”.",
  bkp_iphone:"On this iPhone", bkp_iphone_p:"You can try asking for the desktop website in the browser’s menu. We haven’t checked it yet.",
  bkp_ok:"Open the bank", bkp_no:"Not now",
  bank_connect:"Connect my bank", bank_connecting:"Opening your bank…",
  bank_connected:"Bank connected ✓", bank_error:"Couldn't connect the bank",
  bank_error_invalid:"That permission was already used or expired · tap Reconnect again and finish only that one authorization",
  bank_error_busy:"An authorization is already in progress · finish it before opening another",
  bank_error_cartera:"The wallet has changed · tap again in the one you want to connect",
  bank_rate_limit:"Too many attempts. Try again in a little while.",
  bank_err_eb:"The bank rejected the authorization · try again",
  bank_err_sin_code:"The bank code was missing · tap Connect again and finish only that authorization",
  bank_err_state:"That authorization doesn't match · tap Connect again from the app",
  bank_err_sin_cuenta:"The bank returned no account · check at the bank and reconnect",
  bp_tr_ob:"adds your transactions (the balance still comes from the broker)",
  bank_syncfail:"I couldn't read the bank balance now. Do not reconnect; try again later", bank_sync_sin_nube:"I couldn't fetch your data from the cloud, so I didn't check the bank (to avoid repeating transactions). Try again in a moment", bank_none:"No bank connected", bank_sync_ya:"Your banks are already being read", bank_sync_cola:"Refresh queued until this reading finishes", bank_auto_leyendo:"Reading {bank}…", bank_auto_leyendo_general:"Reading your banks…", bank_auto_actualizado:"{bank}: updated at {hora}",
  bank_syncsoft:"{bank}: the bank didn't answer just now. No need to reconnect; try again later",
  bank_upd_one:"✓ {bank} up to date · {x}", bank_upd_puente:"✓ {bank} up to date · its balance comes with the broker", bank_upd_puente_de:"✓ {bank}: balance from the broker, read {x}", bank_upd_sin_saldo:"{bank}: balance not read, the bank did not send it", bank_upd_no_leido:"{bank}: not read, the bank did not answer",
  bank_upd_mov1:"1 new transaction", bank_upd_movn:"{n} new transactions",
  sync_result_title:"Sync results", sync_result_close:"Close",
  bank_expired_re:"consent expired · reconnect",
  bank_nolink:"this account didn't come through from the bank. Reconnect.",
  bank_reconnect:"Reconnect",
  bank_pending:"Pending authorization at the bank",
  bank_neversync:"Not synced yet",
});
Object.assign(LANG.ca,{
  bank_section:"Bancs",
  bkp_t:"Connecta CaixaBank", bkp_sub:"Si entres per la seva app, la tornada surt bloquejada. Cal entrar pel web.",
  bkp_pc:"Des d’un ordinador", bkp_pc_p:"Es connecta sense tocar res: obre-hi Fuvy i connecta’l.",
  bkp_movil:"En aquest mòbil", bkp_1:"A la configuració del mòbil, busca l’app de CaixaBank. A «Obre de manera predeterminada», tria «Al navegador». Si només hi ha un interruptor d’obrir enllaços, apaga’l.",
  bkp_2:"Al teu navegador, obre caixabank.es i marca «Lloc web per a ordinador», al final del menú.",
  bkp_3:"Torna aquí, toca «Obre el banc» i entra al web amb el teu usuari i la teva clau.",
  bkp_4:"En signar, obre tu l’app de CaixaBank, signa i torna tu a la pestanya. No facis servir l’enllaç de l’app.",
  bkp_fin:"En acabar", bkp_fin_p:"Torna a posar «A l’aplicació» i treu «Lloc web per a ordinador».",
  bkp_iphone:"En aquest iPhone", bkp_iphone_p:"Pots provar de demanar el lloc web per a ordinador al menú del navegador. Encara no ho hem comprovat.",
  bkp_ok:"Obre el banc", bkp_no:"Ara no",
  bank_connect:"Connecta el meu banc", bank_connecting:"Obrint el teu banc…",
  bank_connected:"Banc connectat ✓", bank_error:"No s'ha pogut connectar el banc",
  bank_error_invalid:"Aquest permís ja s'ha usat o ha caducat · torna a prémer Reconnecta i acaba només aquesta autorització",
  bank_error_busy:"Ja hi ha una autorització en marxa · acaba-la abans d'obrir-ne una altra",
  bank_error_cartera:"La cartera ha canviat · torna a prémer a la que vulguis connectar",
  bank_rate_limit:"Massa intents. Torna-ho a provar d'aquí a una estona.",
  bank_err_eb:"El banc ha rebutjat l'autorització · torna-ho a provar",
  bank_err_sin_code:"Ha faltat el codi del banc · torna a prémer Connecta i acaba només aquesta autorització",
  bank_err_state:"L'autorització no encaixa · torna a prémer Connecta des de l'app",
  bank_err_sin_cuenta:"El banc no ha tornat cap compte · revisa al banc i torna a connectar",
  bp_tr_ob:"suma els teus moviments (el saldo el continua donant el broker)",
  bank_syncfail:"No he pogut llegir el saldo ara. No reconnectis; torna-ho a provar més tard", bank_sync_sin_nube:"No he pogut baixar les teves dades del núvol, així que no he mirat el banc (per no repetir moviments). Prova-ho d'aquí a un moment", bank_none:"No tens cap banc connectat", bank_sync_ya:"Ja s'estan llegint els teus bancs", bank_sync_cola:"Actualitzar queda en cua fins que acabi aquesta lectura", bank_auto_leyendo:"Llegint {bank}…", bank_auto_leyendo_general:"Llegint els teus bancs…", bank_auto_actualizado:"{bank}: actualitzat a les {hora}",
  bank_syncsoft:"{bank}: el banc no ha respost ara. No cal reconnectar; torna-ho a provar més tard",
  bank_upd_one:"✓ {bank} al dia · {x}", bank_upd_puente:"✓ {bank} al dia · el saldo arriba amb el broker", bank_upd_puente_de:"✓ {bank}: saldo del broker, llegit {x}", bank_upd_sin_saldo:"{bank}: saldo no llegit, el banc no l'ha donat", bank_upd_no_leido:"{bank}: no llegit, el banc no ha respost",
  bank_upd_mov1:"1 moviment nou", bank_upd_movn:"{n} moviments nous",
  sync_result_title:"Resultat de la sincronització", sync_result_close:"Tanca",
  bank_expired_re:"permís caducat · reconnecta't",
  bank_nolink:"aquest compte no ha arribat del banc. Torna a connectar.",
  bank_reconnect:"Reconnecta",
  bank_pending:"Pendent d'autoritzar al banc",
  bank_neversync:"Encara sense sincronitzar",
});
// --- Privacidad in-app (2026-07-17: antes abría privacy.html en _blank → «muy arriba» bajo el
// notch y «cuesta tirar para atrás». Ahora es un panel dentro de la app, con safe-area y gesto atrás). ---
Object.assign(LANG.es,{
  pv_title:"Privacidad y datos", pv_updated:"Última actualización: 15 jul 2026 · Fuvy (Juanjo Ávila)",
  pv_s1_h:"Qué datos guardamos",
  pv_s1:["Tu cartera: cuentas, inversiones, deudas, presupuesto y ajustes (en el móvil y, si inicias sesión, en Supabase).","Gastos: importe, comercio, categoría y fecha.","Conexiones bancarias: estado del enlace Open Banking y tokens de sesión cifrados. No guardamos la contraseña del banco.","MyInvestor: tokens de sesión cifrados tras conectar. La contraseña solo se usa al entrar y no se almacena.","Telemetría mínima (opcional): versión, plataforma y errores — sin datos financieros."],
  pv_s2_h:"Dónde se alojan",
  pv_s2:"Tus datos se guardan en la UE y solo tú puedes leerlos. Los extractos se leen en el móvil y no se suben.",
  pv_s3_h:"Tus derechos",
  pv_s3:["Acceso y portabilidad: todos tus datos se ven dentro de la app. Ajustes → Copia de seguridad guarda una copia diaria que puedes restaurar, y Ajustes → Descargar mis datos genera un fichero JSON completo (sin contraseñas ni tokens).","Supresión: Ajustes → Tu cuenta → Borrar mi cuenta (pide contraseña). Borra tu usuario y todos sus datos.","Rectificación: puedes editar cualquier dato dentro de la app."],
  pv_s4_h:"Contacto",
  pv_s4:"Para dudas sobre privacidad: juanjo.avila.chavero@gmail.com",
});
Object.assign(LANG.en,{
  pv_title:"Privacy & data", pv_updated:"Last updated: 15 Jul 2026 · Fuvy (Juanjo Ávila)",
  pv_s1_h:"What we store",
  pv_s1:["Your portfolio: accounts, investments, debts, budget and settings (on the phone and, if you sign in, in Supabase).","Expenses: amount, merchant, category and date.","Bank connections: Open Banking link status and encrypted session tokens. We never store your bank password.","MyInvestor: encrypted session tokens after connecting. The password is only used to sign in and is not stored.","Minimal telemetry (optional): version, platform and errors — no financial data."],
  pv_s2_h:"Where it lives",
  pv_s2:"Your data is stored in the EU and only you can read it. Statements are read on the phone and never uploaded.",
  pv_s3_h:"Your rights",
  pv_s3:["Access & portability: all your data can be seen inside the app. Settings → Backup keeps a daily copy you can restore, and Settings → Download my data builds a full JSON file (no passwords or tokens).","Erasure: Settings → Your account → Delete my account (asks for password). Removes your user and all its data.","Rectification: you can edit any data inside the app."],
  pv_s4_h:"Contact",
  pv_s4:"Privacy questions: juanjo.avila.chavero@gmail.com",
});
Object.assign(LANG.ca,{
  pv_title:"Privacitat i dades", pv_updated:"Última actualització: 15 jul 2026 · Fuvy (Juanjo Ávila)",
  pv_s1_h:"Quines dades desem",
  pv_s1:["La teva cartera: comptes, inversions, deutes, pressupost i ajustos (al mòbil i, si inicies sessió, a Supabase).","Despeses: import, comerç, categoria i data.","Connexions bancàries: estat de l'enllaç Open Banking i tokens de sessió xifrats. No desem la contrasenya del banc.","MyInvestor: tokens de sessió xifrats després de connectar. La contrasenya només s'usa en entrar i no es desa.","Telemetria mínima (opcional): versió, plataforma i errors — sense dades financeres."],
  pv_s2_h:"On s'allotgen",
  pv_s2:"Les teves dades es desen a la UE i només tu les pots llegir. Els extractes es llegeixen al mòbil i no es pugen.",
  pv_s3_h:"Els teus drets",
  pv_s3:["Accés i portabilitat: totes les teves dades es veuen dins de l'app. Configuració → Còpia de seguretat en desa una còpia diària que pots restaurar, i Configuració → Descarrega les meves dades genera un fitxer JSON complet (sense contrasenyes ni tokens).","Supressió: Configuració → El teu compte → Esborra el meu compte (demana contrasenya). Esborra el teu usuari i totes les dades.","Rectificació: pots editar qualsevol dada dins de l'app."],
  pv_s4_h:"Contacte",
  pv_s4:"Dubtes sobre privacitat: juanjo.avila.chavero@gmail.com",
});
// --- Términos de uso in-app + casilla del alta (lista de salida fila 5, 12/12/2026). El texto es un
// BORRADOR hasta que lo revise un gestor (docs/legal-borrador.md): se dice en la propia pantalla para
// no presentarlo como definitivo. Mismo formato que pv_* para que el panel sea el mismo. ---
Object.assign(LANG.es,{
  tm_title:"Términos de uso", tm_updated:"BORRADOR pendiente de revisión legal · 12 dic 2026",
  tm_s1_h:"Qué es Fuvy",
  tm_s1:"Una app para ordenar tu dinero: cuentas, gastos, deudas, metas e inversiones. No es un banco ni da asesoramiento financiero; las decisiones son tuyas.",
  tm_s2_h:"Tu cuenta",
  tm_s2:["Eres responsable de tu correo y tu contraseña.","Los datos que apuntas o conectas son tuyos y puedes borrarlos cuando quieras desde Ajustes."],
  tm_s3_h:"Límites",
  tm_s3:"Los saldos y precios dependen de tu banco y de terceros, y pueden llegar tarde o incompletos. Compruébalos antes de decidir algo importante.",
  tm_s4_h:"Cambios",
  tm_s4:"Si estos términos cambian, lo verás en la app antes de que se apliquen.",
  au_accept_a:"Acepto los ", au_accept_terms:"términos de uso", au_accept_b:" y la ", au_accept_priv:"política de privacidad", au_accept_need:"Acepta los términos y la privacidad para crear la cuenta.",
});
Object.assign(LANG.en,{
  tm_title:"Terms of use", tm_updated:"DRAFT pending legal review · 12 Dec 2026",
  tm_s1_h:"What Fuvy is",
  tm_s1:"An app to keep your money in order: accounts, expenses, debts, goals and investments. It is not a bank and gives no financial advice; the decisions are yours.",
  tm_s2_h:"Your account",
  tm_s2:["You are responsible for your email and password.","The data you enter or connect is yours and you can delete it at any time from Settings."],
  tm_s3_h:"Limits",
  tm_s3:"Balances and prices depend on your bank and on third parties, and may arrive late or incomplete. Check them before any important decision.",
  tm_s4_h:"Changes",
  tm_s4:"If these terms change, you will see it in the app before they apply.",
  au_accept_a:"I accept the ", au_accept_terms:"terms of use", au_accept_b:" and the ", au_accept_priv:"privacy policy", au_accept_need:"Accept the terms and privacy to create the account.",
});
Object.assign(LANG.ca,{
  tm_title:"Termes d'ús", tm_updated:"ESBORRANY pendent de revisió legal · 12 des 2026",
  tm_s1_h:"Què és Fuvy",
  tm_s1:"Una app per ordenar els teus diners: comptes, despeses, deutes, metes i inversions. No és un banc ni dona assessorament financer; les decisions són teves.",
  tm_s2_h:"El teu compte",
  tm_s2:["Ets responsable del teu correu i la teva contrasenya.","Les dades que apuntes o connectes són teves i les pots esborrar quan vulguis des de Configuració."],
  tm_s3_h:"Límits",
  tm_s3:"Els saldos i preus depenen del teu banc i de tercers, i poden arribar tard o incomplets. Comprova'ls abans de decidir res important.",
  tm_s4_h:"Canvis",
  tm_s4:"Si aquests termes canvien, ho veuràs a l'app abans que s'apliquin.",
  au_accept_a:"Accepto els ", au_accept_terms:"termes d'ús", au_accept_b:" i la ", au_accept_priv:"política de privacitat", au_accept_need:"Accepta els termes i la privacitat per crear el compte.",
});
// --- Open Banking · sección "Mis bancos" (multibanco) ---
Object.assign(LANG.es,{
  bp_title:"Mis bancos",
  bp_manage:"Gestionar mis bancos",
  mb_connect:"Conectar", mb_other:"Otro banco", mb_sec_cuentas:"Cuentas", mb_sec_inv:"Inversiones", mb_sec_huerf:"Sin cuentas en Cartera", mb_quitar_conex:"Quitar conexión", mb_vacio:"Aún no hay nada conectado",
  bk_sin_saldo:"sin saldo", mb_st_dead:"Permiso caducado", mb_st_dead_c:"● Caducado", mb_st_ses:"Sesión caducada", mb_st_off:"Sin conectar", mb_st_off_c:"● Sin conectar", mb_st_ok:"● Al día", mb_renew:"Renovar", mb_renew_long:"Renovar permiso",
  mb_last:"Último saldo {x}", mb_quitar:"Quitar {bank}", mb_rev_csv:"Oro y acciones (CSV)", mb_refresh_aria:"Actualizar",
  mb_rel_now:"ahora", mb_rel_min:"hace {n} min", mb_rel_h:"hace {n} h", mb_rel_ayer:"ayer", mb_rel_d:"hace {n} días",
  mb_left_0:"caduca hoy", mb_left_1:"caduca mañana", mb_left_d:"caduca en {n} días", mb_dead_1:"caducó ayer", mb_dead_d:"caducó hace {n} días",
  cx_renewed:"{bank} renovado", cx_connected:"{bank} conectado",
  bp_add:"Conectar un banco",
  bp_hist_pickbank:"Elige qué banco consultar. De entrada están marcados solo los bancos de gasto diario.",
  bp_hist_btn:"Importar histórico", bp_hist_title:"Importar histórico", bp_hist_sub:"Trae los últimos meses de {banks} a Gastos. Los recibos fijos, solo si los marcas.", bp_hist_m:"{n} mes(es)", bp_hist_search:"Buscar movimientos", bp_hist_searching:"Buscando…", bp_hist_none:"No hay movimientos nuevos en ese periodo (o ya están todos apuntados). Recuerda: el banco solo deja ver ~90 días.", bp_hist_all_logged:"Cuentas compartidas por {bank}: {accounts}. Movimientos entregados: {n}, todos ya apuntados. Si falta otra cuenta, vuelve a conectar el banco y selecciónala; si aun así no aparece, el banco no la está compartiendo con Fuvy.", bp_hist_view_logged:"Verlos en Gastos", bp_hist_found:"{n} movimientos · marca y elige destino", bp_hist_notcard:"no es tarjeta", bp_hist_import:"Importar {n}", bp_hist_done:"✓ {n} importados", bp_hist_as_gasto:"🛒 Gasto", bp_hist_as_recibo:"🧾 Recibo", bp_hist_as_ingreso:"💰 Ingreso", bp_hist_recibo:"Recibo", bp_hist_done_g:"✓ {n} en Gastos", bp_hist_done_i:"✓ {n} ingresos", bp_hist_done_r:"✓ {n} recibos", bp_hist_dup:"ya está en tu Plan · se cuenta una sola vez",
  bp_hist_nuevos:"nuevos", bp_hist_repes:"repetidos", bp_hist_dupexist:"ya lo tienes apuntado (mismo día e importe)", bp_hist_dupmaybe:"puede que ya lo tengas (mismo importe, fecha cercana)",
  bp_hist_esrecibo:"es tu recibo «{name}»: se verá en Gastos sin contarse dos veces",
  bp_hist_quizarecibo:"parece tu recibo «{name}»: se verá en Gastos sin contarse dos veces",
  bp_hist_suggest_recibo:"¿Es un recibo mensual? Márcalo como Recibo si quieres crear el fijo.",
  bp_hist_bank_unknown:"Banco",
  bp_hist_trunc:"El banco no ha devuelto todo el periodo pedido (tope ~90 días o truncado). Revisa las fechas más antiguas.",
  bank_read_reconnect:"{bank}: falta completar la conexión. Abre Ajustes → Mis bancos para revisarla.",
  bank_read_rate:"{bank}: se alcanzó el límite temporal de lectura. No reconectes; vuelve a buscar dentro de unas 6 horas.",
  bank_read_timeout:"{bank}: el banco ha tardado demasiado en entregar los movimientos. Lo recibido y lo guardado se conservan. Vuelve a sincronizar para reintentarlo.",
  bank_read_balance:"{bank}: no se ha podido actualizar algún saldo. Se conserva el anterior.",
  bank_read_partial:"{bank}: la descarga está incompleta. Lo recibido se conserva, pero pueden faltar movimientos.",
  bank_read_interrupted:"{bank}: el banco o la conexión no han dejado terminar la lectura. Tus movimientos guardados siguen disponibles. Vuelve a sincronizar para reintentarlo.",
  bank_read_limited:"{bank}: faltan movimientos del periodo pedido porque la descarga alcanzó el tope. Lo recibido y lo guardado se conservan. Usa Importar histórico para buscar los que faltan.",
  bank_read_pending:"{bank}: quedan movimientos antiguos por descargar. Vuelve a sincronizar para continuar; lo que ya tienes sigue guardado.",
  bank_read_empty:"{bank}: el banco ha devuelto 0 movimientos para ese periodo.",
  bank_read_retry:"No se han podido consultar los movimientos. Comprueba la conexión y vuelve a buscar.",
  bank_gap_cap:"{bank}: más de 90 días sin sincronizar. La conexión con el banco solo entrega los últimos 90 días; lo anterior no está disponible por esta vía.",
  bp_hist_sign:"En {banks} casi todo llega como ingreso: revisa el signo antes de importar.",
  bp_hist_more:"Ver {n} más…",
  bp_hist_confirm_fijos:"¿Crear {n} recibo(s) fijo(s)?",
  bp_hist_confirm_fijos_sub:"Se restarán todos los meses, también hacia atrás. Si solo quieres apuntar este cobro una vez, déjalo como Gasto.",
  bp_hist_confirm_fijos_ok:"Crear recibos fijos",
  bp_hist_no_ack:"La nube no ha confirmado ningún movimiento: no se ha guardado el lote. Prueba otra vez con conexión.",
  bp_hist_skip_dup:"{n} ya estaban y no se han tocado",
  bp_hist_offline:"Sin nube: solo en este móvil (al sincronizar pueden chocar)",
  bp_hist_undo_btn:"↶ Deshacer la última importación",
  bp_hist_undo_title:"¿Deshacer la última importación?",
  bp_hist_undo_sub:"Se quitan los movimientos y los recibos de ese lote. Los que ya tenías antes no se tocan.",
  bp_hist_undo_ok:"Deshacer",
  bp_hist_undo_done:"✓ Importación deshecha",
  bp_hist_undo_empty:"No hay una importación reciente que deshacer.",
  bp_hist_undo_local_only:"Quitado en el móvil. En la nube no había ids confirmados: no se ha borrado nada allí.",
  bp_hist_undo_cloud_fail:"Quitado en el móvil, pero la nube no ha confirmado el borrado. Si vuelven a aparecer, vuelve a deshacer con conexión.",
  bp_hist_f_all:"Todos", bp_hist_f_gastos:"🛒 Gastos", bp_hist_f_ingresos:"💰 Ingresos", bp_hist_f_allmonths:"Todos los meses",
  bp_hist_nofilter:"Ningún movimiento con este filtro. Prueba a quitar alguno.",
  bp_summary_n:"{n} conectados", bp_summary_n_one:"1 conectado", bp_summary_exp:"{n} caducados", bp_summary_exp_one:"1 caducado", bp_summary_none:"Ninguno",
  bp_summary_tr_dead:"Trade Republic desconectado",
  exp_pull_invalid:"No se pudo completar la descarga. Lo guardado se conserva; vuelve a intentarlo.",
  st_ver_web:"web v{v}", st_ver_both:"web v{w} · app {a}",
  bp_search:"Buscar banco…", bp_loading:"Cargando bancos…", bp_noresults:"Ningún banco coincide.",
  bp_syncing:"Actualizando…",
  bp_st_pending:"pendiente", bp_st_expired:"caducado", bp_st_noacct:"sin cuentas",
  bp_noacct_help:"Autorizaste el banco pero no llegó ninguna cuenta. En modo restringido, Enable Banking solo trae las cuentas que has dado de alta en su panel de control. Entra en el panel de Enable Banking, enlaza (whitelistea) esta cuenta y pulsa «Volver a intentar».",
  bp_retry_link:"Volver a intentar", bp_naccts:"{n} cuentas",
  bp_removed:"{bank} quitado · puedes reconectarlo cuando quieras",
  bp_removed_acc:"{bank} quitado · su cuenta sale de Cartera. Sus movimientos se quedan todos en Gastos",
  bp_rm_title:"¿Quitar {bank}?",
  bp_rm_sub:"Sus movimientos no se borran. Eliges si siguen contando en el gasto del mes.",
  bp_rm_keep:"Que sigan contando",
  bp_rm_keep_sub:"Solo se corta la conexión.",
  bp_rm_sub_diario:"Es tu banco del día a día: sus compras cuentan siempre. Sus movimientos no se borran.",
  bp_rm_keep_diario_sub:"Solo se corta la conexión. Para que dejen de contar, cambia tu cuenta del día a día en Patrimonio.",
  bp_rm_stop:"Que dejen de contar",
  bp_rm_stop_sub:"Salen del gasto del mes, también de los meses pasados.",
});
Object.assign(LANG.en,{
  bp_title:"My banks",
  bp_manage:"Manage my banks",
  mb_connect:"Connect", mb_other:"Other bank", mb_sec_cuentas:"Accounts", mb_sec_inv:"Investments", mb_sec_huerf:"No accounts in Portfolio", mb_quitar_conex:"Remove connection", mb_vacio:"Nothing connected yet",
  bk_sin_saldo:"no balance", mb_st_dead:"Consent expired", mb_st_dead_c:"● Expired", mb_st_ses:"Session expired", mb_st_off:"Not connected", mb_st_off_c:"● Not connected", mb_st_ok:"● Up to date", mb_renew:"Renew", mb_renew_long:"Renew consent",
  mb_last:"Last balance {x}", mb_quitar:"Remove {bank}", mb_rev_csv:"Gold and stocks (CSV)", mb_refresh_aria:"Refresh",
  mb_rel_now:"just now", mb_rel_min:"{n} min ago", mb_rel_h:"{n} h ago", mb_rel_ayer:"yesterday", mb_rel_d:"{n} days ago",
  mb_left_0:"expires today", mb_left_1:"expires tomorrow", mb_left_d:"expires in {n} days", mb_dead_1:"expired yesterday", mb_dead_d:"expired {n} days ago",
  cx_renewed:"{bank} renewed", cx_connected:"{bank} connected",
  bp_add:"Connect a bank",
  bp_hist_pickbank:"Choose which bank to query. Initially, only daily-spending banks are selected.",
  bp_hist_btn:"Import history", bp_hist_title:"Import history", bp_hist_sub:"Brings recent months from {banks} into Spending. Recurring bills only if you mark them.", bp_hist_m:"{n} month(s)", bp_hist_search:"Find transactions", bp_hist_searching:"Searching…", bp_hist_none:"No new transactions in that period (or they're all logged already). Remember: the bank only shows ~90 days.", bp_hist_all_logged:"Accounts shared by {bank}: {accounts}. Transactions supplied: {n}, all already logged. If another account is missing, reconnect the bank and select it; if it still does not appear, the bank is not sharing it with Fuvy.", bp_hist_view_logged:"View them in Spending", bp_hist_found:"{n} transactions · check and pick destination", bp_hist_notcard:"not a card purchase", bp_hist_import:"Import {n}", bp_hist_done:"✓ {n} imported", bp_hist_as_gasto:"🛒 Spend", bp_hist_as_recibo:"🧾 Bill", bp_hist_as_ingreso:"💰 Income", bp_hist_recibo:"Bill", bp_hist_done_g:"✓ {n} in Spending", bp_hist_done_i:"✓ {n} income", bp_hist_done_r:"✓ {n} bills", bp_hist_dup:"already in your Plan · counted once",
  bp_hist_nuevos:"new", bp_hist_repes:"repeated", bp_hist_dupexist:"already logged (same day & amount)", bp_hist_dupmaybe:"you may already have it (same amount, nearby date)",
  bp_hist_esrecibo:"this is your bill “{name}”: it will show in Spending without counting twice",
  bp_hist_quizarecibo:"this looks like your bill “{name}”: it will show in Spending without counting twice",
  bp_hist_suggest_recibo:"Is this a monthly bill? Mark it as Bill if you want to create the fixed charge.",
  bp_hist_bank_unknown:"Bank",
  bp_hist_trunc:"The bank didn't return the full period you asked for (~90-day cap or truncated). Check the oldest dates.",
  bank_read_reconnect:"{bank}: the connection needs to be completed. Open Settings → My banks to review it.",
  bank_read_rate:"{bank}: the temporary read limit was reached. Do not reconnect; search again in about 6 hours.",
  bank_read_timeout:"{bank}: the bank took too long to return transactions. Received and saved transactions are kept. Sync again to retry.",
  bank_read_balance:"{bank}: some balances could not be updated. Previous balances are kept.",
  bank_read_partial:"{bank}: the download is incomplete. Received transactions are kept, but some may be missing.",
  bank_read_interrupted:"{bank}: the bank or connection stopped the download before it finished. Your saved transactions are still available. Sync again to retry.",
  bank_read_limited:"{bank}: transactions from the requested period are missing because the download reached its limit. Received and saved transactions are kept. Use Import history to look for the missing ones.",
  bank_read_pending:"{bank}: older transactions still need to be downloaded. Sync again to continue; what you already have stays saved.",
  bank_read_empty:"{bank}: the bank returned 0 transactions for that period.",
  bank_read_retry:"Transactions could not be retrieved. Check your connection and search again.",
  bank_gap_cap:"{bank}: more than 90 days without syncing. The bank connection only provides the last 90 days; anything older is not available this way.",
  bp_hist_sign:"On {banks} almost everything arrives as income: check the sign before importing.",
  bp_hist_more:"Show {n} more…",
  bp_hist_confirm_fijos:"Create {n} fixed bill(s)?",
  bp_hist_confirm_fijos_sub:"They will be deducted every month, including past months. If you only want this charge once, leave it as Spending.",
  bp_hist_confirm_fijos_ok:"Create fixed bills",
  bp_hist_no_ack:"The cloud did not confirm any transaction: the batch was not saved. Try again when online.",
  bp_hist_skip_dup:"{n} were already there and were left untouched",
  bp_hist_offline:"Offline: only on this phone (they may clash when you sync)",
  bp_hist_undo_btn:"↶ Undo last import",
  bp_hist_undo_title:"Undo the last import?",
  bp_hist_undo_sub:"Removes that batch’s transactions and bills. Ones you already had stay put.",
  bp_hist_undo_ok:"Undo",
  bp_hist_undo_done:"✓ Import undone",
  bp_hist_undo_empty:"There’s no recent import to undo.",
  bp_hist_undo_local_only:"Removed on the phone. No confirmed cloud ids: nothing was deleted there.",
  bp_hist_undo_cloud_fail:"Removed on this phone, but the cloud did not confirm the deletion. If they come back, undo again while online.",
  bp_hist_f_all:"All", bp_hist_f_gastos:"🛒 Spending", bp_hist_f_ingresos:"💰 Income", bp_hist_f_allmonths:"All months",
  bp_hist_nofilter:"No transactions match this filter. Try removing one.",
  bp_summary_n:"{n} connected", bp_summary_n_one:"1 connected", bp_summary_exp:"{n} expired", bp_summary_exp_one:"1 expired", bp_summary_none:"None",
  bp_summary_tr_dead:"Trade Republic disconnected",
  exp_pull_invalid:"The download could not be completed. Saved transactions are kept; please try again.",
  st_ver_web:"web v{v}", st_ver_both:"web v{w} · app {a}",
  bp_search:"Search bank…", bp_loading:"Loading banks…", bp_noresults:"No bank matches.",
  bp_syncing:"Refreshing…",
  bp_st_pending:"pending", bp_st_expired:"expired", bp_st_noacct:"no accounts",
  bp_noacct_help:"You authorised the bank but no account came through. In restricted mode, Enable Banking only returns accounts you've registered in its control panel. Open the Enable Banking panel, link (whitelist) this account and tap «Try again».",
  bp_retry_link:"Try again", bp_naccts:"{n} accounts",
  bp_removed:"{bank} removed · you can reconnect it whenever you want",
  bp_removed_acc:"{bank} removed · its account leaves Wallet. All its transactions stay in Expenses",
  bp_rm_title:"Remove {bank}?",
  bp_rm_sub:"Its transactions aren't deleted. You choose whether they keep counting towards this month's spending.",
  bp_rm_keep:"Keep them counting",
  bp_rm_keep_sub:"Only the connection is cut.",
  bp_rm_sub_diario:"This is your everyday bank: its purchases always count. Its transactions aren't deleted.",
  bp_rm_keep_diario_sub:"Only the connection is cut. To stop them counting, change your everyday account in Net worth.",
  bp_rm_stop:"Stop them counting",
  bp_rm_stop_sub:"They leave this month's spending, and past months too.",
});
Object.assign(LANG.ca,{
  bp_title:"Els meus bancs",
  bp_manage:"Gestiona els meus bancs",
  mb_connect:"Connecta", mb_other:"Un altre banc", mb_sec_cuentas:"Comptes", mb_sec_inv:"Inversions", mb_sec_huerf:"Sense comptes a Cartera", mb_quitar_conex:"Treu la connexió", mb_vacio:"Encara no hi ha res connectat",
  bk_sin_saldo:"sense saldo", mb_st_dead:"Permís caducat", mb_st_dead_c:"● Caducat", mb_st_ses:"Sessió caducada", mb_st_off:"Sense connectar", mb_st_off_c:"● Sense connectar", mb_st_ok:"● Al dia", mb_renew:"Renova", mb_renew_long:"Renova el permís",
  mb_last:"Últim saldo {x}", mb_quitar:"Treu {bank}", mb_rev_csv:"Or i accions (CSV)", mb_refresh_aria:"Actualitza",
  mb_rel_now:"ara", mb_rel_min:"fa {n} min", mb_rel_h:"fa {n} h", mb_rel_ayer:"ahir", mb_rel_d:"fa {n} dies",
  mb_left_0:"caduca avui", mb_left_1:"caduca demà", mb_left_d:"caduca d'aquí a {n} dies", mb_dead_1:"va caducar ahir", mb_dead_d:"va caducar fa {n} dies",
  cx_renewed:"{bank} renovat", cx_connected:"{bank} connectat",
  bp_add:"Connecta un banc",
  bp_hist_pickbank:"Tria quin banc vols consultar. D'entrada, només estan marcats els bancs de despesa diària.",
  bp_hist_btn:"Importar històric", bp_hist_title:"Importar històric", bp_hist_sub:"Porta els últims mesos de {banks} a Despeses. Els rebuts fixos, només si els marques.", bp_hist_m:"{n} mes(os)", bp_hist_search:"Cerca moviments", bp_hist_searching:"Cercant…", bp_hist_none:"No hi ha moviments nous en aquest període (o ja estan tots apuntats). Recorda: el banc només deixa veure ~90 dies.", bp_hist_all_logged:"Comptes compartits per {bank}: {accounts}. Moviments lliurats: {n}, tots ja apuntats. Si falta un altre compte, torna a connectar el banc i selecciona'l; si encara no apareix, el banc no l'està compartint amb Fuvy.", bp_hist_view_logged:"Veure'ls a Despeses", bp_hist_found:"{n} moviments · marca i tria destinació", bp_hist_notcard:"no és targeta", bp_hist_import:"Importar {n}", bp_hist_done:"✓ {n} importats", bp_hist_as_gasto:"🛒 Despesa", bp_hist_as_recibo:"🧾 Rebut", bp_hist_as_ingreso:"💰 Ingrés", bp_hist_recibo:"Rebut", bp_hist_done_g:"✓ {n} a Despeses", bp_hist_done_i:"✓ {n} ingressos", bp_hist_done_r:"✓ {n} rebuts", bp_hist_dup:"ja és al teu Pla · es compta una sola vegada",
  bp_hist_nuevos:"nous", bp_hist_repes:"repetits", bp_hist_dupexist:"ja ho tens apuntat (mateix dia i import)", bp_hist_dupmaybe:"potser ja ho tens (mateix import, data propera)",
  bp_hist_esrecibo:"és el teu rebut «{name}»: es veurà a Despeses sense comptar dues vegades",
  bp_hist_quizarecibo:"sembla el teu rebut «{name}»: es veurà a Despeses sense comptar dues vegades",
  bp_hist_suggest_recibo:"És un rebut mensual? Marca'l com a Rebut si vols crear el càrrec fix.",
  bp_hist_bank_unknown:"Banc",
  bp_hist_trunc:"El banc no ha tornat tot el període demanat (límit ~90 dies o truncat). Revisa les dates més antigues.",
  bank_read_reconnect:"{bank}: falta completar la connexió. Obre Configuració → Els meus bancs per revisar-la.",
  bank_read_rate:"{bank}: s'ha assolit el límit temporal de lectura. No reconnectis; torna a cercar d'aquí a unes 6 hores.",
  bank_read_timeout:"{bank}: el banc ha trigat massa a lliurar els moviments. Es conserva el que s’ha rebut i el que estava desat. Torna a sincronitzar per reintentar-ho.",
  bank_read_balance:"{bank}: no s’ha pogut actualitzar algun saldo. Es conserva l’anterior.",
  bank_read_partial:"{bank}: la descàrrega és incompleta. Es conserva el que s'ha rebut, però poden faltar moviments.",
  bank_read_interrupted:"{bank}: el banc o la connexió no han deixat acabar la lectura. Els moviments desats continuen disponibles. Torna a sincronitzar per reintentar-ho.",
  bank_read_limited:"{bank}: falten moviments del període demanat perquè la descàrrega ha arribat al límit. Es conserva el que s’ha rebut i el que estava desat. Fes servir Importar històric per cercar els que falten.",
  bank_read_pending:"{bank}: queden moviments antics per descarregar. Torna a sincronitzar per continuar; el que ja tens continua desat.",
  bank_read_empty:"{bank}: el banc ha tornat 0 moviments per a aquest període.",
  bank_read_retry:"No s'han pogut consultar els moviments. Comprova la connexió i torna a cercar.",
  bank_gap_cap:"{bank}: més de 90 dies sense sincronitzar. La connexió amb el banc només lliura els últims 90 dies; l'anterior no està disponible per aquesta via.",
  bp_hist_sign:"A {banks} gairebé tot arriba com a ingrés: revisa el signe abans d'importar.",
  bp_hist_more:"Veure'n {n} més…",
  bp_hist_confirm_fijos:"Crear {n} rebut(s) fix(os)?",
  bp_hist_confirm_fijos_sub:"Es restaran tots els mesos, també cap enrere. Si només vols apuntar aquest cobrament un cop, deixa'l com a Despesa.",
  bp_hist_confirm_fijos_ok:"Crear rebuts fixos",
  bp_hist_no_ack:"El núvol no ha confirmat cap moviment: no s'ha desat el lot. Torna-ho a provar amb connexió.",
  bp_hist_skip_dup:"{n} ja hi eren i no s'han tocat",
  bp_hist_offline:"Sense núvol: només en aquest mòbil (en sincronitzar poden xocar)",
  bp_hist_undo_btn:"↶ Desfer la darrera importació",
  bp_hist_undo_title:"Desfer la darrera importació?",
  bp_hist_undo_sub:"Es treuen els moviments i els rebuts d'aquest lot. Els que ja tenies abans no es toquen.",
  bp_hist_undo_ok:"Desfer",
  bp_hist_undo_done:"✓ Importació desfeta",
  bp_hist_undo_empty:"No hi ha una importació recent per desfer.",
  bp_hist_undo_local_only:"Tret al mòbil. Al núvol no hi havia ids confirmats: no s'ha esborrat res allà.",
  bp_hist_undo_cloud_fail:"Tret al mòbil, però el núvol no ha confirmat l'esborrat. Si tornen a aparèixer, torna a desfer amb connexió.",
  bp_hist_f_all:"Tots", bp_hist_f_gastos:"🛒 Despeses", bp_hist_f_ingresos:"💰 Ingressos", bp_hist_f_allmonths:"Tots els mesos",
  bp_hist_nofilter:"Cap moviment amb aquest filtre. Prova de treure'n algun.",
  bp_summary_n:"{n} connectats", bp_summary_n_one:"1 connectat", bp_summary_exp:"{n} caducats", bp_summary_exp_one:"1 caducat", bp_summary_none:"Cap",
  bp_summary_tr_dead:"Trade Republic desconnectat",
  exp_pull_invalid:"No s'ha pogut completar la descàrrega. Els moviments desats es conserven; torna-ho a intentar.",
  st_ver_web:"web v{v}", st_ver_both:"web v{w} · app {a}",
  bp_search:"Cerca banc…", bp_loading:"Carregant bancs…", bp_noresults:"Cap banc coincideix.",
  bp_syncing:"Actualitzant…",
  bp_st_pending:"pendent", bp_st_expired:"caducat", bp_st_noacct:"sense comptes",
  bp_noacct_help:"Vas autoritzar el banc però no va arribar cap compte. En mode restringit, Enable Banking només porta els comptes que has donat d'alta al seu panell de control. Entra al panell d'Enable Banking, enllaça (whitelist) aquest compte i prem «Torna-ho a provar».",
  bp_retry_link:"Torna-ho a provar", bp_naccts:"{n} comptes",
  bp_removed:"{bank} tret · pots reconnectar-lo quan vulguis",
  bp_removed_acc:"{bank} tret · el seu compte surt de Cartera. Els seus moviments es queden tots a Despeses",
  bp_rm_title:"Vols treure {bank}?",
  bp_rm_sub:"Els seus moviments no s'esborren. Tries si segueixen comptant en la despesa del mes.",
  bp_rm_keep:"Que segueixin comptant",
  bp_rm_keep_sub:"Només es talla la connexió.",
  bp_rm_sub_diario:"És el teu banc del dia a dia: les seves compres compten sempre. Els seus moviments no s'esborren.",
  bp_rm_keep_diario_sub:"Només es talla la connexió. Perquè deixin de comptar, canvia el teu compte del dia a dia a Patrimoni.",
  bp_rm_stop:"Que deixin de comptar",
  bp_rm_stop_sub:"Surten de la despesa del mes, també dels mesos passats.",
});

// --- Perfil personal (pull-down Inicio) ---
Object.assign(LANG.es,{
  pf_title:"Tu perfil", pf_people:"Tu gente", pf_personal:"Personal", 
  pf_add:"Añadir", pf_basic:"Nombre del titular", pf_name_ph:"Tu nombre",
  pf_email:"Correo",
  pf_to_settings:"Ir a Ajustes", pf_shared_row:"Hogar compartido", pf_signin:"Entrar",
});
Object.assign(LANG.en,{
  pf_title:"Your profile", pf_people:"Your people", pf_personal:"Personal", 
  pf_add:"Add", pf_basic:"Account holder name", pf_name_ph:"Your name",
  pf_email:"Email",
  pf_to_settings:"Go to Settings", pf_shared_row:"Shared household", pf_signin:"Sign in",
});
Object.assign(LANG.ca,{
  pf_title:"El teu perfil", pf_people:"La teva gent", pf_personal:"Personal", 
  pf_add:"Afegeix", pf_basic:"Nom del titular", pf_name_ph:"El teu nom",
  pf_email:"Correu",
  pf_to_settings:"Ves a Configuració", pf_shared_row:"Llar compartida", pf_signin:"Entra",
});

// --- Inversions v4.1: pantalla filla completa ---
Object.assign(LANG.es,{
  iv_see_all:"Ver todas tus inversiones", iv_title:"Tus inversiones", iv_now:"VALEN AHORA", iv_currency:"Moneda de visualización",
  iv_put:"Pusiste {amount}", iv_gained:"Han ganado {amount}", iv_lost:"Han perdido {amount}",
  iv_percent:"{pct}% desde que empezaste · {upd}", iv_updated:"Actualizado {time}", iv_never:"sin actualizar", iv_never_full:"Sin actualizar todavía",
  iv_no_put:"Dime lo que pusiste y te diré cuánto han ganado.", iv_no_put_cta:"Añadir lo que puse",
  iv_where:"Dónde lo tienes", iv_refresh:"↻ Actualizar inversiones", iv_refreshing:"Sincronizando brókers y precios…", iv_broker_none:"Sin brókers conectados",
  iv_refresh_ok:"✓ Precios actualizados · {time}", iv_refresh_fail:"No se pudieron actualizar los precios", iv_refresh_fail_sub:"Conservamos los últimos datos ({time}). Puedes volver a intentarlo.", iv_retry:"Reintentar",
  iv_positions:"{n} posiciones", iv_edit:"✎ Editar a mano", iv_add_position:"+ Posición", iv_shares:"{n} participaciones", iv_manual:"a mano", iv_manual_on:"a mano · {date}",
  iv_gain_unknown:"Ganancia —", iv_missing_cost:"Falta lo que pusiste en alguna posición; por eso aún no calculo la ganancia.",
  iv_add_manual:"Añadir una posición a mano", iv_broker:"Bróker", iv_name:"Nombre", iv_value_field:"Valor actual (€/$)", iv_cost_field:"Lo que pusiste (€/$)", iv_added:"✓ Posición añadida",
  iv_empty:"Aún no hay inversiones", iv_empty_sub:"Añade un bróker o una posición para empezar a seguirlas aquí.", iv_add:"+ Añadir bróker o posición",
  iv_cash:"Líquido vendido", iv_by_type:"Por tipo de activo", iv_fx_note:"Los importes se calculan en euros. Cambio dólar→euro: {fx}.",
});
Object.assign(LANG.en,{
  iv_see_all:"See all your investments", iv_title:"Your investments", iv_now:"WORTH NOW", iv_currency:"Display currency",
  iv_put:"You put in {amount}", iv_gained:"They gained {amount}", iv_lost:"They lost {amount}",
  iv_percent:"{pct}% since you started · {upd}", iv_updated:"Updated {time}", iv_never:"not updated yet", iv_never_full:"Not updated yet",
  iv_no_put:"Tell me what you put in and I'll show you how much they gained.", iv_no_put_cta:"Add what I put in",
  iv_where:"Where you keep them", iv_refresh:"↻ Update investments", iv_refreshing:"Syncing brokers and prices…", iv_broker_none:"No brokers connected",
  iv_refresh_ok:"✓ Prices updated · {time}", iv_refresh_fail:"Prices could not be updated", iv_refresh_fail_sub:"Your latest data is still here ({time}). You can try again.", iv_retry:"Try again",
  iv_positions:"{n} positions", iv_edit:"✎ Edit by hand", iv_add_position:"+ Position", iv_shares:"{n} shares", iv_manual:"by hand", iv_manual_on:"by hand · {date}",
  iv_gain_unknown:"Gain —", iv_missing_cost:"What you put into one or more positions is missing, so the gain is not calculated yet.",
  iv_add_manual:"Add a position by hand", iv_broker:"Broker", iv_name:"Name", iv_value_field:"Current value (€/$)", iv_cost_field:"What you put in (€/$)", iv_added:"✓ Position added",
  iv_empty:"No investments yet", iv_empty_sub:"Add a broker or position to start following them here.", iv_add:"+ Add broker or position",
  iv_cash:"Cash from sales", iv_by_type:"By asset type", iv_fx_note:"Amounts are calculated in euros. Dollar→euro rate: {fx}.",
});
Object.assign(LANG.ca,{
  iv_see_all:"Veure totes les inversions", iv_title:"Les teves inversions", iv_now:"VALEN ARA", iv_currency:"Moneda de visualització",
  iv_put:"Hi vas posar {amount}", iv_gained:"Han guanyat {amount}", iv_lost:"Han perdut {amount}",
  iv_percent:"{pct}% des que vas començar · {upd}", iv_updated:"Actualitzat {time}", iv_never:"sense actualitzar", iv_never_full:"Encara sense actualitzar",
  iv_no_put:"Digues-me què hi vas posar i et diré quant han guanyat.", iv_no_put_cta:"Afegir el que hi vaig posar",
  iv_where:"On ho tens", iv_refresh:"↻ Actualitzar inversions", iv_refreshing:"Sincronitzant brokers i preus…", iv_broker_none:"Sense brokers connectats",
  iv_refresh_ok:"✓ Preus actualitzats · {time}", iv_refresh_fail:"No s'han pogut actualitzar els preus", iv_refresh_fail_sub:"Conservem les últimes dades ({time}). Ho pots tornar a provar.", iv_retry:"Torna-ho a provar",
  iv_positions:"{n} posicions", iv_edit:"✎ Editar a mà", iv_add_position:"+ Posició", iv_shares:"{n} participacions", iv_manual:"a mà", iv_manual_on:"a mà · {date}",
  iv_gain_unknown:"Guany —", iv_missing_cost:"Falta el que vas posar en alguna posició; per això encara no calculo el guany.",
  iv_add_manual:"Afegir una posició a mà", iv_broker:"Broker", iv_name:"Nom", iv_value_field:"Valor actual (€/$)", iv_cost_field:"El que hi vas posar (€/$)", iv_added:"✓ Posició afegida",
  iv_empty:"Encara no hi ha inversions", iv_empty_sub:"Afegeix un broker o una posició per començar a seguir-les aquí.", iv_add:"+ Afegir broker o posició",
  iv_cash:"Líquid venut", iv_by_type:"Per tipus d'actiu", iv_fx_note:"Els imports es calculen en euros. Canvi dòlar→euro: {fx}.",
});

/* parseDate es LA función más llamada de la app: filtrar y ordenar el histórico la invoca una vez
   por gasto y comparación (un sort de 2.000 movimientos son ~22.000 llamadas… en CADA render de
   Gastos). Cada llamada hacía regex + new Date(cadena), que es el parseo más caro que hay.
   Por eso el móvil iba cada vez más lento cuanto más histórico acumulaba (feedback 2026-07-24).

   Caché por cadena de la MARCA DE TIEMPO (no del objeto Date): la fecha de un movimiento no cambia
   nunca, y guardando el número en vez del Date nadie puede mutar por accidente una fecha
   compartida entre gastos.

   Al llenarse NO se vacía ni se desaloja nada: simplemente deja de admitir cadenas nuevas (medido
   el 4/10/2026, INC-2709-09). Antes hacía `clear()` al pasar de 5.000, y con un histórico de más
   de 5.000 fechas distintas —cada movimiento de la nube trae su hora— la caché se vaciaba 4-5
   veces en CADA vuelta a primer plano: cada pasada por los gastos la tiraba a mitad y la siguiente
   volvía a parsearlo todo. 5.200 gastos con 5.200 fechas distintas, CPU x6: 81 ms por vuelta antes
   y 50 después (A/B intercalado). Los mismos gastos con fecha de solo día, que caben, 41-45.
   Desalojar la más antigua tampoco vale: un barrido completo expulsa justo lo que va a leer
   después y falla el 100 % igual. Con la admisión cerrada el techo de memoria es el mismo y un
   barrido solo paga las que no cupieron. El precio: esas (las últimas en llegar) se parsean
   siempre, que es exactamente lo que pasaba antes de existir la caché. */
var _pdCache=new Map();
function _pdMs(s){
  var hit=_pdCache.get(s);
  if(hit!==undefined) return hit;
  var ms;
  var m=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if(m){ var y=+m[3]; if(y<100)y+=2000; ms=new Date(y,(+m[2])-1,+m[1]).getTime(); }
  else { var d=new Date(s); ms=isNaN(d.getTime())?NaN:d.getTime(); }
  if(_pdCache.size<5000) _pdCache.set(s,ms);   // techo: la caché no puede crecer sin fin
  return ms;
}
function parseDate(v){
  if(v instanceof Date) return v;
  if(typeof v==="number") return new Date(v);
  const ms=_pdMs(String(v||"").trim());
  return isNaN(ms)?new Date():new Date(ms);
}
/* Igual que parseDate pero devuelve el número directamente: para comparar y ordenar no hace falta
   crear un Date que se tira al momento. Úsalo en comparadores y filtros de listas largas. */
function dateMs(v){
  if(v instanceof Date) return v.getTime();
  if(typeof v==="number") return v;
  const ms=_pdMs(String(v||"").trim());
  return isNaN(ms)?Date.now():ms;
}
/* Las marcas de `dateMs` de un histórico entero, una vez por array (13/12/2026). Con más de 5.000 fechas
   distintas la caché de arriba no las admite todas, y Metas recorre el histórico unas quince veces (seis meses
   por tres lectores): con 20.000 apuntes y CPU x6, 1 s de hilo parado al acabar la entrada de Inicio. El array es
   nuevo cada vez que cambia un gasto. Con una fecha ilegible no se guarda: `dateMs` la lee como «ahora». */
var _gastosMs=new WeakMap();
function gastosMs(exps){
  var ms=_gastosMs.get(exps), guarda=true;
  if(ms&&ms.length===exps.length) return ms;
  ms=new Float64Array(exps.length);
  exps.forEach(function(e,i){
    var v=e&&e.date;
    if(typeof v!=="string"||isNaN(_pdMs(v.trim()))) guarda=false;
    ms[i]=dateMs(v);
  });
  if(guarda) _gastosMs.set(exps,ms);
  return ms;
}
/* `dayKey` y `diaDeGasto` viven ahora en `00-core.js`, que es donde tienen que estar: no son
   traducción, son la regla de «qué día es esto» y la usan tanto las cabeceras de Gastos como el
   orden a mano. Aquí solo se usan. Ver allí el porqué de que vayan en hora LOCAL. */
// Sin llamadas, pero la vigila el registro de tandas (beta-sources.json): se quitará cuando se retiren las tandas que la citan.
function relDay(d){
  const tn=new Date(); const y=new Date(); y.setDate(tn.getDate()-1);
  if(dayKey(d)===dayKey(tn)) return t("g_today");
  if(dayKey(d)===dayKey(y)) return t("g_yesterday");
  return d.getDate()+" "+monthShort(d.getMonth());
}
/* Inicio de mes en Europe/Madrid (B09-B, 2026-09-07). Espejo de
   `inicioDeMesMs` en supabase/functions/_shared/presupuesto.ts — si cambia uno, cambia el otro
   y el test month-window carga los DOS. Antes: cliente = hora del dispositivo, ingest = UTC;
   el día 1 a las 00:30 en España caía en meses distintos (widget ≠ app). */
const MC_TZ="Europe/Madrid";
/* «2026-12-13» (o «2026-12» si el formatter no lleva día) de un instante. El TEXTO de Intl cambia con
   la versión: con ICU 72 (WebView 113) «en-CA» sale «12/13/2026», al partirlo por «-» daba NaN y la
   app no abría (auditoría, 13/12/2026). Las piezas de `formatToParts` no cambian: toda fecha de Intl
   con la que se calcule pasa por aquí. Espejo en supabase/functions/_shared/presupuesto.ts. */
function mcIsoDe(fmt, when){
  // AL ABRIR, UN DÍA DE MADRID POR GASTO (24/12/2026): con 6.000 gastos Intl se llevaba una décima parte del primer
  // dibujo, el atasco que se nota en el móvil. Desde 1980 Madrid va 1 o 2 h por delante de UTC: antes de las 22:00 UTC
  // es el mismo día y desde las 23:00 el siguiente; solo la hora de en medio depende del cambio de hora y se pregunta.
  // Si España cambiara de huso, `tests/dia-madrid-sin-intl.test.mjs` lo dice. El espejo del servidor da lo mismo.
  let z=fmt.mcZona; if(z===undefined){ const o=fmt.resolvedOptions?fmt.resolvedOptions():{}; z=fmt.mcZona=(o.timeZone==="Europe/Madrid"||o.timeZone==="UTC")&&o.year&&o.month?[o.timeZone==="UTC",o.day?10:7]:null; }
  const u=+when, h=z&&u>=315532800000&&u<4e12?(z[0]?0:Math.floor(u/36e5)%24):22;
  if(h!==22){
    // El texto de cada día se guarda: hacerlo de nuevo cuesta lo mismo que Intl. Son pocos miles por muchos años que haya.
    const n=Math.floor((h===23?u+36e5:u)/864e5), v=mcIsoDe.dias||(mcIsoDe.dias=new Map()); let d=v.get(n);
    if(!d) v.set(n,d=new Date(n*864e5).toISOString().slice(0,10));
    return z[1]===10?d:d.slice(0,7);
  }
  // Leer las piezas cuesta el doble que el texto y al abrir se llama dos veces por gasto: si el texto ya
  // viene en ISO, como en cualquier móvil al día, vale tal cual. Con ICU 72 no casa y van las piezas.
  const s=fmt.format(when); if(/^\d{4}-\d\d(-\d\d)?$/.test(s)) return s;
  const p=fmt.formatToParts(new Date(when)); let y="", m="", d="";
  for(let i=0;i<p.length;i++){
    if(p[i].type==="year") y=p[i].value; else if(p[i].type==="month") m=p[i].value; else if(p[i].type==="day") d=p[i].value;
  }
  return y+"-"+m.padStart(2,"0")+(d?"-"+d.padStart(2,"0"):"");
}
/* Cache de formatters + ym→ms: sin esto, cada startOfMonth() recreaba Intl y hacía
   búsqueda binaria (~15 format). Con histórico grande el filter de totals llamaba
   startOfMonth() POR gasto y mataba el premontado de pestañas (e2e rendimiento-tabs,
   CI 34155106775 en 4.19.2). */
var _mcInicioMesYmFmt=null, _mcInicioMesDiaFmt=null, _mcInicioMesTz=null, _mcInicioMesByYm={};
function inicioDeMesMs(when, timeZone){
  const t0=when instanceof Date ? when.getTime() : (when==null?Date.now():Number(when));
  timeZone=timeZone||MC_TZ;
  if(_mcInicioMesTz!==timeZone || !_mcInicioMesYmFmt){
    _mcInicioMesTz=timeZone;
    _mcInicioMesYmFmt=new Intl.DateTimeFormat("en-CA",{timeZone:timeZone,year:"numeric",month:"2-digit"});
    _mcInicioMesDiaFmt=new Intl.DateTimeFormat("en-CA",{timeZone:timeZone,year:"numeric",month:"2-digit",day:"2-digit"});
    _mcInicioMesByYm={};
  }
  const ym=mcIsoDe(_mcInicioMesYmFmt,t0);
  if(_mcInicioMesByYm[ym]!=null) return _mcInicioMesByYm[ym];
  const parts=ym.split("-"); const y=+parts[0], m=+parts[1];
  const target=y+"-"+(m<10?"0":"")+m+"-01";
  const localYmd=function(ms){ return mcIsoDe(_mcInicioMesDiaFmt,ms); };
  let lo=Date.UTC(y,m-1,1)-14*3600000, hi=Date.UTC(y,m-1,1)+14*3600000;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(localYmd(mid)<target) lo=mid+1; else hi=mid;
  }
  _mcInicioMesByYm[ym]=lo;
  return lo;
}
const startOfMonth=(d)=>{ d=d||new Date(); return new Date(inicioDeMesMs(d)); };

/* ---------- Lógica del efectivo de Trade Republic ----------
   El "value" de la cuenta de gasto = saldo al INICIO del mes en curso
   (después de inyecciones de meses anteriores, antes del gasto de este mes).
   Saldo mostrado = value + inyección(si ya pasó el último día laborable) − gasto del mes.
   La nómina entra el último día LABORABLE del mes (sin falta). */
const mk=(y,m)=> y+"-"+String(m+1).padStart(2,"0");                 // "2026-06"
const mkOf=(d)=> mk(d.getFullYear(), d.getMonth());
/* EL DÍA DEL SALDO (23/12/2026). Si otro móvil ya cerró el mes y este aún va por el viejo, el `value` que baja
   ya lleva ese mes dentro: es el del día 1 del siguiente. Volver a sumarle la nómina y restarle el gasto
   enseñaba otra cifra, y al corregirla a mano se guardaba mal en los dos. Más de un mes es un reloj mal puesto. */
function ahoraDelSaldo(s, hoy){
  const n=hoy||new Date(), sig=new Date(n.getFullYear(), n.getMonth()+1, 1, 12);
  return s&&s.trAnchor===mkOf(sig) ? sig : n;
}
function lastWorkingDay(y,m){                                        // último lun-vie del mes
  const d=new Date(y, m+1, 0);                                      // último día del mes
  while(d.getDay()===0 || d.getDay()===6) d.setDate(d.getDate()-1);  // retrocede si cae finde
  return d;
}
function nominaYaEntro(now){                                        // ¿ya pasó el último día laborable?
  now=now||new Date();
  return now.getDate() >= lastWorkingDay(now.getFullYear(), now.getMonth()).getDate();
}
// Al cargar: arrastra meses ya cerrados al saldo base (les mete su inyección y les resta su gasto)
/* ---- ROLES DE CUENTA: qué papel juega cada cuenta en el motor ----
   "fijos"  → lleva recibos/cuotas/nómina (comportamiento banco de siempre).
   "diario" → de aquí sale el gasto variable del día a día (el spendFrom de siempre, TR).
   "ambos"  → UNA cuenta para todo (gente que usa un solo banco): recibos Y gasto diario.
   "inversion" → SOLO para invertir (petición suya, 2/12/2026: «MyInvestor solo la utilizo para
            inversiones y Revolut también»). Ni recibos (no carga el neto del banco ni se ofrece
            para domiciliar) ni gasto diario (sus compras no cuentan). Su saldo SÍ sigue en el
            patrimonio y en el líquido: es dinero suyo parado en el bróker, y las posiciones van
            aparte en `investments`, así que no se cuenta dos veces. Se ancla como una de recibos
            sin neto: lo pintado es `value` tal cual.
   `spendFrom` se mantiene sincronizado con el rol (diario/ambos → true) para que todo el
   motor existente siga funcionando sin tocar cada find(a=>a.spendFrom). Solo puede haber
   UNA cuenta diario/ambos a la vez (la UI degrada las demás a fijos). */
function accRole(a){ return (a&&a.role) || (a&&a.spendFrom ? "diario" : "fijos"); }
function accDaily(a){ const r=accRole(a); return r==="diario"||r==="ambos"; }   // gasto variable sale de aquí
// «extra» ya lo leían como cuenta de inversión el banco de reserva de Apuntar y el traspaso a
// inversión (14): se sigue respetando igual, la ficha solo escribe «inversion».
function accInversion(a){ const r=a&&a.role; return r==="inversion"||r==="extra"; }
/* LOS TRES USOS A LA VEZ (#754, 04/12/2026: «TRADE republic da el caso que puede hacer las 3 cosas
   inversiones, gastos y recibos»). `role` sigue mandando en el dinero (recibos/diario/ambos y la
   «solo inversión» de `accInversion`, que ni lleva recibos ni cuenta gasto); `invierte` es una marca
   APARTE que dice «también invierto desde aquí». Así marcar inversiones en TR no le quita el día a día
   ni los recibos, y ningún lector del saldo cambia. Una «solo inversión» vieja lee `inversion:true`
   aunque no lleve la marca (`migraUsosCuentas` se la pone al cargar, idempotente). */
function accInvierte(a){ return !!a&&(accInversion(a)||a.invierte===true); }
function usosDeRol(rol, a){
  if(rol==="inversion"||rol==="extra") return {recibos:false, diario:false, inversion:true};
  return {recibos:rol==="fijos"||rol==="ambos", diario:rol==="diario"||rol==="ambos", inversion:!!a&&a.invierte===true};
}
function accUsos(a){ return usosDeRol(a&&(a.role==="inversion"||a.role==="extra")?a.role:accRole(a), a); }
// El rol de dinero que corresponde a una combinación: sin recibos ni diario queda «solo inversión».
function rolDeUsos(u){ return u.recibos&&u.diario?"ambos":(u.diario?"diario":(u.recibos?"fijos":(u.inversion?"inversion":null))); }
// Encender/apagar un uso; null si quedaría sin ninguno (una cuenta siempre sirve para algo).
function alternaUso(u, k){
  const n={recibos:!!u.recibos, diario:!!u.diario, inversion:!!u.inversion}; n[k]=!n[k];
  return (n.recibos||n.diario||n.inversion) ? n : null;
}
// Pone o quita la marca `invierte` sin tocar valor ni rol (el saldo no se mueve).
function conMarcaInvierte(s, id, on){
  let cambia=false;
  const accounts=(s.accounts||[]).map(function(a){
    if(a.id!==id || (a.invierte===true)===!!on) return a;
    cambia=true; const n=Object.assign({},a);
    if(on) n.invierte=true; else delete n.invierte;
    return n;
  });
  return cambia ? Object.assign({},s,{accounts:accounts}) : s;
}
// Datos guardados: la «solo inversión» de antes guarda su marca para no perderla al combinar.
function migraUsosCuentas(s){
  if(!s||!Array.isArray(s.accounts)||!s.accounts.some(function(a){ return accInversion(a)&&a.invierte!==true; })) return s;
  return Object.assign({},s,{accounts:s.accounts.map(function(a){ return accInversion(a)&&a.invierte!==true ? Object.assign({},a,{invierte:true}) : a; })});
}
// El sobre y las cuentas familiares no se ofrecen como elección de banco del widget.
function widgetBankAccounts(s){
  return (s.accounts||[]).filter(function(a){ return a.ent && !isEfectivoEnt(a) && a.ent!=="familia"; });
}
// El widget elige banco sin cambiar roles ni qué compras cuentan para el presupuesto.
function widgetBankOf(s){
  const accounts=s.accounts||[], chosen=s.settings&&s.settings.widgetBank;
  return widgetBankAccounts(s).find(function(a){ return a.ent===chosen; }) || accounts.find(function(a){ return a.spendFrom; }) || null;
}
/* Banco de reserva de Apuntar (decisión del dueño, 18/11/2026): sin ninguna cuenta de gasto diario
   la baldosa salía vacía con un «+». Solo entonces se usa el banco del widget, y solo si su gasto
   CUENTA (`expenseBankEnts`): con el `ent` puesto, un gasto de un banco que no está en esa lista pasa
   a «otro banco» y deja de sumar al gastado, mientras que sin banco sí suma. Tampoco si el banco ya
   no está entre las cuentas o es de inversión (`accInversion`). */
function apuntarBancoReserva(s){
  const accounts=(s&&s.accounts)||[];
  if(accounts.some(function(a){ return a&&(accDaily(a)||a.spendFrom); })) return null;
  const w=widgetBankOf(s);
  if(!w||!w.ent||accounts.some(function(a){ return a&&a.ent===w.ent&&accInversion(a); })) return null;
  return expenseBankEnts(s).indexOf(w.ent)>=0 ? w.ent : null;
}
Object.assign(LANG.es,{st_widget_bank:"Banco del widget",st_widget_auto:"Cuenta de gasto diario",st_widget_bank_hint:"El widget usa el saldo de este banco (sus cuentas, sumadas). El presupuesto no cambia."});
Object.assign(LANG.en,{st_widget_bank:"Widget bank",st_widget_auto:"Daily spending account",st_widget_bank_hint:"The widget uses this bank's balance (its accounts added up). Your budget doesn't change."});
Object.assign(LANG.ca,{st_widget_bank:"Banc del giny",st_widget_auto:"Compte de despesa diària",st_widget_bank_hint:"El giny fa servir el saldo d'aquest banc (els seus comptes, sumats). El pressupost no canvia."});
/* Bancos cuyas compras con tarjeta Open Banking entran en Gastos. Independiente del
   spendFrom único (presupuesto/round-up). Por defecto = ent de la cuenta diaria, y la cuenta
   diaria SIEMPRE entra aunque `expenseBanks` ya tenga otros bancos guardados (bug 2026-07-31:
   cambiar de banco de gasto diario —Patrimonio → rol «Gasto diario»— no tocaba `expenseBanks`
   si ya tenía algo de antes, así que el banco nuevo se quedaba conectado pero sus compras nunca
   entraban en Gastos: `expenseBankEnts` seguía devolviendo solo el banco viejo para siempre). */
function expenseBankEnts(s){
  const out=[];
  const raw=s&&s.settings&&s.settings.expenseBanks;
  if(Array.isArray(raw)) raw.forEach(function(e){ if(e&&out.indexOf(e)<0) out.push(e); });
  const daily=(s.accounts||[]).find(function(a){ return accDaily(a); });
  if(daily&&daily.ent&&out.indexOf(daily.ent)<0) out.push(daily.ent);
  return out;
}
/* Misma lista, da igual el orden. El filtro de Gastos arranca con `expenseBankEnts`, no con
   la cuenta diaria a solas (2026-08-17: Revolut+TR marcados y solo se veía TR). */
function sameEntList(a,b){
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length) return false;
  const sa=a.slice().sort(), sb=b.slice().sort();
  for(let i=0;i<sa.length;i++) if(sa[i]!==sb[i]) return false;
  return true;
}
/* ¿Cuenta este movimiento para el EFECTIVO de la cuenta de gasto diario (saldo / round-up)?
   Vista de Gastos: por defecto se filtra a los marcados como gasto diario (`expenseBankEnts`);
   «Todos los bancos» enseña el extracto entero. Contabilidad: solo los marcados. A mano (sin
   ent) sí cuenta. Pedido 2026-08-17: Revolut+TR marcados → los dos se ven y cuentan. */
const expenseDeletedSets=new WeakMap();
Object.assign(LANG.es,{ob_absorbed_review:"Hay movimientos pendientes de revisar"});
Object.assign(LANG.en,{ob_absorbed_review:"Some transactions need review"});
Object.assign(LANG.ca,{ob_absorbed_review:"Hi ha moviments pendents de revisar"});
function expenseDeletedSet(s){
  const deleted=s&&s.deleted,pending=s&&s.obAbsorbedPending,confirmed=s&&s.obAbsorbedConfirmed,owner=s&&s._historyOwner;
  if((!Array.isArray(deleted)||!deleted.length)&&(!Array.isArray(pending)||!pending.length)&&(!Array.isArray(confirmed)||!confirmed.length))return null;
  const ref=Array.isArray(deleted)?deleted:Array.isArray(pending)?pending:confirmed,cached=expenseDeletedSets.get(ref);
  if(cached&&cached.pending===pending&&cached.confirmed===confirmed&&cached.owner===owner)return cached.map;
  const delSet=Object.create(null);
  (Array.isArray(deleted)?deleted:[]).forEach(function(k){delSet[k]=1;});
  (Array.isArray(pending)?pending:[]).forEach(function(p){if(obAbsorbedValid(p,owner))delSet[p.key]=1;});
  expenseConfirmedSets.set(delSet,{list:confirmed,owner:owner});
  expenseDeletedSets.set(ref,{pending:pending,confirmed:confirmed,owner:owner,map:delSet});
  return delSet;
}
function expenseCountsCash(e, s){
  if(!expenseSaleDelSaldo(e, s)) return false;
  /* La cuota de una deuda (`debtId`, 4.21.0) NO sale de aquí a propósito: en la cuenta de gasto
     diario ya resta hoy como cualquier cargo (`paidNet` vale 0 ahí) y `applyBankBalances` ancla el
     saldo contando con ella. Sacarla haría saltar el saldo hasta el siguiente anclaje — el
     «6724 → 6681» otra vez. Solo sale del GASTADO, por categoría neutra (`CAT_NEUTRAS`). */
  const ent=expenseBankOf(e);
  if(!ent) return true;
  return expenseBankEnts(s).indexOf(ent)>=0;
}
/* ¿Este movimiento saca dinero del saldo de su cuenta? Lo de `expenseCountsCash` menos el filtro de
   bancos de gasto diario, que decide qué cuenta en el presupuesto y en la diaria, no si el dinero
   salió. Lo usa el sobre de efectivo (`gastoDelSobre`), que resta sus compras también fuera de ese
   filtro (ronda 240, P3 de la revisión de saldos). */
function expenseSaleDelSaldo(e, s){
  if(!e) return false;
  // Posible repetido: no mueve saldo ni presupuesto hasta que él diga «son distintos».
  if(e.possibleDup) return false;
  // El Saveback que avisa TR no sale de tu efectivo: lo pone TR y va directo al fondo (`recompensaDe`).
  if(e.category==="inversion" && recompensaDe(e)==="saveback") return false;
  // La compra del fondo que avisa MyInvestor (#754): el traspaso entra en su cuenta y sale al fondo en
  // el mismo paso, neto 0 en el efectivo; el dinero va a la posición (`aplicarRecompensasTR`).
  // En línea, sin función nueva: este lector lo vigila el registro de tandas (beta-sources.json).
  if(e.category==="inversion" && expenseBankOf(e)==="myinvestor" && !esFilaDeBanco(e) && String(e.obName||"").trim()==="Compra de fondo") return false;
  /* El cargo de un recibo del Plan (`cargoDeRecibo`, 12/10/2026) se ve en la lista pero no mueve
     NINGUNA cifra, sea cual sea el rol del banco: el recibo ya resta por calendario
     (`monthNetForAccount`) y esta fila antes ni existía. Dejarla contar lo restaría dos veces
     en un banco «para todo» (medido: +importe al gastado y −importe al saldo). */
  return !cargoDeRecibo(e, s);
}
/* Lo que el sobre de efectivo resta de lo suyo: sus compras que sacan dinero (`expenseSaleDelSaldo`),
   estén o no entre los bancos de gasto diario. Antes, si él sacaba el sobre de ese filtro, ni el
   pintado ni el cierre restaban nada y el sobre no bajaba nunca (P3 de la revisión de 240-saldos). */
function gastoDelSobre(gastos, s){
  let t=0;
  (gastos||[]).forEach(function(e){ if(e && expenseBankOf(e)==="efectivo" && expenseSaleDelSaldo(e, s)) t+=(e.amount||0); });
  return t;
}
/* Igual que cash, pero sin neutras (inversión/traspaso): es lo que pinta el presupuesto. */
function expenseCountsBudget(e, s){
  if(!e || CAT_NEUTRAS[e.category] || traspasoPropioDerivado(e,s)) return false;
  // El servidor excluye lápidas; contarlas aquí hacía saltar el gasto del widget al pagar
  // con la app cerrada (27/9/2026). No se altera cash: sus bases pueden estar ya ancladas
  // incluyendo estas filas. Las lápidas cambian por copia; el índice evita N recorridos.
  if(expenseIsTombstoned(e,expenseDeletedSet(s))) return false;
  // Aportación a una meta (24/10/2026): el dinero va a la meta, no se gasta. Sale del gastado y del
  // presupuesto, pero NO de `expenseCountsCash`: salió de la cuenta y el saldo tiene que seguir
  // restándolo (mismo motivo que la cuota de deuda). Solo la marca, igual que el servidor
  // (`esAportacionAMeta`), que no sabe qué metas existen: así los dos dan la misma cifra.
  if(metaDeGasto(e)) return false;
  // Ni el cargo que el Plan ya cuenta en Recibos aunque la fila no lleve marca (bug 3, 21/12/2026), ni el pago
  // seguro de la tarjeta, que sus compras ya contaron (`pagoDeTarjeta`, 22/12/2026).
  return expenseCountsCash(e, s) && !reciboSinMarca(e, s) && pagoDeTarjeta(e, s)!=="seguro";
}
/* ¿Este gasto es una aportación a una meta? → el id de la meta, o null. La marca vale sola: con
   cuota o recibo la fila es de ellos (una marca por gasto), igual que al subirla a la nube. */
function metaDeGasto(e){
  return e && e.goalId && !e.debtId && !e.reciboId ? e.goalId : null;
}
/* EN QUÉ CAJÓN VA CADA MOVIMIENTO (2026-08-17).
   Su queja al volver del crucero: «hay bastante caos entre gastos que cuentan, ingresos y
   movimientos que no cuentan, sean inversiones o movimientos sin más». Y tenía razón: la lista
   marcaba con un «no afecta» genérico tanto una inversión como un recibo de Sabadell, que no se
   parecen en nada. Uno es dinero tuyo cambiando de sitio; el otro es un gasto de verdad que
   simplemente no sale del banco del día a día.
   Cajones, excluyentes y en este orden:
     "ingreso"   → entra dinero.
     "neutra"    → inversión o traspaso: se mueve, no se gasta.
     "posible"   → Open Banking sin nombre que casa con otra vía del MISMO banco (2026-09-07).
     "otrobanco" → gasto real, pero de un banco que no es de gasto diario (los recibos).
     "recibo"    → el cargo de un recibo o puntual del Plan: se ve, y ya cuenta allí (12/10/2026).
     "meta"      → dinero que va a una meta: se ve, y suma a la meta, no al gasto (24/10/2026).
     "tarjeta"   → el pago seguro de la tarjeta de crédito, o su abono: las compras ya contaron (22/12/2026).
     "cuenta"  → lo que de verdad se come el presupuesto del mes.
   Devuelve una etiqueta, no un booleano: la fila necesita decir POR QUÉ, y el filtro necesita
   agrupar por lo mismo. Una sola función para las dos cosas, para que no se separen. */
function expenseBucket(e, s){
  if(!e) return "cuenta";
  if(e.possibleDup) return "posible";
  /* UN INGRESO SIGUE LA MISMA REGLA QUE EL BALANCE (14/9, su «el balance no me cuadra»).
     `monthBudgetStats` solo suma ingresos de los bancos de gasto diario y nunca un traspaso, pero la
     fila pintaba «ingreso» a todo lo que entraba: los 6 ingresos de Sabadell (49,74 €) y el
     «+291,25 Traspaso» salían en verde normal sin sumar. Ahora dicen «no es del día a día» / «no es
     un gasto», igual que un gasto de ese banco o una inversión. */
  if((e.amount||0)<0){
    // «Aportación pareja» (01/12/2026): ingreso con categoría propia, entre en el banco que entre.
    // Se ve como ingreso, pero no suma al titular (`budgetRowSigned`, `gastosFilaVista`).
    if(CAT_HOGAR_IN[e.category]) return "ingreso";
    if(CAT_NEUTRAS[e.category]||traspasoPropioDerivado(e,s)) return "neutra";
    if(!expenseCountsCash(e, s)) return "otrobanco";
    return pagoDeTarjeta(e, s)==="seguro" ? "tarjeta" : "ingreso";
  }
  if(e.debtId) return "deuda";        // cuota de una deuda: ya cuenta en el Plan (4.21.0)
  if(cargoDeRecibo(e, s)) return "recibo";
  if(metaDeGasto(e)) return "meta";
  if(CAT_NEUTRAS[e.category]||traspasoPropioDerivado(e,s)) return "neutra";
  if(!expenseCountsCash(e, s)) return "otrobanco";
  if(reciboSinMarca(e, s)) return "recibo";
  return pagoDeTarjeta(e, s)==="seguro" ? "tarjeta" : "cuenta";
}
/* ¿ESTE CARGO ES EL DE UN RECIBO DEL PLAN? → el recibo (o puntual), o null (12/10/2026).
   LA puerta única: la usan las cifras (`expenseCountsCash`), el cajón, el anclaje del saldo, el
   cierre de mes, el redondeo, la foto del hogar y lo que se pinta. La marca sola no basta:
   · si la fila es además cuota de una deuda, gana la deuda;
   · si el recibo ya no existe, la fila es un gasto normal (antes seguía fuera del gastado y la
     ficha enseñaba un texto roto)… salvo que se borrara DESPUÉS de ese cargo: lo de periodos
     ya cerrados sigue siendo de aquel recibo, con su nombre, y no mueve sus cifras
     (`reciboBorrado`, ver `sinCargoDelPlan`);
   · si él dijo «no es este recibo» (`reciboNo`, que viaja en el estado), deja de serlo también
     en el móvil que todavía tiene la fila marcada. */
function cargoDeRecibo(e, s){
  if(!e || !e.reciboId || e.debtId || !s) return null;
  const id=e.reciboId;
  let f=(s.fixed||[]).find(function(x){ return x && x.id===id; }) || (s.oneoffs||[]).find(function(x){ return x && x.id===id; });
  if(!f){
    const b=s.reciboBorrado && s.reciboBorrado[id];
    if(!b || dateMs(e.date)>=b.d) return null;
    f={ id:id, name:b.n, borrado:true };
  }
  return reciboVetado(s, id, reciboNoIdentidad(e), e.id) ? null : f;
}
/* EL RECIBO QUE EL PLAN DA POR PAGADO CON ESTE CARGO SIN QUE LA FILA LLEVE MARCA (21/12/2026). Se deduce al
   leer y no se guarda: con `reciboId` puesto a lo que casó solo, la ficha dejaba de ofrecer el otro recibo
   del mismo nombre y el Plan de preguntar por el «cobró distinto», como si lo hubiera enlazado la persona.
   Deducido, «No es este recibo» (`reciboNo`) lo devuelve a Gastos en el acto y en los dos móviles.
   → {f, y, m, today}: el recibo y el mes que paga, o null. */
function reciboSinMarca(e, s){
  if(!e || e.reciboId || !(e.amount>0) || !s || !(s.fixed||[]).length || !Array.isArray(s.expenses) || !esFilaDeBanco(e) && !isManualExpenseSource(e.source)) return null;
  return recibosSinMarcaDeMes(s, diaMadrid(e.date).slice(0,7)).get(e) || null;
}
/* Lo que la lista escribe junto a un cargo de recibo: «Recibo: X» si es seguro, «¿Recibo: X?» si
   solo lo parece (`cargoDeReciboFirme`); "" si no es de ninguno. Texto y no objeto: va de prop
   a filas con `React.memo`. */
function reciboEtiqueta(s, e){
  const f=cargoDeRecibo(e, s), solo=f ? null : reciboSinMarca(e, s);
  // Sin marca, el motor ya lo da por pagado con este cargo: es seguro solo si además lleva su nombre.
  if(solo && solo.f.name) return tf(reciboNombreCasa(solo.f.name, e.obName!=null ? e.obName : (e.merchant||"")) ? "g_recibo_de" : "g_recibo_quiza", { name:solo.f.name });
  if(!f) return "";
  if(!f.name) return t("bp_hist_recibo");
  return tf(cargoDeReciboFirme(e, s) ? "g_recibo_de" : "g_recibo_quiza", { name:f.name });
}
/* Lo que la lista escribe junto a una aportación: «Meta: Viaje», o «Meta borrada» si la meta ya no
   está (la fila sigue fuera del gasto, como en el servidor, y su ficha deja quitar la marca). */
function metaEtiqueta(s, e){
  const id=metaDeGasto(e);
  if(!id) return "";
  const g=((s&&s.goals)||[]).find(function(x){ return x && x.id===id; });
  return g ? tf("g_meta_de",{ name:(g.emoji?g.emoji+" ":"")+(g.name||"") }) : t("g_meta_borrada");
}
/* Lo que la lista escribe junto a una aportación a un bróker: «Inversión: Trade Republic», o ""
   si no se sabe adónde fue (mejor nada que inventar un destino). Por orden de certeza: la
   posición que compró la app con ESTE cargo (`investInvId`), un bróker nombrado en el comercio o
   el concepto, y la posición de recompensas de la cuenta que pagó (`rewardInv`, la misma a la que
   `applyInvestBuy` manda el dinero). Solo pinta: no cambia qué cuenta. */
function inversionEtiqueta(s, e){
  if(!e || e.category!=="inversion") return "";
  const invs=(s&&s.investments)||[];
  const porId=function(id){ return id ? invs.find(function(i){ return i && i.id===id; }) : null; };
  const comprada=porId(e.investInvId);
  if(comprada&&comprada.name) return tf("g_inv_dest",{ name:comprada.name });
  /* Round up / Saveback de TR (16/11/2026): la posición a la que se sumó o se sumará, o la pista para
     elegirla (sumará entonces, una vez). Sin ninguna posición de TR no hay nada que pedir: el
     selector solo ofrece las de TR (`posicionesTR`). */
  const rk=recompensaDe(e);
  if(rk){
    const fila=s&&s.trRecompensas&&s.trRecompensas[e.id];
    const dest=fila ? porId(fila.inv) : destinoRecompensa(s, rk);
    return dest&&dest.name ? tf("g_inv_dest",{ name:dest.name }) : (posicionesTR(s).length ? t("rw_pick") : "");
  }
  const txt=(String(e.merchant||"")+" "+String(e.note||"")+" "+String(e.obName||"")).toLowerCase();
  const ents=["trade_republic","myinvestor"];
  invs.forEach(function(i){ if(i && i.ent && ENT[i.ent] && ents.indexOf(i.ent)<0) ents.push(i.ent); });
  for(let k=0;k<ents.length;k++){
    const lab=entOf(ents[k]).label;
    if(lab && txt.indexOf(lab.toLowerCase())>=0) return tf("g_inv_dest",{ name:lab });
  }
  const acc=((s&&s.accounts)||[]).find(function(a){ return a && a.ent===e.ent && a.rewardInv; });
  const premio=acc&&porId(acc.rewardInv);
  return premio&&premio.name ? tf("g_inv_dest",{ name:premio.name }) : "";
}
/* Redondeo y saveback estimados del mes para la tarjeta de Cartera. Sin el cargo de un recibo,
   que no es una compra: con él dentro el redondeo subía con cada recibo (4,30 → 9,50 medido).
   Con aviso real de TR, lo que se enseña es lo avisado del mes, no la estimación.
   Con la misma puerta que el saldo (`expenseCountsCash`, ronda 240): la tarjeta enseñaba también
   el redondeo de los posibles repetidos, que el saldo no resta. */
function recompensasDelMes(state, trAcc, monthStartMs){
  if(!trAcc) return {ru:0,sb:0};
  const monthExp=((state&&state.expenses)||[]).filter(function(e){ return dateMs(e.date)>=monthStartMs && expenseCountsCash(e, state); });
  const est=recompensasEstimadas(state, trAcc, monthExp, monthStartMs, false);
  const d=new Date(monthStartMs), reales=recompensasReales(state, trAcc.ent, monthStartMs, +new Date(d.getFullYear(), d.getMonth()+1, 1));
  return {ru:reales.hay.roundup?reales.roundup:est.ru, sb:reales.hay.saveback?reales.saveback:est.sb};
}
// Cambia el ROL de una cuenta re-anclando `value` para que el saldo mostrado no cambie (se
// despeja value de la fórmula del rol nuevo). Solo puede haber UNA cuenta de gasto diario: si
// otra lo era, pasa a «fijos» con el mismo re-anclaje. Transform PURO de estado — lo usan el
// editor de Patrimonio y el selector de «Gestionar mis bancos» (UX 2026-07-11).
/* LOS INSUMOS DEL SALDO DE GASTO, EN UN SOLO SITIO (2026-09-13, su tercer rechazo del salto de
   saldo al cambiar de rol: «6724 pasamos a 6681»). `totals` (11-app-main) los calculaba en línea y
   `applyAccountRole` los re-calculaba a mano con copias que divergían: el redondeo de TR salía de
   la diaria VIEJA, y el gasto del mes no pasaba por `expenseCountsCash`. Ahora los dos llaman a
   esto — `totals` con el estado actual y `applyAccountRole` con el estado CON EL ROL NUEVO. */
// `hoy` (opcional): el día con el que se mira el saldo, para quien compara un antes y un después (`conSaldoMostrado`).
// Una anotacion real posterior no deja de ser un gasto si se enlaza con un
// recibo del Plan. El calendario ya no toca la cuenta leida.
function gastoPosteriorLectura(state,a,e,l,vistos,dia,hoy,deBanco,del,trAcc,ms){
  if(!e||!a||!l||!Number.isFinite(e.amount)||e.amount<=0||esFilaDeBanco(e)||/^(?:ob|ob-hist):/.test(e.source||"")||e.obPending||e.possibleDup||
    e.status&&String(e.status).toUpperCase()!=="BOOK"||expenseIsTombstoned(e,del)||
    !expenseSaleDelSaldo(e,state)&&!cargoDeRecibo(e,state)) return 0;
  const ent=expenseBankOf(e)||(trAcc&&trAcc.ent);
  if(ent!==a.ent)return 0;
  if(e.obAcc){if(e.obAcc!==a.bankIban&&e.obAcc!==a.bankUid)return 0;}
  else if(deBanco.length>1&&(deBanco.find(function(x){return x.spendFrom;})||deBanco[0])!==a)return 0;
  const fecha=diaDeGasto(e);
  if(fecha<dia||fecha>hoy||vistos.has(String(e.id)))return 0;
  if(fecha===dia){
    const d=new Date(e.date), conHora=typeof e.date==="string"&&/T\d{2}:\d{2}/.test(e.date)&&(d.getHours()||d.getMinutes()||d.getSeconds());
    if(conHora&&ms<=l.at||Number.isFinite(e.apuntadoAt)&&e.apuntadoAt<=l.at)return 0;
    if(!conHora&&!Number.isFinite(e.apuntadoAt)&&!Array.isArray(l.vistos))return 0;
  }
  return e.amount;
}
// La usa tambien el recorrido de Te llega, para no volver a descontar un
// movimiento que el saldo de la cuenta leida ya lleva dentro.
function cargoDentroSaldoLeido(s,a,e){
  const l=lecturaRealCuenta(a,s);
  if(!l||!e)return false;
  const dia=dayKey(new Date(l.at)),fecha=diaDeGasto(e),vistos=new Set(l.vistos||[]);
  if(fecha<dia||vistos.has(String(e.id)))return true;
  if(fecha===dia&&Number.isFinite(e.apuntadoAt)&&e.apuntadoAt<=l.at)return true;
  const cuentas=(s.accounts||[]), tr=cuentas.find(function(x){return x.spendFrom;});
  return gastoPosteriorLectura(s,a,e,l,vistos,dia,dayKey(new Date()),cuentas.filter(function(x){return x.ent===a.ent;}),expenseDeletedSet(s),tr,dateMs(e.date))>0;
}
function cuentaLecturaParaRecibos(s, ent){
  const a=cuentaDelNetoDeBanco(s.accounts,ent)||((s.accounts||[]).filter(function(x){return x.ent===ent;}).length===1?(s.accounts||[]).find(function(x){return x.ent===ent;}):null);
  return lecturaRealCuenta(a,s)?a:null;
}
function insumosSaldoGasto(state, hoy){
  const accounts=(state&&state.accounts)||[];
  const monthStart=startOfMonth();
  const exps=(state&&state.expenses)||[], ms=gastosMs(exps), desde=+monthStart;
  const thisMonthExp=exps.filter(function(e,i){
    return ms[i]>=desde && expenseCountsCash(e, state);
  });
  const trAcc=accounts.find(function(a){ return a.spendFrom; });
  // El saldo va por su día (`ahoraDelSaldo`); el gasto del mes y el calendario que se devuelven, por el de hoy.
  const now=new Date(), dia=ahoraDelSaldo(state, hoy), mesSaldo=startOfMonth(dia);
  const expSaldo=+mesSaldo===desde ? thisMonthExp : thisMonthExp.filter(function(e){ return dateMs(e.date)>=+mesSaldo; });
  const injTR=(trAcc && nominaYaEntro(dia)) ? accInject(trAcc) : 0;
  const rec=recompensasEstimadas(state, trAcc, expSaldo, +mesSaldo, true);
  const roundup=rec.ru, saveback=rec.sb;
  const monthlyInvest=trAcc ? (trAcc.monthlyInvest||0) : 0;
  const curMonth=now.getMonth()+1, curYear=now.getFullYear(), today=now.getDate();
  const sy=dia.getFullYear(), sm=dia.getMonth()+1, sd=dia.getDate();
  // Un término por BANCO, no por cuenta: con dos cuentas de recibos del mismo banco se sumaba
  // dos veces y además cada una se lo restaba entero (ronda 238). Lo carga `cuentaDelNetoDeBanco`.
  const paidNetByBank={}, cuentaDe={}, alLeer={};
  accounts.forEach(function(a){
    if(!accFixed(a)||Object.prototype.hasOwnProperty.call(cuentaDe,a.ent)) return;
    // La primera = `cuentaDelNetoDeBanco`. Sin id, la propia cuenta: dos sin id no lo cargan las dos.
    cuentaDe[a.ent]=a.id!=null?a.id:a;
    // Más lo cobrado antes de su día que la lectura ya llevaba (`cobrosLeidosDelMes`, 07; H3 de la 237)
    // y las cuotas sin día que aún no han salido (`cuotasSinDiaEnElSaldo`, 07).
    paidNetByBank[a.ent]=monthNetForAccount(state,a.ent,sy,sm,sd)+cobrosLeidosDelMes(state,a.ent,sy,sm,sd)+cuotasSinDiaEnElSaldo(state,a.ent,sy,sm,sd);
    alLeer[a.ent]=paidNetByBank[a.ent]-cuotasRestadasDosVeces(state,a.ent,sy,sm,sd,lecturaDeSuSaldo(state,a.ent));
  });
  // Sin enumerar: el mapa se recorre por banco en Plan y en los tests, y la marca no es un banco.
  Object.defineProperty(paidNetByBank,"cuentaDe",{value:cuentaDe});
  // Con qué neto se ancla una lectura nueva (`netoAlLeer`, 00): sin la cuota devuelta, que esa lectura ya compensa.
  Object.defineProperty(paidNetByBank,"alLeer",{value:Object.defineProperty(alLeer,"cuentaDe",{value:cuentaDe})});
  const spentByBank=gastoDelMesPorBanco(expSaldo, trAcc&&trAcc.ent);
  // El sobre resta lo suyo esté o no entre los bancos de gasto (`gastoDelSobre`), igual que al cerrar el mes.
  if(accounts.some(isEfectivoEnt)){ const ms=+mesSaldo; spentByBank.efectivo=gastoDelSobre(((state&&state.expenses)||[]).filter(function(e){ return e&&dateMs(e.date)>=ms; }), state); }
  // Qué sobre lo resta, sin enumerar por lo mismo que `cuentaDe`.
  Object.defineProperty(spentByBank,"sobre",{value:sobreDelGasto(accounts)});
  const trasLectura=Object.create(null), lecturas=Object.create(null), del=expenseDeletedSet(state);
  accounts.forEach(function(a){
    const l=lecturaRealCuenta(a,state); if(!l) return;
    lecturas[a.id]=l;
    const vistos=new Set(l.vistos||[]), dia=dayKey(new Date(l.at)), hoy=dayKey(new Date());
    const deBanco=accounts.filter(function(x){return x&&x.ent===a.ent;});
    trasLectura[a.id]=exps.reduce(function(n,e,i){
      return n+gastoPosteriorLectura(state,a,e,l,vistos,dia,hoy,deBanco,del,trAcc,ms[i]);
    },0);
  });
  Object.defineProperty(spentByBank,"trasLectura",{value:trasLectura});
  Object.defineProperty(spentByBank,"lecturas",{value:lecturas});
  return { trasLectura:trasLectura, lecturas:lecturas, trAcc:trAcc, thisMonthExp:thisMonthExp, injTR:injTR, roundup:roundup, saveback:saveback, monthlyInvest:monthlyInvest,
    spentByBank:spentByBank, paidNetByBank:paidNetByBank, curMonth:curMonth, curYear:curYear, today:today,
    // Avisos de TR aún sin posición: tuyos, cuentan como invertidos hasta aplicarse (`recompensasPendientes`).
    rewardsPending:recompensasPendientes(state, Date.now()) };
}
/* EL PLAN DE INVERSIÓN DEL MES, UNA VEZ EN EL PATRIMONIO (26/12/2026). El saldo pintado resta el plan
   (`monthlyInvest`) desde el día 1 y lo invertido lo suma como «en camino»: cuadra mientras nadie haya
   leído el efectivo este mes. Al leerlo, el saldo se re-ancla al del banco y deja de llevar esa resta;
   seguir sumando el plan lo contaba dos veces todo el mes (7.000 leídos + 1.000 en posiciones = 8.050).
   → euros que aún hay que sumar a lo invertido. No suma nada si, con el efectivo leído este mes:
   · la fila del plan ya compró su posición (`investInvId`), o
   · Trade Republic dio las posiciones este mes, no antes que el efectivo ni que la fila del plan: cobrado,
     va en la posición; sin cobrar, sigue en la cuenta.
   En cualquier otro caso (posiciones a mano o de antes, saldo tecleado, destino en otro bróker) la app no
   puede saber dónde está ese dinero y suma el plan entero, como siempre. La marca de la lectura
   (`selloAncla`, 07) lleva `p`, el plan que se restó al anclar (si lo cambió después, el saldo ya baja la
   diferencia), y `n`, cuántas filas del plan conocía: la que llega después resta del saldo otra vez. */
function filasDelPlan(state, acc, plan){
  const exps=(state&&state.expenses)||[], marcas=gastosMs(exps), del=expenseDeletedSet(state), desde=+startOfMonth(ahoraDelSaldo(state));
  const c=Math.round(plan*100), p=Math.round(((acc.anclaReglas&&acc.anclaReglas.p)||plan)*100);
  return exps.filter(function(e,i){
    if(!(marcas[i]>=desde) || e.category!=="inversion" || expenseBankOf(e)!==acc.ent) return false;
    const k=Math.round(Number(e.amount)*100);
    return (k===c||k===p) && !e.possibleDup && !recompensaDe(e) && !expenseIsTombstoned(e,del);
  });
}
// Lo que la marca de la lectura guarda del plan; null si la cuenta no lo resta.
function planAnclado(state, acc){
  const p=accDaily(acc)?(acc.monthlyInvest||0):0;
  return p>0?{p:p, n:filasDelPlan(state,Object.assign({},acc,{anclaReglas:null}),p).length}:null;
}
/* ¿Entró en la cartera TODO lo que dijo Trade Republic? Si una posición se queda fuera (fondo nuevo sin emparejar,
   dos que caen en la misma, una sin precio), el plan pudo ir a ella: el efectivo ya no lo tiene y ninguna posición lo
   enseña. Se apunta en la cuenta, y hasta otra lectura completa `planInversionEnCamino` lo sigue sumando (26/12/2026). */
function marcaTrSinCasar(state, positions, idDe){
  const vistos={}, invs=state.investments||[];
  const falta=!(positions||[]).length || positions.some(function(po){
    const id=idDe(po);
    if(!id || po.value==null || vistos[id]) return true;
    if(id==="__new") return false;
    vistos[id]=true;
    const i=invs.find(function(x){ return x&&x.id===id; });
    return !i || fromEurAmt(po.value,i.cur||"EUR",state)==null;
  });
  const toca=function(a){ return !!a && a.ent==="trade_republic" && !!a.trSinCasar!==falta; };
  if(!(state.accounts||[]).some(toca)) return state;
  return Object.assign({},state,{accounts:state.accounts.map(function(a){ return toca(a)?Object.assign({},a,{trSinCasar:falta}):a; })});
}
function planInversionEnCamino(state, plan){
  if(!(plan>0)) return plan||0;
  const acc=((state&&state.accounts)||[]).find(function(a){ return a&&a.spendFrom; });
  const sello=acc&&anclaConReglas(acc)?acc.anclaReglas:null;
  if(!sello||!(sello.p>0)||acc.trSinCasar) return plan;
  const ms=function(v){ const n=typeof v==="number"?v:Date.parse(v||""); return isFinite(n)&&n>0?n:0; };
  const desde=+startOfMonth(ahoraDelSaldo(state)), saldo=Math.max(ms(acc.saldoLeidoAt), ms(sello.t));
  if(saldo<desde) return plan;
  const falta=Math.max(0, +(plan-sello.p).toFixed(2)), filas=filasDelPlan(state,acc,plan);
  if(filas.some(function(e){ return !!e.investInvId; })) return falta;
  const pos=ms(state.lastTrSync);
  if(acc.ent!=="trade_republic" || pos<desde) return plan;
  // La lectura pone el ISIN a lo que reconoce: sin él, esa posición no la ha traído Trade Republic.
  const invs=state.investments||[], tr=invs.filter(function(i){ return i&&!i.fileGone&&i.ent==="trade_republic"; });
  const id=acc.monthlyInvestTo||acc.rewardInv, elegido=id?invs.find(function(i){ return i&&i.id===id; }):null;
  const destino=elegido?tr.filter(function(i){ return i===elegido; }):tr;
  if(!destino.length || !destino.every(function(i){ return !!i.isin; })) return plan;
  // La fila del banco solo trae el día: la del mismo día de la lectura no dice cuál fue antes.
  const antes=filas.length>0 && filas.every(function(e){ const d=dateMs(e.date); return esFilaDeBanco(e)?d<new Date(pos).setHours(0,0,0,0):d<=pos; });
  // Efectivo y posiciones se sellan en la misma lectura con milisegundos de diferencia.
  const margen=5*60000;
  if(filas.length>(sello.n||0)) return antes && pos>saldo+margen ? falta : plan;
  return antes || pos+margen>=saldo ? falta : plan;
}
function applyAccountRole(s, totals, id, r){
  const pn=function(i){ return paidNetDeCuenta(i, totals.paidNetByBank); };
  const ruM=totals.roundupThisMonth||0, miM=totals.monthlyInvestThisMonth||0;
  const spentOwn=function(i){ return gastoDeCuenta(i, totals.spentByBank); };
  const spendBal=function(i){ return saldoCuentaGasto({value:i.value, injTR:totals.injTR||0, spentOwn:spentOwn(i), roundup:ruM, monthlyInvest:miM, ambos:accRole(i)==="ambos", paidNet:pn(i)}); };
  const shownOf=function(a){ return accDaily(a)? spendBal(a) : ((a.value||0) + pn(a)); };
  /* EL `paidNet` QUE VALE ES EL DE DESPUÉS, NO EL DE ANTES (2026-09-12, reportado por él desde
     la app: «pasó de 6700 y algo a 6400 de golpe… se arregla sincronizando otra vez»).

     `paidNetByBank` SOLO se rellena para cuentas `accFixed` (`11-app-main.js`, donde se calcula
     `totals`). O sea que una cuenta de **gasto diario** tiene `pn = 0`, y en cuanto pasa a
     **recibos** su `pn` vale los fijos ya cobrados este mes. Al re-anclar con el `pn` VIEJO,
     `value` quedaba bien para la fórmula que la cuenta dejaba atrás y mal para la que estrenaba:
     se pintaba `value + pn_nuevo`, o sea el saldo real menos los recibos del mes. Con su caso
     medido: 6700 → 6400, exactamente los 300 € del fijo domiciliado ahí.

     Rompía solo el camino que él probó —`diario → recibos` y `diario → todo`, que son los que
     hacen saltar `pn` de 0 a ≠0—; `recibos ↔ todo` no se movían (las dos son `accFixed`) y
     `recibos → diario` tampoco (el rol nuevo no mira `paidNet`).
     Y por eso sincronizar lo curaba: `applyBankBalances` vuelve a anclar contra el saldo REAL
     del banco, ya con el rol nuevo puesto.

     Aquí se calcula el `paidNet` que tendrá la cuenta CON EL ROL NUEVO, con la misma regla que
     `totals` (`paidNetDeCuenta` sobre `insumosSaldoGasto`). Ver [[misma-regla-en-dos-sitios]].
     Y como el neto del banco lo carga UNA cuenta (`cuentaDelNetoDeBanco`, ronda 238), cambiar el
     rol de una puede pasárselo a su hermana del mismo banco: esa también se re-ancla, o su saldo
     saltaría el importe de los recibos ya cobrados sin haber tocado nada en ella. */
  const fijoTras=function(rr){ return rr==="fijos"||rr==="ambos"; };
  /* Diaria = diario/ambos, no «todo lo que no sea fijos»: con la opción «Para inversiones» (2/12/2026)
     esa resta le quitaba el gasto diario a TR al marcar MyInvestor, y le ponía `spendFrom` a una
     cuenta cuyas compras no cuentan. La de inversión se ancla como una de recibos (sin neto). */
  const diariaTras=function(rr){ return rr==="diario"||rr==="ambos"; };
  const rolTras=function(a){
    if(a.id===id) return r;
    if(diariaTras(r) && accDaily(a)) return "fijos";     // solo puede haber UNA cuenta de gasto diario
    return accRole(a);
  };
  /* ⚠ TODO LO QUE BAILA CON EL ROL SE SACA DEL ESTADO DE DESPUÉS, con la MISMA función que usa
     `totals` (`insumosSaldoGasto`). Tres rechazos suyos del mismo fallo, cada uno una variable
     re-calculada a mano que no cuadraba con lo que se pinta:
       · 4.19.84 `paidNet` (los recibos ya cobrados) — 300 €.
       · 4.19.97 `spentOwn` (los gastos sin banco se los queda la diaria) — otros 300 €.
       · 4.19.101 el redondeo de TR, que salía de la diaria VIEJA — 43 € («6724 → 6681»).
     No más copias: el estado con el rol nuevo (value intacto) pasa por la misma regla. */
  const sTras=Object.assign({},s,{accounts:(s.accounts||[]).map(function(a){
    const rr=rolTras(a);
    return rr===accRole(a) ? a : Object.assign({},a,{role:rr, spendFrom:diariaTras(rr)});
  })});
  const ins=insumosSaldoGasto(sTras);
  const valueForRole=function(a,rr,shown){
    const pnNuevo=fijoTras(rr)?paidNetDeCuenta(a,ins.paidNetByBank):0;
    if(!diariaTras(rr)) return +(shown - pnNuevo).toFixed(2);
    return valueDesdeSaldo({shown:shown, injTR:ins.injTR, spentOwn:(a.ent&&ins.spentByBank[a.ent])||0, roundup:ins.roundup, monthlyInvest:ins.monthlyInvest, ambos:rr==="ambos", paidNet:pnNuevo});
  };
  // Re-anclar para conservar lo pintado no cambia con qué reglas se ancló: la marca sigue al `value` (`conValor`, 07).
  return Object.assign({},s,{accounts:s.accounts.map(function(a){
    if(a.id===id){ if(accRole(a)===r) return a; return Object.assign(conValor(a,valueForRole(a,r,shownOf(a))),{role:r, spendFrom:diariaTras(r)}); }
    if(diariaTras(r) && accDaily(a)) return Object.assign(conValor(a,valueForRole(a,"fijos",shownOf(a))),{role:"fijos", spendFrom:false});
    const rr=accRole(a);
    if(Math.abs(pn(a)-(fijoTras(rr)?paidNetDeCuenta(a,ins.paidNetByBank):0))>0.005) return conValor(a,valueForRole(a,rr,shownOf(a)));
    return a;
  })});
}
function accFixed(a){ const r=accRole(a); return r==="fijos"||r==="ambos"; }    // participa en el motor de fijos
/* Qué cuenta carga el neto del mes de su banco (`monthNetForAccount`): la PRIMERA de recibos de
   ese banco en el orden guardado. Los recibos no dicen cuenta, solo banco, así que repartirlos
   sería inventar; y la primera no cambia al promocionar otra cuenta del banco, que va al final.
   Pintar, re-anclar y cerrar el mes tienen que elegir LA MISMA: si una suma y otra no, el saldo
   salta (ronda 238). Con lectura del banco da igual cuál sea: al re-anclar cada una vuelve a
   enseñar lo que dice su banco. */
function cuentaDelNetoDeBanco(accounts, ent){
  return (accounts||[]).find(function(a){ return a&&a.ent===ent&&accFixed(a); })||null;
}
function llevaNetoDeBanco(accounts, a){
  const c=a&&cuentaDelNetoDeBanco(accounts,a.ent);
  return !!c&&(c===a||(c.id!=null&&c.id===a.id));          // misma comparación que `paidNetDeCuenta`
}
/* MIGRACIÓN DE UNA VEZ (`_netoUnaCuenta`, ronda 238): los `value` guardados antes se anclaron con
   la regla vieja, en la que cada cuenta de recibos pintaba k·N (k cuentas del banco, N su neto del
   mes). Sin esto, al actualizar, la Ahorro de quien tecleó «500» con la versión vieja pasaba a
   pintar 560 (revisión 238, P1). Se desplaza la base lo justo para que cada cuenta pinte HOY lo
   mismo que ayer: v + k·N − (la que lo carga ? N : 0). Con una cuenta por banco k=1 y no se toca.
   Un estado sin `_dynBalAnchored` guarda el saldo de hoy y lo ancla el bloque de abajo con la regla
   nueva. Sin escribir a la nube: la marca viaja con el estado como las demás. */
function migraNetoUnaCuenta(s){
  if(!s||s._netoUnaCuenta) return s;
  const accs=s.accounts||[];
  if(s._dynBalAnchored){
    const now=new Date(), cy=now.getFullYear(), cm=now.getMonth()+1, td=now.getDate(), k={}, N={};
    accs.forEach(function(a){ if(a&&accFixed(a)) k[a.ent]=(k[a.ent]||0)+1; });
    s.accounts=accs.map(function(a){
      if(!a||!accFixed(a)||!(k[a.ent]>=2)) return a;
      if(!Object.prototype.hasOwnProperty.call(N,a.ent)) N[a.ent]=monthNetForAccount(s,a.ent,cy,cm,td);
      const d=+(k[a.ent]*N[a.ent]-(llevaNetoDeBanco(accs,a)?N[a.ent]:0)).toFixed(2);
      return Math.abs(d)>0.005?conValor(a,+((a.value||0)+d).toFixed(2)):a;
    });
  }
  s._netoUnaCuenta=true;
  return s;
}
/* Arrastrar una cuenta para ordenarla o borrar su hermana puede cambiar cuál carga el neto del
   banco. Eso no es dinero que entre ni salga: cada cuenta que sigue conserva el saldo que
   enseñaba, desplazando su base lo que cambia su parte del neto (como `keepShownAcrossFlows`). */
function conservaNetoDeBanco(antes, despues){
  if(!antes||!despues||antes.accounts===despues.accounts) return despues;
  const ia=insumosSaldoGasto(antes), id=insumosSaldoGasto(despues), pa=ia.paidNetByBank, pd=id.paidNetByBank;
  const previa={}; (antes.accounts||[]).forEach(function(a){ if(a&&a.id!=null) previa[a.id]=a; });
  let cambia=false;
  const accounts=(despues.accounts||[]).map(function(a){
    // Sin id, la misma cuenta es el mismo objeto (borrar y reordenar no la copian).
    const b=a&&(a.id!=null?previa[a.id]:((antes.accounts||[]).indexOf(a)>=0&&a));
    if(!b||!accFixed(a)||!accFixed(b)) return a;
    // Y el gasto del mes, entre sobres de efectivo (`sobreDelGasto`).
    const gasto=isEfectivoEnt(a)?gastoDeCuenta(a,id.spentByBank)-gastoDeCuenta(b,ia.spentByBank):0;
    const diff=+(paidNetDeCuenta(b,pa)-paidNetDeCuenta(a,pd)+gasto).toFixed(2);
    if(Math.abs(diff)<=0.005) return a;
    cambia=true;
    return conValor(a,+((a.value||0)+diff).toFixed(2));
  });
  return cambia?Object.assign({},despues,{accounts:accounts}):despues;
}
// Inyección de nómina de la cuenta de gasto (€ que entran cada mes FUERA del sistema de flujos).
// Antes era CONFIG.TR_INJECTION hardcodeado para todos; ahora es por cuenta (a.inject). Fallback
// anclado al id de la cuenta TR del creador (patrón de migración por id) hasta que la semilla escriba el campo.
function accInject(a){ if(!a) return 0; return a.inject!=null ? a.inject : (a.id==="ebj0vbh" ? CONFIG.TR_INJECTION : 0); }

/* Lo que el CIERRE de un mes le resta a la cuenta de gasto diario por sus gastos: el gastado y el
   redondeo/saveback estimados. En una función porque «son distintos» sobre un posible repetido de
   un mes ya cerrado (`resolvePossibleDup`) tiene que desplazar el saldo justo lo que este cierre
   habría restado con esa fila contando (ronda 240, revisión P2-A).
   - Lo que el saldo restaba al pintarse durante el mes, ni más ni menos (`expenseCountsCash`, la
     misma puerta que el pintado y el anclaje; ronda 240). Antes se copiaban a mano sus exclusiones
     —el cargo de un recibo, que ya arrastra `monthNetForAccount` (12/10/2026), y el Saveback de TR
     (16/11/2026)— y faltaba el posible repetido: el día 1 el saldo bajaba de golpe lo que estaba
     marcado como posible repetido, que durante el mes no restaba.
   - Cada cuenta se come SUS compras (FIN-01, 2026-09-09). Antes `spent` sumaba el mes ENTERO y se
     lo restaba a la cuenta de gasto diario sin mirar `e.ent`: una compra pagada del sobre de
     efectivo —o un recibo de Sabadell— bajaba Trade Republic. Mismo reparto que usa el saldo que se
     PINTA durante el mes (`gastoDelMesPorBanco` + `saldoCuentaMostrada`, 00-core): si el cierre usa
     otro criterio, el saldo pega un salto el día 1.
   - El redondeo y el saveback, SOLO si la cuenta no tiene ya movimientos reales de Open Banking
     (`obFed`, 2026-08-03): desde que TR sincroniza de verdad entran como gastos reales «inversion»
     (`applyInvestBuy`) y simularlos aquí los contaba dos veces. El cargo de un recibo no cuenta como
     «el banco ya trae sus movimientos» (12/10/2026, medido: 1771,72 pasaba a 1772,52).
   - Se estiman de los MISMOS gastos que en vivo (`recompensasEstimadas`): solo su banco, y nada si
     TR ya avisó de lo real (FIN-01, 9/9).
   `viejo`: el cierre de antes de la 240 (`cierreConReglaVieja`), que restaba también el posible
   repetido. Solo cambia el gastado: su redondeo ya se estimaba sin él. */
function gastoDelCierre(s, acc, key, ay, am, viejo){
  const delMes=(s.expenses||[]).filter(e=> mkOf(parseDate(e.date))===key);
  const monthExp=delMes.filter(e=> expenseCountsCash(e, s));
  const resta=viejo ? delMes.filter(e=> !cargoDeRecibo(e, s) && recompensaDe(e)!=="saveback") : monthExp;
  const porBanco=gastoDelMesPorBanco(resta, acc.ent), spent=porBanco[acc.ent]||0;
  // El sobre de efectivo, sus propias compras aunque no esté entre los bancos de gasto (`gastoDelSobre`, como al pintar).
  porBanco.efectivo=gastoDelSobre(delMes, s);
  const obFed=(s.expenses||[]).some(function(e){ return e.source==="ob" && e.ent===acc.ent && !cargoDeRecibo(e, s); });
  const rec=obFed?{ru:0,sb:0}:recompensasEstimadas(s, acc, monthExp, +new Date(ay, am, 1), true);
  return {spent:spent, porBanco:porBanco, obFed:obFed, ru:rec.ru, sb:rec.sb};
}
/* ¿Cierra esta cuenta con la regla de antes de la 240 (el posible repetido también resta)? (P2-B de la
   revisión de 240-saldos.) Desde la 240 el ancla con la lectura del banco deja fuera del `value` el
   posible repetido, y un `value` anclado así se marca (`anclaReglas`, 07). Si la cuenta se ancló con la
   lectura del banco (`balSaldo`, el rastro que solo deja `applyBankBalances`) y la marca no vale, la
   ancló un cliente anterior, con el repetido DENTRO: cerrarla con la regla nueva lo dejaría sin restar
   nunca (+48 en el primer cierre tras actualizar). Las diarias a mano y la TR del puente se anclan con
   `insumosSaldoGasto` (`manualBalanceWrite`, `applyTrCash`), que ya dejaba fuera el repetido antes de
   la 240: con cualquier cliente su `value` significa lo nuevo, y cierran con la regla nueva.
   Se decide con el `value` de antes de cerrar: la marca solo vale con él. */
/* Lo que compra en la posición destino un dinero de recompensas (redondeo y saveback), en su moneda y al
   precio de hoy. Lo usan el cierre (`reconcileTR`) y «son distintos» de un mes cerrado, que resta de la
   cuenta el redondeo de la compra y lo tiene que llevar aquí, como el cierre (revisión de 240-dinero, P3:
   si no, el patrimonio bajaba 48 en vez de 47,50). Con `eur` negativo deshace lo mismo. */
function compraDeRecompensa(inv, eur, fx){
  const cInv = inv.cur==="USD" ? eur/(fx||1) : eur;              // a la moneda de la inversión
  const precio = (inv.shares>0 && inv.value>0) ? inv.value/inv.shares : 0;
  return { cInv:cInv, precio:precio, shares:precio ? +(inv.shares + cInv/precio).toFixed(6) : inv.shares,
    value:+((inv.value||0)+cInv).toFixed(2), cost:+((inv.cost||0)+cInv).toFixed(2) };
}
function cierreConReglaVieja(acc){
  return !!acc && acc.balSaldo!=null && !anclaConReglas(acc);
}
function reconcileTR(s){
  if(!s.accounts || !s.expenses) return s;
  const migradas=s.accounts.map(function(a){
    const r=lecturaRealCuenta(a,s);
    return r&&r!==a.leido?Object.assign({},a,{leido:r}):a;
  });
  if(migradas.some(function(a,i){return a!==s.accounts[i];}))s.accounts=migradas;
  // Puede no haberla: las demás cuentas cierran igual. Al salir aquí, el efectivo y los recibos de cada mes
  // cerrado dejaban de restar el día 1 y los saldos subían solos (24/12/2026).
  const acc=s.accounts.find(a=>a.spendFrom)||null;
  // Las que llegan con la marca de anclaje válida (`anclaConReglas`, 07) la conservan tras cerrar: el
  // cierre se hace con las reglas de esta versión. Las demás siguen sin ella (ronda 240).
  const conMarca=s.accounts.filter(function(a){ return anclaConReglas(a); });
  /* Lo cobrado antes de su día que ya traía la lectura de la marca (`cobrosLeidosDelMes`, 07; H3 de la 237),
     calculado ANTES de cerrar: la marca solo vale con el `value` con que se puso y el cierre lo va mutando
     (a la cuenta «ambos» se le suma antes la inyección y se le resta el gasto). Solo para el mes de esa
     lectura; los demás meses que se cierren solo llevan la cuota restada dos veces (fallo 17). */
  const devuelto=new Map();
  // Sin cuenta diaria se cierra con lo que ya se veía el último día: un recibo, puntual o traspaso SIN DÍA no se ha
  // restado en todo el mes, y restarlo (o sumarlo) el 1 volvería a mover el saldo solo (26/12/2026).
  const tope=function(y,m){ return acc?null:new Date(y,m,0).getDate(); };
  conMarca.forEach(function(a){
    const t=new Date(Date.parse(a.anclaReglas.t));
    if(llevaNetoDeBanco(s.accounts, a)&&isFinite(t)) devuelto.set(a, {mk:mk(t.getFullYear(),t.getMonth()), r:+t, eur:cobrosLeidosDelMes(s, a.ent, t.getFullYear(), t.getMonth()+1, tope(t.getFullYear(), t.getMonth()+1))});
  });
  // Con qué regla cierra cada una sus cuotas sin día (07), también antes de mutar: lo dice esa misma marca.
  const comoAntes=new Map(s.accounts.map(function(a){ return [a, cuotaSinDiaComoAntes(s, a.ent)]; }));
  // Leída por el puente o tecleada (sin hora del extracto): solo la cuota, con su lectura de antes de cerrar (orden 399).
  s.accounts.forEach(function(a){
    const r=!devuelto.has(a)&&llevaNetoDeBanco(s.accounts, a) ? lecturaDeSuSaldo(s, a.ent) : 0;
    if(r>0) devuelto.set(a, {mk:null, r:r});
  });
  const devueltoEn=function(a,key){ const d=devuelto.get(a); return d ? d.mk===key ? d.eur : cuotasRestadasDosVeces(s, a.ent, ay, am+1, null, d.r) : 0; };
  /* Con qué regla cierra la diaria (`cierreConReglaVieja`), decidido ANTES de mutar `value`, como `devuelto`.
     Solo el mes de su última lectura, la que dejó el repetido dentro del `value` (si no se sabe cuándo
     fue, el primero que se cierra). Los demás no tienen ancla y se pintaron, en cualquier cliente, sin
     restarlo. */
  const viejoPrimero=cierreConReglaVieja(acc), leidaEn=acc?saldoLeidoDelBanco(s, acc.ent, acc):0;
  const mesViejo=leidaEn>0 ? mkOf(new Date(leidaEn)) : null;
  const now=new Date();
  const cmKey=mkOf(now);
  /* Un estado sin `_netoUnaCuenta` se ancló con la regla vieja: cierra sus meses también con ella
     (el neto en cada cuenta) y `migraNetoUnaCuenta`, que corre justo después, lo pasa a la nueva
     sin mover lo que se pinta. Si no, el primer arranque tras cambiar de mes saltaba. */
  const cargaNeto=function(a){ return !s._netoUnaCuenta || llevaNetoDeBanco(s.accounts, a); };
  let anchor=s.trAnchor || cmKey;
  /* Sin cuenta diaria, las versiones de antes no movían `trAnchor`: puede llevar meses parado mientras él corregía
     los saldos a mano. `cierreSinDiaria` dice hasta qué mes cerró ESTA regla y solo vale si coincide con el ancla.
     Sin ella no se cierra lo de antes, se empieza a contar desde hoy: restar de golpe meses que quizá ya corrigió
     sería inventar, y actualizar la app no puede mover ningún saldo (`tr-open-banking`).
     Y una cuenta leída o tecleada después del mes que se cierra ya lo lleva dentro. */
  const leidaMes=new Map();
  if(!acc){
    // Lo saltado se apunta: el `value` sigue con lo que se le sumó al anclarlo (`cuotasSinDiaSinCerrar`, 07).
    if(s.cierreSinDiaria!==anchor){ if(anchor!==cmKey) s.cierreDesde=anchor+"/"+cmKey; anchor=cmKey; }
    s.accounts.forEach(function(a){ const t=saldoLeidoDelBanco(s, a.ent, a); if(t>0) leidaMes.set(a, mkOf(new Date(t))); });
  }
  let [ay,am]=anchor.split("-").map(Number); am=am-1;
  let guard=0;
  /* La nómina que esta cuenta ya lleva dentro y el calendario suma otra vez (`entradasAdelantadasAlCerrar`, 08): sale del `value`,
     y la del mes que viene se marca como llegada el día 1, con la misma marca de siempre (`paidYm`/`paidDay`, que ya entiende
     un móvil sin actualizar). Las dos cosas a la vez: así el saldo no se mueve ni el día 1 ni su día previsto, sea el 1, el 2 o el 5.
     Si a este móvil aún no le ha llegado el movimiento, vale lo que apuntó el que leyó (`adelantosLeidos`, 08). */
  const adelantado=function(a){
    if(!llevaNetoDeBanco(s.accounts, a)) return 0;
    const r=(devuelto.get(a)||{}).r||saldoLeidoDelBanco(s,a.ent,a)||0,van=entradasAdelantadasAlCerrar(s,a,ay,am+1,r);
    nominaProxCierre(s,a.ent,ay,am+1,van,r);
    const d=conMarca.indexOf(a)>=0&&a.anclaReglas.d;
    if(d&&d.m===mk(ay,am)) d.l.forEach(function(q){
      const f=s.flows.find(function(z){ return z&&z.id===q[0]; }), sig=!!q[1];
      if(f&&!s.expenses.some(function(e){ return e.id===q[2]; })&&!van.some(function(x){ return x.f===f&&x.sig===sig; })&&flowConfirmedDay(f,am+sig>11?ay+1:ay,(am+sig)%12+1)==null) van.push({f:f,sig:sig});
    });
    if(!van.length) return 0;
    s.flows=s.flows.map(function(f){ return !van.some(function(x){ return x.sig&&x.f===f; }) ? f : Object.assign({}, f, {paidYm:ay*12+am+2, paidDay:1, paidBank:f.to||"sabadell", paidAmount:Number(f.amount)}); });
    return van.reduce(function(n,x){ const m0=am+(x.sig?1:0);return n+flowImporteContable(s,x.f,ay+Math.floor(m0/12),m0%12+1); }, 0);
  };
  while(mk(ay,am) < cmKey && guard<120){
    const key=mk(ay,am);
    let efectivo=0;
    if(acc&&!lecturaRealCuenta(acc)){
      // Antes de tocar su `value`: con él movido, la marca de la lectura ya no vale y la nómina con «sí» se restaba dos veces (28/12/2026).
      const carga=accRole(acc)==="ambos"&&cargaNeto(acc), neto=carga?monthNetForAccount(s, acc.ent, ay, am+1, null, comoAntes.get(acc))+devueltoEn(acc, key):0, ad=carga?adelantado(acc):0;
      const viejo=viejoPrimero&&(mesViejo ? mesViejo===key : guard===0);
      const cierre=gastoDelCierre(s, acc, key, ay, am, viejo);
      efectivo=cierre.porBanco["efectivo"]||0;
      acc.value = acc.value + accInject(acc) - cierre.spent;          // mes cerrado: + inyección de nómina − gasto
      /* Qué meses cerró con la regla nueva, para que «son distintos» / «es el mismo» sobre un posible
         repetido de ese mes sepan si el cierre lo restó (`saldoTrasResolverRepetido`, 00). Un mes sin
         entrada lo cerró un cliente anterior (no conoce el mapa) o la regla vieja: se trata como viejo.
         Los últimos 12: más atrás nadie resuelve repetidos. */
      if(!viejo){
        const m=Object.assign({}, acc.cierreReglas||{}); m[key]=ANCLA_REGLAS;
        const ks=Object.keys(m).sort(); ks.slice(0, Math.max(0, ks.length-12)).forEach(function(k){ delete m[k]; });
        acc.cierreReglas=m;
      }
      // rol "ambos" (una cuenta para todo): además arrastra su neto de fijos/nómina/puntuales del mes
      // Solo si es la que carga el neto de su banco (`cuentaDelNetoDeBanco`): es la misma que lo
      // pinta durante el mes, y con dos cuentas del banco cada una lo arrastraba entero (ronda 238).
      // Con lo cobrado antes de su día que ya traía la última lectura (`devuelto`, arriba; H3 de la 237): el
      // neto cerrado lo resta y ese saldo ya lo llevaba. Solo la que carga el neto, como al pintar.
      if(carga) acc.value = +(acc.value + neto).toFixed(2);
      // Round-up & Saveback (#19): al cerrar el mes, el round-up sale del efectivo y se abona
      // (junto al saveback, dinero gratis) a la inversión destino comprando participaciones.
      // Solo sin movimientos reales del banco (`gastoDelCierre`, `obFed`).
      if(!cierre.obFed){
        const ru = cierre.ru, sb = cierre.sb;
        if(ru>0) acc.value = +(acc.value - ru).toFixed(2);             // el round-up abandona el efectivo
        const contrib = ru + sb;                                       // total que entra a la inversión (€)
        /* Lo estimado en ESTE cierre, por tipo (revisión 236, P2-E): si el primer aviso real de TR llega
           después con el dinero de este mismo mes, `aplicarRecompensasTR` lo deshace con estas cifras
           exactas y lo paga el aviso, en vez de contarlo dos veces. */
        const est = { ym:key, at:+now };
        if(ru>0) est.roundup = { eur:ru, inv:null, c:0, sh:0 };
        if(sb>0) est.saveback = { eur:sb, inv:null, c:0, sh:0 };
        if(contrib>0 && acc.rewardInv){
          const inv = s.investments && s.investments.find(function(i){ return i.id===acc.rewardInv; });
          if(inv){
            const r = compraDeRecompensa(inv, contrib, s.fx), cInv = r.cInv, precio = r.precio;
            inv.shares = r.shares; inv.value = r.value; inv.cost = r.cost;
            ["roundup","saveback"].forEach(function(k){ const x=est[k]; if(!x) return; x.inv=inv.id; x.c=+(cInv*x.eur/contrib).toFixed(6); x.sh=precio?+(x.c/precio).toFixed(6):0; });
          }
          s.trRewardsTotal = +(((s.trRewardsTotal||0)+contrib)).toFixed(2);   // acumulado histórico (€)
        }
        if(est.roundup || est.saveback) acc.trCierreEstimado = est; else delete acc.trCierreEstimado;
        // Aporte periódico a inversión (plan de ahorro, p.ej. 50€/mes al FTSE): sale del efectivo y
        // compra participaciones en su destino (por defecto el mismo del round-up).
        const mi = acc.monthlyInvest||0;
        if(mi>0){
          const dest = acc.monthlyInvestTo || acc.rewardInv;
          const inv2 = s.investments && s.investments.find(function(i){ return i.id===dest; });
          if(inv2){
            acc.value = +(acc.value - mi).toFixed(2);
            const cInv2 = inv2.cur==="USD" ? mi/(s.fx||1) : mi;
            if(inv2.shares>0 && inv2.value>0) inv2.shares = +(inv2.shares + cInv2/(inv2.value/inv2.shares)).toFixed(6);
            inv2.value = +((inv2.value||0)+cInv2).toFixed(2);
            inv2.cost  = +((inv2.cost||0)+cInv2).toFixed(2);
          }
        }
      }
      // Interés del efectivo (TR lo abona el día 1 del mes siguiente = justo al cerrar):
      // estimación % anual / 12 sobre el saldo de cierre. Sin esto el saldo derivaba unos €/mes.
      if(acc.interestApr>0) acc.value = +(acc.value + acc.value*acc.interestApr/1200).toFixed(2);
      // La cuota del mes que viene que este cierre acaba de restar como gasto (`cuotasAdelantadasAlCerrar`, 07).
      // Tras el interés: el banco ya la había cobrado.
      if(carga) acc.value = +(acc.value + cuotasAdelantadasAlCerrar(s, acc.ent, ay, am+1, (devuelto.get(acc)||{}).r||leidaEn) - ad).toFixed(2);
      // los importes manuales de round-up/saveback eran de ESTE mes que se cierra → ya aplicados, se limpian
      if(acc.roundupManual!=null) delete acc.roundupManual;
      if(acc.savebackManual!=null) delete acc.savebackManual;
    } else efectivo=gastoDelSobre(s.expenses.filter(function(e){ return mkOf(parseDate(e.date))===key; }), s);
    // Demás bancos (Sabadell, etc.): arrastran su neto del mes cerrado (ingresos − fijos − cuotas − puntuales − transfers)
    const sobre=sobreDelGasto(s.accounts);
    s.accounts.forEach(function(a2){
      if(a2.spendFrom || lecturaRealCuenta(a2) || leidaMes.get(a2)>key) return;
      // El neto lo arrastra la misma cuenta que lo pinta durante el mes (ronda 238).
      // Y lo cobrado antes de su día que ya traía la lectura (`devuelto`, arriba; H3 de la 237).
      let v=(a2.value||0) + (cargaNeto(a2) ? monthNetForAccount(s, a2.ent, ay, am+1, tope(ay, am+1), comoAntes.get(a2)) + devueltoEn(a2, key) : 0);
      // El sobre de efectivo SÍ arrastra sus propias compras al cerrar: durante el mes
      // `saldoCuentaMostrada` ya se las resta, y sin esto el saldo del sobre rebotaba hacia
      // arriba el día 1. Los demás bancos NO restan gastos a propósito (00-core, saldo mostrado:
      // «las manuales sin OB las ajusta él a mano»), así que aquí tampoco.
      // Con dos sobres, solo el que lo resta al pintar (`sobreDelGasto`).
      if(a2===sobre) v -= efectivo;
      // Con el uso «Todo» y sin ser la elegida también restaba sus compras al pintarse: sin esto volvían solas el día 1.
      else if(!acc && accDaily(a2)) v -= gastoDelCierre(s, a2, key, ay, am).spent;
      if(accFixed(a2)) v -= adelantado(a2);
      a2.value = +v.toFixed(2);
    });
    am++; if(am>11){am=0;ay++;}
    guard++;
  }
  // Se mutan en su sitio (como `value` arriba): la marca sigue al `value` cerrado.
  if(guard) conMarca.forEach(function(a){ if(lecturaRealCuenta(a))return; a.anclaReglas=selloAncla(a.value, a.anclaReglas.t, null, a.anclaReglas.ap); });
  // Un móvil que aún va por el mes anterior no reabre el que otro ya cerró: el otro lo cerraba otra vez
  // (nómina y gasto por duplicado) y se respondían sin fin. Más de un mes adelante es un reloj mal puesto.
  s.trAnchor=mkOf(ahoraDelSaldo(s));
  s.cierreSinDiaria=s.trAnchor;   // también con diaria: puede dejar de tenerla antes del próximo cierre
  return s;
}

const uid=()=> Math.random().toString(36).slice(2,10);
const FREQ_M = { mes:1, mensual:1, bimestral:1/2, trimestral:1/3, semestral:1/6, "año":1/12, anual:1/12, semana:4.345 };

/* ---- Round-up & Saveback de TR (#19): calderilla y cashback que TR mueve a inversión ---- */
// Calderilla de una compra: TR redondea al € superior (2,00→3,00=1€; 5,95→6,00=0,05).
function spareOf(amt){ amt=Math.abs(amt||0); return +(Math.floor(amt)+1-amt).toFixed(2); }
// Round-up/saveback SOLO cuentan compras con tarjeta: gasto real (amount>0) que no esté
// marcado noCard (bizum/transferencia a personas, que TR no redondea ni bonifica).
// Tampoco lo que ya es inversión, traspaso o cuota: no es una compra (el propio Round up que avisa TR
// no puede redondearse a sí mismo).
function isCardSpend(e){ return e && e.amount>0 && !e.noCard && !CAT_NEUTRAS[e.category]; }
// Round-up total de una lista de gastos × multiplicador.
function roundupOf(expenses, mult){ if(!mult||mult<=0) return 0; let s=0; (expenses||[]).forEach(function(e){ if(isCardSpend(e)) s+=spareOf(e.amount); }); return +(s*mult).toFixed(2); }
// Saveback: 1% del gasto con tarjeta del periodo, tope 15€/mes (dinero gratis de TR).
function savebackOf(expenses){ let g=0; (expenses||[]).forEach(function(e){ if(isCardSpend(e)) g+=e.amount; }); return +Math.min(15, g*0.01).toFixed(2); }
const RU_MULTS=[0,2,3,5,10];

/* ROUND UP Y SAVEBACK QUE AVISA TRADE REPUBLIC (16/11/2026, petición suya). `ingest` los apunta en
   Inversión con nombre fijo («Round up» / «Saveback», también en `obName`, así que renombrar la fila no
   le quita lo que es). Qué hace cada uno con el dinero, y por qué:
   · Round up: es TU efectivo que TR manda al fondo. Sale del saldo (como la salida del banco, a la que
     sustituye: el «Movimiento» sin nombre que trae luego el banco se empareja solo con él y deja de
     contar). No es gasto: el gasto ya fueron las compras redondeadas. Patrimonio: −X efectivo +X fondo.
   · Saveback: lo pone TR. Su banco lo abona y lo retira al día siguiente (CRDT + DBIT), así que tu
     efectivo no cambia: esta fila NO cuenta en el saldo, ni como ingreso ni como gasto. Lo único que
     cambia es el fondo (+X), y con él el patrimonio, una sola vez.
   → "roundup" | "saveback" | null. Solo lo que llega por el aviso de TR, nunca un apunte a mano. */
const RECOMPENSA_POR_NOMBRE={ "round up":"roundup", "saveback":"saveback" };
function recompensaDe(e){
  if(!e || e.category!=="inversion" || e.source!=="macrodroid" || expenseBankOf(e)!=="trade_republic") return null;
  return RECOMPENSA_POR_NOMBRE[String(e.obName!=null?e.obName:(e.merchant||"")).trim().toLowerCase()]||null;
}
/* Las filas de aviso, una vez por array de gastos: el histórico entero se recorre solo cuando cambia
   (lo leen el saldo, Cartera, el reto y el efecto que las aplica). → [{e, k, ms}]. */
const filasRecompensaCache=new WeakMap();
function filasRecompensa(state){
  const exps=state&&state.expenses;
  if(!Array.isArray(exps)) return [];
  let out=filasRecompensaCache.get(exps);
  if(out) return out;
  out=[];
  exps.forEach(function(e){ if(!e || e.category!=="inversion") return; const k=recompensaDe(e); if(k) out.push({ e:e, k:k, ms:dateMs(e.date) }); });
  filasRecompensaCache.set(exps, out);
  return out;
}
/* Lo que avisó TR en una ventana: {roundup:€, saveback:€, hay:{roundup,saveback}}. `hay` mira 40 días
   antes de `desde` porque TR invierte el redondeo de un mes ya entrado el siguiente. */
function recompensasReales(state, ent, desdeMs, hastaMs){
  const out={ roundup:0, saveback:0, hay:{} };
  if(!state || ent!=="trade_republic") return out;
  const filas=filasRecompensa(state);
  if(!filas.length) return out;
  const del=expenseDeletedSet(state);
  filas.forEach(function(f){
    if(f.e.possibleDup || expenseIsTombstoned(f.e,del)) return;
    if(f.ms>=desdeMs-40*864e5) out.hay[f.k]=true;
    if(f.ms>=desdeMs && f.ms<hastaMs) out[f.k]=+(out[f.k]+(Number(f.e.amount)||0)).toFixed(2);
  });
  return out;
}
/* EL REDONDEO Y EL SAVEBACK ESTIMADOS, EN UN SOLO SITIO (16/11/2026). Vivían copiados en cinco
   (saldo, re-anclaje del banco, cierre de mes, patrimonio y Cartera) y contaban mal dos cosas:
   1. Compras de CUALQUIER banco y el efectivo («roundup/saveback contando cash y otros bancos»): TR solo
      redondea lo pagado con SU tarjeta. Ahora: lo de ese banco y lo apuntado a mano sin banco.
   2. Con el aviso real de TR, la estimación seguía restando del saldo y sumando al patrimonio: el mismo
      dinero dos veces. Desde el PRIMER aviso real de un tipo (`trAvisosDesde`, que no caduca) su
      estimación es 0 para siempre; la ventana de 40 días cubre lo que aún no se ha aplicado.
   `manual`: el importe que él tecleó en Cartera, que gana a la estimación (no a lo real).
   → {ru, sb} en euros. */
function recompensasEstimadas(state, acc, gastos, mesMs, manual){
  if(!acc) return { ru:0, sb:0 };
  const d=new Date(mesMs), sig=+new Date(d.getFullYear(), d.getMonth()+1, 1);
  const reales=recompensasReales(state, acc.ent, mesMs, sig), desde=acc.trAvisosDesde||{};
  // `trAvisosDesde` es una FECHA: un mes que acabó más de 40 días antes del primer aviso no lo cubre
  // ningún aviso (TR invierte lo de un mes ya entrado el siguiente), así que un cierre de puesta al día
  // de esos meses sí estima.
  const real=function(k){ return !!(reales.hay[k] || (desde[k] && sig>desde[k]-40*864e5)); };
  const propias=(gastos||[]).filter(function(e){ const b=expenseBankOf(e); return b ? b===acc.ent : accDaily(acc); });
  const ru=real("roundup") ? 0 : (manual && acc.roundupManual!=null ? acc.roundupManual : roundupOf(propias, acc.roundup||0));
  const sb=real("saveback") ? 0 : (manual && acc.savebackManual!=null ? acc.savebackManual : (acc.saveback ? savebackOf(propias) : 0));
  return { ru:ru, sb:sb };
}
/* A qué posición va cada uno. Round up → `rewardInv` (el mismo destino de siempre); Saveback →
   `savebackInv`, y si nunca se eligió, el de siempre. "" = ninguno a propósito. */
/* Solo una posición de TR puede recibirlos: TR invierte el redondeo en su casa, nunca en un fondo de
   otro bróker. Un `rewardInv` que apunte a otro (lo dejaba elegir el ajuste viejo, sin filtrar) no es
   destino: el aviso queda pendiente hasta elegir una de TR (filtro de diseño 237, F3). */
/* CUALQUIER BANCO (#754-3, 04/12/2026): «no sólo TRADE republic, hay otros bancos que permiten una u
   otra o ambas cosas». Cada cuenta guarda los suyos (`roundup`, `saveback`, `rewardInv`, `savebackInv`)
   y su destino es una posición de SU banco. Sin banco = Trade Republic, como siempre: los datos viejos
   no se mueven. */
function posicionesRecompensa(state, ent){
  return ((state&&state.investments)||[]).filter(function(i){ return i && i.ent===ent; });
}
function posicionesTR(state){ return posicionesRecompensa(state, "trade_republic"); }
// La cuenta de ese banco que guarda sus recompensas: la de gasto diario si hay varias (la de siempre en TR).
function cuentaRecompensa(state, ent){
  const cs=((state&&state.accounts)||[]).filter(function(a){ return a && a.ent===ent; });
  return cs.find(function(a){ return a.spendFrom; }) || cs[0] || null;
}
function recompensaActiva(acc){ return !!acc && ((acc.roundup||0)>0 || !!acc.saveback); }
function destinoRecompensa(state, k, ent){
  ent=ent||"trade_republic";
  const acc=cuentaRecompensa(state, ent);
  if(!acc) return null;
  const id=k==="saveback" && acc.savebackInv!=null ? acc.savebackInv : acc.rewardInv;
  return id ? (posicionesRecompensa(state, ent).find(function(i){ return i.id===id; })||null) : null;
}
const RECOMPENSA_VENTANA_MS=120*864e5;
/* Avisos que aún no están en ninguna posición (sin destino elegido, o sin tipo de cambio para una en
   dólares). Siguen siendo tuyos: el patrimonio los cuenta como invertidos hasta que se apliquen, para
   que un Round up sin destino no lo baje (revisión de dinero 236, P2-D). Sin límite de días: pasada la
   ventana ya no se aplica solo, pero sigue siendo tuyo y el neto no cae de golpe. Lo ya aplicado nunca
   cuenta aquí porque su entrada del libro no se borra (se compacta). → euros. */
function recompensasPendientes(state, nowMs){
  const led=(state&&state.trRecompensas)||{}, filas=filasRecompensa(state);
  if(!filas.length) return 0;
  const del=expenseDeletedSet(state);
  let n=0;
  filas.forEach(function(f){
    if(led[f.e.id] || f.e.possibleDup || f.e.pending || !(Number(f.e.amount)>0) || expenseIsTombstoned(f.e,del)) return;
    n+=Number(f.e.amount);
  });
  return +n.toFixed(2);
}
/* Deshace lo que sumó un aviso a su posición (`reverseInvestBuy` con lo que se guardó, no recalculado):
   al sacarlo de Inversión o al borrarlo (revisión 236, P1-B). Lo que ya traía el puente de TR no se
   sumó, así que no se resta; su marca se queda para no sumarlo si vuelve a Inversión. */
function revertirRecompensa(state, id){
  const led=state&&state.trRecompensas, f=led&&led[id];
  // Una entrada compactada (más de un año, sin `inv` ni `x`) tampoco: borrarla haría que el aviso
  // volviera a contar como pendiente con la posición ya sumada (re-revisión 236).
  if(!f || f.puente || (!f.inv && !f.x)) return state;
  // La compra de fondo de MyInvestor (`k:"fondo"`, #754) no sumó al acumulado de recompensas de TR.
  const s=f.inv ? reverseInvestBuy(state, f.inv, f.sh, f.c, f.k==="fondo"?0:f.eur) : state;
  const nuevo=Object.assign({},led); delete nuevo[id];
  return Object.assign({},s,{ trRecompensas:nuevo });
}
/* ¿Hay un aviso vivo de TR para este apunte del banco? Mismo banco y céntimo en ±3 días. Si él marca a
   mano como Inversión ese «Movimiento», el dinero ya lo sumó el aviso: no se compra otra vez (P1-B). */
function avisoRecompensaGemelo(state, e){
  if(!e || !esFilaDeBanco(e) || expenseBankOf(e)!=="trade_republic") return false;
  const c=Math.round(Number(e.amount)*100), ms=dateMs(e.date), del=expenseDeletedSet(state);
  return filasRecompensa(state).some(function(f){
    return Math.round(Number(f.e.amount)*100)===c && Math.abs(f.ms-ms)<=3*864e5 && !expenseIsTombstoned(f.e,del);
  });
}
/* SUMAR CADA AVISO A SU POSICIÓN, UNA SOLA VEZ (16/11/2026). Aportación y coste suben lo mismo (y las
   participaciones al precio de hoy), igual que `applyInvestBuy`. Lo ya sumado vive en
   `trRecompensas[id de la fila]`, que viaja con la cartera en el mismo estado: un segundo móvil, un
   pull o reabrir la app no lo vuelven a sumar. Lo llama un efecto SOLO tras un pull de estado bueno
   (11-app-main), para no escribir encima de una cartera vieja.
   · Sin destino (o sin cambio para una posición en dólares): queda pendiente, contado como invertido
     (`recompensasPendientes`), y se aplica una vez cuando lo haya.
   · Si el puente de TR leyó la posición DESPUÉS del aviso (`brokerAt`), su cifra ya lo incluye.
   · Un posible repetido espera a que se resuelva. Un aviso borrado (lápida) devuelve lo que sumó.
   · El PRIMER aviso de cada tipo apaga para siempre su estimación (`trAvisosDesde`) y deshace la del
     último cierre de mes (`trCierreEstimado`): ese dinero lo paga ahora el aviso real (P2-E).
   Pura; devuelve el MISMO estado si no hay nada nuevo (corre en un efecto con cada cambio). */
/* LA COMPRA DEL FONDO QUE AVISA MYINVESTOR (#754 punto 4, encargo del dueño 04/12/2026). El aviso
   «Cargo de FIDELITY MSCI WORLD INDEX P AC en tu cuenta» llega como Inversión con el fondo de comercio y
   `obName` «Compra de fondo» (ingest). El dinero entra en la cuenta y sale al fondo en el mismo paso
   (neto 0 en el efectivo, `expenseSaleDelSaldo`) y se suma UNA vez a la posición de MyInvestor que case
   por nombre: todas las palabras propias de la posición («MSCI World») tienen que estar en el fondo.
   Lo ya sumado vive en el MISMO libro `trRecompensas[id]` (`k:"fondo"`, con su copia `x`): viaja con las
   inversiones, y borrar la fila (lápida) o sacarla de Inversión lo devuelve igual que un Round up; si el
   aviso vuelve a llegar, la lápida lo corta. Sin posición que
   case, o con dos, no se suma a ninguna. Si el puente de MyInvestor leyó la posición después del aviso
   (`brokerAt`), su cifra ya lo incluye. Pura; devuelve el MISMO estado si no hay nada nuevo. */
function aplicarRecompensasTR(state, nowMs){
  // Las compras de fondo de MyInvestor (#754, comentario de arriba). En línea, sin función nueva que
  // vigilar: este efecto lo vigila el registro de tandas (beta-sources.json).
  const comprasFondo=function(state){
    const exps=(state&&state.expenses)||[];
    const filas=exps.filter(function(e){ return !!e && e.category==="inversion" && expenseBankOf(e)==="myinvestor" && !esFilaDeBanco(e) && String(e.obName||"").trim()==="Compra de fondo"; });
    if(!filas.length) return state;
    const prev=state.trRecompensas||{}, del=expenseDeletedSet(state), desde=nowMs-RECOMPENSA_VENTANA_MS;
    const GENERICAS={index:1,indice:1,fund:1,fondo:1,fi:1,etf:1,ucits:1,acc:1,ac:1,dist:1,p:1,a:1,i:1,c:1,eur:1,usd:1,clase:1,class:1,de:1,the:1};
    const palabras=function(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9&]+/).filter(function(w){ return w && !GENERICAS[w]; }); };
    let s=state, led=null;
    filas.forEach(function(e){
      const ms=dateMs(e.date);
      if(prev[e.id] || (led&&led[e.id]) || e.possibleDup || e.pending || e.autoGemelo || !(Number(e.amount)>0) || !(ms>=desde) || expenseIsTombstoned(e,del)) return;
      const fondo=palabras(e.merchant);
      const casan=(s.investments||[]).filter(function(i){
        if(!i || i.ent!=="myinvestor") return false;
        const p=palabras(i.name);
        return p.length>0 && p.every(function(w){ return fondo.indexOf(w)>=0; });
      });
      if(casan.length!==1) return;
      const inv=casan[0], eur=+Number(e.amount).toFixed(2);
      if(!led) led=Object.assign({},prev);
      if(inv.brokerAt && inv.brokerAt>=ms){ led[e.id]={ k:"fondo", d:ms, eur:eur, inv:inv.id, sh:0, c:0, puente:true, x:Object.assign({},e) }; return; }
      const c=fromEurAmt(eur, inv.cur||"EUR", s);
      if(c==null){ delete led[e.id]; return; }
      const sh=(inv.shares>0 && inv.value>0) ? +(c/(inv.value/inv.shares)).toFixed(6) : 0;
      const nuevo=Object.assign({},inv,{ shares:+(((inv.shares||0)+sh)).toFixed(6), value:+(((inv.value||0)+c)).toFixed(2), cost:+(((inv.cost||0)+c)).toFixed(2) });
      s=Object.assign({},s,{ investments:(s.investments||[]).map(function(i){ return i.id===inv.id?nuevo:i; }) });
      led[e.id]={ k:"fondo", d:ms, eur:eur, inv:inv.id, sh:sh, c:c, x:Object.assign({},e) };
    });
    if(!led) return state;
    return Object.assign({},s,{ trRecompensas:led });
  };
  const filas=filasRecompensa(state), prev=(state&&state.trRecompensas)||{};
  if(!filas.length && !Object.keys(prev).length) return comprasFondo(state);
  const desde=nowMs-RECOMPENSA_VENTANA_MS, del=expenseDeletedSet(state);
  let led=null, s=state;
  const libro=function(){ if(!led) led=Object.assign({},prev); return led; };
  /* Borrado en cualquier móvil: devuelve lo sumado. Se decide por ID, no por contenido (re-revisión 236,
     P2-N): mientras la fila siga en los gastos NO se revierte —un «es el mismo» sobre un aviso repetido
     deja una lápida con la misma clave que el vivo—, y su copia `x` se refresca entera en cada pasada
     para que la lápida de un renombrado o de una identidad nativa case. Solo ausente por id y con
     lápida se devuelve. Ausente es fiable: esto corre tras un pull completo. */
  const vivas=new Map();
  (state.expenses||[]).forEach(function(e){ if(e && e.id!=null) vivas.set(e.id, e); });
  Object.keys(prev).forEach(function(id){
    const f=prev[id];
    if(!f || !f.x) return;
    const viva=vivas.get(id);
    if(viva){
      const x=Object.assign({},viva);
      if(JSON.stringify(x)!==JSON.stringify(f.x)) libro()[id]=Object.assign({},f,{ x:x });
      return;
    }
    // Renombrada y borrada sin una pasada entre medias, la lápida lleva el nombre nuevo: vale una del
    // mismo día e importe, porque la fila ya falta por id (re-revisión 236).
    const pre=String(f.x.date).slice(0,10)+"|"+f.x.amount+"|";
    const lapida=expenseIsTombstoned(f.x,del) || (state.deleted||[]).some(function(k){ return typeof k==="string" && k.indexOf(pre)===0; });
    if(!f.puente && lapida){ s=revertirRecompensa(Object.assign({},s,{trRecompensas:libro()}), id); led=s.trRecompensas; }
  });
  const accIx=(s.accounts||[]).findIndex(function(a){ return a && a.ent==="trade_republic"; });
  filas.forEach(function(f){
    const e=f.e, k=f.k, ms=f.ms;
    if(prev[e.id] || (led&&led[e.id]) || e.possibleDup || e.pending || !(Number(e.amount)>0) || !(ms>=desde) || expenseIsTombstoned(e,del)) return;
    const acc=accIx>=0 ? s.accounts[accIx] : null;
    if(acc && !(acc.trAvisosDesde&&acc.trAvisosDesde[k])){
      const a=Object.assign({},acc,{ trAvisosDesde:Object.assign({},acc.trAvisosDesde,(function(){ const o={}; o[k]=ms; return o; })()) });
      const ce=a.trCierreEstimado, est=ce&&ce[k];
      // El cierre del mes anterior al aviso (o de su mismo mes) estimó este dinero: fuera, lo paga el aviso.
      const mesAviso=mkOf(new Date(ms)), mesAntes=mkOf(new Date(new Date(ms).getFullYear(), new Date(ms).getMonth()-1, 1));
      if(est && (ce.ym===mesAviso || ce.ym===mesAntes)){
        // Devolver la estimación del cierre no cambia con qué reglas se ancló la cuenta: la marca la sigue (`ponValor`, 07).
        if(k==="roundup") ponValor(a, +((a.value||0)+est.eur).toFixed(2));
        // Si el puente de TR reescribió esa posición después del cierre, lo estimado ya no está en ella.
        const pos=est.inv && (s.investments||[]).find(function(i){ return i.id===est.inv; });
        if(est.inv && est.c && !(pos && pos.brokerAt && ce.at && pos.brokerAt>=ce.at)) s=reverseInvestBuy(s, est.inv, est.sh, est.c, est.eur);
        const resto=Object.assign({},ce); delete resto[k]; a.trCierreEstimado=resto;
      }
      s=Object.assign({},s,{ accounts:s.accounts.map(function(x,i){ return i===accIx?a:x; }) });
    }
    const inv=destinoRecompensa(s, k);
    if(!inv) return;
    const eur=+Number(e.amount).toFixed(2);
    const x=Object.assign({},e);
    if(inv.brokerAt && inv.brokerAt>=ms){ libro()[e.id]={ k:k, d:ms, eur:eur, inv:inv.id, sh:0, c:0, puente:true, x:x }; return; }
    const c=fromEurAmt(eur, inv.cur||"EUR", s);
    if(c==null) return;
    const sh=(inv.shares>0 && inv.value>0) ? +(c/(inv.value/inv.shares)).toFixed(6) : 0;
    const nuevo=Object.assign({},inv,{ shares:+(((inv.shares||0)+sh)).toFixed(6), value:+(((inv.value||0)+c)).toFixed(2), cost:+(((inv.cost||0)+c)).toFixed(2) });
    s=Object.assign({},s,{ investments:(s.investments||[]).map(function(i){ return i.id===inv.id?nuevo:i; }),
      trRewardsTotal:+(((s.trRewardsTotal||0)+eur)).toFixed(2) });
    libro()[e.id]={ k:k, d:ms, eur:eur, inv:inv.id, sh:sh, c:c, x:x };
  });
  if(!led && s===state) return comprasFondo(state);
  if(led){
    // Pasado el año ya no se deshace nada: se compacta a {k, d} para que no crezca, pero NO se borra
    // (sin entrada, `recompensasPendientes` lo volvería a contar).
    Object.keys(led).forEach(function(id){ const f=led[id]; if(f && !(f.d>=nowMs-365*864e5) && f.x) led[id]={ k:f.k, d:f.d }; });
    s=Object.assign({},s,{ trRecompensas:led });
  }
  // Las compras de fondo de MyInvestor (#754) van en la misma pasada: mismo efecto, tras un pull bueno.
  return comprasFondo(s);
}

/* ---- Metas de ahorro (#15): helpers de progreso/previsión + celebración ---- */
const GOAL_EMOJIS=["🎯","✈️","🏠","🚗","💍","🎓","🛟","🎮","💻","🏖️","🎁","💰","📱","🐱"];
function goalPct(g){ const tg=(g&&g.target)||0; return tg>0 ? Math.min(100, Math.max(0,((g.saved||0)/tg)*100)) : 0; }
function goalRemaining(g){ return Math.max(0, ((g&&g.target)||0)-((g&&g.saved)||0)); }
/* LO QUE LLEVA CADA META DESDE GASTOS (24/10/2026): la suma de los cargos marcados «es aportación
   a la meta X», en céntimos para no arrastrar decimales. Se calcula al vuelo y NUNCA se escribe
   en `saved`: así quitar la marca devuelve la meta exactamente a como estaba, y el otro móvil no
   puede sumarla otra vez al mezclar metas. Fuera lo que no es dinero de verdad: un posible
   repetido pendiente o una fila borrada (lápida) no suman, igual que no cuentan en el gasto.
   Una pasada para todas las metas, guardada por la referencia de `expenses` (solo cambia cuando
   cambia algún gasto) y de las lápidas. → { goalId: {c: céntimos, n: cargos} } */
const _metaAportesMemo=new WeakMap();
function metaAportes(state){
  const exps=(state&&state.expenses)||[];
  const del=expenseDeletedSet(state);
  const hit=_metaAportesMemo.get(exps);
  if(hit && hit.del===del) return hit.map;
  const map=Object.create(null);
  exps.forEach(function(e){
    const id=metaDeGasto(e);
    if(!id || e.possibleDup || e.autoGemelo || !(e.amount>0)) return;
    if(expenseIsTombstoned(e,del)) return;
    const c=Math.round(e.amount*100);
    if(!Number.isSafeInteger(c)) return;
    const m=map[id]||(map[id]={c:0,n:0});
    m.c+=c; m.n++;
  });
  _metaAportesMemo.set(exps,{del:del,map:map});
  return map;
}
// Lo ahorrado que se ENSEÑA: lo apuntado en la meta + lo marcado desde Gastos.
function metaAhorrado(g, state){
  const a=g&&metaAportes(state)[g.id];
  return +(((Math.round(((g&&g.saved)||0)*100))+(a?a.c:0))/100).toFixed(2);
}
/* Copia SOLO PARA PINTAR (porcentaje, barra, «X de Y», previsión): `saved` ya lleva lo marcado y
   `aportado` dice cuánto. No se le pasa nunca a una hoja que edite la meta: guardaría la suma
   encima de lo apuntado a mano. Sin nada marcado devuelve la meta tal cual. */
function metaConAportes(g, state){
  const a=g&&metaAportes(state)[g.id];
  if(!a || !a.c) return g;
  return Object.assign({}, g, { saved:metaAhorrado(g,state), aportado:a.c/100, aportes:a.n });
}
function metaTieneAportes(state, goalId){ return !!metaAportes(state)[goalId]; }
// meses enteros desde hoy hasta una fecha "YYYY-MM" (negativo = ya pasada); null si no hay fecha
function monthsUntil(ym){ if(!ym) return null; const p=String(ym).split("-"); const d=new Date(); return (+p[0]-d.getFullYear())*12 + ((+p[1]-1)-d.getMonth()); }
// etiqueta "mes año" sumando n meses al mes actual
function monthYearIn(n){ const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()+(n||0)); return monthShort(d.getMonth())+" "+d.getFullYear(); }
// frase viva de previsión a partir del ahorro mensual real → {text, cls:""|"ok"|"warn"}
function goalEta(g, monthlySaving){
  const rem=goalRemaining(g);
  if((g&&g.done) || rem<=0) return {text:t("gl_eta_reached"), cls:"ok"};
  // aporte mensual elegido PARA esta meta tiene prioridad sobre el ahorro global
  const m = (g && g.monthly>0) ? g.monthly : monthlySaving;
  const dl=monthsUntil(g.deadline);
  if(dl!=null){
    if(dl<=0) return {text:t("gl_eta_overdue"), cls:"warn"};
    const need=rem/dl;
    if(m>0 && m>=need) return {text:tf("gl_eta_ok",{x:eur0(rem),m:dl}), cls:"ok"};
    return {text:tf("gl_eta_behind",{x:eur0(need)}), cls:"warn"};
  }
  // En céntimos, como las cuotas de deuda: 72,45 a 10,35 al mes son 7 meses, no 8 (revisión 237).
  if(Math.round(m*100)>0){ const months=Math.max(1,cuotasQueQuedan(rem,m)); return {text:tf("gl_eta",{x:eur0(m),when:monthYearIn(months)}), cls:""}; }
  // Sin ritmo no hay previsión que dar, y no se pinta nada: «Empieza a ahorrar para ver la
  // previsión» salía en cada tarjeta, también con media meta ya ahorrada (auditoría 237, P1-7).
  return {text:"", cls:""};
}
// confeti DOM: ligero, se autolimpia. Para celebrar una meta cumplida.
function celebrate(){
  // Rediseño: confeti reservado SOLO a metas cumplidas y más suave (26 piezas, paleta calmada
  // mint+dorado, opacidad ~.85). Antes: 90 piezas y 5 colores (competía con los momentos silenciosos).
  try{
    if(window.matchMedia && window.matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const colors=["#5FD08A","#7DE8A8","#E6C36A"];
    for(let i=0;i<26;i++){
      const c=document.createElement("div"); c.className="confetti";
      c.style.left=(Math.random()*100)+"vw";
      c.style.background=colors[i%colors.length];
      c.style.animationDelay=(Math.random()*0.35)+"s";
      c.style.animationDuration=(2.6+Math.random()*1.5)+"s";
      c.style.opacity="0.85";
      document.body.appendChild(c);
      setTimeout(function(){ c.remove(); },4600);
    }
  }catch(e){}
}

/* ============================================================
   GAMIFICACIÓN (#15 capas Retos + Logros) — TODO DERIVADO de los datos,
   sin marcar nada a mano. savedScore = ahorrado en metas + recompensas TR acumuladas.
   ============================================================ */
const RU_GOAL=30;                       // €/mes objetivo de round-up+saveback (reto)
const GM_LEVELS=[0,250,1000,3000,8000]; // umbrales de savedScore por nivel
function median(arr){ const a=(arr||[]).slice().sort(function(x,y){return x-y;}); const n=a.length; if(!n) return 0; return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2; }
/* Detector de SUSCRIPCIONES: el mismo cobro que se repite con un periodo fijo. Se mira CADA cobro,
   no lo que suma el mes: antes se agrupaba por suma mensual y quien va al súper cada semana gasta
   parecido cada mes, así que Mercadona, Repsol, el bar y hasta la cuota del coche salían como
   «5 meses seguidos» y la bandeja decía 913 € al mes (auditoría de diseño 237, P1-3). Ahora, por
   comercio:
   · los cobros se juntan por IMPORTE casi igual (±10 %, mínimo 0,50 €: una subida de 12,99 a
     13,99 sigue siendo la misma). Así Apple con iCloud y Music son dos, y Prime no se pierde entre
     las compras de Amazon con el mismo nombre;
   · cada grupo tiene que repetirse con PERIODO regular, semana, mes o año, con la holgura del
     banco al apuntar (`PERIODOS`) y como mucho la mitad de los periodos sin cobro;
   · fuera lo que nunca es una suscripción: ingresos, cuotas de deuda (`debtId`, ya restan en el
     Plan), lo enlazado a un recibo (`reciboId`), traspasos e inversiones, posibles duplicados y el
     gasto diario (`NO_CAT`): el súper o la gasolina pueden caer un mes 50 € justos y no son
     una suscripción.
   Lo que ya es un recibo por nombre o por el motor de pagos lo casa el calendario (`csEnlaces`), que no lo cuenta dos veces.
   Devuelve {key,mkey,name,cat,per,amount,mensual,yearly,months,span,last,active,ult,lastMs}:
   `amount` es lo de CADA cobro (la mediana de los tres últimos), `mensual` lo que pesa al mes,
   `months`/`span` los cobros y los periodos del primero al último (iguales = ninguno saltado). */
function detectSubscriptions(expenses){
  /* Las reglas van DENTRO de la función: el registro de la beta vigila lo que lee cada una, y un
     ayudante o una tabla global nuevos la dejarían «sin vigilar» en todas las tandas que la usan. */
  // Nunca son una suscripción: el gasto diario, lo que mueve tu dinero (traspaso, inversión, cuota
  // de deuda) y los ingresos.
  const NO_CAT={ super:1, pan:1, bares:1, gasolina:1, heladeria:1, taxi:1, parking:1, zona_azul:1, peajes:1,
    ingreso:1, traspaso:1, inversion:1, deudas:1 };
  // Periodo en días, holgura del banco al apuntar, cobros mínimos, periodos que puede saltar seguidos
  // y cuánto puede pasar desde el último para seguir viva. El mes va primero: un cobro cada 28 días
  // es un mes, no cuatro semanas.
  const PERIODOS=[
    {per:"mes",    d:30.44, tol:5,  min:3, salto:3, viva:0},
    {per:"semana", d:7,     tol:2,  min:4, salto:1, viva:21},
    {per:"anio",   d:365.25,tol:20, min:2, salto:1, viva:400}
  ];
  const periodo=function(ms){
    for(let i=0;i<PERIODOS.length;i++){
      const p=PERIODOS[i];
      if(ms.length<p.min) continue;
      let slots=1, ok=true, dos=true;
      for(let j=1;j<ms.length && ok;j++){
        const d=(ms[j]-ms[j-1])/864e5, k=Math.round(d/p.d);
        if(k<1 || k>p.salto || Math.abs(d-k*p.d)>p.tol+(k-1)) ok=false;
        slots+=k; if(k!==2) dos=false;
      }
      if(ok && ms.length*2>=slots) return {p:p, slots:slots, cada:dos?2:1};
    }
    return null;
  };
  const now=new Date(), nowMs=now.getTime();
  const activeCut=mk(now.getFullYear(), now.getMonth()-2);   // visto en los últimos ~2 meses = sigue activa
  const groups={};
  (expenses||[]).forEach(function(e){
    if(!e || !(e.amount>0)) return; const k=catKey(e.merchant); if(!k) return;
    // Lo que ya es un recibo del Plan no se vuelve a proponer como suscripción nueva. Aquí no
    // hay estado a mano: vale la marca a secas, que es solo una sugerencia que deja de salir.
    if(e.reciboId || e.debtId || e.possibleDup || e.autoGemelo) return;
    if(NO_CAT[e.category]) return;
    const ms=dateMs(e.date); if(!isFinite(ms)) return;
    const g=(groups[k]=groups[k]||{name:e.merchant||k,cat:e.category,lastMs:-Infinity,rows:[]});
    // Nombre y categoría, los del cobro más reciente (el orden del histórico no está garantizado).
    if(ms>=g.lastMs){ g.lastMs=ms; g.name=e.merchant||g.name; g.cat=e.category; }
    g.rows.push({ms:ms,amount:e.amount,e:e});
  });
  const subs=[];
  Object.keys(groups).forEach(function(k){
    const g=groups[k];
    // Grupos por importe: cada cobro va con el primero (el más barato) al que se parece.
    const grupos=[];
    g.rows.slice().sort(function(a,b){ return a.amount-b.amount; }).forEach(function(x){
      const gr=grupos[grupos.length-1];
      if(gr && x.amount<=gr.base+Math.max(0.5,gr.base*0.10)) gr.rows.push(x);
      else grupos.push({base:x.amount, rows:[x]});
    });
    const hallados=[];
    const mide=function(rows){
      // Dos cobros el mismo día no son dos periodos: cuenta uno.
      const ms=[]; rows.forEach(function(x){ if(!ms.length || x.ms-ms[ms.length-1]>864e5/2) ms.push(x.ms); });
      const r=periodo(ms);
      return r ? {rows:rows, ms:ms, r:r} : null;
    };
    const anota=function(m){
      const rows=m.rows, ms=m.ms, r=m.r;
      // Los tres cobros más recientes, para su ficha (Gastos v5): fechas, día y banco salen de
      // cargos reales. Se guarda la referencia, sin copiar el histórico.
      const ult=rows.slice(-3).reverse(), p=r.p;
      const lastMs=ult[0].ms, last=mkOf(parseDate(ult[0].e.date));
      const amount=+median(ult.map(function(x){ return x.amount; })).toFixed(2);
      const active=p.viva ? nowMs-lastMs<=p.viva*864e5 : last>=activeCut;
      const porAnio=p.per==="mes"?12:p.per==="semana"?52:1;
      hallados.push({ mkey:k, name:g.name, cat:g.cat, per:p.per, amount:amount, mensual:+(amount*porAnio/12).toFixed(2),
        yearly:Math.round(amount*porAnio), months:ms.length, span:r.slots, last:last, active:active, ult:ult, lastMs:lastMs,
        // Para el calendario (src/lazy): todos sus cobros, por referencia, y 2 si cobra un periodo sí y otro no.
        todos:rows, cada:r.cada });
    };
    // Rescate (solo cuando el grupo entero no cuadra): una serie de verdad, del mismo importe exacto,
    // en periodos seguidos sin huecos y con el día parecido. Con 3 cobros mensuales al azar casi
    // cualquier trío cuadra, así que la mensual pide 4 cobros o más y días a 3 como mucho unos de
    // otros; la bimestral, 4 cobros o más cada 2 meses; la semanal, semanas seguidas; la anual (desde
    // 2 cobros), el mismo día del año a 3 días. Se rescata una sola serie, o dos si cada una lo cumple.
    const diaDe=function(x){ return parseDate(x.e.date).getDate(); };
    const diaAnio=function(x){ const d=parseDate(x.e.date); return Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(d.getFullYear(),0,1))/864e5); };
    // Lo que ocupan los días en el círculo (mes de 31, año de 366): así el 31 y el 1 quedan cerca.
    const arco=function(vals,mod){ const v=vals.slice().sort(function(a,b){ return a-b; }); let hueco=0; for(let i=0;i<v.length;i++){ const sig=i+1<v.length?v[i+1]:v[0]+mod; hueco=Math.max(hueco,sig-v[i]); } return mod-hueco; };
    const serieDeVerdad=function(mm){
      const rows=mm.rows, p=mm.r.p, cents={};
      let distintos=0;
      rows.forEach(function(x){ const c=Math.round(x.amount*100); if(!cents[c]){ cents[c]=1; distintos++; } });
      if(distintos!==1) return false;
      if(p.per==="anio") return rows.length>=2 && arco(rows.map(diaAnio),366)<=3;
      if(p.per==="semana") return false;   // sin rescate semanal (revisión 24/12/2026): inventaba semanales que la beta no enseña
      if(mm.ms.length<4) return false;
      if(mm.r.cada===2){ if(mm.r.slots!==2*mm.ms.length-1) return false; }
      else if(mm.ms.length!==mm.r.slots) return false;
      return arco(rows.map(diaDe),31)<=3;
    };
    grupos.forEach(function(gr){
      const rows=gr.rows.sort(function(a,b){ return a.ms-b.ms; });
      // Primero probamos el grupo entero, como siempre: así las series con variación de céntimos
      // (divisa) o subidas seguidas no cambian. Solo si el grupo entero no cuadra —o si un único
      // importe suelto ha degradado una serie bimestral limpia (`cada === 2`) a mensual con huecos—
      // quitamos los importes únicos; si tampoco cuadra (p. ej. dos suscripciones cercanas en
      // precio o dos compras sueltas iguales), probamos cada importe exacto por separado; ese
      // rescate solo vale si lo que sale es una serie de verdad (24/12/2026).
      const m=mide(rows);
      const porCent=new Map();
      rows.forEach(function(x){
        const c=Math.round(x.amount*100), l=porCent.get(c);
        if(l) l.push(x); else porCent.set(c,[x]);
      });
      if(m){
        if(porCent.size>1 && m.r.cada===1 && m.r.slots-m.ms.length>=2){
          const rep=rows.filter(function(x){ return porCent.get(Math.round(x.amount*100)).length>1; });
          if(rep.length===rows.length-1){
            const mr=mide(rep);
            // También aquí el rescate exige una serie de verdad, y el importe suelto no puede ser el
            // cobro más reciente (revisión 24/12/2026): ante la duda, se queda lo de la beta.
            if(mr && mr.r.cada===2 && serieDeVerdad(mr) && porCent.get(Math.round(rows[rows.length-1].amount*100)).length>1){ anota(mr); return; }
          }
        }
        anota(m); return;
      }
      if(porCent.size>1){
        const rep=rows.filter(function(x){ return porCent.get(Math.round(x.amount*100)).length>1; });
        // El rescate solo vale con una serie de verdad (24/12/2026): si no, compras sueltas con
        // precios que se repiten (café, gasolina) salían como suscripción.
        const cand=[];
        if(rep.length && rep.length<rows.length){ const mr=mide(rep); if(mr && serieDeVerdad(mr)) cand.push(mr); }
        if(!cand.length) porCent.forEach(function(sub){ const ms=mide(sub); if(ms && serieDeVerdad(ms)) cand.push(ms); });
        if(cand.length && cand.length<=2) cand.forEach(anota);
      }
    });
    // La clave de siempre (`catKey`, la que guardan «descartar» y «dada de baja») para la más cara;
    // si el mismo comercio cobra otra, la suya lleva el importe para no pisarse.
    hallados.sort(function(a,b){ return b.mensual-a.mensual; }).forEach(function(sp,i){
      sp.key=i?k+"#"+Math.round(sp.amount*100):k;
      subs.push(sp);
    });
  });
  // Por periodo (mes, semana, año) y dentro de cada uno de más a menos: la tarjeta enseña lo de
  // cada cobro, y un anual de 39,99 € entre dos mensuales de 2 y 5 € parecía mal ordenado.
  const rango={mes:0,semana:1,anio:2};
  return subs.sort(function(a,b){ return rango[a.per]-rango[b.per] || b.amount-a.amount; });
}
/* Presupuesto por mes: no se usa el tope actual para juzgar meses antiguos. Antes ese atajo
   convertía cualquier cambio de presupuesto en una racha falsa (feedback 18/9). */
function budgetYmKey(nowMs){
  return madridYmdParts(nowMs!=null?nowMs:Date.now()).ym;
}
function ensureBudgetMonthSnap(state,nowMs){
  const b=Number(state&&state.budget)||0,k=budgetYmKey(nowMs),old=(state&&state.budgetByMonth)||{};
  if(!(b>0)||old[k]!=null) return null;
  const map=Object.assign({},old); map[k]=b;
  return {budgetByMonth:map};
}
function underBudgetStreak(state, nowMs){
  state=state||{};
  const budgets=state.budgetByMonth||{}, flows=nominaFlowsOf(state);
  const num=function(k){ return +k.slice(0,4)*12 + +k.slice(5)-1; };
  const curNum=num(budgetYmKey(nowMs));
  const keys=Object.keys(budgets).filter(function(k){ return num(k)<curNum; }).sort(function(a,b){ return num(a)-num(b); });
  const byMonth={}, windows=keys.map(function(k){
    const y=+k.slice(0,4),m=+k.slice(5)-1;
    byMonth[k]={spent:0,income:0,reserved:0,nomina:0};
    return {k:k,start:inicioDeMesMs(Date.UTC(y,m,15,12)),end:inicioDeMesMs(Date.UTC(y,m+1,15,12))};
  });
  const monthOf=function(ms){
    let lo=0,hi=windows.length-1;
    while(lo<=hi){
      const i=(lo+hi)>>1,w=windows[i];
      if(ms<w.start) hi=i-1;
      else if(ms>=w.end) lo=i+1;
      else return w.k;
    }
    return null;
  };
  /* La racha usa exactamente los mismos cajones que la tarjeta de presupuesto: solo bancos de
     gasto diario, sin neutras/posibles duplicados, y respeta bruto/neto y reservas. Antes sumaba
     TODOS los gastos del histórico; un recibo de Sabadell podía romper una racha que Inicio
     enseñaba correctamente como cumplida (auditoría Claude 5.5, feedback 18/9). Se agrega en una
     sola pasada para no releer miles de movimientos por cada mes guardado. Los límites se
     calculan una vez en hora Madrid; hacer `Intl.format` por movimiento costaba ~220 ms a CPU x6. */
  (state.expenses||[]).forEach(function(e){
    const k=monthOf(dateMs(e.date));
    if(!k || !expenseCountsBudget(e,state)) return;
    if(e.amount>0) byMonth[k].spent+=e.amount;
    else if(e.amount<0){
      byMonth[k].income+=Math.abs(e.amount);
      // La misma nómina que aparta el mes en curso (`monthBudgetStats`): si la racha comparara otra
      // cifra, un mes visto entero «por debajo» rompería la racha al cerrarse (26/10/2026).
      if(e.amount<=-200 && e.category!=="bizum" && !e.possibleDup && (esNomina(e,flows)||esPagaExtra(e,state))) byMonth[k].nomina+=Math.abs(e.amount);
    }
  });
  (state.reservaLog||[]).forEach(function(x){
    const ms=new Date(x&&x.date).getTime();
    if(!isFinite(ms)) return;
    const k=monthOf(ms);
    if(k) byMonth[k].reserved+=(x&&x.amount||0);
  });
  const good={};
  keys.forEach(function(k){
    const m=byMonth[k], stats=budgetStatsFromAmounts(m.spent,m.income,Number(budgets[k]),m.reserved,"mes",m.nomina);
    good[k]=stats.budget!=null&&stats.against<=stats.budget+.005;
  });
  let best=0,run=0,prev=null;
  keys.forEach(function(k){
    const n=num(k);
    if(prev==null||n!==prev+1) run=0;
    if(good[k]){ run++; best=Math.max(best,run); } else run=0;
    prev=n;
  });
  let cur=0,n=curNum-1;
  while(cur<120){
    const k=mk(Math.floor(n/12),n%12);
    if(!good[k]) break;
    cur++; n--;
  }
  return {current:cur,best:best,ever:best>0};
}
// Estado completo de gamificación (puro, sin efectos).
function gamifOf(state, totals, budgetStreak){
  const tt=totals||{};
  const goals=state.goals||[];
  // Lo ahorrado de cada meta INCLUYE lo marcado desde Gastos: es dinero que fue a ella igual.
  const savedScore=goals.reduce(function(a,g){return a+metaAhorrado(g,state);},0) +(tt.trRewardsTotal||state.trRewardsTotal||0);
  let lvl=0; for(let i=0;i<GM_LEVELS.length;i++){ if(savedScore>=GM_LEVELS[i]) lvl=i; }
  const nextMin = (lvl+1<GM_LEVELS.length) ? GM_LEVELS[lvl+1] : null;
  const base=GM_LEVELS[lvl];
  const lvlProg = nextMin!=null ? Math.min(100,Math.max(0,(savedScore-base)/(nextMin-base)*100)) : 100;
  // El reto debe comparar el mismo consumo y límite que Inicio, también al salir del ciclo.
  const bs=dashboardBudgetStats(state);
  const budget=bs.budget!=null?bs.budget:(state.budget||0);
  const spent=Math.max(0, bs.against||0);
  // Lo avisado por TR también cuenta (su estimación ya vale 0 entonces: no se suma dos veces).
  const mes0=startOfMonth(), rr=recompensasReales(state, "trade_republic", +mes0, +new Date(mes0.getFullYear(), mes0.getMonth()+1, 1));
  const ruCur=+(((tt.roundupThisMonth||0)+(tt.savebackThisMonth||0)+rr.roundup+rr.saveback)).toFixed(2);
  const budgetReto={ id:"budget", spent:spent, budget:budget, margin:+(budget-spent).toFixed(2), done:budget>0&&spent<=budget, pct: budget>0?Math.min(100,spent/budget*100):0 };
  const ruReto={ id:"roundup", cur:ruCur, goal:RU_GOAL, done:ruCur>=RU_GOAL, pct:Math.min(100,ruCur/RU_GOAL*100) };
  const streak=budgetStreak||underBudgetStreak(state);
  const anyGoalDone=goals.some(function(g){return g.done;});
  const badges=[
    {id:"first_goal", unlocked:anyGoalDone},
    {id:"first_underbudget", unlocked:streak.ever},
    {id:"first_reto", unlocked:ruReto.done||streak.ever},
    {id:"streak_3", unlocked:streak.best>=3},
    {id:"save_100", unlocked:savedScore>=100},
    {id:"save_500", unlocked:savedScore>=500},
    {id:"save_1000", unlocked:savedScore>=1000},
    {id:"save_5000", unlocked:savedScore>=5000}
  ];
  return {savedScore:savedScore, lvl:lvl, nextMin:nextMin, lvlProg:lvlProg, retos:[budgetReto,ruReto], budgetReto:budgetReto, ruReto:ruReto, streak:streak, badges:badges};
}

/* ============================================================
   SEMILLA DE MIGRACIÓN (sintética, repo público) — NO son datos reales.
   Usuarios nuevos arrancan con buildEmpty() + onboarding; esto solo alimenta
   migrate()/seedFlows para ids legacy. Nada personal en el repositorio.
   ============================================================ */
const DATA = {
  fx: 0.92,
  budget: 650,
  monthStartNet: 42800,
  history: [42000,42150,42300,42450,42600,42750,42800],
  accounts: [
    { id:"demo_sb01", ent:"sabadell",       name:"Cuenta corriente",      value:850,   note:"" },
    { id:"demo_rev1", ent:"revolut",        name:"Cuenta conjunta",       value:320,   note:"" },
    { id:"demo_tr01", ent:"trade_republic", name:"Efectivo",              value:1200,  note:"Fondo de emergencia · gasto con tarjeta", spendFrom:true },
    { id:"demo_mi01", ent:"myinvestor",     name:"Efectivo",              value:50,    note:"" },
  ],
  investments: [
    { id:"demo_nvda", ent:"revolut",        name:"NVIDIA",               value:520,  cost:480,  cur:"USD", ticker:"NVDA", shares:2.5 },
    { id:"demo_goog", ent:"revolut",        name:"Alphabet (C)",         value:380,  cost:350,  cur:"USD", ticker:"GOOG", shares:1.2 },
    { id:"demo_vwce", ent:"trade_republic", name:"FTSE All-World",       value:900,  cost:850,  cur:"EUR", ticker:"VWCE", shares:5.2 },
    { id:"demo_fund", ent:"myinvestor",     name:"Fondo indexado global", value:500,  cost:500,  cur:"EUR" },
    { id:"demo_gold", ent:"revolut",        name:"Oro (XAU)",            value:600,  cost:580,  cur:"USD", ticker:"GOLD" },
  ],
  assets: [
    { id:"demo_home", name:"Vivienda (estimación)", kind:"piso",  value:280000, note:"Valor orientativo de mercado" },
    { id:"demo_car",  name:"Coche (estimación)",    kind:"coche", value:15000,  note:"Valor orientativo 2ª mano" },
  ],
  debts: [
    { id:"demo_mort", ent:"sabadell", name:"Hipoteca (ejemplo)",     value:120000, original:150000, monthly:520, note:"Tipo fijo · plazo largo" },
    { id:"demo_loan", ent:"familia",  name:"Préstamo familiar",    value:5000,   original:8000,   monthly:200, note:"Cuota mensual de ejemplo" },
  ],
  fixed: [
    { id:"demo_wifi", name:"Internet + móvil", amount:45,  freq:"mes" },
    { id:"demo_luz",  name:"Luz",              amount:55,  freq:"mes" },
    { id:"demo_gym",  name:"Gimnasio",         amount:35,  freq:"mes" },
    { id:"demo_ibi",  name:"IBI",              amount:400, freq:"año" },
  ],
  aportaciones: [
    { id:"demo_ap1", ent:"myinvestor",     name:"Fondo indexado",      amount:200 },
    { id:"demo_ap2", ent:"trade_republic", name:"Fondo de emergencia", amount:150 },
  ],
  flows: [
    { id:"demo_nom", kind:"income",   name:"Nómina",           amount:2500, to:"sabadell",                       when:"last"  },
    { id:"demo_trf", kind:"transfer", name:"A Trade Republic", amount:800,  from:"sabadell", to:"trade_republic", when:"first" },
  ],
  variables: [
    { id:"demo_g1", name:"Supermercado", cat:"super",      amount:42,  date:"2026-06-10" },
    { id:"demo_g2", name:"Restaurante",  cat:"bares",      amount:28,  date:"2026-06-11" },
    { id:"demo_g3", name:"Metro",        cat:"transporte", amount:15,  date:"2026-06-12" },
  ],
};

// Estado VACÍO para usuarios nuevos (no heredan la cartera de ejemplo). Pasan por el onboarding.
function buildEmpty(){
  return {
    fx: null, budget: 0, monthStartNet: 0, history: [],
    accounts: [], investments: [], assets: [], debts: [], fixed: [], flows: [], oneoffs: [], aportaciones: [],
    expenses: [], goals: [], shared: [], catOverrides: {}, catRules: {}, obAccounts: [], obLabels: {}, verNotes: [],
    tourSeen: false,   // usuario nuevo → tour de bienvenida tras el onboarding
    setupHint: true,   // tarjeta «primeros pasos» en el Resumen hasta que la cierren
    settings: { autoPrices:false },
    categoryBudgets: {},
    lastSync: null, lastPriceSync: null,
    onboarded: false, _dataVer: 6, trAnchor: mkOf(new Date()), cierreSinDiaria: mkOf(new Date()),
    _netoUnaCuenta: true,   // nace con la regla de una cuenta por banco: nada que migrar (238)
  };
}
function migrate(s){
  // corrige el importe ORIGINAL de las deudas (referencia fija) aunque ya hubiera datos guardados
  if(s.debts){
    s.debts = s.debts.map(function(d){
      const seed = DATA.debts.find(function(x){ return x.id===d.id; });
      if(seed) return Object.assign({}, d, { original: seed.original, note: seed.note });
      return d;
    });
  }
  // inversiones: si no tienen "cost", lo derivamos del % antiguo (cost = value/(1+pl/100))
  if(s.investments){
    s.investments = s.investments.map(function(i){
      if(i.cost!=null) return i;
      const seed = DATA.investments.find(function(x){ return x.id===i.id; });
      let cost = seed ? seed.cost : (i.pl!=null ? i.value/(1+i.pl/100) : i.value);
      const o = Object.assign({}, i, { cost: cost }); delete o.pl; return o;
    });
  }
  // aseguramos array de gastos fijos
  if(!s.fixed) s.fixed = DATA.fixed.map(function(a){ return Object.assign({},a); });
  // v4: refrescar valor+coste de inversiones con los últimos datos (por id)
  if(s.investments && (!s._dataVer || s._dataVer<4)){
    s.investments = s.investments.map(function(i){
      const seed = DATA.investments.find(function(x){ return x.id===i.id; });
      return seed ? Object.assign({}, i, { value:seed.value, cost:seed.cost, cur:seed.cur }) : i;
    });
  }
  s._dataVer = 4;
  // v5: tickers/shares para auto-precio, marca de cuenta de gasto y settings
  if(s.investments && s._dataVer<5){
    s.investments = s.investments.map(function(i){
      const seed = DATA.investments.find(function(x){ return x.id===i.id; });
      return seed ? Object.assign({}, i, { ticker:seed.ticker, shares:seed.shares }) : i;
    });
  }
  if(s.accounts){
    s.accounts = s.accounts.map(function(a){
      const seed = DATA.accounts.find(function(x){ return x.id===a.id; });
      return seed ? Object.assign({}, a, { spendFrom:seed.spendFrom, note:seed.note }) : a;
    });
  }
  if(!s.settings) s.settings={ autoPrices:false };
  s._dataVer = 5;
  // v6: ancla de mes para el efectivo de TR (la inyección mensual y el arrastre se calculan desde aquí)
  if(s._dataVer<6){
    if(!s.trAnchor) s.trAnchor = mkOf(new Date());
  }
  s._dataVer = 6;
  mcSaveRaw(mcStateKey(), s);
  return s;
}
// Corrección única de posiciones tras ventas parciales en Revolut (datos reales del usuario).
// Idempotente y marcada con flag para no pisar futuras compras/ediciones.
function fixInvSold(s){
  if(!s || s._invFixSold || !s.investments) return s;
  const fix={ "aamv0u9":{shares:0.2, value:237.95, cost:149.62}, "9wyyzwg":{shares:0.85, value:394.89, cost:343.38}, "t2h1dsy":{shares:0.52, value:284.35, cost:269.27} };
  s.investments = s.investments.map(function(i){ return fix[i.id]?Object.assign({},i,fix[i.id]):i; });
  s._invFixSold = true;
  return s;
}
// Auto-precio de ETF (VWCE) y oro (GOLD): les añade ticker+participaciones; corrige el fondo de MyInvestor (manual).
function fixInvAuto(s){
  if(!s || s._invFixAuto || !s.investments) return s;
  const fix={
    "0mrszi5":{ ticker:"GOLD", shares:0.25, value:1055.42, cost:1165.32 },           // Oro (Revolup, USD)
    "7zjaw0y":{ ticker:"VWCE", shares:6.289227, value:1038.10, cost:967.66 },         // FTSE All-World (TR, EUR)
    "0itlr5k":{ shares:36.944, value:514.50, cost:510.00 }                            // Fidelity MSCI World (MyInvestor, manual)
  };
  s.investments = s.investments.map(function(i){ return fix[i.id]?Object.assign({},i,fix[i.id]):i; });
  s._invFixAuto = true;
  return s;
}
// Limpieza única de los duplicados que sembró el importador Revolut de la 3.96.0 (bug
// 2026-07-13): creaba posiciones nuevas nombradas por su ticker («NVDA» al lado de tu
// «NVIDIA») que quedaron a 0 € y −100% para siempre. Cadáver = ent revolut, nombre==ticker
// y valor ~0. Idempotente con flag, como fixInvSold/fixInvAuto.
function fixRevoDupes(s){
  if(!s || s._invFixRevoDupes || !s.investments) return s;
  s.investments = s.investments.filter(function(i){
    return !(i.ent==="revolut" && i.ticker && i.name===i.ticker && !(i.value>0.01));
  });
  s._invFixRevoDupes = true;
  return s;
}
// Limpieza del bug de `setCat` (2026-08-04) + contención 4.18.6.
// Call sites (los tres pasan por ESTA función; la contención no se duplica en cada uno):
//   1) loadState (arranque en frío) — 01-i18n.js
//   2) syncFromCloud (adopta nube) — 11-app-main.js
//   3) syncCloudExpenses (tras pull de la tabla) — 11-app-main.js
// (a) OVERRIDE + compras falsas: borra catOverrides «movimiento»→inversión y deshace
//     reverseInvestBuy en «Movimiento»/Inversión que NO sea el aporte monthlyInvest.
// (b) DEDUP/LÁPIDAS por similitud: ELIMINADO en 4.18.6. No reintroducir. No subir/renombrar
//     `_fixMovInvasion2`: quien ya tiene el flag no reejecuta (a); quien no, (a) corre una vez
//     y (b) ya no existe.
function fixMovInvasion(state){
  // ⚠ EL FLAG VA POR VERSIÓN (`_fixMovInvasion2`), y este es el motivo exacto: la PRIMERA versión de
  // esta limpieza corría con la lista de gastos todavía vacía y aun así se marcaba como hecha. Ese
  // `_fixMovInvasion:true` quedó guardado en la nube, así que la versión ya corregida salía por
  // aquí sin tocar nada y el usuario seguía viendo el mismo caos (2026-08-04). Cambiar el nombre
  // del flag es lo que la deja volver a correr. Si alguna vez hay que reparar otra vez, sube el
  // número — no reutilices un flag que ya se escribió en cuentas reales.
  if(!state || state._fixMovInvasion2) return state;
  // ⚠ SIN GASTOS TODAVÍA NO SE PUEDE LIMPIAR NADA, y marcar el flag aquí dejaría el destrozo vivo
  // para siempre (fallo real del primer intento, 2026-08-04): los gastos NO viven en `app_state`,
  // llegan de la tabla `expenses` en un segundo viaje —`syncCloudExpenses` en 11-app-main.js— que
  // termina DESPUÉS de cargar el estado. La primera vez esto corrió contra una lista vacía, se
  // marcó como hecho y no arregló ni un gasto. Por eso se llama también desde ahí, y por eso el
  // flag solo se pone cuando de verdad había algo que revisar.
  if(!Array.isArray(state.expenses) || !state.expenses.length) return state;
  let s=state;
  if(s.catOverrides && s.catOverrides["movimiento"]){
    const ov=Object.assign({},s.catOverrides); delete ov["movimiento"];
    s=Object.assign({},s,{catOverrides:ov});
    delete USER_OVERRIDES["movimiento"];   // y en memoria: si no, sigue mandando el resto de la sesión
  }
  const exps=s.expenses.map(function(e){
    if(e.merchant!=="Movimiento") return e;
    const acc=(s.accounts||[]).find(function(a){ return a.ent===e.ent; });
    const esAporteReal = acc && acc.monthlyInvest>0 && Math.abs(e.amount-acc.monthlyInvest)<0.01;
    // El aporte automático que entró ANTES de que existiera la categoría: se reclasifica para que
    // deje de contar como gasto. Solo la etiqueta — la compra de participaciones la hizo en su día
    // `reconcileTR` y repetirla aquí sería contarla dos veces, justo lo que se está arreglando.
    if(esAporteReal) return e.category==="inversion" ? e : Object.assign({},e,{category:"inversion"});
    if(e.category!=="inversion") return e;
    if(e.investInvId) s=reverseInvestBuy(s, e.investInvId, e.investShares, e.investCInv, e.investAmountEur);
    const upd=Object.assign({},e,{category:e.amount<0?"ingreso":autoCategory(e.merchant||"")});
    delete upd.investInvId; delete upd.investShares; delete upd.investCInv; delete upd.investAmountEur;
    return upd;
  });
  /* CONTENCIÓN 4.18.6: ya no se retiran por similitud los OB «Movimiento» que casan importe
     ±3 días con otra vía, ni se escriben lápidas. Esa pasada borraba evidencia y podía cruzar
     bancos. Aquí solo queda la reparación del override «movimiento»→inversión y reclasificar
     aportes/errores de categoría. */
  s=Object.assign({},s,{expenses:exps});
  s._fixMovInvasion2=true;
  return s;
}
// Motor de cash-flow: si el estado no tiene movimientos recurrentes, siembra los del usuario
// (nómina + transferencias). Idempotente: no pisa ediciones una vez que ya hay flows.
// history conserva el formato legado al cargar estados. Inicio muestra sólo el total
// actual; ya no conecta esos números sin fecha como evolución (4.26.112).
/* i49: primera apertura y tutoriales con la ardilla. Los pinta el trozo `tutoriales.js`; `<b>` es HTML nuestro. */
Object.assign(LANG.es,{
  tt_tit:"Tutoriales",
  tt_portada:"Un minuto cada uno. Son de prueba: no tocan tus datos.",
  tt_prueba:"Datos de prueba",
  tt_boc:"La ardilla te explica",
  tt_saltar:"Saltar",
  tt_sig:"Siguiente",
  tt_listo:"Listo",
  tt_hecho:"Hecho",
  tt_empezar:"Empezar",
  tt_repetir:"Repetir",
  tt_pasos:"{n} pasos · 1 min",
  tt_avance:"{n} de {m}",
  tt_toca:"Toca un paso y te llevo.",
  tt_ver:"Enséñamelo",
  tt_otra:"Enséñamelo otra vez",
  tt_cerrar:"Cerrar",
  tt_g_empezar:"Para empezar",
  tt_con_n:"Conoce Fuvy",
  tt_con_q:"Dónde está cada cosa, en un minuto.",
  tt_con_1:"En <b>Inicio</b>, todo tu dinero junto.",
  tt_con_2:"Con el <b>+</b>, un gasto en dos toques.",
  tt_con_3:"En <b>Gastos</b>, en qué se te va.",
  tt_con_4:"En <b>Plan</b>, lo que viene: recibos, deudas y metas.",
  tt_con_5:"En <b>Cartera</b>, tus cuentas y tus inversiones.",
  tt_con_6:"¿Una duda? Tócame en Inicio.",
  tt_con_cafe:"Un café. Toca <b>{x}</b>.",
  tt_con_hola:"Te enseño la app en un minuto.",
  tt_con_si:"Vamos",
  tt_con_no:"Ahora no",
  tt_con_fin:"Lo siguiente: conecta tu banco y los gastos entran solos.",
  tt_con_salta:"Lo tienes en Ajustes, en Tutoriales.",
  tt_g_dia:"Tu día a día",
  tt_banco_n:"Conecta tu banco",
  tt_banco_q:"Tus gastos entran solos, sin apuntarlos.",
  tt_banco_0:"Toca aquí arriba y entra con tu cuenta.",
  tt_banco_1:"En Inicio, toca el círculo y entra con tu cuenta.",
  tt_banco_2:"En <b>{a}</b>, toca <b>{b}</b>.",
  tt_banco_3:"Elige el tuyo y da permiso. Es solo para mirar.",
  tt_banco_4:"Toca la flecha y verás entrar tus gastos.",
  tt_banco_5:"Cada tres meses te pedirá renovar el permiso.",
  tt_banco_eliges:"Elige tu banco.",
  tt_banco_das:"Da permiso. Es solo para mirar.",
  tt_banco_entran:"Ya están aquí: han entrado solos.",
  tt_permiso:"Fuvy podrá ver tus cuentas. No puede mover tu dinero.",
  tt_dar:"Dar permiso",
  tt_gasto_n:"Apunta un gasto",
  tt_gasto_q:"Lo que pagas, apuntado al momento.",
  tt_gasto_1:"Toca el <b>+</b>.",
  tt_gasto_2:"Pon cuánto y en qué.",
  tt_gasto_3:"Elige cómo pagaste: tarjeta, efectivo o Bizum.",
  tt_gasto_4:"Elige la categoría y toca <b>{x}</b>.",
  tt_gasto_fin:"¡Eso es! Era de prueba: no se ha guardado.",
  tt_sitio_super:"Súper",
  tt_sitio_n:"Cada gasto en su sitio",
  tt_sitio_q:"Así sabes en qué se te va el dinero.",
  tt_sitio_1:"Toca un gasto.",
  tt_sitio_2:"Elige su categoría y toca <b>{x}</b>.",
  tt_sitio_3:"La próxima vez, Fuvy la recuerda.",
  tt_sitio_4:"Toca las barras y mantén pulsada una categoría para ponerle un límite.",
  tt_sitio_manten:"Mantén pulsado <b>{x}</b>.",
  tt_sitio_cuanto:"Elige cuánto y toca <b>{x}</b>.",
  tt_sitio_ya:"Ya está: el súper ya tiene su límite.",
  tt_desp_n:"Tu presupuesto y la despensa",
  tt_desp_q:"Cuánto puedes gastar al día, y un colchón por si acaso.",
  tt_desp_1:"Pon cuánto quieres gastar al mes.",
  tt_desp_2:"Mira cuánto tienes libre y cuánto toca al día.",
  tt_desp_3:"Si llegas al límite, te digo cuánto te he guardado.",
  tt_desp_4:"Toca <b>{x}</b> y tendrás más para gastar.",
  tt_desp_toca:"Toca <b>{x}</b> y pon tu presupuesto.",
  tt_desp_pon:"Pon cuánto quieres gastar al mes y toca <b>{x}</b>.",
  tt_movil:"Móvil e internet",
  tt_subs_n:"Tus suscripciones",
  tt_subs_q:"Cuáles tienes y cuánto te cuestan al mes.",
  tt_subs_1:"En Gastos, toca el reloj: ahí están todas.",
  tt_subs_2:"Mira cuánto pagas al mes.",
  tt_subs_3:"¿Tu móvil te incluye alguna? Tócalo.",
  tt_subs_4:"Marca cuál y toca <b>{x}</b>.",
  tt_subs_5:"Ya no se cuenta dos veces.",
  tt_subs_aqui:"Aquí están todas, en el día que se cobran.",
  tt_subs_paga:"Esto pagas al mes. Solo suma lo que se cobra aparte.",
  tt_subs_marca:"Marca {y} y toca <b>{x}</b>.",
  tt_subs_ya:"Ya está: va con tu móvil y no se cuenta dos veces.",
  tt_g_plan:"Tu plan",
  tt_plan_abre:"En <b>Plan</b>, abre <b>{x}</b>.",
  tt_toca_x:"Toca <b>{x}</b>.",
  tt_rec_n:"Tus recibos",
  tt_rec_q:"Qué te queda por pagar y si te llega.",
  tt_rec_1:"En Plan, abre <b>{a}</b> y toca <b>{b}</b>.",
  tt_rec_2:"Pon cuánto es y cuándo se cobra.",
  tt_rec_3:"Toca <b>{x}</b> y verás si tienes bastante.",
  tt_rec_4:"Cuando se cobra, pasa a <b>{x}</b>.",
  tt_rec_cuanto:"Ponle nombre y <b>cuánto es</b>.",
  tt_rec_cuando:"Y qué <b>día</b> se cobra.",
  tt_rec_sale:"Ya está: <b>{x}</b> sale en tu lista.",
  tt_rec_llega:"Aquí ves lo que te quedará cuando se cobren.",
  tt_ademas:"Y además",
  tt_hermana:"Mi hermana",
  tt_vs_n:"¿Lo pagáis entre varios?",
  tt_vs_1:"Al añadirlo o editarlo, abre <b>{x}</b>.",
  tt_vs_2:"En <b>{x}</b>, elige con quién.",
  tt_vs_3:"Mira <b>{x}</b> y la suya. Puedes cambiarlas.",
  tt_vs_g1:"En la hoja del recibo, abre <b>{x}</b>.",
  tt_ms_n:"¿No es todos los meses?",
  tt_ms_1:"Al añadirlo, mira <b>{x}</b>",
  tt_ms_2:"Elige cada dos meses, una vez al año…",
  tt_ms_g1:"Mira <b>{x}</b>",
  tt_va_n:"¿Cada mes viene distinto?",
  tt_va_1:"Luz, agua, gas… Marca <b>{x}</b>.",
  tt_pg_n:"¿Ya lo pagaste?",
  tt_pg_1:"Toca el recibo.",
  tt_pg_2:"Toca <b>{x}</b> y elige el cargo.",
  tt_pg_3:"¿No está en el banco? <b>{x}</b>.",
  tt_pg_g3:"Elige el cargo. ¿No está? <b>{x}</b>.",
  tt_luz_cargo:"Recibo de la luz",
  tt_deu_n:"Una deuda, de principio a fin",
  tt_deu_q:"Cuánto te queda y cuándo acabas.",
  tt_deu_1:"En Plan, <b>{a}</b>, toca <b>{b}</b>.",
  tt_deu_2:"Pon lo que debes y la cuota.",
  tt_deu_3:"Abre el gasto de la cuota y toca <b>{x}</b>.",
  tt_deu_4:"Toca <b>{x}</b> y verás cuántas cuotas te quitas.",
  tt_deu_5:"Con la última cuota, pasa a <b>{x}</b>.",
  tt_deu_sale:"Ya está: el coche sale en tus deudas.",
  tt_deu_gasto:"Toca el gasto <b>Cuota del coche</b>.",
  tt_deu_es:"Toca <b>{x}</b> y elige <b>{y}</b>.",
  tt_deu_quitas:"Con 450 € de golpe te quitas tres cuotas.",
  tt_coche:"Coche",
  tt_cuota:"Cuota del coche",
  tt_portatil:"Portátil",
  tt_met_n:"Ahorra para una meta",
  tt_met_q:"Ponle nombre, cifra y fecha a lo que quieres.",
  tt_met_1:"En Plan, <b>{a}</b>, toca <b>{b}</b>.",
  tt_met_2:"Pon el nombre, el objetivo y la fecha límite.",
  tt_met_3:"Ábrela y toca <b>{x}</b> cada vez que apartes algo.",
  tt_met_4:"Verás cómo vas y si llegas a tiempo.",
  tt_met_sale:"Ya está: el viaje sale en tus metas.",
  tt_met_toca:"Toca tu meta.",
  tt_met_aporta:"Toca <b>{x}</b> cada vez que apartes algo.",
  tt_met_pon:"Pon cuánto y confirma.",
  tt_g_dinero:"Tu dinero",
  tt_inv_q:"Cuánto valen hoy y si ganas o pierdes.",
  tt_inv_1:"En Cartera, abre <b>{x}</b>.",
  tt_inv_2:"Conecta tu bróker o añádelas a mano.",
  tt_inv_3:"Dime lo que pusiste y te digo si ganas.",
  tt_inv_4:"Toca <b>{x}</b> y las tienes al día.",
  tt_inv_ya:"Ya lo ves: con el oro ganas {x}.",
  tt_pre_n:"Pregúntale a la ardilla",
  tt_pre_q:"Resuelvo tus dudas con tus propios datos.",
  tt_pre_1:"Tócame en Inicio.",
  tt_pre_2:"Pregunta como hablas: ¿llego a fin de mes?",
  tt_pre_3:"También sé tus próximos recibos y lo que te queda.",
  tt_pre_4:"Si ves <b>{x}</b>, tócalo y te lo enseño.",
  tt_g_otros:"Con otros",
  tt_via_n:"Viajes y gastos a medias",
  tt_via_q:"Quién ha puesto qué, sin hacer cuentas.",
  tt_via_1:"En Inicio, toca tu círculo y abre <b>{x}</b>.",
  tt_via_2:"Toca <b>{x}</b>: fechas y con quién.",
  tt_via_3:"El banco propone los gastos de esos días. Añade los que sean.",
  tt_via_4:"En <b>{x}</b> ves quién debe a quién.",
  tt_via_5:"Si te pagan por Bizum, te pregunto y baja lo que falta.",
  tt_viaje:"Viaje",
  tt_bici:"Bici",
  tt_super:"Súper",
  tt_cafe:"Café",
  tt_canas:"Cañas",
  tt_abrigo:"Abrigo",
  tt_abono:"Abono de autobús",
  tt_hola:"Bienvenida",
  tt_h0_t:"¡Hola! Soy la ardilla de Fuvy.",
  tt_h0_s:"Te digo cuánto tienes y en qué se te va.",
  tt_h0_b:"Empezar",
  tt_h0_c:"Ya tengo cuenta",
  tt_h1_t:"Todo tu dinero, junto",
  tt_h1_s:"Cuentas, deudas, metas e inversiones.",
  tt_h1_a:"Cuentas",
  tt_h1_b:"Deudas",
  tt_h1_c:"Metas",
  tt_h1_d:"Inversiones",
  tt_h2_t:"Un gasto, dos toques",
  tt_h2_s:"Y si conectas tu banco, los gastos entran solos.",
  tt_h2_a:"entra solo del banco",
  tt_h2_b:"lo apuntas tú",
  tt_h3_t:"¿Cuánto quieres gastar al mes?",
  tt_h3_s:"Te lo digo antes de pasarte.",
  tt_h3_b:"Poner {x} al mes",
  tt_h3_me:"50 € menos",
  tt_h3_ma:"50 € más",
  tt_h4_t:"¿Creamos tu cuenta?",
  tt_h4_s:"Así conectas tu banco y no pierdes nada si cambias de móvil.",
  tt_h4_b:"Crear cuenta",
  tt_h4_c:"Seguir sin cuenta",
  tt_c_in:"Entra en tu cuenta",
  tt_c_up:"Crea tu cuenta",
  tt_c_mail:"Correo",
  tt_c_pass:"Contraseña",
  tt_c_falta:"Pon tu correo y tu contraseña",
  tt_c_falta1:"Pon tu correo",
  tt_c_dentro:"Ya estás dentro.",
  tt_c_ok:"Revisa tu correo",
  tt_c_ok_s:"Toca el enlace que te he mandado a {x}.",
  tt_c_spam:"¿No llega? Mira en spam.",
  tt_c_vale:"Entendido",
  tt_c_otro:"Usar otro correo",
  tt_c_olv:"Cambia tu contraseña",
  tt_c_olv_s:"Te mando un enlace para poner otra.",
  tt_c_olv_b:"Mándame el enlace",
  tt_c_env:"Si tienes cuenta, te llega un enlace para cambiar la contraseña.",
});
Object.assign(LANG.en,{
  tt_tit:"Tutorials",
  tt_portada:"A minute each. They're just practice: your data stays untouched.",
  tt_prueba:"Sample data",
  tt_boc:"The squirrel explains",
  tt_saltar:"Skip",
  tt_sig:"Next",
  tt_listo:"Done",
  tt_hecho:"Done",
  tt_empezar:"Start",
  tt_repetir:"Repeat",
  tt_pasos:"{n} steps · 1 min",
  tt_avance:"{n} of {m}",
  tt_toca:"Tap a step and I'll take you there.",
  tt_ver:"Show me",
  tt_otra:"Show me again",
  tt_cerrar:"Close",
  tt_g_empezar:"To get started",
  tt_con_n:"Get to know Fuvy",
  tt_con_q:"Where everything is, in a minute.",
  tt_con_1:"In <b>Home</b>, all your money together.",
  tt_con_2:"With the <b>+</b>, an expense in two taps.",
  tt_con_3:"In <b>Spending</b>, where it goes.",
  tt_con_4:"In <b>Plan</b>, what's coming: bills, debts and goals.",
  tt_con_5:"In <b>Portfolio</b>, your accounts and investments.",
  tt_con_6:"Any questions? Tap me on Home.",
  tt_con_cafe:"A coffee. Tap <b>{x}</b>.",
  tt_con_hola:"I'll show you around in a minute.",
  tt_con_si:"Let's go",
  tt_con_no:"Not now",
  tt_con_fin:"Next: connect your bank and expenses come in on their own.",
  tt_con_salta:"You'll find it in Settings, under Tutorials.",
  tt_g_dia:"Day to day",
  tt_banco_n:"Connect your bank",
  tt_banco_q:"Your spending comes in by itself, nothing to type.",
  tt_banco_0:"Tap up here and sign in to your account.",
  tt_banco_1:"On Home, tap the circle and sign in to your account.",
  tt_banco_2:"In <b>{a}</b>, tap <b>{b}</b>.",
  tt_banco_3:"Pick yours and give permission. It's only for looking.",
  tt_banco_4:"Tap the arrow and watch your spending come in.",
  tt_banco_5:"Every three months it will ask you to renew permission.",
  tt_banco_eliges:"Pick your bank.",
  tt_banco_das:"Give permission. It's only for looking.",
  tt_banco_entran:"Here they are: they came in by themselves.",
  tt_permiso:"Fuvy will be able to see your accounts. It can't move your money.",
  tt_dar:"Give permission",
  tt_gasto_n:"Log an expense",
  tt_gasto_q:"What you pay, logged right away.",
  tt_gasto_1:"Tap the <b>+</b>.",
  tt_gasto_2:"Enter how much and what for.",
  tt_gasto_3:"Choose how you paid: card, cash or Bizum.",
  tt_gasto_4:"Pick the category and tap <b>{x}</b>.",
  tt_gasto_fin:"That's it! It was just practice: nothing was saved.",
  tt_sitio_super:"Supermarket",
  tt_sitio_n:"Every expense in its place",
  tt_sitio_q:"So you know where your money goes.",
  tt_sitio_1:"Tap an expense.",
  tt_sitio_2:"Choose its category and tap <b>{x}</b>.",
  tt_sitio_3:"Next time, Fuvy remembers it.",
  tt_sitio_4:"Tap the bars, then press and hold a category to set a limit.",
  tt_sitio_manten:"Press and hold <b>{x}</b>.",
  tt_sitio_cuanto:"Choose how much and tap <b>{x}</b>.",
  tt_sitio_ya:"All set: groceries now have a limit.",
  tt_desp_n:"Your budget and the pantry",
  tt_desp_q:"How much you can spend a day, and a cushion just in case.",
  tt_desp_1:"Set how much you want to spend a month.",
  tt_desp_2:"See how much you have left and how much that is per day.",
  tt_desp_3:"If you hit your limit, I'll tell you how much I've saved you.",
  tt_desp_4:"Tap <b>{x}</b> and you'll have more to spend.",
  tt_desp_toca:"Tap <b>{x}</b> and set your budget.",
  tt_desp_pon:"Set how much you want to spend a month and tap <b>{x}</b>.",
  tt_movil:"Phone & internet",
  tt_subs_n:"Your subscriptions",
  tt_subs_q:"Which ones you have and what they cost a month.",
  tt_subs_1:"In Spending, tap the clock: they're all there.",
  tt_subs_2:"See how much you pay a month.",
  tt_subs_3:"Does your phone plan include any? Tap it.",
  tt_subs_4:"Choose which one and tap <b>{x}</b>.",
  tt_subs_5:"It's no longer counted twice.",
  tt_subs_aqui:"They're all here, on the day they're charged.",
  tt_subs_paga:"This is what you pay a month. It only adds up what's charged separately.",
  tt_subs_marca:"Choose {y} and tap <b>{x}</b>.",
  tt_subs_ya:"All set: it comes with your phone plan and isn't counted twice.",
  tt_g_plan:"Your plan",
  tt_plan_abre:"In <b>Plan</b>, open <b>{x}</b>.",
  tt_toca_x:"Tap <b>{x}</b>.",
  tt_rec_n:"Your bills",
  tt_rec_q:"What you still have to pay and whether it will cover.",
  tt_rec_1:"In Plan, open <b>{a}</b> and tap <b>{b}</b>.",
  tt_rec_2:"Enter how much it is and when it's charged.",
  tt_rec_3:"Tap <b>{x}</b> and see if you have enough.",
  tt_rec_4:"Once charged, it moves to <b>{x}</b>.",
  tt_rec_cuanto:"Name it and enter <b>how much it is</b>.",
  tt_rec_cuando:"And the <b>day</b> it's charged.",
  tt_rec_sale:"Done: <b>{x}</b> is on your list.",
  tt_rec_llega:"Here's what you'll have left once they're charged.",
  tt_ademas:"And also",
  tt_hermana:"My sister",
  tt_vs_n:"Splitting it with someone?",
  tt_vs_1:"When adding or editing it, open <b>{x}</b>.",
  tt_vs_2:"Under <b>{x}</b>, pick who with.",
  tt_vs_3:"Check <b>{x}</b> and theirs. You can change them.",
  tt_vs_g1:"On the bill's sheet, open <b>{x}</b>.",
  tt_ms_n:"Not every month?",
  tt_ms_1:"When adding it, look at <b>{x}</b>",
  tt_ms_2:"Choose every two months, once a year…",
  tt_ms_g1:"Look at <b>{x}</b>",
  tt_va_n:"Different every month?",
  tt_va_1:"Electricity, water, gas… Tick <b>{x}</b>.",
  tt_pg_n:"Already paid it?",
  tt_pg_1:"Tap the bill.",
  tt_pg_2:"Tap <b>{x}</b> and pick the charge.",
  tt_pg_3:"Not in the bank? <b>{x}</b>.",
  tt_pg_g3:"Pick the charge. Not there? <b>{x}</b>.",
  tt_luz_cargo:"Electricity bill",
  tt_deu_n:"A debt, start to finish",
  tt_deu_q:"How much is left and when you'll finish.",
  tt_deu_1:"In Plan, <b>{a}</b>, tap <b>{b}</b>.",
  tt_deu_2:"Enter what you owe and the instalment.",
  tt_deu_3:"Open the instalment's expense and tap <b>{x}</b>.",
  tt_deu_4:"Tap <b>{x}</b> and see how many instalments you save.",
  tt_deu_5:"With the last instalment, it moves to <b>{x}</b>.",
  tt_deu_sale:"Done: the car is in your debts.",
  tt_deu_gasto:"Tap the expense <b>Car instalment</b>.",
  tt_deu_es:"Tap <b>{x}</b> and choose <b>{y}</b>.",
  tt_deu_quitas:"A one-off €450 saves you three instalments.",
  tt_coche:"Car",
  tt_cuota:"Car instalment",
  tt_portatil:"Laptop",
  tt_met_n:"Save for a goal",
  tt_met_q:"Give what you want a name, an amount and a date.",
  tt_met_1:"In Plan, <b>{a}</b>, tap <b>{b}</b>.",
  tt_met_2:"Enter the name, the target and the deadline.",
  tt_met_3:"Open it and tap <b>{x}</b> whenever you set money aside.",
  tt_met_4:"You'll see how you're doing and if you'll make it in time.",
  tt_met_sale:"Done: the trip is in your goals.",
  tt_met_toca:"Tap your goal.",
  tt_met_aporta:"Tap <b>{x}</b> whenever you set money aside.",
  tt_met_pon:"Enter how much and confirm.",
  tt_g_dinero:"Your money",
  tt_inv_q:"What they are worth today and whether you are up or down.",
  tt_inv_1:"In Portfolio, open <b>{x}</b>.",
  tt_inv_2:"Connect your broker or add them by hand.",
  tt_inv_3:"Tell me what you put in and I’ll tell you if you’re up.",
  tt_inv_4:"Tap <b>{x}</b> and they are up to date.",
  tt_inv_ya:"There you go: gold has earned you {x}.",
  tt_pre_n:"Ask the squirrel",
  tt_pre_q:"I answer your questions with your own data.",
  tt_pre_1:"Tap me on Home.",
  tt_pre_2:"Ask the way you talk: will I make it to the end of the month?",
  tt_pre_3:"I also know your upcoming bills and what you have left.",
  tt_pre_4:"If you see <b>{x}</b>, tap it and I’ll show you.",
  tt_g_otros:"With others",
  tt_via_n:"Trips and shared costs",
  tt_via_q:"Who paid what, with no sums to do.",
  tt_via_1:"On Home, tap your circle and open <b>{x}</b>.",
  tt_via_2:"Tap <b>{x}</b>: dates and who’s coming.",
  tt_via_3:"Your bank suggests the spending from those days. Add the ones that count.",
  tt_via_4:"<b>{x}</b> shows who owes whom.",
  tt_via_5:"If you get paid back by Bizum, I ask you and what’s left goes down.",
  tt_viaje:"Trip",
  tt_bici:"Bike",
  tt_super:"Groceries",
  tt_cafe:"Café",
  tt_canas:"Drinks",
  tt_abrigo:"Coat",
  tt_abono:"Bus pass",
  tt_hola:"Welcome",
  tt_h0_t:"Hi! I'm the Fuvy squirrel.",
  tt_h0_s:"I'll tell you how much you have and where it goes.",
  tt_h0_b:"Get started",
  tt_h0_c:"I have an account",
  tt_h1_t:"All your money, together",
  tt_h1_s:"Accounts, debts, goals and investments.",
  tt_h1_a:"Accounts",
  tt_h1_b:"Debts",
  tt_h1_c:"Goals",
  tt_h1_d:"Investments",
  tt_h2_t:"One expense, two taps",
  tt_h2_s:"Connect your bank and your spending comes in by itself.",
  tt_h2_a:"comes in from your bank",
  tt_h2_b:"you log it",
  tt_h3_t:"How much do you want to spend a month?",
  tt_h3_s:"I'll tell you before you go over.",
  tt_h3_b:"Set {x} a month",
  tt_h3_me:"50 € less",
  tt_h3_ma:"50 € more",
  tt_h4_t:"Shall we create your account?",
  tt_h4_s:"That way you can connect your bank and lose nothing if you change phones.",
  tt_h4_b:"Create account",
  tt_h4_c:"Continue without an account",
  tt_c_in:"Sign in to your account",
  tt_c_up:"Create your account",
  tt_c_mail:"Email",
  tt_c_pass:"Password",
  tt_c_falta:"Enter your email and password",
  tt_c_falta1:"Enter your email",
  tt_c_dentro:"You're in.",
  tt_c_ok:"Check your email",
  tt_c_ok_s:"Tap the link I sent to {x}.",
  tt_c_spam:"Not there? Check your spam folder.",
  tt_c_vale:"Got it",
  tt_c_otro:"Use another email",
  tt_c_olv:"Change your password",
  tt_c_olv_s:"I'll send you a link to set a new one.",
  tt_c_olv_b:"Send me the link",
  tt_c_env:"If you have an account, you'll get a link to change your password.",
});
Object.assign(LANG.ca,{
  tt_tit:"Tutorials",
  tt_portada:"Un minut cadascun. Són de prova: no toquen les teves dades.",
  tt_prueba:"Dades de prova",
  tt_boc:"L'esquirol t'ho explica",
  tt_saltar:"Salta",
  tt_sig:"Següent",
  tt_listo:"Fet",
  tt_hecho:"Fet",
  tt_empezar:"Comença",
  tt_repetir:"Repeteix",
  tt_pasos:"{n} passos · 1 min",
  tt_avance:"{n} de {m}",
  tt_toca:"Toca un pas i t'hi porto.",
  tt_ver:"Ensenya-m'ho",
  tt_otra:"Ensenya-m'ho un altre cop",
  tt_cerrar:"Tanca",
  tt_g_empezar:"Per començar",
  tt_con_n:"Coneix Fuvy",
  tt_con_q:"On és cada cosa, en un minut.",
  tt_con_1:"A <b>Inici</b>, tots els teus diners junts.",
  tt_con_2:"Amb el <b>+</b>, una despesa en dos tocs.",
  tt_con_3:"A <b>Despeses</b>, en què se te'n van els diners.",
  tt_con_4:"A <b>Pla</b>, el que ve: rebuts, deutes i metes.",
  tt_con_5:"A <b>Cartera</b>, els teus comptes i inversions.",
  tt_con_6:"Algun dubte? Toca'm a Inici.",
  tt_con_cafe:"Un cafè. Toca <b>{x}</b>.",
  tt_con_hola:"T'ensenyo l'app en un minut.",
  tt_con_si:"Som-hi",
  tt_con_no:"Ara no",
  tt_con_fin:"El pas següent: connecta el teu banc i les despeses entren soles.",
  tt_con_salta:"El tens a Configuració, a Tutorials.",
  tt_g_dia:"El teu dia a dia",
  tt_banco_n:"Connecta el teu banc",
  tt_banco_q:"Les teves despeses entren soles, sense apuntar-les.",
  tt_banco_0:"Toca aquí dalt i entra amb el teu compte.",
  tt_banco_1:"A Inici, toca el cercle i entra amb el teu compte.",
  tt_banco_2:"A <b>{a}</b>, toca <b>{b}</b>.",
  tt_banco_3:"Tria el teu i dona permís. És només per mirar.",
  tt_banco_4:"Toca la fletxa i veuràs entrar les teves despeses.",
  tt_banco_5:"Cada tres mesos et demanarà renovar el permís.",
  tt_banco_eliges:"Tria el teu banc.",
  tt_banco_das:"Dona permís. És només per mirar.",
  tt_banco_entran:"Ja són aquí: han entrat soles.",
  tt_permiso:"Fuvy podrà veure els teus comptes. No pot moure els teus diners.",
  tt_dar:"Dona permís",
  tt_gasto_n:"Apunta una despesa",
  tt_gasto_q:"El que pagues, apuntat al moment.",
  tt_gasto_1:"Toca el <b>+</b>.",
  tt_gasto_2:"Posa quant i en què.",
  tt_gasto_3:"Tria com has pagat: targeta, efectiu o Bizum.",
  tt_gasto_4:"Tria la categoria i toca <b>{x}</b>.",
  tt_gasto_fin:"Això és! Era de prova: no s'ha desat.",
  tt_sitio_super:"Súper",
  tt_sitio_n:"Cada despesa al seu lloc",
  tt_sitio_q:"Així saps en què se te'n van els diners.",
  tt_sitio_1:"Toca una despesa.",
  tt_sitio_2:"Tria'n la categoria i toca <b>{x}</b>.",
  tt_sitio_3:"La pròxima vegada, Fuvy la recorda.",
  tt_sitio_4:"Toca les barres i mantén premuda una categoria per posar-li un límit.",
  tt_sitio_manten:"Mantén premut <b>{x}</b>.",
  tt_sitio_cuanto:"Tria quant i toca <b>{x}</b>.",
  tt_sitio_ya:"Ja està: el súper ja té el seu límit.",
  tt_desp_n:"El teu pressupost i el rebost",
  tt_desp_q:"Quant pots gastar al dia, i un coixí per si de cas.",
  tt_desp_1:"Posa quant vols gastar al mes.",
  tt_desp_2:"Mira quant tens lliure i quant toca al dia.",
  tt_desp_3:"Si arribes al límit, et dic quant t'he guardat.",
  tt_desp_4:"Toca <b>{x}</b> i tindràs més per gastar.",
  tt_desp_toca:"Toca <b>{x}</b> i posa el teu pressupost.",
  tt_desp_pon:"Posa quant vols gastar al mes i toca <b>{x}</b>.",
  tt_movil:"Mòbil i internet",
  tt_subs_n:"Les teves subscripcions",
  tt_subs_q:"Quines tens i quant et costen al mes.",
  tt_subs_1:"A Despeses, toca el rellotge: hi són totes.",
  tt_subs_2:"Mira quant pagues al mes.",
  tt_subs_3:"El teu mòbil te n'inclou alguna? Toca'l.",
  tt_subs_4:"Marca quina i toca <b>{x}</b>.",
  tt_subs_5:"Ja no es compta dues vegades.",
  tt_subs_aqui:"Aquí les tens totes, el dia que es cobren.",
  tt_subs_paga:"Això pagues al mes. Només suma el que es cobra a part.",
  tt_subs_marca:"Marca {y} i toca <b>{x}</b>.",
  tt_subs_ya:"Ja està: va amb el teu mòbil i no es compta dues vegades.",
  tt_g_plan:"El teu pla",
  tt_plan_abre:"A <b>Pla</b>, obre <b>{x}</b>.",
  tt_toca_x:"Toca <b>{x}</b>.",
  tt_rec_n:"Els teus rebuts",
  tt_rec_q:"Què et queda per pagar i si en tens prou.",
  tt_rec_1:"A Pla, obre <b>{a}</b> i toca <b>{b}</b>.",
  tt_rec_2:"Posa quant és i quan es cobra.",
  tt_rec_3:"Toca <b>{x}</b> i veuràs si en tens prou.",
  tt_rec_4:"Quan es cobra, passa a <b>{x}</b>.",
  tt_rec_cuanto:"Posa-li nom i <b>quant és</b>.",
  tt_rec_cuando:"I quin <b>dia</b> es cobra.",
  tt_rec_sale:"Ja està: <b>{x}</b> surt a la llista.",
  tt_rec_llega:"Aquí veus què et quedarà quan es cobrin.",
  tt_ademas:"I a més",
  tt_hermana:"La meva germana",
  tt_vs_n:"El pagueu entre uns quants?",
  tt_vs_1:"En afegir-lo o editar-lo, obre <b>{x}</b>.",
  tt_vs_2:"A <b>{x}</b>, tria amb qui.",
  tt_vs_3:"Mira <b>{x}</b> i la seva. Les pots canviar.",
  tt_vs_g1:"Al full del rebut, obre <b>{x}</b>.",
  tt_ms_n:"No és cada mes?",
  tt_ms_1:"En afegir-lo, mira <b>{x}</b>",
  tt_ms_2:"Tria cada dos mesos, un cop l'any…",
  tt_ms_g1:"Mira <b>{x}</b>",
  tt_va_n:"Cada mes ve diferent?",
  tt_va_1:"Llum, aigua, gas… Marca <b>{x}</b>.",
  tt_pg_n:"Ja el vas pagar?",
  tt_pg_1:"Toca el rebut.",
  tt_pg_2:"Toca <b>{x}</b> i tria el càrrec.",
  tt_pg_3:"No és al banc? <b>{x}</b>.",
  tt_pg_g3:"Tria el càrrec. No hi és? <b>{x}</b>.",
  tt_luz_cargo:"Rebut de la llum",
  tt_deu_n:"Un deute, de principi a fi",
  tt_deu_q:"Quant et queda i quan acabes.",
  tt_deu_1:"A Pla, <b>{a}</b>, toca <b>{b}</b>.",
  tt_deu_2:"Posa el que deus i la quota.",
  tt_deu_3:"Obre la despesa de la quota i toca <b>{x}</b>.",
  tt_deu_4:"Toca <b>{x}</b> i veuràs quantes quotes et treus.",
  tt_deu_5:"Amb l'última quota, passa a <b>{x}</b>.",
  tt_deu_sale:"Ja està: el cotxe surt als teus deutes.",
  tt_deu_gasto:"Toca la despesa <b>Quota del cotxe</b>.",
  tt_deu_es:"Toca <b>{x}</b> i tria <b>{y}</b>.",
  tt_deu_quitas:"Amb 450 € de cop et treus tres quotes.",
  tt_coche:"Cotxe",
  tt_cuota:"Quota del cotxe",
  tt_portatil:"Portàtil",
  tt_met_n:"Estalvia per a una meta",
  tt_met_q:"Posa nom, xifra i data al que vols.",
  tt_met_1:"A Pla, <b>{a}</b>, toca <b>{b}</b>.",
  tt_met_2:"Posa el nom, l'objectiu i la data límit.",
  tt_met_3:"Obre-la i toca <b>{x}</b> cada cop que apartis diners.",
  tt_met_4:"Veuràs com vas i si arribes a temps.",
  tt_met_sale:"Ja està: el viatge surt a les teves metes.",
  tt_met_toca:"Toca la teva meta.",
  tt_met_aporta:"Toca <b>{x}</b> cada cop que apartis diners.",
  tt_met_pon:"Posa quant i confirma.",
  tt_g_dinero:"Els teus diners",
  tt_inv_q:"Quant valen avui i si guanyes o perds.",
  tt_inv_1:"A Cartera, obre <b>{x}</b>.",
  tt_inv_2:"Connecta el teu broker o afegeix-les a mà.",
  tt_inv_3:"Digues-me el que vas posar i et dic si guanyes.",
  tt_inv_4:"Toca <b>{x}</b> i les tens al dia.",
  tt_inv_ya:"Ja ho veus: amb l’or guanyes {x}.",
  tt_pre_n:"Pregunta a l'esquirol",
  tt_pre_q:"Resolc els teus dubtes amb les teves pròpies dades.",
  tt_pre_1:"Toca'm a Inici.",
  tt_pre_2:"Pregunta com parles: arribo a final de mes?",
  tt_pre_3:"També sé els teus propers rebuts i el que et queda.",
  tt_pre_4:"Si veus <b>{x}</b>, toca-ho i t'ho ensenyo.",
  tt_g_otros:"Amb altres",
  tt_via_n:"Viatges i despeses a mitges",
  tt_via_q:"Qui ha posat què, sense fer comptes.",
  tt_via_1:"A Inici, toca el teu cercle i obre <b>{x}</b>.",
  tt_via_2:"Toca <b>{x}</b>: dates i amb qui.",
  tt_via_3:"El banc proposa les despeses d'aquells dies. Afegeix les que siguin.",
  tt_via_4:"A <b>{x}</b> veus qui deu a qui.",
  tt_via_5:"Si et paguen per Bizum, t'ho pregunto i baixa el que falta.",
  tt_viaje:"Viatge",
  tt_bici:"Bici",
  tt_super:"Súper",
  tt_cafe:"Cafè",
  tt_canas:"Canyes",
  tt_abrigo:"Abric",
  tt_abono:"Abonament d'autobús",
  tt_hola:"Benvinguda",
  tt_h0_t:"Hola! Soc l'esquirol de Fuvy.",
  tt_h0_s:"Et dic quant tens i en què se te'n va.",
  tt_h0_b:"Comença",
  tt_h0_c:"Ja tinc compte",
  tt_h1_t:"Tots els teus diners, junts",
  tt_h1_s:"Comptes, deutes, objectius i inversions.",
  tt_h1_a:"Comptes",
  tt_h1_b:"Deutes",
  tt_h1_c:"Objectius",
  tt_h1_d:"Inversions",
  tt_h2_t:"Una despesa, dos tocs",
  tt_h2_s:"I si connectes el teu banc, les despeses entren soles.",
  tt_h2_a:"entra sol del banc",
  tt_h2_b:"l'apuntes tu",
  tt_h3_t:"Quant vols gastar al mes?",
  tt_h3_s:"T'ho dic abans de passar-te.",
  tt_h3_b:"Posa {x} al mes",
  tt_h3_me:"50 € menys",
  tt_h3_ma:"50 € més",
  tt_h4_t:"Creem el teu compte?",
  tt_h4_s:"Així connectes el teu banc i no perds res si canvies de mòbil.",
  tt_h4_b:"Crea un compte",
  tt_h4_c:"Continua sense compte",
  tt_c_in:"Entra al teu compte",
  tt_c_up:"Crea el teu compte",
  tt_c_mail:"Correu",
  tt_c_pass:"Contrasenya",
  tt_c_falta:"Posa el teu correu i la contrasenya",
  tt_c_falta1:"Posa el teu correu",
  tt_c_dentro:"Ja ets a dins.",
  tt_c_ok:"Mira el teu correu",
  tt_c_ok_s:"Toca l'enllaç que t'he enviat a {x}.",
  tt_c_spam:"No arriba? Mira a spam.",
  tt_c_vale:"Entesos",
  tt_c_otro:"Fes servir un altre correu",
  tt_c_olv:"Canvia la contrasenya",
  tt_c_olv_s:"T'envio un enllaç per posar-ne una altra.",
  tt_c_olv_b:"Envia'm l'enllaç",
  tt_c_env:"Si tens compte, t'arriba un enllaç per canviar la contrasenya.",
});
/* fin i49 */
function seedFlows(s){
  if(!s) return s;
  /* EL EFECTIVO QUE YA EXISTE, A «SOLO GASTO DIARIO» — sin flag, en cada carga (13/9, hotfix).
     Los sobres creados antes de este arreglo están en expenseBanks pero no en dailyOnlyBanks, y
     salen como «Gasto diario · Recibos». Solo se toca si el efectivo cuenta para el día a día: si
     alguien lo sacó de ahí a propósito, se respeta. Idempotente. */
  if((s.accounts||[]).some(isEfectivoEnt) && s.settings && (s.settings.expenseBanks||[]).indexOf("efectivo")>=0
     && (s.settings.dailyOnlyBanks||[]).indexOf("efectivo")<0){
    s.settings=Object.assign({}, s.settings, { dailyOnlyBanks:(s.settings.dailyOnlyBanks||[]).concat(["efectivo"]) });
  }
  /* NINGÚN comercio puede tener "Inversión" como override aprendido — SIN FLAG, en cada carga
     (2026-08-04). "Inversión" es un destino del dinero, no un tipo de tienda: aprenderla como
     override hace que TODO gasto que pase por `autoCategory` con ese comercio se marque solo, una
     y otra vez. Pasó con "Movimiento" (el hueco que deja Trade Republic sin datos) y le convertía
     un parking de zona azul en Inversión cada vez que abría la app. Va aquí y no dentro de
     `fixMovInvasion` a propósito: aquella corre UNA vez y bajo flag, así que en cuanto el flag
     quedó puesto el override envenenado se volvió inmortal. Esto es barato e idempotente. */
  if(s.catOverrides){
    const limpio={}; let habia=false;
    for(const k in s.catOverrides){ if(s.catOverrides[k]==="inversion") habia=true; else limpio[k]=s.catOverrides[k]; }
    if(habia){ s=Object.assign({},s,{catOverrides:limpio}); USER_OVERRIDES=Object.assign({},limpio); }
  }
  // Poda de arrays que crecían sin tope. Aquí se aplica a los estados que YA venían inflados de
  // versiones anteriores (el tope nuevo solo actúa al añadir) — 2026-07-24.
  if(Array.isArray(s.deleted) && s.deleted.length>DELETED_MAX) s.deleted=s.deleted.slice(s.deleted.length-DELETED_MAX);
  // estados existentes = ya en uso → no son onboarding
  if(s.onboarded==null) s.onboarded=true;
  // estados existentes tampoco ven el tour de bienvenida (se puede abrir desde Ajustes)
  if(s.tourSeen==null) s.tourSeen=true;
  if(!s.oneoffs) s.oneoffs = [];
  if(!s.flows) s.flows = [];
  if(!s.goals) s.goals = [];
  // Sin estos dos, la app entera REVIENTA al pintar (totals lee aportaciones.reduce y el
  // Sparkline history.concat): un estado en la nube sin ellos = pantalla de crash (2026-07-11).
  if(!s.aportaciones) s.aportaciones = [];
  if(!s.history) s.history = [];
  if(!s.shared) s.shared = [];
  if(!s.obAccounts) s.obAccounts = [];
  if(!s.obLabels) s.obLabels = {};
  if(!s.verNotes) s.verNotes = [];   // apuntes/sugerencias del popup de Novedades (sincroniza)
  if(!s.invHistory) s.invHistory = [];   // evolución del total invertido (snapshot diario)
  // Limpieza puntual (petición 2026-07-11): una cuenta OB quedó re-etiquetada "personalizado
  // solo mío" (dato heredado, la cadena nunca fue de la app). Se borra la etiqueta para que
  // vuelva el nombre bonito por defecto (Conjunta + «del banco»), como el resto.
  Object.keys(s.obLabels).forEach(function(k){
    if(/personalizad[oa]\s*[·(\-—]?\s*solo\s*m[ií][oa]/i.test(String(s.obLabels[k]||""))) delete s.obLabels[k];
  });
  if(s.accounts){ s.accounts = s.accounts.map(function(a){
    if(a && /personalizad[oa]\s*[·(\-—]?\s*solo\s*m[ií][oa]/i.test(String(a.name||""))) return Object.assign({},a,{name:""});
    return a;
  }); }
  if(!s.catOverrides) s.catOverrides = {};
  if(!s.categoryBudgets) s.categoryBudgets = {};   // límites €/mes por categoría (§5)
  USER_OVERRIDES = Object.assign({}, s.catOverrides);    // overrides personales (comercio→cat) activos
  // Equivalencias que él ha enseñado; las anteriores a las reglas se deducen una vez de lo ya
  // corregido (ver `seedCatRules`, 00-core.js).
  s=seedCatRules(s);
  USER_CAT_RULES = Object.assign({}, s.catRules||{});
  /* «energia» YA NO EXISTE: se partió en agua / luz / gas (2026-09-12, petición suya — el recibo
     del agua salía con un rayo al lado). Una fila local con esa categoría se quedaría sin entrada
     en `CAT` y se pintaría en blanco, así que se remapea aquí, UNA vez.
     Cómo se decide: se le pregunta al comercio (`autoCategory`), que ya sabe distinguirlos; y si
     no lo reconoce, a `luz`, que es la ambigua por defecto acordada. **Se remapea también lo
     manual**, al contrario que la recategorización de «otros» de abajo: aquí no se está
     adivinando nada que él haya decidido, se está traduciendo un id que hemos retirado nosotros.
     ⚠ No mueve totales: agua, luz y gas cuentan igual que contaba energia.
     Medido antes de hacerlo: 2 filas en toda la familia y ningún límite por categoría puesto. */
  if(s.expenses){ s.expenses = s.expenses.map(function(e){
    if(e && e.category==="energia"){
      const nc=autoCategory(e.merchant||"");
      return Object.assign({},e,{category:(nc==="agua"||nc==="luz"||nc==="gas")?nc:"luz"});
    }
    return e;
  }); }
  /* Y el límite por categoría, si algún día lo tuviera puesto en la vieja. */
  if(s.categoryBudgets && s.categoryBudgets.energia!=null){
    const b=Object.assign({},s.categoryBudgets);
    if(b.luz==null) b.luz=b.energia;
    delete b.energia;
    s.categoryBudgets=b;
  }
  // recategoriza lo que quedó en "Otros" (gastos auto, no manuales) con las keywords/overrides mejorados
  if(s.expenses){ s.expenses = s.expenses.map(function(e){
    if(e.category==="otros" && e.source!=="manual"){ const nc=autoCategory(e.merchant); if(nc!=="otros") return Object.assign({},e,{category:nc}); }
    return e;
  }); }
  // SEMILLAS DE LA CARTERA DE EJEMPLO: solo para estados legacy (ids demo o del creador).
  // Usuarios nuevos arrancan vacíos (buildEmpty) y no heredan nada del repo.
  const isDemo = s.accounts && s.accounts.some(function(a){
    return a.id==="qnx5klq" || a.id==="demo_sb01" || a.id==="ebj0vbh" || a.id==="demo_tr01";
  });
  if(isDemo){
    if(!s.flows.length){ s.flows = DATA.flows.map(function(a){ return Object.assign({},a); }); }
    if(!s._flowsWhen){ s.flows = s.flows.map(function(f){ const seed=DATA.flows.find(function(x){return x.id===f.id;}); if(seed && seed.when && !f.when){ const o=Object.assign({},f,{when:seed.when}); delete o.day; return o; } return f; }); s._flowsWhen=true; }
    // semilla única: una meta de ejemplo para que la pestaña Metas se vea viva (solo cartera demo)
    if(!s._goalSeed){ if(!s.goals.length){ s.goals=[{id:uid(),name:"Vacaciones",emoji:"✈️",target:3000,saved:1200,deadline:null,color:"#5FD08A",createdAt:new Date().toISOString(),done:false,doneAt:null}]; } s._goalSeed=true; }
    // semilla única: un grupo de gastos compartidos de ejemplo (crucero con la pareja)
    if(!s._sharedSeed){ if(!s.shared.length){ s.shared=[{id:uid(),name:"Crucero",emoji:"🛳️",people:["Yo","Pareja"],expenses:[{id:uid(),desc:"Excursión",amount:120,payer:"Yo",parts:["Yo","Pareja"],date:new Date().toISOString()},{id:uid(),desc:"Cena especial",amount:80,payer:"Pareja",parts:["Yo","Pareja"],date:new Date().toISOString()}]}]; } s._sharedSeed=true; }
    // semilla única: round-up ×2 + saveback en la cuenta TR demo → FTSE All-World (#19)
    if(!s._trRewardSeed){ s.accounts=s.accounts.map(function(a){ return a.spendFrom?Object.assign({roundup:2,saveback:true,rewardInv:"demo_vwce"},a,{roundup:a.roundup!=null?a.roundup:2,saveback:a.saveback!=null?a.saveback:true,rewardInv:a.rewardInv||"demo_vwce"}):a; }); s._trRewardSeed=true; }
    // override personal del creador (antes vivía hardcodeado en MERCHANT_OVERRIDES para TODOS)
    if(!s.catOverrides["mapfre"]){ s.catOverrides["mapfre"]="bares"; USER_OVERRIDES["mapfre"]="bares"; }
    // semilla única: aporte periódico 50€/mes al FTSE desde el efectivo de TR (plan de ahorro real del usuario)
    if(!s._monthlyInvestSeed){ s.accounts=s.accounts.map(function(a){ return (a.spendFrom && a.monthlyInvest==null)?Object.assign({},a,{monthlyInvest:50}):a; }); s._monthlyInvestSeed=true; }
    // semilla única: materializa la inyección de nómina de TR como campo por cuenta (antes CONFIG global)
    if(!s._injectSeed){ s.accounts=s.accounts.map(function(a){ return (a.spendFrom && a.inject==null)?Object.assign({},a,{inject:CONFIG.TR_INJECTION}):a; }); s._injectSeed=true; }
  }
  // Antes que el bloque de abajo: decide con `_dynBalAnchored` todavía sin tocar.
  migraNetoUnaCuenta(s);
  // FIX v3.50: el saldo dinámico (v3.48) interpretó el `value` guardado como "inicio de mes" y volvió a
  // restar los cargos YA pagados de este mes → saldos disparados (Sabadell −3312 en vez de 147). Re-anclamos
  // UNA sola vez: el value guardado era el saldo de HOY, así que le sumamos de vuelta el neto ya ocurrido
  // (base = hoy − netoYaOcurrido) para que el saldo mostrado vuelva a ser el real y evolucione bien.
  if(!s._dynBalAnchored){
    const cy=new Date().getFullYear(), cm=new Date().getMonth()+1, td=new Date().getDate();
    (s.accounts||[]).forEach(function(a){ if(!a.spendFrom && llevaNetoDeBanco(s.accounts, a)) ponValor(a, +(((a.value||0) - monthNetForAccount(s, a.ent, cy, cm, td) - cuotasSinDiaEnElSaldo(s, a.ent, cy, cm, td))).toFixed(2)); });
    s._dynBalAnchored=true;
  }
  // deuda dinámica: ancla el saldo actual al mes de hoy si aún no tenía ancla (vale para todos)
  if(s.debts){ const nowAbs=ymNow(); s.debts = s.debts.map(function(d){ return (d.asOf==null)?Object.assign({},d,{asOf:nowAbs}):d; }); }
  return s;
}
// Aplica el tema de color poniendo data-theme en <html> (las variables CSS hacen el resto).
function applyTheme(t){
  try{
    document.documentElement.setAttribute("data-theme", t||"green");
    // barra de estado del móvil (PWA) a juego con el fondo del tema
    const bg=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta && bg) meta.setAttribute("content", bg);
    // La copia de la nube puede traer otro tema con la carga aún puesta: el fondo cambia solo, la ardilla hay que pedírselo.
    const l=document.getElementById("mc-load");
    if(l && l.mcViste) l.mcViste();
    // Lo primero que se ve al abrir lo pinta Android antes que la web: se le deja dicho el color. Las APK de antes no saben.
    const nat=natPlugin();
    if(nat && nat.setTheme) nat.setTheme({theme:t||"green"}).catch(function(){});
  }catch(e){}
}
// Nivel de letra (accesibilidad). Antes era un booleano (bigText); ahora 3 niveles en
// settings.textSize (small|normal|big|huge). El zoom se aplica al BODY, no a #root: los sheets y
// diálogos van portaleados a document.body (fuera de #root) y con el zoom en #root se
// quedaban a tamaño normal → «se descuadra» (feedback 2026-07-18). En body todo escala igual.
/* LOS RÓTULOS NO SON LOS VALORES (suyo, 26/10/2026: «la actual pequeña pasa a llamarse normal y es
   la opción por defecto; la actual normal pasa a grande; la actual grande pasa a muy grande»). Se
   cambiaron solo los textos (`ts_*`): los valores guardados siguen siendo los de siempre, así que
   quien eligió «normal» ve EXACTAMENTE el mismo tamaño, que ahora se llama «Grande». Sin `textSize`
   guardado se sigue cayendo en `normal` (hoy «Grande»): las instalaciones viejas (su padre, su
   pareja) no deben ver la letra encogerse sin haber tocado nada. El «Normal» de salida (valor
   `small`) lo guarda el onboarding, solo en instalaciones nuevas. */
function textSizeOf(s){ const st=s&&s.settings; if(st&&st.textSize) return st.textSize; return (st&&st.bigText)?"big":"normal"; }
function applyTextSize(size){
  try{
    const el=document.documentElement;
    el.classList.toggle("smalltext", size==="small");
    el.classList.toggle("bigtext", size==="big");
    el.classList.toggle("hugetext", size==="huge");
    // La maqueta ancha cuenta con la letra ya descontada (`mcAncho`, en el <head>).
    if(window.mcAncho) window.mcAncho({small:.92,big:1.12,huge:1.26}[size]||1);
  }catch(e){}
}
function applyReduceMotion(on){ try{ document.documentElement.classList.toggle("reduce-motion", !!on); }catch(e){} }
function applyContrast(on){ try{ document.documentElement.classList.toggle("hi-contrast", !!on); }catch(e){} }
// Temática de temporada (Mundial, Halloween, Navidad…): re-tinta acentos decorativos y activa
// una capa ambiental animada. data-season en <html>; "" o "none" = sin temática.
// ⚠ Hay que QUITAR el atributo, no dejarlo en "". `html[data-season]` casa con presencia, así
// que `data-season=""` encendía fabpulse/seasonglow sin temática (medido en su móvil 2026-07-27).
function applySeason(season){
  try{
    if(season&&season!=="none") document.documentElement.setAttribute("data-season", season);
    else document.documentElement.removeAttribute("data-season");
  }catch(e){}
}
function applyA11y(s){
  applyTextSize(textSizeOf(s));
  applyReduceMotion(!!(s&&s.settings&&s.settings.reduceMotion));
  applyContrast(!!(s&&s.settings&&s.settings.hiContrast));
  applySeason(s&&s.settings&&s.settings.season);
}
const THEMES=[["green","Verde","#5FD08A"],["dark","Oscuro","#3A3A40"],["light","Claro","#F2F4F2"],["blue","Azul","#7FB5E8"],["cyber","Cyberpunk","linear-gradient(135deg,#FF2E97,#3CE7FF)"]];
  // Temáticas de temporada seleccionables (id, emoji para el chip). El color base (claro/oscuro)
  // lo sigue mandando el tema de arriba; la temporada añade acentos + icono en títulos + ambientación
  // suave DETRÁS de las cartillas (`.season-amb` en shell.html). El pool viejo `SEASON_FX` (capa
  // encima + ráfagas al cambiar de tab) se retiró 2026-08-03; este es el suave de 2026-08-05.
  const SEASONS=[["none","—"],["mundial","🇪🇸"],["halloween","🎃"],["navidad","🎄"],["verano","☀️"],["invierno","❄️"],["pascua","🐣"],["otono","🍂"],["primavera","🌸"]];
  const SEASON_AMB={
    mundial:["⚽","🇪🇸","🏆","⚽","🥅"],
    halloween:["🎃","👻","🦇","🍬","🕷️"],
    navidad:["❄️","🎄","⭐","🎁","❄️"],
    verano:["☀️","🌴","🌊","🍦","🐚"],
    invierno:["❄️","⛄","❄️","🧣","🌨️"],
    pascua:["🐣","🥚","🐰","🌷","🌸"],
    otono:["🍂","🍁","🍄","🌰","🍁"],
    primavera:["🌸","🌿","🦋","🌼","🌸"]
  };
Object.assign(LANG.es,{g_note_unconfirmed:"Puede que la nota solo esté en este móvil. Vuelve a intentarlo.",g_note_retry:"Reintentar"});
Object.assign(LANG.en,{g_note_unconfirmed:"The note may only be on this phone. Try again.",g_note_retry:"Retry"});
Object.assign(LANG.ca,{g_note_unconfirmed:"Potser la nota només és en aquest mòbil. Torna-ho a provar.",g_note_retry:"Torna-ho a provar"});
Object.assign(LANG.es,{g_rename_pending:"El nombre nuevo aún no se ha guardado en tu cuenta. Se reintenta solo."});
Object.assign(LANG.en,{g_rename_pending:"The new name isn't saved to your account yet. It retries on its own."});
Object.assign(LANG.ca,{g_rename_pending:"El nom nou encara no s'ha desat al teu compte. Es torna a provar sol."});
Object.assign(LANG.es,{g_rename_paused:"Puede que el nombre nuevo solo esté en este móvil. Toca Reintentar."});
Object.assign(LANG.en,{g_rename_paused:"The new name may only be on this phone. Tap Retry."});
Object.assign(LANG.ca,{g_rename_paused:"Potser el nom nou només és en aquest mòbil. Toca Torna-ho a provar."});
Object.assign(LANG.es,{g_mov_reorden:"mantén pulsado para cambiar su orden en el día"});
Object.assign(LANG.en,{g_mov_reorden:"press and hold to change its order within the day"});
Object.assign(LANG.ca,{g_mov_reorden:"mantén premut per canviar-ne l'ordre dins del dia"});
/* LA BIENVENIDA QUE NO LLEGÓ (24/12/2026). Si la primera vez su fichero no carga, se entra en la app igual y queda esta marca
   en el móvil: al volver a abrirla sale la bienvenida, pero solo si sigue todo por estrenar. En cuanto hay algo hecho,
   la marca se borra y no vuelve, aunque luego se vacíe la cartera. */
const BIENV_PEND="_bienvPend";
function bienvenidaDebida(s){
  try{
    if(!localStorage.getItem(BIENV_PEND)) return false;
    const hay=function(k){ return !!(s[k]&&Object.keys(s[k]).length); };
    const usada=!mcSinNada(s)||["expenses","fixed","goals","shared","flows","oneoffs","aportaciones","categoryBudgets"].some(hay)||s.budget!==700
      // Ni a quien entró con su cuenta o tiene meses o ahorro. El 0 inicial y el 700 de este mes los pone la app sola al entrar.
      ||!!(s._entra||s._historyOwner)||!!s.monthStartNet||(s.history||[]).some(function(v){ return v!==0; })||ahorroMesFijado(s)
      ||Object.values(s.budgetByMonth||{}).some(function(v){ return v!==700; });
    if(usada) localStorage.removeItem(BIENV_PEND);
    return !usada;
  }catch(e){ return false; }
}
function loadState(){
  const saved = mcLoadRaw(mcStateKey());
  if(saved && saved.accounts){
    const unique=uniqueExpenseUuids(saved.expenses,expenseDeletedSet(saved));
    const uuidChanged=unique!==saved.expenses;
    if(uuidChanged)saved.expenses=unique;
    // Capturar ANTES de seedFlows (muta in-place): evita stringify de toda la cartera en cada
    // apertura fría — feedback 2026-07-16.
    var writeBack=uuidChanged || !(saved._dataVer>=6) || !saved._dynBalAnchored || !saved._netoUnaCuenta || saved.trasAbonoDesde==null;
    // Antes de cerrar meses: el sello decide qué traspasos abonan en su destino (`flowAbonaEn`, 08).
    if(saved.trasAbonoDesde==null) saved.trasAbonoDesde=sellarAbonoTraspasos({}).trasAbonoDesde;
    // Call site 1/3 de fixMovInvasion (loadState / arranque). Contención dentro de la fn, no aquí.
    const seeded = seedFlows(fixMovInvasion(fixRevoDupes(fixInvAuto(fixInvSold(reconcileTR((saved._dataVer>=6) ? saved : migrate(saved)))))));
    // Dos cuentas con la misma clave mezclaban sus cierres en la gráfica (R8, 15/11/2026): cada una la suya.
    // `ahorroMes` nace de la suma de las aportaciones (diseño de Metas, 29/11/2026): una vez e idempotente (`ahorroMesMigrado`, 00).
    const now=new Date(), s=migraUsosCuentas(ahorroMesMigrado(accountKeysUnicas(liberarReservasHuerfanas(perfilSinDatosBanco(reconcileGemelosAutomaticos(reconcileEarlyIncomeAnchors(seeded,now.getFullYear(),now.getMonth()+1,now.getDate())))))));
    if(writeBack || s!==seeded) mcSaveRaw(mcStateKey(), s);
    if(bienvenidaDebida(s)) s.onboarded=false;
    applyTheme(s.settings&&s.settings.theme);
    applyA11y(s);
    return s;
  }
  // Sin estado guardado = usuario nuevo → arranca VACÍO y verá el onboarding (no hereda la cartera de ejemplo).
  const init = sellarAbonoTraspasos(buildEmpty());
  init.settings.lang=idiomaDelMovil();
  mcSaveRaw(mcStateKey(), init);
  applyTheme(init.settings&&init.settings.theme);
  applyA11y(init);
  return init;
}


Object.assign(LANG.es,{
  "bk_view": "Ver copia",
  "bk_back_copies": "Volver a las copias",
  "bk_preview_title": "Copia del {day}",
  "bk_preview_hint": "Solo lectura. Puedes comparar esta copia con tu cartera actual. Abrirla o cerrarla no sustituye datos ni los envía a la nube.",
  "bk_copy": "Copia",
  "bk_current": "Cartera actual",
  "bk_counts": "Movimientos: {copy} en la copia · {current} en la cartera",
  "bk_sums": "Suma de importes guardados: {copy} en la copia · {current} en la cartera",
  "bk_sums_hint": "Control de registros sin conversión de moneda: no es tu saldo ni cuánto puedes gastar. Igual suma no significa iguales movimientos.",
  "bk_movements": "Comparar movimientos",
  "bk_identity_hint": "Solo se comparan filas con el mismo identificador único. Los registros antiguos o ambiguos se muestran separados; el parecido no demuestra que sean el mismo pago.",
  "bk_empty": "No hay diferencias en esta selección.",
  "bk_more": "Mostrar más",
  "bk_other_data": "Otros datos que difieren",
  "bk_recovery_limit": "Esta vista no aplica una restauración. Recuperar datos en la cartera compartida requiere revisar las decisiones y los cambios posteriores a la copia.",
  "bk_row_id": "Identificador: {id}",
  "bk_unnamed": "Sin nombre guardado",
  "bk_status_all": "Todos",
  "bk_status_changed": "Campos distintos",
  "bk_status_copyOnly": "Solo en la copia",
  "bk_status_currentOnly": "Solo en la cartera",
  "bk_status_same": "Iguales",
  "bk_status_legacy": "Sin correspondencia segura",
  "bk_invalid_reason": "No se puede abrir la copia: {reason}",
  "bk_invalid_root": "el contenido no es un objeto válido",
  "bk_invalid_arrays": "faltan listas de datos o su formato es incorrecto",
  "bk_invalid_rows": "hay registros con formato incorrecto",
  "bk_invalid_settings": "los ajustes tienen un formato incorrecto",
  "bk_invalid_ahorro": "el ahorro al mes tiene un formato incorrecto",
  "bk_invalid_deleted": "la lista de borrados tiene un formato incorrecto",
  "bk_invalid_duplicate_id": "hay identificadores repetidos",
  "bk_invalid_amount": "hay importes inválidos",
  "bk_invalid_date": "hay fechas inválidas",
  "bk_invalid_json": "hay datos no compatibles con una copia",
  "bk_field_id": "Identificador",
  "bk_field_date": "Fecha",
  "bk_field_merchant": "Comercio",
  "bk_field_amount": "Importe guardado",
  "bk_field_category": "Categoría",
  "bk_field_note": "Nota",
  "bk_field_noteEdited": "Nota editada",
  "bk_field_possibleDup": "Posible repetido",
  "bk_field_possibleDupOf": "Referencia al otro movimiento",
  "bk_field_source": "Origen",
  "bk_field_ent": "Banco",
  "bk_field_noCard": "Sin tarjeta",
  "bk_field_origAmount": "Importe original",
  "bk_field_origCur": "Moneda original",
  "bk_field_obName": "Nombre del banco",
  "bk_field_extId": "Referencia de origen",
  "bk_field_debtId": "Deuda vinculada",
  "bk_field_accounts": "Cuentas",
  "bk_field_investments": "Inversiones",
  "bk_field_assets": "Bienes",
  "bk_field_debts": "Deudas",
  "bk_field_fixed": "Recibos",
  "bk_field_goals": "Metas",
  "bk_field_settings": "Ajustes",
  "bk_field_deleted": "Borrados recordados",
  "bk_field_bankTx": "Movimientos de bancos",
  "bk_field_budget": "Presupuesto"
});

Object.assign(LANG.en,{
  "bk_view": "View backup",
  "bk_back_copies": "Back to backups",
  "bk_preview_title": "Backup from {day}",
  "bk_preview_hint": "Read only. Compare this backup with your current portfolio. Opening or closing it does not replace data or send it to the cloud.",
  "bk_copy": "Backup",
  "bk_current": "Current portfolio",
  "bk_counts": "Transactions: {copy} in the backup · {current} in the portfolio",
  "bk_sums": "Sum of stored amounts: {copy} in the backup · {current} in the portfolio",
  "bk_sums_hint": "Record check without currency conversion: this is not your balance or available spending. Equal sums do not mean equal transactions.",
  "bk_movements": "Compare transactions",
  "bk_identity_hint": "Only rows with the same unique identifier are compared. Older or ambiguous records are shown separately; similarity does not prove they are the same payment.",
  "bk_empty": "No differences in this selection.",
  "bk_more": "Show more",
  "bk_other_data": "Other data that differs",
  "bk_recovery_limit": "This view does not apply a restore. Recovering data in a shared portfolio requires reviewing decisions and changes made after the backup.",
  "bk_row_id": "Identifier: {id}",
  "bk_unnamed": "No saved name",
  "bk_status_all": "All",
  "bk_status_changed": "Different fields",
  "bk_status_copyOnly": "Only in backup",
  "bk_status_currentOnly": "Only in portfolio",
  "bk_status_same": "Identical",
  "bk_status_legacy": "No reliable match",
  "bk_invalid_reason": "Cannot open backup: {reason}",
  "bk_invalid_root": "the content is not a valid object",
  "bk_invalid_arrays": "data lists are missing or malformed",
  "bk_invalid_rows": "some records are malformed",
  "bk_invalid_settings": "settings are malformed",
  "bk_invalid_ahorro": "monthly savings are malformed",
  "bk_invalid_deleted": "the list of deletions is malformed",
  "bk_invalid_duplicate_id": "identifiers are repeated",
  "bk_invalid_amount": "some amounts are invalid",
  "bk_invalid_date": "some dates are invalid",
  "bk_invalid_json": "some data is not compatible with a backup",
  "bk_field_id": "Identifier",
  "bk_field_date": "Date",
  "bk_field_merchant": "Merchant",
  "bk_field_amount": "Stored amount",
  "bk_field_category": "Category",
  "bk_field_note": "Note",
  "bk_field_noteEdited": "Edited note",
  "bk_field_possibleDup": "Possible duplicate",
  "bk_field_possibleDupOf": "Other transaction reference",
  "bk_field_source": "Source",
  "bk_field_ent": "Bank",
  "bk_field_noCard": "No card",
  "bk_field_origAmount": "Original amount",
  "bk_field_origCur": "Original currency",
  "bk_field_obName": "Bank name",
  "bk_field_extId": "Origin reference",
  "bk_field_debtId": "Linked debt",
  "bk_field_accounts": "Accounts",
  "bk_field_investments": "Investments",
  "bk_field_assets": "Assets",
  "bk_field_debts": "Debts",
  "bk_field_fixed": "Bills",
  "bk_field_goals": "Goals",
  "bk_field_settings": "Settings",
  "bk_field_deleted": "Remembered deletions",
  "bk_field_bankTx": "Bank transactions",
  "bk_field_budget": "Budget"
});

Object.assign(LANG.ca,{
  "bk_view": "Veure còpia",
  "bk_back_copies": "Tornar a les còpies",
  "bk_preview_title": "Còpia del {day}",
  "bk_preview_hint": "Només lectura. Pots comparar aquesta còpia amb la cartera actual. Obrir-la o tancar-la no substitueix dades ni les envia al núvol.",
  "bk_copy": "Còpia",
  "bk_current": "Cartera actual",
  "bk_counts": "Moviments: {copy} a la còpia · {current} a la cartera",
  "bk_sums": "Suma dels imports desats: {copy} a la còpia · {current} a la cartera",
  "bk_sums_hint": "Control de registres sense conversió de moneda: no és el teu saldo ni quant pots gastar. Una suma igual no significa moviments iguals.",
  "bk_movements": "Comparar moviments",
  "bk_identity_hint": "Només es comparen files amb el mateix identificador únic. Els registres antics o ambigus es mostren separats; la semblança no demostra que siguin el mateix pagament.",
  "bk_empty": "No hi ha diferències en aquesta selecció.",
  "bk_more": "Mostrar-ne més",
  "bk_other_data": "Altres dades que difereixen",
  "bk_recovery_limit": "Aquesta vista no aplica una restauració. Recuperar dades a la cartera compartida requereix revisar les decisions i els canvis posteriors a la còpia.",
  "bk_row_id": "Identificador: {id}",
  "bk_unnamed": "Sense nom desat",
  "bk_status_all": "Tots",
  "bk_status_changed": "Camps diferents",
  "bk_status_copyOnly": "Només a la còpia",
  "bk_status_currentOnly": "Només a la cartera",
  "bk_status_same": "Iguals",
  "bk_status_legacy": "Sense correspondència segura",
  "bk_invalid_reason": "No es pot obrir la còpia: {reason}",
  "bk_invalid_root": "el contingut no és un objecte vàlid",
  "bk_invalid_arrays": "falten llistes de dades o el format és incorrecte",
  "bk_invalid_rows": "hi ha registres amb format incorrecte",
  "bk_invalid_settings": "els ajustos tenen un format incorrecte",
  "bk_invalid_ahorro": "l'estalvi al mes té un format incorrecte",
  "bk_invalid_deleted": "la llista de baixes té un format incorrecte",
  "bk_invalid_duplicate_id": "hi ha identificadors repetits",
  "bk_invalid_amount": "hi ha imports invàlids",
  "bk_invalid_date": "hi ha dates invàlides",
  "bk_invalid_json": "hi ha dades no compatibles amb una còpia",
  "bk_field_id": "Identificador",
  "bk_field_date": "Data",
  "bk_field_merchant": "Comerç",
  "bk_field_amount": "Import desat",
  "bk_field_category": "Categoria",
  "bk_field_note": "Nota",
  "bk_field_noteEdited": "Nota editada",
  "bk_field_possibleDup": "Possible repetit",
  "bk_field_possibleDupOf": "Referència a l’altre moviment",
  "bk_field_source": "Origen",
  "bk_field_ent": "Banc",
  "bk_field_noCard": "Sense targeta",
  "bk_field_origAmount": "Import original",
  "bk_field_origCur": "Moneda original",
  "bk_field_obName": "Nom del banc",
  "bk_field_extId": "Referència d’origen",
  "bk_field_debtId": "Deute vinculat",
  "bk_field_accounts": "Comptes",
  "bk_field_investments": "Inversions",
  "bk_field_assets": "Béns",
  "bk_field_debts": "Deutes",
  "bk_field_fixed": "Rebuts",
  "bk_field_goals": "Metes",
  "bk_field_settings": "Configuració",
  "bk_field_deleted": "Baixes recordades",
  "bk_field_bankTx": "Moviments dels bancs",
  "bk_field_budget": "Pressupost"
});

Object.assign(LANG.es,{g_auto_paired:"Aviso y movimiento del banco unidos",g_auto_separate:"No es el mismo: separar",g_auto_separated:"Se han separado los dos movimientos"});
Object.assign(LANG.en,{g_auto_paired:"Notification and bank transaction matched",g_auto_separate:"Not the same: separate",g_auto_separated:"The two transactions have been separated"});
Object.assign(LANG.ca,{g_auto_paired:"Avís i moviment del banc units",g_auto_separate:"No és el mateix: separar",g_auto_separated:"S'han separat els dos moviments"});

Object.assign(LANG.es,{g_auto_rejoin:"Volver a unir",g_auto_deleted:"Aviso y movimiento del banco borrados",g_auto_edit_separated:"Cambio guardado. El aviso y el apunte del banco se han separado"});
Object.assign(LANG.en,{g_auto_rejoin:"Match again",g_auto_deleted:"Notification and bank transaction deleted",g_auto_edit_separated:"Change saved. The notification and bank entry have been separated"});
Object.assign(LANG.ca,{g_auto_rejoin:"Torna a unir",g_auto_deleted:"Avís i moviment del banc esborrats",g_auto_edit_separated:"Canvi desat. L’avís i l’apunt del banc s’han separat"});

// Edición individual de Deudas y Metas (14/10): el guardado conserva el formato del estado.
Object.assign(LANG.es, {
  plan_conflict_title:"Cambio por revisar",
  plan_sync_invalid:"No se ha podido leer el Plan. Tus datos se conservan; vuelve a intentarlo.",
  plan_deleted_while_editing:"Una deuda se borró en otro móvil mientras la editabas.",
  plan_recover:"Recuperar",
  plan_discard_draft_q:"¿Descartar este cambio?",
  plan_discard_draft_sub:"La deuda seguirá borrada y perderás este cambio.",
  plan_conflict_current:"Valor actual",
  plan_conflict_local:"Tu cambio",
  plan_conflict_review:"Revisar mi cambio",
  plan_conflict_discard:"Descartar",
  plan_conflict_amount:"Importe",
  plan_conflict_category:"Categoría",
  plan_conflict_note:"Nota",
  plan_conflict_account:"Cuenta",
  plan_edit_name:"Nombre",
  plan_edit_quota:"Cuota al mes (€)",
  plan_edit_invalid:"Revisa los importes y el día. Usa números positivos, con coma o punto para los decimales.",
  db_err_term_quota:"El plazo y la cuota no encajan con lo que debes. Revisa uno de los dos.",
  db_extend_term:"Alargar el plazo a {n} meses",
  db_extend_unknown:"No se puede calcular el plazo con este interés. Pregúntaselo a tu banco.",
  db_err_quota_range:"Con {n} cuotas por pagar, la cuota tiene que estar entre {min} y {max}.",
  db_err_quota_min:"Con {n} cuota por pagar, la cuota tiene que ser de al menos {min}.",
  db_edit_quota_zero:"Aún debes dinero: la cuota no puede ser 0.",
  db_finished_edit_hint:"Deuda terminada: solo puedes cambiar el nombre y la nota.",
  plan_edit_changed:"Esto ha cambiado o se ha borrado. Cierra y vuelve a abrirlo.",
  plan_edit_saved:"Cambios guardados",
  db_edit_title:"Editar deuda",
  db_day_prompt:"Sin día de cargo · Poner día",
  db_banco_q:"Fuvy ya descuenta los intereses. ¿Cuánto te falta según tu banco?", db_banco_ves:"Ahora pone {x}",
  db_banco_err:"Escribe un importe mayor que 0.", db_banco_lejos:"¿Seguro que te faltan {x}?",
  db_left_count:"Quedan {n}/{tot} cuotas",
  db_edit_term_confirm:"¿Guardar con el nuevo plazo?",
  db_edit_term_summary:"Plazo total: {before} → {after} meses. Cuotas por pagar: {leftBefore} → {leftAfter}.",
  db_edit_term_summary_one:"Plazo total: {before} → {after} mes. Cuotas por pagar: {leftBefore} → {leftAfter}.",
  db_edit_term_cancel:"Seguir editando",
  db_edit_projection_changed:"La previsión ha cambiado. Revisa los datos y vuelve a guardar para confirmarla.",
  db_rate_discount_remove:"Quita primero el descuento del recibo compartido y luego pon el interés.",
  db_set_rate:"Añadir interés",
  gl_edit_title:"Editar meta",
  
  gl_delete_q:"¿Borrar «{name}»?",
  gl_delete_sub:"La meta desaparecerá de la lista. Las reglas y las aportaciones anteriores se conservan."
});
Object.assign(LANG.en, {
  plan_conflict_title:"Change to review",
  plan_sync_invalid:"The Plan could not be read. Your data is safe; please try again.",
  plan_deleted_while_editing:"A debt was deleted on another device while you were editing it.",
  plan_recover:"Recover",
  plan_discard_draft_q:"Discard this change?",
  plan_discard_draft_sub:"The debt stays deleted and you'll lose this change.",
  plan_conflict_current:"Current value",
  plan_conflict_local:"Your change",
  plan_conflict_review:"Review my change",
  plan_conflict_discard:"Discard",
  plan_conflict_amount:"Amount",
  plan_conflict_category:"Category",
  plan_conflict_note:"Note",
  plan_conflict_account:"Account",
  plan_edit_name:"Name",
  plan_edit_quota:"Monthly instalment (€)",
  plan_edit_invalid:"Check the amounts and day. Use positive numbers, with a comma or dot for decimals.",
  db_err_term_quota:"The term and the instalment don't match what you owe. Check one of them.",
  db_extend_term:"Extend the term to {n} months",
  db_extend_unknown:"The term can't be worked out with this interest rate. Ask your bank.",
  db_err_quota_range:"With {n} instalments left, the instalment must be between {min} and {max}.",
  db_err_quota_min:"With {n} instalment left, the instalment must be at least {min}.",
  db_edit_quota_zero:"You still owe money: the instalment can't be 0.",
  db_finished_edit_hint:"Debt paid off: you can only change the name and the note.",
  plan_edit_changed:"This has changed or been deleted. Close it and open it again.",
  plan_edit_saved:"Changes saved",
  db_edit_title:"Edit debt",
  db_day_prompt:"No payment day · Set day",
  db_left_count:"{n}/{tot} instalments left",
  db_banco_q:"Fuvy now accounts for interest. How much do you still owe, according to your bank?", db_banco_ves:"Now it says {x}",
  db_banco_err:"Enter an amount above 0.", db_banco_lejos:"Are you sure you still owe {x}?",
  db_edit_term_confirm:"Save with the new term?",
  db_edit_term_summary:"Total term: {before} → {after} months. Instalments left: {leftBefore} → {leftAfter}.",
  db_edit_term_summary_one:"Total term: {before} → {after} month. Instalments left: {leftBefore} → {leftAfter}.",
  db_edit_term_cancel:"Keep editing",
  db_edit_projection_changed:"The projection has changed. Review the details and save again to confirm it.",
  db_rate_discount_remove:"First remove the discount from the shared bill, then set the interest.",
  db_set_rate:"Add interest",
  gl_edit_title:"Edit goal",
  
  gl_delete_q:"Delete “{name}”?",
  gl_delete_sub:"The goal will disappear from the list. Rules and past contributions are kept."
});
Object.assign(LANG.ca, {
  plan_conflict_title:"Canvi per revisar",
  plan_sync_invalid:"No s'ha pogut llegir el Pla. Les teves dades es conserven; torna-ho a provar.",
  plan_deleted_while_editing:"Un deute s'ha esborrat en un altre mòbil mentre l'editaves.",
  plan_recover:"Recupera",
  plan_discard_draft_q:"Vols descartar aquest canvi?",
  plan_discard_draft_sub:"El deute continuarà esborrat i perdràs aquest canvi.",
  plan_conflict_current:"Valor actual",
  plan_conflict_local:"El teu canvi",
  plan_conflict_review:"Revisa el meu canvi",
  plan_conflict_discard:"Descarta",
  plan_conflict_amount:"Import",
  plan_conflict_category:"Categoria",
  plan_conflict_note:"Nota",
  plan_conflict_account:"Compte",
  plan_edit_name:"Nom",
  plan_edit_quota:"Quota al mes (€)",
  plan_edit_invalid:"Revisa els imports i el dia. Fes servir nombres positius, amb coma o punt per als decimals.",
  db_err_term_quota:"El termini i la quota no encaixen amb el que deus. Revisa'n un dels dos.",
  db_extend_term:"Allarga el termini a {n} mesos",
  db_extend_unknown:"No es pot calcular el termini amb aquest interès. Pregunta-ho al teu banc.",
  db_err_quota_range:"Amb {n} quotes per pagar, la quota ha d'estar entre {min} i {max}.",
  db_err_quota_min:"Amb {n} quota per pagar, la quota ha de ser d'almenys {min}.",
  db_edit_quota_zero:"Encara deus diners: la quota no pot ser 0.",
  db_finished_edit_hint:"Deute acabat: només pots canviar el nom i la nota.",
  plan_edit_changed:"Això ha canviat o s'ha esborrat. Tanca-ho i torna-ho a obrir.",
  plan_edit_saved:"Canvis desats",
  db_edit_title:"Edita el deute",
  db_day_prompt:"Sense dia de càrrec · Posa dia",
  db_banco_q:"Fuvy ja descompta els interessos. Quant et falta segons el teu banc?", db_banco_ves:"Ara hi posa {x}",
  db_banco_err:"Escriu un import més gran que 0.", db_banco_lejos:"Segur que et falten {x}?",
  db_left_count:"Queden {n}/{tot} quotes",
  db_edit_term_confirm:"Vols desar amb el nou termini?",
  db_edit_term_summary:"Termini total: {before} → {after} mesos. Quotes per pagar: {leftBefore} → {leftAfter}.",
  db_edit_term_summary_one:"Termini total: {before} → {after} mes. Quotes per pagar: {leftBefore} → {leftAfter}.",
  db_edit_term_cancel:"Continua editant",
  db_edit_projection_changed:"La previsió ha canviat. Revisa les dades i torna a desar per confirmar-la.",
  db_rate_discount_remove:"Treu primer el descompte del rebut compartit i després posa l'interès.",
  db_set_rate:"Afegeix interès",
  gl_edit_title:"Edita la meta",
  
  gl_delete_q:"Vols esborrar «{name}»?",
  gl_delete_sub:"La meta desapareixerà de la llista. Les regles i les aportacions anteriors es conserven."
});
// Plan › Recibos v6, tanda 5: personas, recibos compartidos, «Te deben» y «Lo descuento» (SPEC §5-§6).
Object.assign(LANG.es,{
  pr6_pagas_mas:"pagas {a} + {b} de {from}", pr6_te_han_pagado:"te han pagado {a} de {n}", pr6_su_parte_ok:"ya pagó su parte", pr6_su_parte_falta:"falta su parte", pr6_tu_parte:"Tu parte {x}",
  pr6_te_deben:"Te deben {x}", pr6_te_deben_t:"Te deben", pr6_te_han_pagado_todos:"Te han pagado todos",
  pr6_ya_me_lo_ha_pagado:"Ya me lo ha pagado", pr6_deben_saldar:"Dar por pagado", pr6_deben_parcial:"pagó {a} · falta {b}", pr6_deben_via_dia:"{via} el {d}", pr6_te_lo_ha_pagado:"Te lo ha pagado", pr6_deben_pend:"pendiente",
  pe_title:"Personas", pe_add:"Añadir una persona", pe_nueva:"Nueva persona", pe_nombre:"Nombre",
  pe_como_paga:"¿Cómo te paga?", pe_bizum:"Bizum", pe_transfer:"Transferencia", pe_debt:"Lo descuento", pe_descuenta_de:"Su parte se descuenta de",
  pe_recibos:"Sus recibos", pe_que_recibos:"¿Qué recibos comparte?", pe_sin_recibos:"Ningún recibo se puede compartir", pe_borrar:"Borrar", kp_borrar:"Borrar", pe_seguro:"¿Seguro? Sale de todos sus recibos",
  rp5_mas:"Más opciones", rp5_con_alguien:"¿Lo pagas con alguien?", rp5_no_admite:"Solo se comparte un recibo de cada mes o cada pocos meses",
  rp5_otra:"Otra", rp5_importe_de:"Parte de {name}", rp5_quitar:"Quitar a {name}", rp5_tu_parte:"Tu parte",
  rp5_supera:"Las partes pasan del importe: no te queda parte", rp5_descuento_mensual:"«Lo descuento» solo vale para recibos de cada mes",
  rp5_rehacer:"Estas partes ya no cuadraban: revísalas y guarda", pe_viejo_ajustar:"Antes de guardar, revisa el reparto de {name}"
});
Object.assign(LANG.en,{
  pr6_pagas_mas:"you pay {a} + {b} from {from}", pr6_te_han_pagado:"{a} of {n} have paid you", pr6_su_parte_ok:"share paid", pr6_su_parte_falta:"share pending", pr6_tu_parte:"Your share {x}",
  pr6_te_deben:"You're owed {x}", pr6_te_deben_t:"You're owed", pr6_te_han_pagado_todos:"Everyone has paid you",
  pr6_ya_me_lo_ha_pagado:"They've paid me", pr6_deben_saldar:"Mark as paid", pr6_deben_parcial:"paid {a} · {b} left", pr6_deben_via_dia:"{via}, day {d}", pr6_te_lo_ha_pagado:"Paid you", pr6_deben_pend:"pending",
  pe_title:"People", pe_add:"Add a person", pe_nueva:"New person", pe_nombre:"Name",
  pe_como_paga:"How do they pay you?", pe_bizum:"Bizum", pe_transfer:"Bank transfer", pe_debt:"I deduct it", pe_descuenta_de:"Their share is deducted from",
  pe_recibos:"Their bills", pe_que_recibos:"Which bills do they share?", pe_sin_recibos:"No bill can be shared", pe_borrar:"Delete", kp_borrar:"Delete", pe_seguro:"Sure? They leave all their bills",
  rp5_mas:"More options", rp5_con_alguien:"Do you pay it with someone?", rp5_no_admite:"Only a monthly bill or one every few months can be shared",
  rp5_otra:"Other", rp5_importe_de:"{name}'s share", rp5_quitar:"Remove {name}", rp5_tu_parte:"Your share",
  rp5_supera:"The shares exceed the amount: nothing left for you", rp5_descuento_mensual:"“I deduct it” only works on monthly bills",
  rp5_rehacer:"These shares no longer added up: check them and save", pe_viejo_ajustar:"Before saving, check the split of {name}"
});
Object.assign(LANG.ca,{
  pr6_pagas_mas:"pagues {a} + {b} de {from}", pr6_te_han_pagado:"t'han pagat {a} de {n}", pr6_su_parte_ok:"ja ha pagat la part", pr6_su_parte_falta:"falta la seva part", pr6_tu_parte:"La teva part {x}",
  pr6_te_deben:"Et deuen {x}", pr6_te_deben_t:"Et deuen", pr6_te_han_pagado_todos:"T'han pagat tots",
  pr6_ya_me_lo_ha_pagado:"Ja m'ho ha pagat", pr6_deben_saldar:"Dona-ho per pagat", pr6_deben_parcial:"ha pagat {a} · falta {b}", pr6_deben_via_dia:"{via} el dia {d}", pr6_te_lo_ha_pagado:"T'ho ha pagat", pr6_deben_pend:"pendent",
  pe_title:"Persones", pe_add:"Afegeix una persona", pe_nueva:"Persona nova", pe_nombre:"Nom",
  pe_como_paga:"Com et paga?", pe_bizum:"Bizum", pe_transfer:"Transferència", pe_debt:"Ho descompto", pe_descuenta_de:"La seva part es descompta de",
  pe_recibos:"Els seus rebuts", pe_que_recibos:"Quins rebuts comparteix?", pe_sin_recibos:"Cap rebut es pot compartir", pe_borrar:"Esborra", kp_borrar:"Esborrar", pe_seguro:"Segur? Surt de tots els seus rebuts",
  rp5_mas:"Més opcions", rp5_con_alguien:"El pagues amb algú?", rp5_no_admite:"Només es comparteix un rebut de cada mes o de cada pocs mesos",
  rp5_otra:"Una altra", rp5_importe_de:"Part de {name}", rp5_quitar:"Treu {name}", rp5_tu_parte:"La teva part",
  rp5_supera:"Les parts superen l'import: no et queda part", rp5_descuento_mensual:"«Ho descompto» només val per a rebuts de cada mes",
  rp5_rehacer:"Aquestes parts ja no quadraven: revisa-les i desa", pe_viejo_ajustar:"Abans de desar, revisa el repartiment de {name}"
});
// Recibos: prueba gratis y permanencia (decisión del dueño, 10/11/2026).
Object.assign(LANG.es,{
  pr6_prueba_hoy:"Hoy empieza a cobrar", pr6_prueba_manana:"Mañana empieza a cobrar", pr6_perm_fin:"Fin de permanencia: {x}",
  pr6_prueba_hoy_fila:"Cobra hoy", pr6_prueba_manana_fila:"Cobra mañana", pr6_perm_fila:"Permanencia: {x}",
  pr6_me_lo_quedo:"Me lo quedo", pr6_ya_mirado:"Ya lo he mirado", pr6_te_lo_quedas:"{name}: te lo quedas",
  rp7_prueba:"Prueba gratis", rp7_perm:"Permanencia", rp7_no:"No", rp7_hasta_dia:"hasta el {x}", rp7_hasta:"hasta {x}",
  rp7_empieza:"empieza a cobrar el {x}", rp7_sin_prueba:"Sin prueba", rp7_un_mes:"Un mes", rp7_sin_perm:"Sin permanencia", rp7_un_ano:"Un año",
  rp7_mes_menos:"Un mes antes", rp7_mes_mas:"Un mes después"
});
Object.assign(LANG.en,{
  pr6_prueba_hoy:"Starts charging today", pr6_prueba_manana:"Starts charging tomorrow", pr6_perm_fin:"Commitment ends: {x}",
  pr6_prueba_hoy_fila:"Charges today", pr6_prueba_manana_fila:"Charges tomorrow", pr6_perm_fila:"Term ends {x}",
  pr6_me_lo_quedo:"I'll keep it", pr6_ya_mirado:"I've checked it", pr6_te_lo_quedas:"{name}: you're keeping it",
  rp7_prueba:"Free trial", rp7_perm:"Minimum term", rp7_no:"No", rp7_hasta_dia:"until {x}", rp7_hasta:"until {x}",
  rp7_empieza:"starts charging on {x}", rp7_sin_prueba:"No trial", rp7_un_mes:"One month", rp7_sin_perm:"No minimum term", rp7_un_ano:"One year",
  rp7_mes_menos:"One month earlier", rp7_mes_mas:"One month later"
});
Object.assign(LANG.ca,{
  pr6_prueba_hoy:"Avui comença a cobrar", pr6_prueba_manana:"Demà comença a cobrar", pr6_perm_fin:"Fi de permanència: {x}",
  pr6_prueba_hoy_fila:"Cobra avui", pr6_prueba_manana_fila:"Cobra demà", pr6_perm_fila:"Permanència: {x}",
  pr6_me_lo_quedo:"M'ho quedo", pr6_ya_mirado:"Ja ho he mirat", pr6_te_lo_quedas:"{name}: te'l quedes",
  rp7_prueba:"Prova gratuïta", rp7_perm:"Permanència", rp7_no:"No", rp7_hasta_dia:"fins al {x}", rp7_hasta:"fins a {x}",
  rp7_empieza:"comença a cobrar el {x}", rp7_sin_prueba:"Sense prova", rp7_un_mes:"Un mes", rp7_sin_perm:"Sense permanència", rp7_un_ano:"Un any",
  rp7_mes_menos:"Un mes abans", rp7_mes_mas:"Un mes després"
});
// Tus recibos (Gestionar) según la SPEC §3 del rediseño de Recibos: secciones planas, mes/año y solapes.
Object.assign(LANG.es,{
  mg_al_ano:"Se te van al año", mg_desglose:"recibos {a} + cuotas {b}", mg_por_mes:"{x}/mes", mg_por_ano:"{x}/año",
  mg_cuenta:"Cuenta", mg_todas:"Todas", mg_recibos:"Recibos", mg_anadir:"Añadir", mg_dia:"día", mg_compartido:"compartido",
  mg_add_recibo:"Añadir un recibo", mg_add_once:"Añadir un cargo de una sola vez", mg_add_flow:"Añadir lo que entra o lo que mueves", mg_in_vacio:"Añade tu nómina para saber lo que entra", mg_sin_dia:"sin día fijo", mg_ult_cargo:"último cargo {x} ({d})",
  mg_una_vez:"De una sola vez", mg_no_repiten:"no se repiten", mg_mas:"{a} + {b} de {from}",
  mg_personas_sub:"con quien compartes recibos", mg_persona_sub:"{list} · {x} al mes", mg_se_descuenta:"se descuenta de {x}",
  mg_nada:"Nada con «{q}»", mg_anadir_q:"Añadir «{q}» como recibo",
  mg_ov_musica:"{list} incluyen música", mg_ov_series:"{n} plataformas de series: {list}",
  mg_ov_m2:"{x} al mes entre los dos", mg_ov_mn:"{x} al mes entre los {n}", mg_ov_v2:"{x} al mes entre las dos", mg_ov_vn:"{x} al mes entre las {n}",
  mg_ov_x:"Ocultar este aviso"
});
Object.assign(LANG.en,{
  mg_al_ano:"Goes out every year", mg_desglose:"bills {a} + instalments {b}", mg_por_mes:"{x}/mo", mg_por_ano:"{x}/yr",
  mg_cuenta:"Account", mg_todas:"All", mg_recibos:"Bills", mg_anadir:"Add", mg_dia:"day", mg_compartido:"shared",
  mg_add_recibo:"Add a bill", mg_add_once:"Add a one-off charge", mg_add_flow:"Add what comes in or what you move", mg_in_vacio:"Add your salary to see what comes in", mg_sin_dia:"no fixed day", mg_ult_cargo:"last charge {x} ({d})",
  mg_una_vez:"One-off", mg_no_repiten:"they don't repeat", mg_mas:"{a} + {b} from {from}",
  mg_personas_sub:"who you share bills with", mg_persona_sub:"{list} · {x} a month", mg_se_descuenta:"deducted from {x}",
  mg_nada:"Nothing matching “{q}”", mg_anadir_q:"Add “{q}” as a bill",
  mg_ov_musica:"{list} include music", mg_ov_series:"{n} streaming services: {list}",
  mg_ov_m2:"{x} a month for the two", mg_ov_mn:"{x} a month for the {n}", mg_ov_v2:"{x} a month for the two", mg_ov_vn:"{x} a month for the {n}",
  mg_ov_x:"Hide this notice"
});
Object.assign(LANG.ca,{
  mg_al_ano:"Se't van a l'any", mg_desglose:"rebuts {a} + quotes {b}", mg_por_mes:"{x}/mes", mg_por_ano:"{x}/any",
  mg_cuenta:"Compte", mg_todas:"Tots", mg_recibos:"Rebuts", mg_anadir:"Afegeix", mg_dia:"dia", mg_compartido:"compartit",
  mg_add_recibo:"Afegeix un rebut", mg_add_once:"Afegeix un càrrec d'una sola vegada", mg_add_flow:"Afegeix el que entra o el que mous", mg_in_vacio:"Afegeix la nòmina per saber què entra", mg_sin_dia:"sense dia fix", mg_ult_cargo:"últim càrrec {x} ({d})",
  mg_una_vez:"D'una sola vegada", mg_no_repiten:"no es repeteixen", mg_mas:"{a} + {b} de {from}",
  mg_personas_sub:"amb qui comparteixes rebuts", mg_persona_sub:"{list} · {x} al mes", mg_se_descuenta:"es descompta de {x}",
  mg_nada:"Res amb «{q}»", mg_anadir_q:"Afegeix «{q}» com a rebut",
  mg_ov_musica:"{list} inclouen música", mg_ov_series:"{n} plataformes de sèries: {list}",
  mg_ov_m2:"{x} al mes entre els dos", mg_ov_mn:"{x} al mes entre els {n}", mg_ov_v2:"{x} al mes entre les dues", mg_ov_vn:"{x} al mes entre les {n}",
  mg_ov_x:"Amaga aquest avís"
});
// «Lo descuento» que no cuadra con su deuda y lo que baja una deuda sin interés (feedback 1/11/2026).
Object.assign(LANG.es,{
  rp6_pasas_q:"¿Cuánto le pasas al mes?", rp6_no_cuadra:"No cuadra · Ajustar", db_err_term_amort:"El plazo y lo que baja la deuda cada mes no encajan. Revisa uno de los dos.", db_err_globo_plazo:"Con pago final, pon también cuántas cuotas quedan.", db_err_fit:"Con {n} cuotas y el pago final, lo que debes tendría que ser {x}.", db_usar_x:"Usar {x}", db_total_plazos:"Eso parece el precio total a plazos (con la entrada). Lo financiado es {x}.",
  rp6_desc_q:"¿Le pasas {x} y la deuda baja esto?", rp6_desc_ok:"Ajustar la deuda", rp6_desc_no:"Dejarla como está",
  db_amort_ph:"Baja la deuda al mes (€)", db_amort_hint:"Puede no ser lo que sale del banco.",
  db_this_month:"Al guardar, la cuota de este mes ya cuenta como pagada.",
  db_edit_amort_zero:"Aún debes dinero: tiene que bajar algo cada mes."
});
Object.assign(LANG.en,{
  rp6_pasas_q:"How much do you send each month?", rp6_no_cuadra:"Doesn’t add up · Adjust", db_err_term_amort:"The term and the monthly debt drop don't match. Check one of them.", db_err_globo_plazo:"With a final payment, also set how many instalments are left.", db_err_fit:"With {n} instalments and the final payment, you should owe {x}.", db_usar_x:"Use {x}", db_total_plazos:"That looks like the total instalment price (with the down payment). The financed amount is {x}.",
  rp6_desc_q:"You send {x} and the debt goes down by this?", rp6_desc_ok:"Adjust the debt", rp6_desc_no:"Leave it as is",
  db_amort_ph:"Debt goes down per month (€)", db_amort_hint:"It may differ from what leaves the bank.",
  db_this_month:"When you save, this month's instalment already counts as paid.",
  db_edit_amort_zero:"You still owe money: it has to go down every month."
});
Object.assign(LANG.ca,{
  rp6_pasas_q:"Quant li passes cada mes?", rp6_no_cuadra:"No quadra · Ajusta", db_err_term_amort:"El termini i el que baixa el deute cada mes no encaixen. Revisa'n un dels dos.", db_err_globo_plazo:"Amb pagament final, posa també quantes quotes queden.", db_err_fit:"Amb {n} quotes i el pagament final, hauries de deure {x}.", db_usar_x:"Fes servir {x}", db_total_plazos:"Això sembla el preu total a terminis (amb l'entrada). El finançat és {x}.",
  rp6_desc_q:"Li passes {x} i el deute baixa això?", rp6_desc_ok:"Ajusta el deute", rp6_desc_no:"Deixa'l com està",
  db_amort_ph:"Baixa el deute al mes (€)", db_amort_hint:"Pot no ser el que surt del banc.",
  db_this_month:"En desar, la quota d’aquest mes ja compta com a pagada.",
  db_edit_amort_zero:"Encara deus diners: ha de baixar alguna cosa cada mes."
});
// Lo que entra y lo que mueves con el ciclo de un recibo: enlazado con Gastos y «Ya ha entrado» (12/11/2026).
Object.assign(LANG.es,{
  fl_ya_entrado:"Ya ha entrado", fl_llego_btn:"Ya ha llegado", fl_cual:"¿Cuál es el ingreso?", fl_cual_tr:"¿Cuál es el movimiento?",
  fl_otra_forma:"Lo recibí de otra forma", fl_otra_forma_tr:"Lo moví de otra forma", fl_no_es:"No es este", fl_aun_no:"Aún no ha llegado",
  fl_mov_de:"movimiento de {bank}", fl_de_a:"de {from} a {to}", fl_otros:"Otros movimientos de {bank}", fl_menos:"Menos movimientos", fl_mas:"Más movimientos", fl_sin_parecidos:"Ningún movimiento de ese importe", fl_otro_banco:"Llegó a {bank}", fl_cambiar_cuenta:"Cambiar la cuenta",
  fl_sin_movs:"Sin movimientos de {bank} este mes", fl_sin_mov:"Sin movimiento del banco", fl_elegir:"Elegir su movimiento", fl_llego_parcial:"llegó {x} de {y}", fl_cuenta_dia:"El saldo la cuenta el día {d}", fl_enlazado_toast:"{name}: unido",
  fl_entrado_toast:"{name} pasa a Ya ha entrado", fl_vuelve_toast:"{name} vuelve a Lo que aún entrará",
fl_t_name:"¿Qué entra?", fl_t_name_tr:"¿Qué mueves?", fl_name_ph:"Nómina, pensión…",
  fl_t_amount:"¿Cuánto?", fl_t_when:"¿Cuándo?", fl_t_to:"¿En qué cuenta entra?", fl_t_from:"¿De qué cuenta sale?", fl_t_dest:"¿A qué cuenta va?",
  fl_t_edit:"Editar", fl_r_to:"Entra en", fl_r_from:"Sale de", fl_r_dest:"Va a", fl_s_nomina:"Nómina", fl_s_pension:"Pensión"
});
Object.assign(LANG.en,{
  fl_ya_entrado:"Already in", fl_llego_btn:"It's arrived", fl_cual:"Which payment is it?", fl_cual_tr:"Which transaction is it?",
  fl_otra_forma:"I got it another way", fl_otra_forma_tr:"I moved it another way", fl_no_es:"Not this one", fl_aun_no:"Not here yet",
  fl_mov_de:"{bank} transaction", fl_de_a:"from {from} to {to}", fl_otros:"Other transactions in {bank}", fl_menos:"Fewer transactions", fl_mas:"More transactions", fl_sin_parecidos:"No transaction of that amount", fl_otro_banco:"Arrived in {bank}", fl_cambiar_cuenta:"Change the account",
  fl_sin_movs:"No transactions in {bank} this month", fl_sin_mov:"No bank transaction", fl_elegir:"Pick its transaction", fl_llego_parcial:"{x} of {y} in", fl_cuenta_dia:"Your balance counts it on day {d}", fl_enlazado_toast:"{name} linked",
  fl_entrado_toast:"{name} moves to Already in", fl_vuelve_toast:"{name} is back in Still to come in",
fl_t_name:"What comes in?", fl_t_name_tr:"What do you move?", fl_name_ph:"Salary, pension…",
  fl_t_amount:"How much?", fl_t_when:"When?", fl_t_to:"Which account does it go into?", fl_t_from:"Which account does it leave?", fl_t_dest:"Which account does it go to?",
  fl_t_edit:"Edit", fl_r_to:"Goes into", fl_r_from:"Leaves", fl_r_dest:"Goes to", fl_s_nomina:"Salary", fl_s_pension:"Pension"
});
Object.assign(LANG.ca,{
  fl_ya_entrado:"Ja ha entrat", fl_llego_btn:"Ja ha arribat", fl_cual:"Quin és l'ingrés?", fl_cual_tr:"Quin és el moviment?",
  fl_otra_forma:"L'he rebut d'una altra manera", fl_otra_forma_tr:"L'he mogut d'una altra manera", fl_no_es:"No és aquest", fl_aun_no:"Encara no ha arribat",
  fl_mov_de:"moviment de {bank}", fl_de_a:"de {from} a {to}", fl_otros:"Altres moviments de {bank}", fl_menos:"Menys moviments", fl_mas:"Més moviments", fl_sin_parecidos:"Cap moviment d'aquest import", fl_otro_banco:"Ha arribat a {bank}", fl_cambiar_cuenta:"Canvia el compte",
  fl_sin_movs:"Sense moviments de {bank} aquest mes", fl_sin_mov:"Sense moviment del banc", fl_elegir:"Tria'n el moviment", fl_llego_parcial:"ha arribat {x} de {y}", fl_cuenta_dia:"El saldo el compta el dia {d}", fl_enlazado_toast:"{name}: unit",
  fl_entrado_toast:"{name} passa a Ja ha entrat", fl_vuelve_toast:"{name} torna a El que encara entrarà",
fl_t_name:"Què entra?", fl_t_name_tr:"Què mous?", fl_name_ph:"Nòmina, pensió…",
  fl_t_amount:"Quant?", fl_t_when:"Quan?", fl_t_to:"A quin compte entra?", fl_t_from:"De quin compte surt?", fl_t_dest:"A quin compte va?",
  fl_t_edit:"Edita", fl_r_to:"Entra a", fl_r_from:"Surt de", fl_r_dest:"Va a", fl_s_nomina:"Nòmina", fl_s_pension:"Pensió"
});
/* Plan › barra de reparto, hoja «A dónde va tu sueldo», Deudas y Metas nuevas (prototipo aprobado). */
Object.assign(LANG.es,{
  rpt_libre_hasta:"Libre hasta hoy",
  rpt_todo:"Todo asignado",
  rpt_faltan:"Te faltan",
  rpt_wait:"Falta tu nómina",
  rpt_si_gastas_sobra:"Si gastas los {x} que quedan, sobrarían",
  rpt_si_gastas_falta:"Si gastas los {x} que quedan, faltarían",
  rpt_gas_pasa:"Tu presupuesto de Gastos pasa de {a} a {b}",
  rpt_sheet_title:"A dónde va tu nómina",
  pr6_deben_toque_i547:"Toca ✓ cuando te lo hayan pagado.",
  rpt_tenias_entrado:"Tenías y ha entrado", rpt_rec_deu:"Recibos y deudas", rpt_aho_met:"Ahorro y metas", rpt_ya_gastado:"Ya has gastado", rpt_te_quedan:"Te quedan para gastar", rpt_hasta_nomina:"Hasta la nómina prevista del {d}.", rpt_hasta_proxima:"Hasta la próxima nómina.", rpt_hasta_mes:"Hasta final de mes.", rpt_pres_falta_i547:"Tu presupuesto contaba con {x} más.", rpt_ingreso_compensa:"Ingresos que compensan gastos", rpt_gasto_neto:"Gastado neto", rpt_ingreso_exceso:"Otros ingresos sobrantes", rpt_traspaso_no_suma:"Traspaso entre tus cuentas: no suma dinero nuevo.",
  rpt_entran:"Entran este mes",
  rpt_ya_tenias:"Ya tenías en {bank}", rpt_para_mes:"Para este mes", rpt_pendiente_anterior:"Pendiente del periodo anterior",
  fl_prox_aceptada:"Próxima: {x}, lo que aceptaste el {d}", fl_previa_cobrada:"La de {m} ya entró el {d}",
  rpt_sobran:"Te sobran",
  rpt_rec:"Recibos",
  rpt_deu:"Deudas",
  rpt_met:"Metas",
  rpt_aho:"Ahorro",
  rpt_gas:"Gastos",
  rpt_n_rec:"{n} recibos",
  rpt_n_rec_1:"1 recibo",
  rpt_n_deuda_1:"1 deuda",
  rpt_n_deudas:"{n} deudas",
  rpt_sin_aportacion:"Sin aportación",
  rpt_aho_detectado:"Este mes has invertido {x}.", rpt_aho_anadir:"Añadir {x}",
  rpt_n_ritmo:"{n} con aportación",
  rpt_plan_mensual:"Plan mensual",
  bud_ahorro_mes:"Ahorro al mes",
  bolsa_emergencia:"Emergencia", bolsa_inversion:"Inversión", bolsa_otros:"Otros", bolsa_propia:"Propio",
  bolsa_sel:"Apartado", sv_familia:"Familia", sv_sin_banco:"Sin banco",
  rpt_gastado_hasta_hoy:"Gastado hasta hoy",
  rpt_sobre_pres:"{x} sobre presupuesto",
  rpt_de_x:"{a} de {b}",
  rpt_gastado:"Gastado",
  rpt_presupuesto:"Presupuesto",
  rpt_de_mas:"De más",
  rpt_pres_bruto:"Tu presupuesto",
  rpt_apartado:"Apartado para metas y deudas",
  rpt_despensa:"De la despensa",
  rpt_limite:"Límite para gastar",
  rpt_quedan:"Quedan",
  rpt_han_entrado:"Han entrado aparte",
  rpt_invertido:"Invertido este mes",
  rpt_traspaso:"Traspaso propio · no suma",
  rpt_ver_reparto:"Ver reparto",
  rpt_chip:"A dónde va tu nómina",
  rpt_volver:"Volver",
  rpt_resta_t:"Restar del presupuesto",
  rpt_resta_s:"{x} al mes",
  rpt_salen:"{x} salen de tu presupuesto de Gastos",
  rpt_te_pasas:"Con esto te pasas {x} del presupuesto",
  rpt_te_pasarias:"Te pasarías {x} del presupuesto",
  rpt_sin_pres:"Sin presupuesto",
  rpt_esc_aria:"Cómo baja tu cuota",
  rpt_esc_hoy:"Hoy · {x}/mes",
  rpt_esc_desde:"Desde {m} · {name} · −{x}/mes",
  rpt_esc_final:"pago final {x} en {m}",
  rpt_hoy:"Hoy",
  rpt_datos:"Datos",
  rpt_eliminar:"Borrar",
  rpt_d_hero:"Este mes pagas",
  rpt_d_sub:"{a} pagados · faltan {b}",
  rpt_d_debes:"Debes",
  rpt_d_acaba_antes:"Acaba antes",
  rpt_d_por_pagar:"Por pagar",
  rpt_d_pagado:"Ya pagado",
  rpt_d_terminadas:"Terminadas",
  rpt_d_sin_cuota:"Sin cuota este mes",
  rpt_d_falta_dia:"Sin día de cargo",
  rpt_d_dia:"día",
  rpt_d_ultima:"Última cuota · acaba {m}",
  rpt_d_quedan:"Quedan {n} · acaba {m}",
  rpt_d_acaba:"Acaba {m}",
  rpt_d_dia_acaba:"Día {d} · acaba {m}",
  rpt_d_amortizado:"Pendiente · {p}% amortizado",
  rpt_d_dia_cobro:"Día de cobro",
  rpt_d_poner_dia:"Poner día", rpt_d_banco_dia:"El banco cobra el día {d}: ¿cambiar?", rpt_d_banco_ok:"Cambiar al {d}",
  rpt_d_cuota:"Cuota",
  rpt_d_cuotas:"Cuotas",
  rpt_d_n_de:"{n} de {tot}",
  rpt_d_acaba_k:"Acaba",
  rpt_d_pago_final:"Pago final",
  rpt_d_interes:"Interés",
  rpt_d_sin_interes:"Sin interés",
  rpt_m_de:"de {x} · {p}%",
  rpt_m_de_solo:"de {x}",
  rpt_m_de_total:"de {x}",
  rpt_m_estado:"Estado",
  rpt_m_sin_prevision:"Sin previsión",
  rpt_m_faltan:"Faltan",
  rpt_m_al_mes:"Al mes",
  rpt_m_sin_ritmo:"Sin aportación",
  rpt_m_fecha:"Fecha",
  rpt_m_sin_fecha:"Sin fecha",
  rpt_m_desde_gastos:"Gastos marcados",
  rpt_m_banco:"Banco",
  rpt_m_apartas:"Apartas",
  rpt_m_mes:"/mes",
  rpt_m_a_tiempo_falta:"Para llegar a tiempo",
  rpt_m_fecha_pasada:"Fecha pasada",
  rpt_m_n_metas:"{n} metas",
  rpt_m_n_metas_1:"1 meta",
  rpt_m_a_tiempo:"A tiempo",
  rpt_m_todas:"Todas",
  rpt_m_en_marcha:"En marcha",
  rpt_m_conseguidas:"Conseguidas"
});
Object.assign(LANG.en,{
  rpt_libre_hasta:"Free so far",
  rpt_todo:"All assigned",
  rpt_faltan:"You are short",
  rpt_wait:"Your salary is missing",
  rpt_si_gastas_sobra:"Spend the {x} left and you'd keep",
  rpt_si_gastas_falta:"Spend the {x} left and you'd be short",
  rpt_gas_pasa:"Your Spending budget goes from {a} to {b}",
  rpt_sheet_title:"Where your salary goes",
  pr6_deben_toque_i547:"Tap ✓ when they have paid you.",
  rpt_tenias_entrado:"Available and received", rpt_rec_deu:"Bills and debts", rpt_aho_met:"Savings and goals", rpt_ya_gastado:"Already spent", rpt_te_quedan:"Left to spend", rpt_hasta_nomina:"Until your expected pay on {d}.", rpt_hasta_proxima:"Until your next payday.", rpt_hasta_mes:"Until the end of the month.", rpt_pres_falta_i547:"Your budget allowed for {x} more.", rpt_ingreso_compensa:"Income offsetting spending", rpt_gasto_neto:"Net spending", rpt_ingreso_exceso:"Other income remaining", rpt_traspaso_no_suma:"Transfer between your accounts: no new money.",
  rpt_entran:"Coming in this month",
  rpt_ya_tenias:"Already in {bank}", rpt_para_mes:"For this month", rpt_pendiente_anterior:"Due from the previous period",
  fl_prox_aceptada:"Next: {x}, accepted on the {d}", fl_previa_cobrada:"The {m} payment arrived on the {d}",
  rpt_sobran:"You have left",
  rpt_rec:"Bills",
  rpt_deu:"Debts",
  rpt_met:"Goals",
  rpt_aho:"Savings",
  rpt_gas:"Spending",
  rpt_n_rec:"{n} bills",
  rpt_n_rec_1:"1 bill",
  rpt_n_deuda_1:"1 debt",
  rpt_n_deudas:"{n} debts",
  rpt_sin_aportacion:"No contribution",
  rpt_aho_detectado:"You invested {x} this month.", rpt_aho_anadir:"Add {x}",
  rpt_n_ritmo:"{n} with a contribution",
  rpt_plan_mensual:"Monthly plan",
  bud_ahorro_mes:"Savings per month",
  bolsa_emergencia:"Emergency", bolsa_inversion:"Investing", bolsa_otros:"Other", bolsa_propia:"Own",
  bolsa_sel:"Pot", sv_familia:"Family", sv_sin_banco:"No bank",
  rpt_gastado_hasta_hoy:"Spent so far",
  rpt_sobre_pres:"{x} over budget",
  rpt_de_x:"{a} of {b}",
  rpt_gastado:"Spent",
  rpt_presupuesto:"Budget",
  rpt_de_mas:"Over",
  rpt_pres_bruto:"Your budget",
  rpt_apartado:"Set aside for goals and debts",
  rpt_despensa:"From your stash",
  rpt_limite:"Spending limit",
  rpt_quedan:"Left",
  rpt_han_entrado:"Also came in",
  rpt_invertido:"Invested this month",
  rpt_traspaso:"Own transfer · not counted",
  rpt_ver_reparto:"See breakdown",
  rpt_chip:"Where your salary goes",
  rpt_volver:"Back",
  rpt_resta_t:"Take off the budget",
  rpt_resta_s:"{x} a month",
  rpt_salen:"{x} come out of your Spending budget",
  rpt_te_pasas:"That puts you {x} over budget",
  rpt_te_pasarias:"You would go {x} over budget",
  rpt_sin_pres:"No budget",
  rpt_esc_aria:"How your instalment goes down",
  rpt_esc_hoy:"Today · {x}/mo",
  rpt_esc_desde:"From {m} · {name} · −{x}/mo",
  rpt_esc_final:"final payment {x} in {m}",
  rpt_hoy:"Today",
  rpt_datos:"Details",
  rpt_eliminar:"Delete",
  rpt_d_hero:"You pay this month",
  rpt_d_sub:"{a} paid · {b} to go",
  rpt_d_debes:"You owe",
  rpt_d_acaba_antes:"Ends first",
  rpt_d_por_pagar:"To pay",
  rpt_d_pagado:"Already paid",
  rpt_d_terminadas:"Paid off",
  rpt_d_sin_cuota:"No instalment this month",
  rpt_d_falta_dia:"No payment day",
  rpt_d_dia:"day",
  rpt_d_ultima:"Last instalment · ends {m}",
  rpt_d_quedan:"{n} left · ends {m}",
  rpt_d_acaba:"Ends {m}",
  rpt_d_dia_acaba:"Day {d} · ends {m}",
  rpt_d_amortizado:"Outstanding · {p}% paid off",
  rpt_d_dia_cobro:"Payment day",
  rpt_d_poner_dia:"Set day", rpt_d_banco_dia:"The bank charges on day {d}: change it?", rpt_d_banco_ok:"Change to {d}",
  rpt_d_cuota:"Instalment",
  rpt_d_cuotas:"Instalments",
  rpt_d_n_de:"{n} of {tot}",
  rpt_d_acaba_k:"Ends",
  rpt_d_pago_final:"Final payment",
  rpt_d_interes:"Interest",
  rpt_d_sin_interes:"No interest",
  rpt_m_de:"of {x} · {p}%",
  rpt_m_de_solo:"of {x}",
  rpt_m_de_total:"of {x}",
  rpt_m_estado:"Status",
  rpt_m_sin_prevision:"No forecast",
  rpt_m_faltan:"Left",
  rpt_m_al_mes:"Per month",
  rpt_m_sin_ritmo:"No contribution",
  rpt_m_fecha:"Date",
  rpt_m_sin_fecha:"No date",
  rpt_m_desde_gastos:"Marked expenses",
  rpt_m_banco:"Bank",
  rpt_m_apartas:"You set aside",
  rpt_m_mes:"/mo",
  rpt_m_a_tiempo_falta:"To get there on time",
  rpt_m_fecha_pasada:"Date passed",
  rpt_m_n_metas:"{n} goals",
  rpt_m_n_metas_1:"1 goal",
  rpt_m_a_tiempo:"On time",
  rpt_m_todas:"All",
  rpt_m_en_marcha:"In progress",
  rpt_m_conseguidas:"Achieved"
});
Object.assign(LANG.ca,{
  rpt_libre_hasta:"Lliure fins avui",
  rpt_todo:"Tot assignat",
  rpt_faltan:"Et falten",
  rpt_wait:"Falta la teva nòmina",
  rpt_si_gastas_sobra:"Si gastes els {x} que queden, en sobrarien",
  rpt_si_gastas_falta:"Si gastes els {x} que queden, en faltarien",
  rpt_gas_pasa:"El teu pressupost de Despeses passa de {a} a {b}",
  rpt_sheet_title:"On va la teva nòmina",
  pr6_deben_toque_i547:"Toca ✓ quan t’ho hagin pagat.",
  rpt_tenias_entrado:"Tenies i ha entrat", rpt_rec_deu:"Rebuts i deutes", rpt_aho_met:"Estalvi i metes", rpt_ya_gastado:"Ja has gastat", rpt_te_quedan:"Et queda per gastar", rpt_hasta_nomina:"Fins a la nòmina prevista del {d}.", rpt_hasta_proxima:"Fins a la pròxima nòmina.", rpt_hasta_mes:"Fins a final de mes.", rpt_pres_falta_i547:"El teu pressupost comptava amb {x} més.", rpt_ingreso_compensa:"Ingressos que compensen despeses", rpt_gasto_neto:"Despesa neta", rpt_ingreso_exceso:"Altres ingressos sobrants", rpt_traspaso_no_suma:"Traspàs entre els teus comptes: no suma diners nous.",
  rpt_entran:"Entren aquest mes",
  rpt_ya_tenias:"Ja tenies a {bank}", rpt_para_mes:"Per a aquest mes", rpt_pendiente_anterior:"Pendent del període anterior",
  fl_prox_aceptada:"Pròxima: {x}, el que vas acceptar el {d}", fl_previa_cobrada:"La de {m} ja va entrar el {d}",
  rpt_sobran:"Et sobren",
  rpt_rec:"Rebuts",
  rpt_deu:"Deutes",
  rpt_met:"Metes",
  rpt_aho:"Estalvi",
  rpt_gas:"Despeses",
  rpt_n_rec:"{n} rebuts",
  rpt_n_rec_1:"1 rebut",
  rpt_n_deuda_1:"1 deute",
  rpt_n_deudas:"{n} deutes",
  rpt_sin_aportacion:"Sense aportació",
  rpt_aho_detectado:"Aquest mes has invertit {x}.", rpt_aho_anadir:"Afegeix {x}",
  rpt_n_ritmo:"{n} amb aportació",
  rpt_plan_mensual:"Pla mensual",
  bud_ahorro_mes:"Estalvi al mes",
  bolsa_emergencia:"Emergència", bolsa_inversion:"Inversió", bolsa_otros:"Altres", bolsa_propia:"Pròpia",
  bolsa_sel:"Guardiola", sv_familia:"Família", sv_sin_banco:"Sense banc",
  rpt_gastado_hasta_hoy:"Gastat fins avui",
  rpt_sobre_pres:"{x} sobre el pressupost",
  rpt_de_x:"{a} de {b}",
  rpt_gastado:"Gastat",
  rpt_presupuesto:"Pressupost",
  rpt_de_mas:"De més",
  rpt_pres_bruto:"El teu pressupost",
  rpt_apartado:"Apartat per a metes i deutes",
  rpt_despensa:"Del rebost",
  rpt_limite:"Límit per gastar",
  rpt_quedan:"Queden",
  rpt_han_entrado:"Han entrat a part",
  rpt_invertido:"Invertit aquest mes",
  rpt_traspaso:"Traspàs propi · no suma",
  rpt_ver_reparto:"Mostra el repartiment",
  rpt_chip:"On va la teva nòmina",
  rpt_volver:"Torna",
  rpt_resta_t:"Resta del pressupost",
  rpt_resta_s:"{x} al mes",
  rpt_salen:"{x} surten del teu pressupost de Despeses",
  rpt_te_pasas:"Amb això te'n passes {x} del pressupost",
  rpt_te_pasarias:"Te'n passaries {x} del pressupost",
  rpt_sin_pres:"Sense pressupost",
  rpt_esc_aria:"Com baixa la teva quota",
  rpt_esc_hoy:"Avui · {x}/mes",
  rpt_esc_desde:"Des de {m} · {name} · −{x}/mes",
  rpt_esc_final:"pagament final {x} el {m}",
  rpt_hoy:"Avui",
  rpt_datos:"Dades",
  rpt_eliminar:"Esborra",
  rpt_d_hero:"Aquest mes pagues",
  rpt_d_sub:"{a} pagats · falten {b}",
  rpt_d_debes:"Deus",
  rpt_d_acaba_antes:"Acaba abans",
  rpt_d_por_pagar:"Per pagar",
  rpt_d_pagado:"Ja pagat",
  rpt_d_terminadas:"Acabats",
  rpt_d_sin_cuota:"Sense quota aquest mes",
  rpt_d_falta_dia:"Sense dia de càrrec",
  rpt_d_dia:"dia",
  rpt_d_ultima:"Última quota · acaba {m}",
  rpt_d_quedan:"Queden {n} · acaba {m}",
  rpt_d_acaba:"Acaba {m}",
  rpt_d_dia_acaba:"Dia {d} · acaba {m}",
  rpt_d_amortizado:"Pendent · {p}% amortitzat",
  rpt_d_dia_cobro:"Dia de cobrament",
  rpt_d_poner_dia:"Posa dia", rpt_d_banco_dia:"El banc cobra el dia {d}: canviar-lo?", rpt_d_banco_ok:"Canvia al {d}",
  rpt_d_cuota:"Quota",
  rpt_d_cuotas:"Quotes",
  rpt_d_n_de:"{n} de {tot}",
  rpt_d_acaba_k:"Acaba",
  rpt_d_pago_final:"Pagament final",
  rpt_d_interes:"Interès",
  rpt_d_sin_interes:"Sense interès",
  rpt_m_de:"de {x} · {p}%",
  rpt_m_de_solo:"de {x}",
  rpt_m_de_total:"de {x}",
  rpt_m_estado:"Estat",
  rpt_m_sin_prevision:"Sense previsió",
  rpt_m_faltan:"Falten",
  rpt_m_al_mes:"Al mes",
  rpt_m_sin_ritmo:"Sense aportació",
  rpt_m_fecha:"Data",
  rpt_m_sin_fecha:"Sense data",
  rpt_m_desde_gastos:"Despeses marcades",
  rpt_m_banco:"Banc",
  rpt_m_apartas:"Reserves",
  rpt_m_mes:"/mes",
  rpt_m_a_tiempo_falta:"Per arribar a temps",
  rpt_m_fecha_pasada:"Data passada",
  rpt_m_n_metas:"{n} metes",
  rpt_m_n_metas_1:"1 meta",
  rpt_m_a_tiempo:"A temps",
  rpt_m_todas:"Totes",
  rpt_m_en_marcha:"En marxa",
  rpt_m_conseguidas:"Aconseguides"
});
/* Metas › «Lo básico»: el colchón y la Libertad con objetivo calculado (diseño de Metas, trozo 7). */
Object.assign(LANG.es,{
  mb_basico:"Lo básico", mb_libertad_t:"Libertad financiera",
  mb_n_meses:"{n} meses",
  mb_tasa_ayuda:"Lo que podrías retirar cada año sin agotarlo", mb_provisional:"provisional",
  mb_sin_gasto_c:"Calcularemos tu colchón cuando tengas un mes de gastos", mb_sin_gasto_l:"La calcularemos cuando tengas un mes de gastos", mb_sin_gasto_corto:"Con un mes de gastos",
  mb_ver_proy:"Ver proyección ›", mb_de:"de {x}",
  mb_puesto:"Puesto por ti", mb_mercado:"El mercado", mb_regalo:"Saveback y recompensas", mb_en_cartera:"En tu cartera",
  mb_gasto_medio:"Tu gasto medio", mb_mes_raro:"Sin contar un mes raro ({m})", mb_mes_vacio:"{m} sin datos", mb_banco_fuera:"No cuenta {b}: no es de gasto diario", mb_sin_mercado:"a este ritmo, sin contar el mercado", mb_previsto:"previsto", mb_al_mes_enlazada:"de tu aportación mensual",
  mb_falta_cambio_1:"Falta el cambio de 1 posición · cifra aproximada", mb_falta_cambio:"Falta el cambio de {n} posiciones · cifra aproximada",
  mb_falta_precio_1:"1 posición sin precio · no suma", mb_falta_precio:"{n} posiciones sin precio · no suman",
  mb_oferta_t:"De tu presupuesto", mb_oferta:"Crear meta «{name}» con {x}/mes", mb_descartar:"Descartar",
  // «Lo básico» en filas y su ficha (maqueta 29/11).
  mb_fila_c:"de {x} · {n} meses", mb_lib_cubre:"Ya cubre {n} meses de gastos", mb_lib_cubre_1:"Ya cubre 1 mes de gastos",
  mb_lib_big:"meses de tus gastos ya cubiertos", mb_lib_big_1:"mes de tus gastos ya cubierto", mb_lib_siguiente:"Siguiente: {h} · faltan {x}", mb_lib_sig:"siguiente: {h}", mb_lib_libre:"la libertad", mb_n_anos:"{n} años",
  mb_lib_no_llega:"A este ritmo no llega. En {n} años necesitarías {x}/mes", mb_al_mes_media:"Lo que llega a tu cartera, media de {n} meses",
  mb_lib_camino:"{p} del camino", mb_c_cuanto:"Cuánto quieres tener", mb_l_cuanto:"Cuánto sacarías al año", mb_c_cuentas:"Cuentas que cuentan",
  mb_c_tope:"Lo que pase de {x} no cuenta aquí.", mb_c_sin_tope:"Cuando haya un mes de gastos, lo que pase del objetivo no contará.",
  mb_c_marca:"Marca dónde guardas el colchón y su saldo contará solo.", mb_c_sin_cambio:"{n} sin cambio a euros · no suman"
});
Object.assign(LANG.en,{
  mb_basico:"The basics", mb_libertad_t:"Financial freedom",
  mb_n_meses:"{n} months",
  mb_tasa_ayuda:"What you could withdraw each year without running out", mb_provisional:"provisional",
  mb_sin_gasto_c:"We'll work it out after a month of spending", mb_sin_gasto_l:"We'll work it out after a month of spending", mb_sin_gasto_corto:"After a month of spending",
  mb_ver_proy:"See projection ›", mb_de:"of {x}",
  mb_puesto:"Put in by you", mb_mercado:"The market", mb_regalo:"Saveback and rewards", mb_en_cartera:"In your portfolio",
  mb_gasto_medio:"Your average spending", mb_mes_raro:"Leaving out an odd month ({m})", mb_mes_vacio:"No data for {m}", mb_banco_fuera:"{b} not counted: not a daily spending bank", mb_sin_mercado:"at this pace, not counting the market", mb_previsto:"planned", mb_al_mes_enlazada:"from your monthly contribution",
  mb_falta_cambio_1:"Missing the exchange rate for 1 position · approximate", mb_falta_cambio:"Missing the exchange rate for {n} positions · approximate",
  mb_falta_precio_1:"1 position without a price · not counted", mb_falta_precio:"{n} positions without a price · not counted",
  mb_oferta_t:"From your budget", mb_oferta:"Create goal “{name}” with {x}/month", mb_descartar:"Dismiss",
  mb_fila_c:"of {x} · {n} months", mb_lib_cubre:"Already covers {n} months of spending", mb_lib_cubre_1:"Already covers 1 month of spending",
  mb_lib_big:"months of your spending already covered", mb_lib_big_1:"month of your spending already covered", mb_lib_siguiente:"Next: {h} · {x} to go", mb_lib_sig:"next: {h}", mb_lib_libre:"freedom", mb_n_anos:"{n} years",
  mb_lib_no_llega:"At this pace you won't get there. In {n} years you'd need {x}/mo", mb_al_mes_media:"What reaches your portfolio, {n}-month average",
  mb_lib_camino:"{p} of the way", mb_c_cuanto:"How much you want to have", mb_l_cuanto:"How much you'd take out each year", mb_c_cuentas:"Accounts that count",
  mb_c_tope:"Anything above {x} doesn't count here.", mb_c_sin_tope:"Once there's a month of spending, anything above the target won't count.",
  mb_c_marca:"Tick where you keep your safety net and its balance will count by itself.", mb_c_sin_cambio:"{n} without a euro rate · not counted"
});
Object.assign(LANG.ca,{
  mb_basico:"El bàsic", mb_libertad_t:"Llibertat financera",
  mb_n_meses:"{n} mesos",
  mb_tasa_ayuda:"El que podries retirar cada any sense esgotar-lo", mb_provisional:"provisional",
  mb_sin_gasto_c:"El calcularem quan tinguis un mes de despeses", mb_sin_gasto_l:"La calcularem quan tinguis un mes de despeses", mb_sin_gasto_corto:"Amb un mes de despeses",
  mb_ver_proy:"Mostra la projecció ›", mb_de:"de {x}",
  mb_puesto:"Posat per tu", mb_mercado:"El mercat", mb_regalo:"Saveback i recompenses", mb_en_cartera:"A la teva cartera",
  mb_gasto_medio:"La teva despesa mitjana", mb_mes_raro:"Sense comptar un mes estrany ({m})", mb_mes_vacio:"{m} sense dades", mb_banco_fuera:"No compta {b}: no és de despesa diària", mb_sin_mercado:"a aquest ritme, sense comptar el mercat", mb_previsto:"previst", mb_al_mes_enlazada:"de la teva aportació mensual",
  mb_falta_cambio_1:"Falta el canvi d'1 posició · xifra aproximada", mb_falta_cambio:"Falta el canvi de {n} posicions · xifra aproximada",
  mb_falta_precio_1:"1 posició sense preu · no suma", mb_falta_precio:"{n} posicions sense preu · no sumen",
  mb_oferta_t:"Del teu pressupost", mb_oferta:"Crea la meta «{name}» amb {x}/mes", mb_descartar:"Descarta",
  mb_fila_c:"de {x} · {n} mesos", mb_lib_cubre:"Ja cobreix {n} mesos de despeses", mb_lib_cubre_1:"Ja cobreix 1 mes de despeses",
  mb_lib_big:"mesos de les teves despeses ja coberts", mb_lib_big_1:"mes de les teves despeses ja cobert", mb_lib_siguiente:"Següent: {h} · en falten {x}", mb_lib_sig:"següent: {h}", mb_lib_libre:"la llibertat", mb_n_anos:"{n} anys",
  mb_lib_no_llega:"A aquest ritme no hi arribes. En {n} anys necessitaries {x}/mes", mb_al_mes_media:"El que arriba a la cartera, mitjana de {n} mesos",
  mb_lib_camino:"{p} del camí", mb_c_cuanto:"Quant vols tenir", mb_l_cuanto:"Quant en trauries cada any", mb_c_cuentas:"Comptes que compten",
  mb_c_tope:"El que passi de {x} no compta aquí.", mb_c_sin_tope:"Quan hi hagi un mes de despeses, el que passi de l'objectiu no comptarà.",
  mb_c_marca:"Marca on guardes el coixí i el seu saldo comptarà sol.", mb_c_sin_cambio:"{n} sense canvi a euros · no sumen"
});
// Modo viaje (VIAJE-01, 19-viaje.js).
Object.assign(LANG.es,{
  vj_create:"Crear viaje", vj_badge:"Viaje", vj_name_ph:"Nombre del viaje (p. ej. Londres)", vj_from:"Desde", vj_to:"Hasta",
  vj_people_ph:"Con quién (separado por comas)", vj_me_name:"Yo", vj_you:"Tú", vj_people:"{n} personas",
  vj_tab_gastos:"Gastos", vj_tab_saldos:"Saldos", vj_tab_cierre:"Cierre",
  vj_total:"Total del viaje", vj_n_gastos:"{n} gastos", vj_bank_h:"Del banco", vj_bank_n:"{n} propuestos",
  vj_add_n:"Añadir {n} al viaje", vj_pick:"Elige algo que añadir", vj_private:"Solo tú los ves hasta añadirlos",
  vj_refund:"Devolución", vj_gastos_h:"Gastos", vj_none:"Aún no hay gastos en el viaje.",
  vj_paid_you:"Pagaste tú", vj_paid_by:"Pagó {who}", vj_all:"los {n}", vj_some:"{a} de {n}",
  vj_add_manual:"Añadir gasto", vj_remove:"Quitar del viaje", vj_split:"Entre",
  vj_your_part:"Tu parte", vj_put_owed:"Has puesto {a} · te deben {b}", vj_put_owe:"Has puesto {a} · debes {b}", vj_put_even:"Has puesto {a} · estás en paz",
  vj_per_person:"Por persona", vj_sum:"Suma {x}", vj_put:"Puso {x}",
  vj_to_collect:"Te quedan por cobrar", vj_to_pay:"Te queda por pagar", vj_detected:"Detectado en tu banco",
  vj_is_trip_q:"¿Es de este viaje?", vj_is_trip:"Es del viaje", vj_not_trip:"No es del viaje",
  vj_who_pays:"Quién paga a quién", vj_between:"Entre ellos", vj_pending:"Pendiente", vj_all_settled:"Todo saldado.",
  vj_mark_paid_q:"¿{from} ya ha pagado {x} a {to}?", vj_mark_paid:"Marcar pagado",
  vj_close:"Cerrar viaje", vj_close_q:"¿Cerrar el viaje?", vj_close_sub:"Podrás reabrirlo cuando quieras.",
  vj_close_pending:"Quedan {x} por cobrar o pagar: se quedan apuntados en el viaje.",
  vj_closed:"Cerrado", vj_reopen:"Reabrir viaje", vj_dates_bad:"La fecha de vuelta va antes que la de ida.",
  vj_paid_to:"Le has pagado a {who}", vj_gen_q_bank:"Han salido {x} de {bank}. ¿Es lo que le debías a {who}?", vj_gen_q:"Han salido {x}. ¿Es lo que le debías a {who}?",
  vj_gen_multi_bank:"Han salido {x} de {bank}. ¿A quién le has pagado?", vj_gen_multi:"Han salido {x}. ¿A quién le has pagado?",
  vj_deuda_pasa:"Debes {a} → {b}", vj_yes_paid:"Sí, es eso", vj_no_paid:"No", vj_pago_done:"Pago apuntado",
  pg_sin_conciliar:"Sin conciliar", pg_conf_titulo:"Este cargo cuenta en más de un sitio",
  pg_conf_en:"Apuntado en: {sitios}", pg_conf_elegir:"Elegir dónde cuenta",
  pg_conf_donde:"¿Dónde debe contar?", pg_conf_ajustes:"Cómo quedaría cada cifra",
  pg_conf_dejar:"Déjala como está", pg_conf_cambiar:"Cambiar a {x}",
  pg_conf_quitar_vj:"Quitar pago del viaje", pg_conf_guardar:"Guardar elección",
  pg_conf_cambio:"Algo ha cambiado. Revisa las cifras y vuelve a guardar.",
  pg_conf_pend:"Queda sin conciliar hasta ajustar todas las cifras.",
  pg_conf_ok:"Elección guardada", pg_conf_rastro:"Solo rastro ({st})",
  pg_st_archivada:"archivada", pg_st_borrada:"borrada", pg_st_cerrado:"cerrado", pg_st_borrado:"borrado", pg_st_otro:"otro móvil"
});
Object.assign(LANG.en,{
  vj_create:"Create trip", vj_badge:"Trip", vj_name_ph:"Trip name (e.g. London)", vj_from:"From", vj_to:"To",
  vj_people_ph:"Who with (comma separated)", vj_me_name:"Me", vj_you:"You", vj_people:"{n} people",
  vj_tab_gastos:"Expenses", vj_tab_saldos:"Balances", vj_tab_cierre:"Settle",
  vj_total:"Trip total", vj_n_gastos:"{n} expenses", vj_bank_h:"From your bank", vj_bank_n:"{n} suggested",
  vj_add_n:"Add {n} to the trip", vj_pick:"Pick something to add", vj_private:"Only you see them until you add them",
  vj_refund:"Refund", vj_gastos_h:"Expenses", vj_none:"No expenses in this trip yet.",
  vj_paid_you:"You paid", vj_paid_by:"{who} paid", vj_all:"all {n}", vj_some:"{a} of {n}",
  vj_add_manual:"Add expense", vj_remove:"Remove from trip", vj_split:"Split between",
  vj_your_part:"Your share", vj_put_owed:"You put in {a} · you're owed {b}", vj_put_owe:"You put in {a} · you owe {b}", vj_put_even:"You put in {a} · you're even",
  vj_per_person:"Per person", vj_sum:"Sum {x}", vj_put:"Put in {x}",
  vj_to_collect:"Still to collect", vj_to_pay:"Still to pay", vj_detected:"Spotted in your bank",
  vj_is_trip_q:"Is it from this trip?", vj_is_trip:"It's from the trip", vj_not_trip:"Not from the trip",
  vj_who_pays:"Who pays whom", vj_between:"Between them", vj_pending:"Pending", vj_all_settled:"All settled.",
  vj_mark_paid_q:"Has {from} already paid {x} to {to}?", vj_mark_paid:"Mark as paid",
  vj_close:"Close trip", vj_close_q:"Close the trip?", vj_close_sub:"You can reopen it whenever you like.",
  vj_close_pending:"{x} still to collect or pay: it stays noted in the trip.",
  vj_closed:"Closed", vj_reopen:"Reopen trip", vj_dates_bad:"The return date is before the departure date.",
  vj_paid_to:"You paid {who}", vj_gen_q_bank:"{x} left {bank}. Is that what you owed {who}?", vj_gen_q:"{x} went out. Is that what you owed {who}?",
  vj_gen_multi_bank:"{x} left {bank}. Who did you pay?", vj_gen_multi:"{x} went out. Who did you pay?",
  vj_deuda_pasa:"You owe {a} → {b}", vj_yes_paid:"Yes, that's it", vj_no_paid:"No", vj_pago_done:"Payment recorded",
  pg_sin_conciliar:"Not reconciled", pg_conf_titulo:"This charge counts in more than one place",
  pg_conf_en:"Recorded in: {sitios}", pg_conf_elegir:"Choose where it counts",
  pg_conf_donde:"Where should it count?", pg_conf_ajustes:"How each amount would look",
  pg_conf_dejar:"Leave as is", pg_conf_cambiar:"Change to {x}",
  pg_conf_quitar_vj:"Remove trip payment", pg_conf_guardar:"Save choice",
  pg_conf_cambio:"Something changed. Check the amounts and save again.",
  pg_conf_pend:"Stays unreconciled until every amount is adjusted.",
  pg_conf_ok:"Choice saved", pg_conf_rastro:"Trace only ({st})",
  pg_st_archivada:"archived", pg_st_borrada:"deleted", pg_st_cerrado:"closed", pg_st_borrado:"deleted", pg_st_otro:"other phone"
});
Object.assign(LANG.ca,{
  vj_create:"Crea un viatge", vj_badge:"Viatge", vj_name_ph:"Nom del viatge (p. ex. Londres)", vj_from:"Des de", vj_to:"Fins a",
  vj_people_ph:"Amb qui (separat per comes)", vj_me_name:"Jo", vj_you:"Tu", vj_people:"{n} persones",
  vj_tab_gastos:"Despeses", vj_tab_saldos:"Saldos", vj_tab_cierre:"Tancament",
  vj_total:"Total del viatge", vj_n_gastos:"{n} despeses", vj_bank_h:"Del banc", vj_bank_n:"{n} proposats",
  vj_add_n:"Afegeix-ne {n} al viatge", vj_pick:"Tria què vols afegir", vj_private:"Només tu els veus fins que els afegeixes",
  vj_refund:"Devolució", vj_gastos_h:"Despeses", vj_none:"Encara no hi ha despeses al viatge.",
  vj_paid_you:"Has pagat tu", vj_paid_by:"Ha pagat {who}", vj_all:"els {n}", vj_some:"{a} de {n}",
  vj_add_manual:"Afegeix una despesa", vj_remove:"Treu del viatge", vj_split:"Entre",
  vj_your_part:"La teva part", vj_put_owed:"Has posat {a} · et deuen {b}", vj_put_owe:"Has posat {a} · deus {b}", vj_put_even:"Has posat {a} · estàs en pau",
  vj_per_person:"Per persona", vj_sum:"Suma {x}", vj_put:"Ha posat {x}",
  vj_to_collect:"Et queden per cobrar", vj_to_pay:"Et queda per pagar", vj_detected:"Detectat al teu banc",
  vj_is_trip_q:"És d'aquest viatge?", vj_is_trip:"És del viatge", vj_not_trip:"No és del viatge",
  vj_who_pays:"Qui paga a qui", vj_between:"Entre ells", vj_pending:"Pendent", vj_all_settled:"Tot saldat.",
  vj_mark_paid_q:"{from} ja ha pagat {x} a {to}?", vj_mark_paid:"Marca com a pagat",
  vj_close:"Tanca el viatge", vj_close_q:"Vols tancar el viatge?", vj_close_sub:"El pots tornar a obrir quan vulguis.",
  vj_close_pending:"Queden {x} per cobrar o pagar: es queden apuntats al viatge.",
  vj_closed:"Tancat", vj_reopen:"Torna a obrir el viatge", vj_dates_bad:"La data de tornada és abans que la d'anada.",
  vj_paid_to:"Has pagat a {who}", vj_gen_q_bank:"Han sortit {x} de {bank}. És el que devies a {who}?", vj_gen_q:"Han sortit {x}. És el que devies a {who}?",
  vj_gen_multi_bank:"Han sortit {x} de {bank}. A qui has pagat?", vj_gen_multi:"Han sortit {x}. A qui has pagat?",
  vj_deuda_pasa:"Deus {a} → {b}", vj_yes_paid:"Sí, és això", vj_no_paid:"No", vj_pago_done:"Pagament apuntat",
  pg_sin_conciliar:"Sense conciliar", pg_conf_titulo:"Aquest càrrec compta en més d'un lloc",
  pg_conf_en:"Apuntat a: {sitios}", pg_conf_elegir:"Tria on compta",
  pg_conf_donde:"On ha de comptar?", pg_conf_ajustes:"Com quedaria cada xifra",
  pg_conf_dejar:"Deixa-la com està", pg_conf_cambiar:"Canvia a {x}",
  pg_conf_quitar_vj:"Treu el pagament del viatge", pg_conf_guardar:"Desa l'elecció",
  pg_conf_cambio:"Alguna cosa ha canviat. Revisa les xifres i torna a desar.",
  pg_conf_pend:"Queda sense conciliar fins ajustar totes les xifres.",
  pg_conf_ok:"Elecció desada", pg_conf_rastro:"Només rastre ({st})",
  pg_st_archivada:"arxivada", pg_st_borrada:"esborrada", pg_st_cerrado:"tancat", pg_st_borrado:"esborrat", pg_st_otro:"un altre mòbil"
});
// Compartir cartera con otro correo (19-compartir-datos.js, P4 de docs/ios/CARTERA-COMPARTIDA.md, 05/12/2026).
Object.assign(LANG.es,{
  cd_title:"Compartir cartera", cd_intro:"Cada uno entra con su correo y los dos veis las mismas cuentas.", cd_invite:"Invitar",
  cd_invite_more:"Invitar a otra persona", cd_code_until:"Vale hasta el {d}", cd_copy:"Copiar",
  cd_copied:"Código copiado", cd_share:"Enviar", cd_share_txt:"Mi código para compartir la cartera en Fuvy: {c}",
  cd_have_code:"Tengo un código", cd_code_ph:"Código", cd_join:"Unirme",
  cd_join_q:"¿Unirte a esta cartera?", cd_join_sub:"Verás las cuentas de quien te invitó. Las tuyas no se borran.", cd_joined:"Ya compartís la cartera",
  cd_code_short:"Al código le faltan letras.", cd_code_bad:"Ese código no vale. Pide uno nuevo.", cd_wait:"Demasiados intentos. Prueba dentro de un rato.",
  cd_already:"Ya compartes una cartera.", cd_owner_members:"Primero quita a quien comparte tu cartera.", cd_update:"Actualiza Fuvy para unirte.",
  cd_err:"No se pudo. Tu cartera sigue igual.", cd_na:"Compartir la cartera aún no está disponible. Tu cartera sigue igual.", cd_close:"Entendido",
  cd_load_err:"No se pudo cargar. Revisa la conexión.", cd_retry:"Reintentar", cd_loading:"Cargando…",
  cd_with:"La compartes con", cd_member:"Persona invitada", cd_since:"desde el {d}",
  cd_kick:"Quitar", cd_kick_q:"¿Quitar a esta persona?", cd_kick_sub:"Dejará de ver tu cartera. Lo tuyo no cambia.",
  cd_kicked:"Ya no comparte tu cartera", cd_in:"Compartes la cartera de quien te invitó.", cd_in_since:"Compartes la cartera de quien te invitó desde el {d}.",
  cd_other_phones:"Si usas Fuvy en otro móvil, actualízalo.", cd_leave:"Salir de la cartera compartida", cd_leave_q:"¿Salir de la cartera compartida?",
  cd_leave_sub:"Volverás a tu cartera. La compartida se queda con quien te invitó.", cd_leave_ok:"Salir", cd_left:"Has vuelto a tu cartera"
});
Object.assign(LANG.en,{
  cd_title:"Share wallet", cd_intro:"Each of you signs in with your own email and you both see the same accounts.", cd_invite:"Invite",
  cd_invite_more:"Invite someone else", cd_code_until:"Valid until {d}", cd_copy:"Copy",
  cd_copied:"Code copied", cd_share:"Send", cd_share_txt:"My code to share our wallet in Fuvy: {c}",
  cd_have_code:"I have a code", cd_code_ph:"Code", cd_join:"Join",
  cd_join_q:"Join this wallet?", cd_join_sub:"You'll see the accounts of whoever invited you. Yours aren't deleted.", cd_joined:"You now share the wallet",
  cd_code_short:"The code is missing some characters.", cd_code_bad:"That code doesn't work. Ask for a new one.", cd_wait:"Too many tries. Try again in a while.",
  cd_already:"You already share a wallet.", cd_owner_members:"First remove whoever shares your wallet.", cd_update:"Update Fuvy to join.",
  cd_err:"It didn't work. Your wallet is unchanged.", cd_na:"Sharing your wallet isn't available yet. Your wallet is unchanged.", cd_close:"Got it",
  cd_load_err:"Couldn't load. Check your connection.", cd_retry:"Try again", cd_loading:"Loading…",
  cd_with:"Shared with", cd_member:"Invited person", cd_since:"since {d}",
  cd_kick:"Remove", cd_kick_q:"Remove this person?", cd_kick_sub:"They'll stop seeing your wallet. Yours doesn't change.",
  cd_kicked:"They no longer share your wallet", cd_in:"You share the wallet of whoever invited you.", cd_in_since:"You've shared the wallet of whoever invited you since {d}.",
  cd_other_phones:"If you use Fuvy on another phone, update it.", cd_leave:"Leave shared wallet", cd_leave_q:"Leave the shared wallet?",
  cd_leave_sub:"You'll go back to your own wallet. The shared one stays with whoever invited you.", cd_leave_ok:"Leave", cd_left:"You're back to your wallet"
});
Object.assign(LANG.ca,{
  cd_title:"Compartir cartera", cd_intro:"Cadascú entra amb el seu correu i tots dos veieu els mateixos comptes.", cd_invite:"Convidar",
  cd_invite_more:"Convidar una altra persona", cd_code_until:"Val fins al {d}", cd_copy:"Copiar",
  cd_copied:"Codi copiat", cd_share:"Enviar", cd_share_txt:"El meu codi per compartir la cartera a Fuvy: {c}",
  cd_have_code:"Tinc un codi", cd_code_ph:"Codi", cd_join:"Unir-me",
  cd_join_q:"Vols unir-te a aquesta cartera?", cd_join_sub:"Veuràs els comptes de qui t'ha convidat. Els teus no s'esborren.", cd_joined:"Ja compartiu la cartera",
  cd_code_short:"Al codi li falten lletres.", cd_code_bad:"Aquest codi no val. Demana'n un de nou.", cd_wait:"Massa intents. Prova-ho d'aquí a una estona.",
  cd_already:"Ja comparteixes una cartera.", cd_owner_members:"Primer treu qui comparteix la teva cartera.", cd_update:"Actualitza Fuvy per unir-te.",
  cd_err:"No s'ha pogut. La teva cartera continua igual.", cd_na:"Compartir la cartera encara no està disponible. La teva cartera continua igual.", cd_close:"Entesos",
  cd_load_err:"No s'ha pogut carregar. Revisa la connexió.", cd_retry:"Torna-ho a provar", cd_loading:"Carregant…",
  cd_with:"La comparteixes amb", cd_member:"Persona convidada", cd_since:"des del {d}",
  cd_kick:"Treure", cd_kick_q:"Vols treure aquesta persona?", cd_kick_sub:"Deixarà de veure la teva cartera. El teu no canvia.",
  cd_kicked:"Ja no comparteix la teva cartera", cd_in:"Comparteixes la cartera de qui t'ha convidat.", cd_in_since:"Comparteixes la cartera de qui t'ha convidat des del {d}.",
  cd_other_phones:"Si fas servir Fuvy en un altre mòbil, actualitza'l.", cd_leave:"Sortir de la cartera compartida", cd_leave_q:"Vols sortir de la cartera compartida?",
  cd_leave_sub:"Tornaràs a la teva cartera. La compartida es queda amb qui t'ha convidat.", cd_leave_ok:"Sortir", cd_left:"Has tornat a la teva cartera"
});
// «¿Es la misma nómina?» (23/12/2026): la pregunta de Gastos y lo que se ve luego en la ficha.
Object.assign(LANG.es,{
  nq_t:"Por revisar", nq_q:"¿Es la misma nómina?", nq_q_sal:"¿Salió de aquí esa nómina?", nq_conf:"En dos móviles se contestó distinto.",
  nq_h_e:"Llegada", nq_h_n:"Nómina", nq_h_s:"Salida", nq_ninguna:"Ninguna de estas",
  nq_si:"Sí, es la misma", nq_no:"No, es otra", nq_si_sal:"Sí", nq_no_sal:"No",
  nq_ok_si:"Se cuenta una sola vez", nq_ok_no:"Cuentan las dos", nq_ok_sal:"Esa salida ya no cuenta", nq_ok_sal_no:"Esa salida sigue contando",
  nq_f_e:"Es la misma nómina del {d}: no cuenta.", nq_f_s:"Es la salida de la nómina del {d}: no cuenta.", nq_f_no:"Dijiste que es otra nómina: cuenta.",
  nq_q_ad:"¿Es tu nómina del día {d}, que ha llegado antes?", nq_q_ad_n:"¿Es «{n}» del día {d}, que ha llegado antes?", nq_ok_ad:"Se sigue esperando el día {d}",
  nq_f_ad:"Es la del día {d}, que llegó antes.", nq_f_ad_no:"Dijiste que no es la del día {d}."
});
Object.assign(LANG.en,{
  nq_t:"To review", nq_q:"Is it the same salary?", nq_q_sal:"Did that salary leave from here?", nq_conf:"Two phones gave different answers.",
  nq_h_e:"Arrived", nq_h_n:"Salary", nq_h_s:"Left", nq_ninguna:"None of these",
  nq_si:"Yes, the same", nq_no:"No, another one", nq_si_sal:"Yes", nq_no_sal:"No",
  nq_ok_si:"Counted only once", nq_ok_no:"Both count", nq_ok_sal:"That payment no longer counts", nq_ok_sal_no:"That payment still counts",
  nq_f_e:"Same salary as {d}: not counted.", nq_f_s:"Where the salary of {d} left from: not counted.", nq_f_no:"You said it is another salary: it counts.",
  nq_q_ad:"Is this your salary for day {d}, arrived early?", nq_q_ad_n:"Is this «{n}» for day {d}, arrived early?", nq_ok_ad:"Still expected on day {d}",
  nq_f_ad:"It is the one for day {d}, arrived early.", nq_f_ad_no:"You said it is not the one for day {d}."
});
Object.assign(LANG.ca,{
  nq_t:"Per revisar", nq_q:"És la mateixa nòmina?", nq_q_sal:"Va sortir d'aquí aquella nòmina?", nq_conf:"En dos mòbils es va contestar diferent.",
  nq_h_e:"Arribada", nq_h_n:"Nòmina", nq_h_s:"Sortida", nq_ninguna:"Cap d'aquestes",
  nq_si:"Sí, és la mateixa", nq_no:"No, és una altra", nq_si_sal:"Sí", nq_no_sal:"No",
  nq_ok_si:"Es compta una sola vegada", nq_ok_no:"Compten totes dues", nq_ok_sal:"Aquesta sortida ja no compta", nq_ok_sal_no:"Aquesta sortida continua comptant",
  nq_f_e:"És la mateixa nòmina del {d}: no compta.", nq_f_s:"És la sortida de la nòmina del {d}: no compta.", nq_f_no:"Vas dir que és una altra nòmina: compta.",
  nq_q_ad:"És la teva nòmina del dia {d}, que ha arribat abans?", nq_q_ad_n:"És «{n}» del dia {d}, que ha arribat abans?", nq_ok_ad:"Es continua esperant el dia {d}",
  nq_f_ad:"És la del dia {d}, que va arribar abans.", nq_f_ad_no:"Vas dir que no és la del dia {d}."
});
// LOS TEXTOS QUE LA 4.26.330 AÚN USA (25/12/2026). Si la web se cierra antes de acabar de bajar esta versión, vuelve la portada
// de la 4.26.330, pero su service worker ya ha pisado i18n/*.json con los de aquí: Suscripciones enseñaba «gv5_subs_none». Aquí no
// los lee nadie. Se quitan cuando en producción ya no mande la 4.26.330; lo vigila tests/textos-version-prod.test.mjs.
Object.assign(LANG.es,{
  v4_budget_sheet_res:"Ya tienes {r} apartados para metas y deudas: tu límite para gastar queda en {x}.",
  v4_budget_sheet_desp:"La despensa ha puesto {d} este periodo: puedes gastar {x}.", gv5_subs_n:"al mes · {n} por revisar", gv5_subs_none:"nada por revisar",
  gv5_subs_ok_t:"Todo en orden", gv5_subs_ok_d:"Aquí saldrán los cobros repetidos que no estén en Recibos.", gv5_sub_i_que_t:"Qué aparece aquí",
  gv5_sub_i_que:"Cobros que se repiten y que todavía no están en Recibos.", gv5_sub_i_como_t:"Cómo se detectan",
  gv5_sub_i_como:"Mismo comercio y mismo importe, cada semana, mes o año. El súper, la gasolina y los bares no cuentan.", gv5_sub_i_hacer_t:"Qué puedes hacer",
  gv5_sub_i_hacer:"Pásala a Recibos (se apunta en tu cuenta de Recibos), márcala como dada de baja o déjala como gasto normal.", gv5_sub_i_ok:"Entendido",
  gv5_sub_seguidos:"{n} meses seguidos", gv5_sub_de:"{n} de {m} meses", gv5_sub_almes:"al mes", gv5_sub_sem_seguidas:"{n} semanas seguidas",
  gv5_sub_anios_seguidos:"{n} años seguidos", gv5_sub_cadames:"Cada mes", gv5_sub_cadaanio:"Cada año", gv5_sub_alasem:"a la semana", gv5_sub_alanio:"al año",
  gv5_sub_dia_sem:"Cada {d}", gv5_sub_dia_anio:"Se cobra el {d}", gv5_sub_eqmes:"{x} al mes", gv5_sub_dia:"Se cobra el día {d}", gv5_sub_sinbanco:"banco: — (apuntada a mano)",
  gv5_sub_ultimos:"Últimos cobros", gv5_sub_anio:"Unos {y} al año.", gv5_sub_anio_si:"Unos {y} al año si se cobra todos los meses.", gv5_sub_importe:"Importe para Recibos",
  gv5_sub_recibos:"Pasar a Recibos", gv5_sub_recibos_ok:"✓ «{n}» pasa a Recibos ({b})",
  gv5_sub_baja_sub:"Sale de esta lista. Si vuelve a cobrarte, aparecerá otra vez con un aviso.", gv5_sub_baja_ok:"«{n}» sale de la lista · si vuelve a cobrar, saldrá aquí",
  gv5_sub_no_q:"¿«{n}» no es una suscripción?", gv5_sub_no_sub:"Se queda como un gasto normal y no volverá a salir aquí. No se puede deshacer."
});
Object.assign(LANG.en,{
  v4_budget_sheet_res:"{r} is already set aside for goals and debts, so your spending limit is {x}.",
  v4_budget_sheet_desp:"Your stash added {d} for this period: you can spend {x}.", gv5_subs_n:"a month · {n} to review", gv5_subs_none:"nothing to review",
  gv5_subs_ok_t:"All clear", gv5_subs_ok_d:"Repeating charges not in Bills will show up here.", gv5_sub_i_que_t:"What shows up here",
  gv5_sub_i_que:"Charges that repeat and aren't in Bills yet.", gv5_sub_i_como_t:"How they're detected",
  gv5_sub_i_como:"Same shop and same amount, every week, month or year. Groceries, fuel and bars don't count.", gv5_sub_i_hacer_t:"What you can do",
  gv5_sub_i_hacer:"Move it to Bills (it goes on your Bills account), mark it cancelled or leave it as a normal expense.", gv5_sub_i_ok:"Got it",
  gv5_sub_seguidos:"{n} months in a row", gv5_sub_de:"{n} of {m} months", gv5_sub_almes:"a month", gv5_sub_sem_seguidas:"{n} weeks in a row",
  gv5_sub_anios_seguidos:"{n} years in a row", gv5_sub_cadames:"Every month", gv5_sub_cadaanio:"Every year", gv5_sub_alasem:"a week", gv5_sub_alanio:"a year",
  gv5_sub_dia_sem:"Every {d}", gv5_sub_dia_anio:"Charged on {d}", gv5_sub_eqmes:"{x} a month", gv5_sub_dia:"Charged on day {d}", gv5_sub_sinbanco:"bank: — (added by hand)",
  gv5_sub_ultimos:"Latest charges", gv5_sub_anio:"About {y} a year.", gv5_sub_anio_si:"About {y} a year if it's charged every month.", gv5_sub_importe:"Amount for Bills",
  gv5_sub_recibos:"Move to Bills", gv5_sub_recibos_ok:"✓ \"{n}\" moved to Bills ({b})",
  gv5_sub_baja_sub:"It leaves this list. If it charges you again, it'll come back with a warning.",
  gv5_sub_baja_ok:"\"{n}\" left the list · if it charges again, it'll show up here", gv5_sub_no_q:"\"{n}\" isn't a subscription?",
  gv5_sub_no_sub:"It stays as a normal expense and won't show up here again. This can't be undone."
});
Object.assign(LANG.ca,{
  v4_budget_sheet_res:"Ja tens {r} apartats per a metes i deutes: el teu límit per gastar queda en {x}.",
  v4_budget_sheet_desp:"El rebost hi ha posat {d} aquest període: pots gastar {x}.", gv5_subs_n:"al mes · {n} per revisar", gv5_subs_none:"res per revisar",
  gv5_subs_ok_t:"Tot en ordre", gv5_subs_ok_d:"Aquí sortiran els càrrecs repetits que no siguin a Rebuts.", gv5_sub_i_que_t:"Què hi apareix",
  gv5_sub_i_que:"Càrrecs que es repeteixen i que encara no són a Rebuts.", gv5_sub_i_como_t:"Com es detecten",
  gv5_sub_i_como:"Mateix comerç i mateix import, cada setmana, mes o any. El súper, la benzina i els bars no compten.", gv5_sub_i_hacer_t:"Què hi pots fer",
  gv5_sub_i_hacer:"Passa-la a Rebuts (s'apunta al teu compte de Rebuts), marca-la com a donada de baixa o deixa-la com a despesa normal.", gv5_sub_i_ok:"Entesos",
  gv5_sub_seguidos:"{n} mesos seguits", gv5_sub_de:"{n} de {m} mesos", gv5_sub_almes:"al mes", gv5_sub_sem_seguidas:"{n} setmanes seguides",
  gv5_sub_anios_seguidos:"{n} anys seguits", gv5_sub_cadames:"Cada mes", gv5_sub_cadaanio:"Cada any", gv5_sub_alasem:"a la setmana", gv5_sub_alanio:"l'any",
  gv5_sub_dia_sem:"Cada {d}", gv5_sub_dia_anio:"Es cobra el {d}", gv5_sub_eqmes:"{x} al mes", gv5_sub_dia:"Es cobra el dia {d}", gv5_sub_sinbanco:"banc: — (apuntada a mà)",
  gv5_sub_ultimos:"Últims càrrecs", gv5_sub_anio:"Uns {y} l'any.", gv5_sub_anio_si:"Uns {y} l'any si es cobra cada mes.", gv5_sub_importe:"Import per a Rebuts",
  gv5_sub_recibos:"Passa a Rebuts", gv5_sub_recibos_ok:"✓ «{n}» passa a Rebuts ({b})",
  gv5_sub_baja_sub:"Surt d'aquesta llista. Si et torna a cobrar, tornarà a aparèixer amb un avís.",
  gv5_sub_baja_ok:"«{n}» surt de la llista · si torna a cobrar, sortirà aquí", gv5_sub_no_q:"«{n}» no és una subscripció?",
  gv5_sub_no_sub:"Es queda com una despesa normal i no tornarà a sortir aquí. No es pot desfer."
});
Object.assign(LANG.es,{bz_c_title:"¿Para qué fue este Bizum?", bz_c_title_n:"¿Para qué fueron estos Bizum?", bz_c_sub:"Escribe el concepto. Puedes cambiarlo luego en la ficha.", bz_c_ph:"Concepto", bz_c_save:"Guardar", bz_c_no:"No lo sé", bz_c_chg:"Este movimiento cambió. Conservamos tu texto:", bz_c_use:"Usar", bz_c_ok:"Entendido"});
Object.assign(LANG.en,{bz_c_title:"What was this Bizum for?", bz_c_title_n:"What were these Bizums for?", bz_c_sub:"Add a note. You can change it later in the details.", bz_c_ph:"Note", bz_c_save:"Save", bz_c_no:"Not sure", bz_c_chg:"This transaction changed. Your note was kept:", bz_c_use:"Use", bz_c_ok:"Got it"});
Object.assign(LANG.ca,{bz_c_title:"Per a què va ser aquest Bizum?", bz_c_title_n:"Per a què van ser aquests Bizums?", bz_c_sub:"Escriu el concepte. El pots canviar després a la fitxa.", bz_c_ph:"Concepte", bz_c_save:"Desa", bz_c_no:"No ho sé", bz_c_chg:"Aquest moviment ha canviat. Conservem el text:", bz_c_use:"Usar", bz_c_ok:"Entès"});
// LOS TEXTOS QUE LA 4.26.330 Y LA 4.26.343 AÚN USAN (25/12/2026). Si la web se cierra antes de acabar de bajar esta versión, vuelve la
// portada vieja, pero el service worker de la 4.26.330 ya ha pisado i18n/*.json con los de aquí: Suscripciones enseñaba
// «gv5_subs_none». Aquí no los lee nadie. Se quitan cuando en producción ya no mande ninguna de las dos; lo vigila
// tests/textos-version-prod.test.mjs.
Object.assign(LANG.es,{
  tab_fijos:"Fijos", tab_debt:"Deudas", tab_metas:"Metas", v4_ob_skip:"Saltar", v4_ob_title1:"Bienvenido/a",
  v4_ob_sub1:"Tus cuentas, gastos y deudas en un sitio.", v4_ob_c1t:"Todo tu dinero", v4_ob_c1s:"Cuentas, deudas, metas e inversiones.",
  v4_ob_c2t:"Se apunta solo", v4_ob_c2s:"Pagas y el aviso se apunta solo.", v4_ob_c2s_banco:"Con cuenta, conecta tu banco.", v4_ob_c3t:"Para decidir",
  v4_ob_c3s:"Saber si puedes gastarte algo.", v4_ob_title2:"Apunta tus gastos", v4_ob_sub2:"Toca + en Gastos y listo.", v4_ob_demo1:"Mercadona",
  v4_ob_demo2:"Café", v4_ob_start:"Empezar con {x} €/mes", ob_haveacc:"Ya tengo cuenta · Iniciar sesión", ob2_go:"Empezar", ob2_next:"Siguiente",
  ob2_budget_t:"¿Cuánto quieres gastar al mes?", ob2_budget_d:"La app te avisa antes de pasarte.",
  gv5_cats_hint:"Toca para filtrar · mantén pulsado para el límite", sub_dismiss:"No es una suscripción",
  sub_dismissed_ok:"Descartada · no volverá a salir aquí", bp_need_login:"Inicia sesión para conectar tu banco", rpt_mas_cuota_1:"+1 cuota en Deudas",
  rpt_mas_cuotas:"+{n} cuotas en Deudas", rpt_n_cuotas:"{n} cuotas", rpt_n_cuotas_1:"1 cuota",
  v4_budget_sheet_res:"Ya tienes {r} apartados para metas y deudas: tu límite para gastar queda en {x}.",
  v4_budget_sheet_desp:"La despensa ha puesto {d} este periodo: puedes gastar {x}.", gv5_subs_n:"al mes · {n} por revisar", gv5_subs_none:"nada por revisar",
  gv5_subs_ok_t:"Todo en orden", gv5_subs_ok_d:"Aquí saldrán los cobros repetidos que no estén en Recibos.", gv5_sub_i_que_t:"Qué aparece aquí",
  gv5_sub_i_que:"Cobros que se repiten y que todavía no están en Recibos.", gv5_sub_i_como_t:"Cómo se detectan",
  gv5_sub_i_como:"Mismo comercio y mismo importe, cada semana, mes o año. El súper, la gasolina y los bares no cuentan.", gv5_sub_i_hacer_t:"Qué puedes hacer",
  gv5_sub_i_hacer:"Pásala a Recibos (se apunta en tu cuenta de Recibos), márcala como dada de baja o déjala como gasto normal.", gv5_sub_i_ok:"Entendido",
  gv5_sub_seguidos:"{n} meses seguidos", gv5_sub_de:"{n} de {m} meses", gv5_sub_almes:"al mes", gv5_sub_sem_seguidas:"{n} semanas seguidas",
  gv5_sub_anios_seguidos:"{n} años seguidos", gv5_sub_cadames:"Cada mes", gv5_sub_cadaanio:"Cada año", gv5_sub_alasem:"a la semana", gv5_sub_alanio:"al año",
  gv5_sub_dia_sem:"Cada {d}", gv5_sub_dia_anio:"Se cobra el {d}", gv5_sub_eqmes:"{x} al mes", gv5_sub_dia:"Se cobra el día {d}",
  gv5_sub_sinbanco:"banco: — (apuntada a mano)", gv5_sub_ultimos:"Últimos cobros", gv5_sub_anio:"Unos {y} al año.",
  gv5_sub_anio_si:"Unos {y} al año si se cobra todos los meses.", gv5_sub_importe:"Importe para Recibos", gv5_sub_recibos:"Pasar a Recibos",
  gv5_sub_recibos_ok:"✓ «{n}» pasa a Recibos ({b})", gv5_sub_baja_sub:"Sale de esta lista. Si vuelve a cobrarte, aparecerá otra vez con un aviso.",
  gv5_sub_baja_ok:"«{n}» sale de la lista · si vuelve a cobrar, saldrá aquí", gv5_sub_no_q:"¿«{n}» no es una suscripción?",
  gv5_sub_no_sub:"Se queda como un gasto normal y no volverá a salir aquí. No se puede deshacer."
});
Object.assign(LANG.en,{
  tab_fijos:"Fixed", tab_debt:"Debts", tab_metas:"Goals", v4_ob_skip:"Skip", v4_ob_title1:"Welcome",
  v4_ob_sub1:"Your accounts, spending and debts in one place.", v4_ob_c1t:"All of your money", v4_ob_c1s:"Accounts, debts, goals and investments.",
  v4_ob_c2t:"It logs itself", v4_ob_c2s:"You pay and the alert logs itself.", v4_ob_c2s_banco:"With an account, link your bank.", v4_ob_c3t:"To decide with",
  v4_ob_c3s:"Know if you can afford it.", v4_ob_title2:"Log your spending", v4_ob_sub2:"Tap + on Expenses and you're done.", v4_ob_demo1:"Groceries",
  v4_ob_demo2:"Coffee", v4_ob_start:"Start with {x} €/month", ob_haveacc:"I already have an account · Sign in", ob2_go:"Start", ob2_next:"Next",
  ob2_budget_t:"How much do you want to spend per month?", ob2_budget_d:"The app warns you before you overspend.",
  gv5_cats_hint:"Tap to filter · hold to set a limit", sub_dismiss:"Not a subscription", sub_dismissed_ok:"Dismissed · won't show up here again",
  bp_need_login:"Sign in to connect your bank", rpt_mas_cuota_1:"+1 instalment in Debts", rpt_mas_cuotas:"+{n} instalments in Debts",
  rpt_n_cuotas:"{n} instalments", rpt_n_cuotas_1:"1 instalment",
  v4_budget_sheet_res:"{r} is already set aside for goals and debts, so your spending limit is {x}.",
  v4_budget_sheet_desp:"Your stash added {d} for this period: you can spend {x}.", gv5_subs_n:"a month · {n} to review", gv5_subs_none:"nothing to review",
  gv5_subs_ok_t:"All clear", gv5_subs_ok_d:"Repeating charges not in Bills will show up here.", gv5_sub_i_que_t:"What shows up here",
  gv5_sub_i_que:"Charges that repeat and aren't in Bills yet.", gv5_sub_i_como_t:"How they're detected",
  gv5_sub_i_como:"Same shop and same amount, every week, month or year. Groceries, fuel and bars don't count.", gv5_sub_i_hacer_t:"What you can do",
  gv5_sub_i_hacer:"Move it to Bills (it goes on your Bills account), mark it cancelled or leave it as a normal expense.", gv5_sub_i_ok:"Got it",
  gv5_sub_seguidos:"{n} months in a row", gv5_sub_de:"{n} of {m} months", gv5_sub_almes:"a month", gv5_sub_sem_seguidas:"{n} weeks in a row",
  gv5_sub_anios_seguidos:"{n} years in a row", gv5_sub_cadames:"Every month", gv5_sub_cadaanio:"Every year", gv5_sub_alasem:"a week", gv5_sub_alanio:"a year",
  gv5_sub_dia_sem:"Every {d}", gv5_sub_dia_anio:"Charged on {d}", gv5_sub_eqmes:"{x} a month", gv5_sub_dia:"Charged on day {d}",
  gv5_sub_sinbanco:"bank: — (added by hand)", gv5_sub_ultimos:"Latest charges", gv5_sub_anio:"About {y} a year.",
  gv5_sub_anio_si:"About {y} a year if it's charged every month.", gv5_sub_importe:"Amount for Bills", gv5_sub_recibos:"Move to Bills",
  gv5_sub_recibos_ok:"✓ \"{n}\" moved to Bills ({b})", gv5_sub_baja_sub:"It leaves this list. If it charges you again, it'll come back with a warning.",
  gv5_sub_baja_ok:"\"{n}\" left the list · if it charges again, it'll show up here", gv5_sub_no_q:"\"{n}\" isn't a subscription?",
  gv5_sub_no_sub:"It stays as a normal expense and won't show up here again. This can't be undone."
});
Object.assign(LANG.ca,{
  tab_fijos:"Fixes", tab_debt:"Deutes", tab_metas:"Metes", v4_ob_skip:"Salta", v4_ob_title1:"Benvingut/da",
  v4_ob_sub1:"Els teus comptes, despeses i deutes en un lloc.", v4_ob_c1t:"Tots els teus diners", v4_ob_c1s:"Comptes, deutes, metes i inversions.",
  v4_ob_c2t:"S'apunta sol", v4_ob_c2s:"Pagues i l'avís s'apunta sol.", v4_ob_c2s_banco:"Amb compte, connecta el banc.", v4_ob_c3t:"Per decidir",
  v4_ob_c3s:"Saber si t'ho pots gastar.", v4_ob_title2:"Apunta les teves despeses", v4_ob_sub2:"Toca + a Despeses i llestos.", v4_ob_demo1:"Mercadona",
  v4_ob_demo2:"Cafè", v4_ob_start:"Comença amb {x} €/mes", ob_haveacc:"Ja tinc compte · Inicia sessió", ob2_go:"Comença", ob2_next:"Següent",
  ob2_budget_t:"Quant vols gastar al mes?", ob2_budget_d:"L'app t'avisa abans de passar-te.", gv5_cats_hint:"Toca per filtrar · mantén premut per al límit",
  sub_dismiss:"No és una subscripció", sub_dismissed_ok:"Descartada · no tornarà a sortir aquí", bp_need_login:"Inicia sessió per connectar el teu banc",
  rpt_mas_cuota_1:"+1 quota a Deutes", rpt_mas_cuotas:"+{n} quotes a Deutes", rpt_n_cuotas:"{n} quotes", rpt_n_cuotas_1:"1 quota",
  v4_budget_sheet_res:"Ja tens {r} apartats per a metes i deutes: el teu límit per gastar queda en {x}.",
  v4_budget_sheet_desp:"El rebost hi ha posat {d} aquest període: pots gastar {x}.", gv5_subs_n:"al mes · {n} per revisar", gv5_subs_none:"res per revisar",
  gv5_subs_ok_t:"Tot en ordre", gv5_subs_ok_d:"Aquí sortiran els càrrecs repetits que no siguin a Rebuts.", gv5_sub_i_que_t:"Què hi apareix",
  gv5_sub_i_que:"Càrrecs que es repeteixen i que encara no són a Rebuts.", gv5_sub_i_como_t:"Com es detecten",
  gv5_sub_i_como:"Mateix comerç i mateix import, cada setmana, mes o any. El súper, la benzina i els bars no compten.", gv5_sub_i_hacer_t:"Què hi pots fer",
  gv5_sub_i_hacer:"Passa-la a Rebuts (s'apunta al teu compte de Rebuts), marca-la com a donada de baixa o deixa-la com a despesa normal.",
  gv5_sub_i_ok:"Entesos", gv5_sub_seguidos:"{n} mesos seguits", gv5_sub_de:"{n} de {m} mesos", gv5_sub_almes:"al mes",
  gv5_sub_sem_seguidas:"{n} setmanes seguides", gv5_sub_anios_seguidos:"{n} anys seguits", gv5_sub_cadames:"Cada mes", gv5_sub_cadaanio:"Cada any",
  gv5_sub_alasem:"a la setmana", gv5_sub_alanio:"l'any", gv5_sub_dia_sem:"Cada {d}", gv5_sub_dia_anio:"Es cobra el {d}", gv5_sub_eqmes:"{x} al mes",
  gv5_sub_dia:"Es cobra el dia {d}", gv5_sub_sinbanco:"banc: — (apuntada a mà)", gv5_sub_ultimos:"Últims càrrecs", gv5_sub_anio:"Uns {y} l'any.",
  gv5_sub_anio_si:"Uns {y} l'any si es cobra cada mes.", gv5_sub_importe:"Import per a Rebuts", gv5_sub_recibos:"Passa a Rebuts",
  gv5_sub_recibos_ok:"✓ «{n}» passa a Rebuts ({b})", gv5_sub_baja_sub:"Surt d'aquesta llista. Si et torna a cobrar, tornarà a aparèixer amb un avís.",
  gv5_sub_baja_ok:"«{n}» surt de la llista · si torna a cobrar, sortirà aquí", gv5_sub_no_q:"«{n}» no és una subscripció?",
  gv5_sub_no_sub:"Es queda com una despesa normal i no tornarà a sortir aquí. No es pot desfer."
});
