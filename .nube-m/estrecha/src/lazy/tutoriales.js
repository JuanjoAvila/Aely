/* TUTORIALES: la página con sus tarjetas, la hoja de cada uno y los guiados que la app necesita enseñar tocando.
   Los guiados usan la app de verdad donde se puede (tu círculo, el «+») y pantallas de prueba con sus mismas clases donde habría que
   leer el banco o guardar algo. Nada de aquí escribe en el estado: lo único que queda es la lista de hechos, en este aparato.
   PARA AÑADIR UNO: su línea en `ttLista`, su dibujo en `TT_DIB`, su premio en `fiesta` y, si es guiado, sus pasos en `juego`. */
const TT_HECHOS="micartera_tut_hechos";
const TT_DIB={
viaje:'<circle class="a" cx="27" cy="38" r="11.500"/><path class="a" d="M8 84V74a19 19 0 0 1 38 0v10z"/><circle class="b" cx="133" cy="38" r="11.500"/><path class="b" d="M114 84V74a19 19 0 0 1 38 0v10z"/><g transform="rotate(-7 64 46)"><path class="c" d="M53 15h22l-4 9 6 9-6 9 6 9-6 9 4 9-5.500 6-5.500-6-5.500 6-5.500-6z"/><path class="s" d="M60 27h5M60 39h5M60 51h5"/></g><g transform="rotate(7 96 46)"><path class="c" d="M107 15H85l-4 9 6 9-6 9 6 9-6 9 4 9 5.500 6 5.500-6 5.500 6 5.500-6z"/><path class="s" d="M95 27h5M95 39h5M95 51h5"/></g>',
conoce:'<rect class="c" x="53" y="9" width="54" height="104" rx="12"/><rect class="b" x="61" y="19" width="38" height="18" rx="6"/><rect class="b" x="61" y="42" width="17" height="15" rx="5"/><rect class="b" x="82" y="42" width="17" height="15" rx="5"/><circle class="a" cx="80" cy="77" r="11"/><path class="o" d="M80 72v10M75 77h10"/><path class="l pu" d="M16 80Q24 26 50 27"/><path class="l pu" d="M112 29Q136 32 140 56"/><path class="a" d="M140 62l3.400 8 8 3.400-8 3.400-3.400 8-3.400-8-8-3.400 8-3.400z"/>',
banco:'<path class="a" d="M20 42L49 22l29 20v5H20z"/><rect class="b" x="26" y="51" width="8" height="22" rx="2"/><rect class="b" x="45" y="51" width="8" height="22" rx="2"/><rect class="b" x="64" y="51" width="8" height="22" rx="2"/><rect class="a" x="19" y="77" width="60" height="7" rx="3"/><path class="l pu" d="M84 60h22"/><rect class="c" x="110" y="18" width="36" height="66" rx="9"/><rect class="a" x="117" y="28" width="22" height="8" rx="4"/><rect class="b" x="117" y="41" width="22" height="8" rx="4"/><rect class="b" x="117" y="54" width="22" height="8" rx="4"/>',
gasto:'<path class="s" d="M62 34q-6-6 0-12t0-12M78 34q-6-6 0-12t0-12"/><path class="l" d="M94 50h7a9.500 9.500 0 0 1 0 19h-9" style="stroke-width:5"/><path class="a" d="M45 42h50v23a18 18 0 0 1-18 18H63a18 18 0 0 1-18-18z"/><path class="s" d="M38 90h64"/><circle class="c" cx="118" cy="33" r="15"/><path class="l" d="M118 26v14M111 33h14"/>',
sitio:'<rect class="b" x="16" y="52" width="128" height="36" rx="11"/><circle class="w" cx="42" cy="70" r="11"/><rect class="w" x="69" y="59" width="22" height="22" rx="5"/><path class="w" d="M118 58l13 22h-26z" style="stroke-width:3;stroke:var(--bg-2)"/><circle class="a" cx="42" cy="70" r="7.500"/><rect class="a" x="71" y="10" width="18" height="18" rx="4.500" transform="rotate(9 80 19)"/><path class="l pu" d="M80 35v14"/><path class="a" d="M124 14l10 17h-20z" transform="rotate(-12 124 24)"/>',
despensa:'<rect class="a" x="55" y="10" width="50" height="12" rx="5"/><rect class="c" x="50" y="25" width="60" height="64" rx="15"/><g><path class="b" d="M60 66q0 15 8.500 17Q77 81 77 66z"/><path class="a" d="M58 66q0-8 10.500-8T79 66q0 2-2 2H60q-2 0-2-2zM67 54h3v5h-3z"/></g><path class="b" d="M82 66q0 15 8.500 17Q99 81 99 66z"/><path class="a" d="M80 66q0-8 10.500-8t10.500 8q0 2-2 2H82q-2 0-2-2zM89 54h3v5h-3z"/><path class="b" d="M71 45q0 11 8.500 12Q88 56 88 45z"/><path class="a" d="M69 45q0-8 10.500-8T90 45q0 2-2 2H71q-2 0-2-2zM78 33h3v5h-3z"/><path class="l pu" d="M22 80a22 22 0 0 1 20-33M138 80a22 22 0 0 0-20-33"/>',
subs:'<rect class="c" x="40" y="17" width="80" height="72" rx="13"/><path class="b" d="M53 18.300h54a11.700 11.700 0 0 1 11.700 11.700v5H41.300v-5A11.700 11.700 0 0 1 53 18.300z"/><path class="l" d="M58 10v13M102 10v13" style="stroke-width:4.500"/><circle class="b" cx="56" cy="49" r="6"/><circle class="b" cx="104" cy="49" r="6"/><circle class="b" cx="56" cy="70" r="6"/><circle class="a" cx="80" cy="49" r="8"/><circle class="a" cx="104" cy="71" r="8"/><circle cx="80" cy="71" r="8" style="stroke-width:2.400;stroke-dasharray:4 3.500;stroke:var(--k)"/>',
recibos:'<path class="c" d="M50 10h54v72l-9-7-9 7-9-7-9 7-9-7-9 7z"/><path class="s" d="M61 26h32M61 38h32M61 50h18"/><circle class="a" cx="108" cy="58" r="17"/><path class="o" d="M100.500 58.500l5.500 5.500 10-11" style="stroke-width:3.600"/>',
deuda:'<rect class="b" x="20" y="24" width="20" height="62" rx="6"/><rect class="b" x="45" y="38" width="20" height="48" rx="6"/><rect class="b" x="70" y="53" width="20" height="33" rx="6"/><rect class="a" x="95" y="69" width="20" height="17" rx="6"/><path class="l pu" d="M31 14Q76 22 103 58"/><path class="l" d="M131 86V38"/><path class="a" d="M131 37h19l-5.500 8.500L150 54h-19z"/>',
meta:'<path class="b" d="M10 88L62 27q4-4 8 0l20 24 9-9q4-4 8 0l43 46z"/><path class="a" d="M52 39l10-12q4-4 8 0l10 12-7.500 5-6.500-5-7 5z"/><path class="l" d="M66 25V7"/><path class="a" d="M66 6h20l-6 7 6 7H66z"/><path class="pu" d="M34 86Q62 80 56 66T66 47" style="stroke-width:3;stroke:var(--bg-2)"/>',
inver:'<rect class="b" x="24" y="66" width="19" height="22" rx="5"/><rect class="b" x="51" y="54" width="19" height="34" rx="5"/><rect class="b" x="78" y="60" width="19" height="28" rx="5"/><rect class="a" x="105" y="40" width="19" height="48" rx="5"/><path class="l" d="M22 50L58 32l28 9 40-26" style="stroke-width:3.600"/><path class="l" d="M113 13l14 1.500-3 13.500" style="stroke-width:3.600"/>',
pregunta:'<path class="c" d="M44 12h60a16 16 0 0 1 16 16v16a16 16 0 0 1-16 16H64L48 73V60h-4a16 16 0 0 1-16-16V28a16 16 0 0 1 16-16z"/><path class="l" d="M66 30q1-9 9-9t8.500 8q0 6-8.500 9v4" style="stroke-width:4.400"/><circle class="a" cx="75" cy="50" r="3"/><path class="a" d="M104 62h26a12 12 0 0 1 12 12v2a12 12 0 0 1-12 12h-26a12 12 0 0 1-12-12v-2a12 12 0 0 1 12-12z"/><circle class="w" cx="107" cy="75" r="3"/><circle class="w" cx="117" cy="75" r="3"/><circle class="w" cx="127" cy="75" r="3"/>'};
/* `s` son los pasos de su hoja y, los que se tocan, también lo que dice ella. `min` va en la tarjeta. */
function ttLista(){
  return [
    {id:"conoce",g:t("tt_g_empezar"),n:t("tt_con_n"),k:"mint",q:t("tt_con_q"),s:[1,2,3,4,5,6].map(function(i){ return t("tt_con_"+i); })},
    {id:"banco",g:t("tt_g_empezar"),n:t("tt_banco_n"),k:"blue",q:t("tt_banco_q"),s:[t("tt_banco_1"),tf("tt_banco_2",{a:t("bp_title"),b:t("mb_connect")}),t("tt_banco_3"),t("tt_banco_4"),t("tt_banco_5")]},
    {id:"gasto",g:t("tt_g_dia"),n:t("tt_gasto_n"),k:"tan",q:t("tt_gasto_q"),s:[t("tt_gasto_1"),t("tt_gasto_2"),t("tt_gasto_3"),tf("tt_gasto_4",{x:tf("f_cta_add",{x:""}).trim()})]},
    {id:"sitio",g:t("tt_g_dia"),n:t("tt_sitio_n"),k:"blue",q:t("tt_sitio_q"),s:[t("tt_sitio_1"),tf("tt_sitio_2",{x:t("done").replace(" ✓","")}),t("tt_sitio_3"),t("tt_sitio_4")]},
    {id:"despensa",g:t("tt_g_dia"),n:t("tt_desp_n"),k:"bellota",q:t("tt_desp_q"),s:[t("tt_desp_1"),t("tt_desp_2"),t("tt_desp_3"),tf("tt_desp_4",{x:t("desp_usar")})]},
    {id:"subs",g:t("tt_g_dia"),n:t("tt_subs_n"),k:"mint",q:t("tt_subs_q"),s:[t("tt_subs_1"),t("tt_subs_2"),t("tt_subs_3"),tf("tt_subs_4",{x:t("save")}),t("tt_subs_5")]},
    {id:"recibos",g:t("tt_g_plan"),n:t("tt_rec_n"),k:"mint",q:t("tt_rec_q"),s:[tf("tt_rec_1",{a:t("pr6_todos"),b:t("mg_anadir")}),t("tt_rec_2"),tf("tt_rec_3",{x:t("pr6_llega_t")}),tf("tt_rec_4",{x:t("pr6_ya_pagados")})],
     // Los pequeños van al pie de su hoja y no cuentan en «n de m»: quien no comparte un recibo no tiene nada pendiente.
     mas:[{id:"r-varios",n:t("tt_vs_n"),s:[tf("tt_vs_1",{x:t("rp5_mas")}),tf("tt_vs_2",{x:t("rp5_con_alguien")}),tf("tt_vs_3",{x:t("rp5_tu_parte")})]},{id:"r-meses",n:t("tt_ms_n"),s:[tf("tt_ms_1",{x:t("rp4_t_when")}),t("tt_ms_2")]},
      {id:"r-varia",n:t("tt_va_n"),s:[tf("tt_va_1",{x:t("rp4_variable")})]},{id:"r-pagado",n:t("tt_pg_n"),s:[t("tt_pg_1"),tf("tt_pg_2",{x:t("pr6_ya_pagado_btn")}),tf("tt_pg_3",{x:t("pr6_marcar_a_mano")})]}]},
    {id:"deuda",g:t("tt_g_plan"),n:t("tt_deu_n"),k:"coral",q:t("tt_deu_q"),s:[tf("tt_deu_1",{a:t("v4_plan_deudas"),b:t("mg_anadir")}),t("tt_deu_2"),tf("tt_deu_3",{x:t("f_adj_deuda")}),tf("tt_deu_4",{x:t("da_title")}),tf("tt_deu_5",{x:t("rpt_d_terminadas")})]},
    {id:"meta",g:t("tt_g_plan"),n:t("tt_met_n"),k:"tan",q:t("tt_met_q"),s:[tf("tt_met_1",{a:t("v4_plan_metas"),b:t("mg_anadir")}),t("tt_met_2"),tf("tt_met_3",{x:t("gl_contribute")}),t("tt_met_4")]},
    {id:"inver",g:t("tt_g_dinero"),n:t("iv_title"),k:"blue",q:t("tt_inv_q"),s:[tf("tt_inv_1",{x:t("iv_title")}),t("tt_inv_2"),t("tt_inv_3"),tf("tt_inv_4",{x:ttSin("iv_refresh")})]},
    {id:"pregunta",g:t("tt_g_dinero"),n:t("tt_pre_n"),k:"bellota",q:t("tt_pre_q"),s:[t("tt_pre_1"),t("tt_pre_2"),t("tt_pre_3"),tf("tt_pre_4",{x:t("ch_mas")})]},
    // Sin pasos en `juego`: solo su hoja.
    {id:"viaje",g:t("tt_g_otros"),n:t("tt_via_n"),k:"coral",q:t("tt_via_q"),s:[tf("tt_via_1",{x:t("pf_shared_row")}),tf("tt_via_2",{x:t("vj_create")}),t("tt_via_3"),tf("tt_via_4",{x:t("vj_tab_saldos")}),t("tt_via_5")]}];
}
/* Bancos inventados: un tutorial no enseña marcas ajenas ni parece que ya tengas una cuenta allí. */
const TT_BANCOS=[["Banco Faro","#3E7FC4"],["Banco Lago","#1F9E8A"],["Caja Olmo","#4E9B4A"],["Banco Brisa","#7A68D8"],["Banco Cometa","#D9783C"]];
function ttLogo(b,lado){ return React.createElement("span",{className:"tt-logo",style:{"--k":b[1],width:lado,height:lado,fontSize:lado*.46}},b[0].split(" ").pop()[0]); }
/* «Mis bancos» de prueba. `f`: 0 sin conectar, 1 conectado hace un rato (o ahora mismo), 2 a punto de caducar. */
function TtBancos({f,ya,banco}){
  const e=React.createElement, dos=f===2;
  return e("div",{className:"settings-push v4-banks open tt-app"},
    e("div",{className:"settings-push-h"},e("button",{type:"button",className:"back"},"‹"),e("h1",null,t("bp_title")),e("button",{type:"button",className:"bk-add"},"+")),
    f===0?e("div",{className:"bk-vacio"},e("div",{className:"bk-vacio-t"},t("mb_vacio")),e("button",{type:"button",className:"btn btn-primary tt-con"},t("mb_connect")))
    :e(React.Fragment,null,
      e("div",{className:"bk-upd"},e("span",null,ya||dos?t("mb_rel_now"):bkHace(Date.now()-72e5)),e("button",{type:"button",className:"bk-rf"},REFRESH_ICO())),
      e("div",{className:"bk-sec"},t("mb_sec_cuentas")),
      e("div",{className:"bk-list"},e("div",{className:"bk-row"},
        e("div",{className:"bk-slot"+(dos?" warn":""),style:{width:56,height:56}},
          dos&&e("svg",{width:56,height:56,"aria-hidden":"true"},e("circle",{className:"trk",cx:28,cy:28,r:26.5}),e("circle",{className:"val",cx:28,cy:28,r:26.5,strokeDasharray:"13 166.5"})),
          ttLogo(banco,44)),
        e("div",{className:"bk-tx"},e("div",{className:"bk-top"},e("span",{className:"bk-nm"},banco[0]),e("span",{className:"bk-am num"},eur(1820.6))),
          e("div",{className:"bk-mt"},e("span",{className:dos?"warn":"nw"},dos?bkCaduca(7):ya?t("mb_rel_now"):bkHace(Date.now()-72e5))),
          dos&&e("div",{className:"bk-act"},e("button",{type:"button",className:"bk-renew"},t("mb_renew"))))))));
}
function TtElige({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"sub-push-h"},e("h1",null,t("mb_connect")),e("button",{type:"button",className:"back"},"✕")),
    e("div",{className:"bk-grid"},TT_BANCOS.map(function(b,i){ return e("button",{type:"button",key:b[0],className:"bk-tile"+(si===i?" tt-si":""),"data-b":i},e("span",{className:"bk-tile-ic"},ttLogo(b,56)),e("span",{className:"bk-tile-lb"},b[0])); }),
      e("button",{type:"button",className:"bk-tile"},e("span",{className:"bk-tile-otro"},SRCH_ICO()),e("span",{className:"bk-tile-lb"},t("mb_other")))));
}
function TtPermiso({banco}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"tt-per"},ttLogo(banco,56),e("h1",null,banco[0]),e("p",null,t("tt_permiso")),
    e("button",{type:"button",className:"btn btn-primary tt-dar"},t("tt_dar"))));
}
/* «Gastos» de prueba. `cab` le pone la cabecera de la app, `v` la vista, `sup` la categoría del primer gasto y `lim` el límite del súper. */
function TtGastos({cab,v,sup,lim,cuota}){
  const e=React.createElement, nada=function(){}, dia=function(d){ const x=new Date(); x.setDate(x.getDate()-d); return isoLocal(x); };
  const g=[[0,[["tt_sitio_super",sup||"super",42.18],["tt_canas","bares",12.6]]],[1,[["tt_abrigo","ropa",59.9],["tt_abono","transporte",21.8]]]];
  if(cuota) g[0][1].unshift(["tt_cuota","otros",150]);
  const mes=[["super",84.36],["ropa",59.9],["transporte",43.6],["bares",38.2]];
  return e("div",{className:"tt-app tt-gastos"},
    cab?e("div",{className:"gx-head"},e("div",{className:"gx-titulo"},e("h1",{className:"v4-title serif"},t("v4_gastos_title")),e(GxSecciones,{secc:v||"movs",onSecc:nada,nSubs:0})),
      e(GxCifra,{n:mes.reduce(function(s,m){ return s+m[1]; },0)}),e("div",{className:"gx-status"},tf("gv5_spent_in",{mes:monthLong(new Date().getMonth())})))
    :e("h1",{className:"v4-title serif"},t("v4_gastos_title")),
    v==="cats"?e("div",{className:"gx-cats"},e("div",{className:"gx-cats-lista"},mes.map(function(m){
      const c=catOf(m[0]), l=m[0]==="super"&&lim>0;
      return e("button",{key:m[0],type:"button",className:"v4-gastos-cat gx-cat","data-cat":m[0]},e("span",{className:"gx-cat-ic",style:{background:c.color+"22",color:c.color}},c.icon),
        e("span",{className:"gx-cat-txt"},e("span",{className:"v4-gastos-cat-row"},e("span",{className:"v4-gastos-cat-name"},catName(m[0])),e("span",{className:"v4-gastos-cat-amt num"},eur(m[1]))),
          l&&e("span",{className:"v4-gastos-cat-hint"},tf("v4_gastos_cat_limit",{x:eur0(lim)})),
          e("span",{className:l?"bar":"gx-cat-rel"},e("i",{style:{width:Math.min(100,m[1]/(l?lim:mes[0][1])*100)+"%",background:c.color}})))); })))
    :e("div",{className:"gx-list"},g.map(function(x){ return e("section",{key:x[0],className:"gx-dia"},
      e("div",{className:"gx-dia-h"},e("span",{className:"gx-dia-t"},t(x[0]?"g_yesterday":"g_today")),e("span",{className:"gx-dia-tot num"},eur(x[1].reduce(function(s,m){ return s+m[2]; },0)))),
      x[1].map(function(m){ return e(MovRow,{key:m[0],e:{id:m[0],merchant:t(m[0]),amount:m[2],category:m[1],date:dia(x[0])},l:"",onOpen:nada}); })); })));
}
/* La ficha de un gasto, con lo justo para cambiarle la categoría. La de verdad mide y mueve la pantalla que tiene detrás. */
function TtFicha({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),
    e("div",{className:"v4-ficha-amount-row"},e("div",{className:"v4-ficha-amount serif num"},eur(42.18))),
    e("div",{className:"v4-input v4-ficha-concept"},t("tt_sitio_super")),
    e("div",{className:"v4-ficha-cat-title"},e("span",{className:"v4-ficha-cat-t"},t("f_cat"))),
    e(ExpenseCategoryGrid,{items:["super","bares","transporte","hogar","ocio","otros"].map(catOf),selected:si,onPick:function(){}}),
    e("div",{className:"v4-ficha-foot"},e("span",{className:"v4-ficha-saved"},t("f_autosaved")),e("button",{type:"button",className:"v4-ficha-done"},t("done"))));
}
function TtLimite({x}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"ts-title"},tf("g_cat_budget_title",{cat:catName("super")})),e("div",{className:"ts-hint"},t("g_cat_budget_sub")),
    e("div",{className:"af-in num ask-in"},e("span",{style:x?null:{color:"var(--muted-2)"}},x||200)),
    e("div",{className:"ask-chips"},[100,200,300].map(function(n){ return e("button",{key:n,type:"button",className:"chip"+(x===n?" active":""),"data-n":n},eur0(n)); })),
    e("div",{className:"ask-btns"},e("button",{type:"button",className:"btn btn-ghost"},t("fj_cancel")),e("button",{type:"button",className:"btn btn-primary tt-ok"},t("save"))));
}
/* «Inicio» de prueba: el total, la tarjeta del mes y dos cargos. `f`: 0 a mitad de mes, 1 en el límite con lo guardado a la vista,
   2 con ello ya puesto. La franja va aquí y no en `despensa.js`: la suya trae su propia ardilla y guarda. */
const TT_GUARDADO=120;
function TtMes({x,f}){
  const e=React.createElement, limite=x+(f===2?TT_GUARDADO:0), gasta=f?x:Math.round(x*.74), pct=Math.round(gasta/limite*100), queda=limite-gasta;
  const tono=cyclePaceState(gasta,limite,22,31).tone, arco=f===2?despensaArco(pct,Math.round(TT_GUARDADO/limite*100)):null, trazo=arco?arco.resto:Math.min(100,pct), p=eurParts(18240.6);
  const aro=function(o){ return e("circle",Object.assign({cx:38,cy:38,r:32,fill:"none",strokeWidth:6,strokeLinecap:"round",pathLength:100},o)); };
  const hoy=new Date(), cargo=function(d,n,a){ const q=new Date(hoy.getFullYear(),hoy.getMonth(),hoy.getDate()+d); return e("div",{className:"v4-charge",key:n},
    e("div",{className:"dt"},e("div",{className:"d"},String(q.getDate()).padStart(2,"0")),e("div",{className:"m"},monthLong(q.getMonth()).slice(0,3))),e("div",{style:{flex:1,minWidth:0}},e("div",{className:"nm"},t(n))),e("div",{className:"am num"},eur(a))); };
  return e("div",{className:"tt-app tt-gastos tt-mes"},
    e("div",{className:"v4-hero v42-net"},e("div",{className:"v4-net-current-head"},e("div",{className:"v4-micro"},t("d_networth"))),
      e("div",{className:"v4-hero-amt num"},p.sign+p.ent,e("span",null,p.sep+p.dec+" "+p.sym)),
      e("div",{className:"v42-net-delta",style:{color:"var(--mint)"}},tf("v42_net_cmp_up",{x:eur0(312),when:t("v42_net_when_1")}))),
    e("div",{className:"v42-cycle-section"},e("div",{className:"v42-cycle-head"},e("span",null,t("v42_this_month")),e("span",{className:"link"},t("v4_all"))),
      e("div",{className:"v4-card desp",style:{padding:0,overflow:"hidden"}},
        e("div",{className:"v4-budget v42-cycle",style:{color:"var(--"+tono+")","--cycle-color":"var(--"+tono+")"}},
          e("div",{className:"v4-ring v42-cycle-ring"},e("svg",{width:76,height:76,viewBox:"0 0 76 76","aria-hidden":true},
            e("circle",{cx:38,cy:38,r:32,fill:"none",stroke:"var(--sur2)",strokeWidth:6}),
            aro({key:f,className:"v42-cycle-draw",stroke:"currentColor",strokeDasharray:trazo+" 100",transform:"rotate(-90 38 38)",style:{"--cycle-pct":trazo}}),
            arco&&aro({className:"desp-arco",stroke:"var(--bellota)",strokeDasharray:arco.largo+" 100",transform:"rotate("+(-90+3.6*arco.desde)+" 38 38)"})),
            e("div",{className:"v42-cycle-percent num"},pct,e("span",null,"%"))),
          e("div",{className:"v4-budget-txt"},
            e("div",{className:"ph v42-cycle-amount"},f===2&&e("span",{className:"v42-cycle-of"},t("v42_remaining")),e("span",{className:"serif num",style:{color:"var(--text)"}},eur0(queda)),
              f!==2&&e("span",{className:"v42-cycle-of"},tf("v42_cycle_of",{x:eur0(limite)}))),
            e("div",{className:"v42-cycle-pace"},f===2?t("desp_linea"):e(React.Fragment,null,e("b",null,tf("v42_cycle_daily",{x:eur0(Math.floor(queda/9))}))," ",tf("v42_cycle_days",{n:9}))))),
        f===1&&e("div",{className:"desp-franja"},e("div",{className:"desp-t"},despensaPartes("desp_t",{x:e("b",null,eur0(TT_GUARDADO))})),e("div",{className:"desp-s"},t("desp_s")),
          e("button",{type:"button",className:"btn btn-primary"},t("desp_usar"))))),
    e("div",{className:"v4-section"},e("div",{className:"v4-section-h"},e("span",null,t("v4_upcoming")),e("span",{className:"link"},t("v4_all"))),
      e("div",{className:"v4-card",style:{padding:"6px 16px"}},cargo(1,"tt_movil",42.9),cargo(3,"tt_abono",21.8))));
}
/* La hoja del presupuesto, sin su propuesta: esa sale de los datos de quien la abre. */
function TtPresupuesto({x}){
  const e=React.createElement, b=function(d,s){ return e("button",{type:"button","aria-label":s,"data-d":d},s); };
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"v4-sheet-body"},
    e("div",{className:"serif",style:{fontSize:22,fontWeight:550,marginBottom:8}},t("v4_budget_sheet")),e("p",{style:{color:"var(--muted)",fontSize:13.5,lineHeight:1.45,margin:"0 0 18px"}},t("v4_budget_sheet_h")),
    e("div",{className:"v4-ob-stepper"},b(-50,"−"),e("div",{className:"serif num"},eur0(x)),b(50,"+"))),e("button",{type:"button",className:"v4-cta",style:{marginTop:18}},t("save")));
}
/* Suscripciones: el calendario de la app con recibos inventados y sin forma de guardar (`set` no hace nada). `va` es la que ya va con el
   móvil. El «hoy» no pasa del día 12: a final de mes estaría todo pagado y no quedaría nada que enseñar. */
const TT_INCLUIDAS=["Prime Video","Netflix","HBO Max","Disney+"];
function ttSubs(va){
  const q=new Date(), hoy=new Date(q.getFullYear(),q.getMonth(),Math.min(12,q.getDate()),12), f=function(id,name,amount,day,category){ return {id:id,name:name,amount:amount,day:day,freq:"mes",account:"faro",category:category}; };
  const state={accounts:[{id:"tt1",ent:"faro",name:"Banco Faro",value:1820.6,role:"ambos"}],expenses:[],settings:{},
    fixed:[f("ttm",t("tt_movil"),42.9,14,"telefonia"),f("tts","Spotify",11.99,19,"suscripciones"),f("tti","iCloud",2.99,24,"suscripciones"),f("tty","YouTube Premium",13.99,28,"suscripciones")],
    subsDentro:va?[{id:"ttv",nombre:va,category:"suscripciones",recibo:"ttm",desde:hoy.getFullYear()*12+hoy.getMonth(),en:1},{id:"ttq",preg:"ttm",en:1}]:[]};
  return {state:state,m:window.calSubsModelo(state,[],hoy.getTime())};
}
function TtSubs({state,m}){
  const e=React.createElement, nada=function(){}, lin=useRef(null), info=useRef(null);
  return e("div",{className:"tt-app tt-gastos tt-subs"},
    e("div",{className:"gx-head"},e("div",{className:"gx-titulo"},e("h1",{className:"v4-title serif"},t("v4_gastos_title")),e(GxSecciones,{secc:"subs",onSecc:nada,nSubs:0})),
      e(GxCifra,{n:m.mes(m.hoy.ym).total}),e("div",{className:"gx-status"},tf("cs_porpagar",{m:monthLong(m.hoy.m-1)}))),
    // El calendario busca su página por la clase, en móvil una y en tableta la otra.
    e("div",{className:"page gx-secc"},e(window.CalendarioSubs,{m:m,state:state,set:nada,activa:true,lineaRef:lin,infoRef:info,showToast:nada,l10n:CURLANG})));
}
function TtIncluye({si}){
  const e=React.createElement;
  return e(React.Fragment,null,e("div",{className:"v4-sheet-handle"}),e("div",{className:"cs-ficha"},e("h1",null,tf("cs_inc_q",{x:t("tt_movil")})),
    e("div",{className:"cs-pills"},TT_INCLUIDAS.map(function(n){ return e("button",{key:n,type:"button",className:"cs-pill"+(si===n?" si":""),"aria-pressed":si===n},e(IconoDe,{nombre:n,cat:"suscripciones",size:26}),n); })),
    e("button",{type:"button",className:"cs-btn p"},t("save")),e("button",{type:"button",className:"cs-btn"},t("cs_ninguna"))));
}
function ttPaginaHtml(){
  return '<section class="pag" data-p="Tut"><div class="barra-t"><button type="button" class="v" aria-label="'+t("v4_back")+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h1 tabindex="-1">'+t("tt_tit")+'</h1></div>'
    +'<div class="portada"><p>'+t("tt_portada")+'</p><div class="ap"></div></div><div class="avan"><span></span><div><i></i></div></div><div class="grupos"></div></section>'
    +'<section class="pag" data-p="Bancos" aria-hidden="true"></section><section class="pag" data-p="Gastos" aria-hidden="true"><div class="tt-mov"></div></section><section class="pag" data-p="Mes" aria-hidden="true"><div class="tt-mes0"></div></section>'
    +["Cartera","Inver"].map(function(p){ return '<section class="pag" data-p="'+p+'" aria-hidden="true"><div class="tt-car"></div></section>'; }).join("")
    +["elige","permiso","cat","limite","presu","incluye","nueva","cuota","meta","aporta","pagado"].map(function(c){ return '<div class="capa" data-c="'+c+'"><div class="velo"></div><div class="sube panel tt-hoja"></div></div>'; }).join("")
    +'<div class="capa" data-c="ficha"><div class="velo"></div><div class="sube panel fic" role="dialog" aria-modal="true"></div></div><div class="capa" data-c="chat"><div class="velo"></div><div class="sube"></div></div>'+ttCapas();
}
/* `d()` son las props al día; `avisa("guia"|"ficha"|"")` dice a React qué cierra Atrás. */
function ttTutoriales(S,d,avisa,fuera){
  const {raiz,$,$$,quieto,espera,ancho,alto,donde,ahora,confeti,corro,ella}=S, TUTS=ttLista(), MINIS=TUTS.flatMap(x=>(x.mas||[]).map(y=>Object.assign({madre:x.id},y))), cual=id=>TUTS.find(x=>x.id===id)||MINIS.find(x=>x.id===id), cuantos=()=>TUTS.filter(x=>hechos.has(x.id)).length, pTut=$('[data-p="Tut"]'), F=$(".fic");
  const CASA={e:$(".ap"),a:112,x:0,y:8,lado:1,k:1};
  let hechos=new Set(), pag="Tut", capa, fichaDe="", tHoja=0, banco=TT_BANCOS[0], hoja=null, gx=0;
  try{ hechos=new Set((JSON.parse(localStorage.getItem(TT_HECHOS))||[]).filter(cual)); }catch(e){}
  const apunta=id=>{ hechos.add(id);try{ localStorage.setItem(TT_HECHOS,JSON.stringify([...hechos])); }catch(e){} };
  /* pantallas de prueba: React, con las clases y los trozos de la app */
  const raices=new Map(), pinta=(donde_,el)=>{ let r=raices.get(donde_);if(!r)raices.set(donde_,r=ReactDOM.createRoot(donde_,{identifierPrefix:"tt"+raices.size}));ReactDOM.flushSync(()=>r.render(el)); };
  const E=React.createElement, app=s=>document.querySelector(s);
  const bancos=(f,ya)=>pinta($('[data-p="Bancos"]'),E(TtBancos,{f,ya,banco}));
  const ir=p=>{ pag=p;if(p==="Plan"||p==="Todos")P.entra(p);else P.cierra();D.entra(p);$$(".pag").forEach(e=>e.classList.toggle("on",e.dataset.p===p));if(p==="Inicio"){ d().goTab(0);const n=app(".botnav");if(n)n.classList.remove("botnav-hidden");let e=circulo();for(;e&&e!==document.body;e=e.parentElement)if(e.scrollTop)e.scrollTop=0;window.scrollTo(0,0); }
    if(p==="Gastos"){ $(".tt-mov").scrollTop=0;$(".tt-mov").classList.remove("corta");pinta($(".tt-mov"),E(TtGastos));barraDe(p,"gastos"); }else if(p==="Mes"){ mes(0);barraDe(p,"inicio"); } };
  const aLaVistaDe=s=>[...document.querySelectorAll(s)].find(e=>{ const x=e.getBoundingClientRect();return x.width>0&&x.left>=0&&x.right<=innerWidth+1; }), circulo=()=>aLaVistaDe(".v4-avatar"), ardilla=()=>aLaVistaDe("button.ardilla");
  /* «Gastos» con lo que va cambiando: la categoría del súper y su límite */
  let supCat="otros", limite=0;
  const gastos=v=>pinta($(".tt-mov"),E(TtGastos,{cab:1,v,sup:supCat,lim:limite}));
  const ponCat=c=>{ supCat=c;pinta($('[data-c="cat"] .sube'),E(TtFicha,{si:c})); };
  const ponLim=n=>{ limite=n;pinta($('[data-c="limite"] .sube'),E(TtLimite,{x:n})); };
  /* «Inicio» de prueba: el límite que se elige y en qué punto va. Con la tarjeta siempre a la misma altura, la pantalla no salta entre pasos. */
  let presu=900;
  const mes=f=>{ const p=$(".tt-mes0");pinta(p,E(TtMes,{x:presu,f}));p.scrollTop=0;p.scrollTop=Math.max(0,donde($(".tt-mes .v42-cycle-section"))[1]-alto()*.2); };
  const ponPresu=n=>{ presu=Math.min(3000,Math.max(100,n));pinta($('[data-c="presu"] .sube'),E(TtPresupuesto,{x:presu})); };
  /* «Usarlos»: la franja se va, la cifra cambia y se deja ver antes de acabar */
  const usa=async()=>{ if(!g.ocupa())return;const id=g.id(),vale=()=>id===g.id()&&S.viva(),f=$(".tt-mes .desp-franja");ella.toque();
    if(!quieto){ f.animate([{opacity:1},{opacity:0}],{duration:240,easing:"ease",fill:"forwards"});await espera(240);if(!vale())return; }
    mes(2);g.marca($(".tt-mes .desp"),6,26);await espera(quieto?1600:2100);if(vale())g.avanza(); };
  /* Suscripciones: `inc`, la que has marcado. `ve()` y `k`: lo que se enseña y a qué altura de la pantalla acaba como mucho. En una
     pantalla corta no cabe bajo la cabecera, que se queda fija arriba y le cortaba el título: ahí la cabecera sube con lo demás. */
  let inc="";
  const subs=(ve,k)=>{ const p=$(".tt-mov");pinta(p,E(TtSubs,ttSubs(inc)));p.scrollTop=0;p.classList.remove("corta");if(!ve)return;
    const e=ve(),c=$(".tt-subs .gx-head"),y=k()-e.offsetHeight,corta=y<donde(c)[1]+c.offsetHeight+8,r=$(".prueba");p.classList.toggle("corta",corta);
    p.scrollTop=Math.max(0,donde(e)[1]-(corta?Math.max(y,r.offsetTop+r.offsetHeight+12):y)); };
  const ponInc=n=>{ inc=n;pinta($('[data-c="incluye"] .sube'),E(TtIncluye,{si:n})); };
  const calen=()=>$(".tt-subs .cs-cal"), pregunta=()=>$('.tt-subs [data-testid="sub-pregunta"]'), incluida=()=>$(".tt-subs .cs-lista .cs-va").closest(".cs-fila"), media=()=>alto()*.52;
  /* la barra de abajo, copiada tal cual y con la pestaña que toca encendida. Cuelga de la página, que no se desplaza: se desplaza
     lo de dentro (`.tt-mov`, `.tt-mes0`). Dentro de lo que se mueve subía con ello y tapaba la fila señalada (24/12/2026). */
  const barraDe=(pagina,tour)=>barraEn($('[data-p="'+pagina+'"]'),tour);
  const barraEn=(p,tour)=>{ const v=p.querySelector(".botnav"),n=app(".botnav:not(.tt .botnav,.tt-plan .botnav)");if(v)v.remove();if(!n)return;const c=n.cloneNode(true),tabs=[...n.querySelectorAll(".botnav-tab")],i=tabs.findIndex(e=>e.dataset.tour===tour),de=tabs.findIndex(e=>e.classList.contains("active"));
    c.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));c.classList.remove("botnav-hidden");c.querySelectorAll(".botnav-tab").forEach((e,k)=>{ e.classList.toggle("active",k===i);e.removeAttribute("aria-current"); });
    const ind=c.querySelector(".botnav-ind");if(ind&&i>=0&&de>=0)ind.style.translate=(donde_x(tabs[i])-donde_x(tabs[de]))+"px 0";p.append(c); };
  const donde_x=e=>e.getBoundingClientRect().left;
  /* La hoja de Apuntar es la de verdad, con datos inventados: `ensayo` la monta sin candado ni Atrás, y la guía nunca pulsa su botón. */
  const abreApuntar=v=>{ if(!v){ const h=hoja;hoja=null;if(h)setTimeout(()=>{ h.r.unmount();h.e.remove(); },0);return; }if(hoja)return;
    const e=document.createElement("div"),r=ReactDOM.createRoot(e,{identifierPrefix:"tta"}),nada=()=>{};e.className="tt-apuntar";document.body.append(e);hoja={e,r};van=0;
    const estado={_dataVer:6,onboarded:true,budget:700,monthStartNet:0,history:[],accounts:[{id:"tt1",ent:"Banco Faro",name:"Banco Faro",type:"cuenta",balance:1820.6,role:"diario"},{id:"tt2",ent:"efectivo",name:"Efectivo",type:"efectivo",balance:40}],investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],goals:[],expenses:[],settings:{}};
    ReactDOM.flushSync(()=>r.render(E(ApuntarSheet,{open:true,ensayo:{banco:"Banco Faro"},state:estado,set:nada,onClose:nada,showToast:nada}))); };
  const abre=c=>{ if(c===capa)return;const a=capa;capa=c;if(a==="apuntar")abreApuntar(false);P.capa(c);$$(".capa").forEach(e=>e.classList.toggle("on",e.dataset.c===c));
    if(c==="apuntar")abreApuntar(true);else if(c==="elige")pinta($('[data-c="elige"] .sube'),E(TtElige,{}));else if(c==="permiso")pinta($('[data-c="permiso"] .sube'),E(TtPermiso,{banco}));
    else if(c==="cat")ponCat("otros");else if(c==="limite")ponLim(0);else if(c==="presu")ponPresu(presu);else if(c==="incluye")ponInc(""); };
  /* lo que se rellena delante de ti: teclas y concepto de la hoja de verdad */
  const hs=s=>app(".v4-exp-sheet "+s), ejemplo=()=>[t("tt_cafe"),numPadDecSep()==="."?"1.5":"1,5"];
  const tecla=c=>{ const b=[...document.querySelectorAll(".v4-exp-sheet .v4-keys button")].find(e=>e.textContent.trim()===c);if(b)b.click(); };
  const escribe=x=>{ const i=hs(".v4-ficha-concept");if(!i)return;Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),"value").set.call(i,x);i.dispatchEvent(new Event("input",{bubbles:true})); };
  const lleno=()=>{ const i=hs(".v4-ficha-concept");return i?i.value:""; };
  // `van`: teclas ya puestas. Si se pasa de paso a medio escribir, se acaba lo que falta y no se empieza otra vez.
  let van=0;
  const golpe=()=>{ if(lleno()===ejemplo()[0])return;const[c,n]=ejemplo();while(van<n.length)tecla(n[van++]);escribe(c); };
  const despacio=async vale=>{ if(lleno())return;const[c,n]=ejemplo();if(quieto)return golpe();while(van<n.length){ await espera(230);if(!vale())return;tecla(n[van++]); }for(let i=1;i<=c.length;i++){ await espera(i===1?300:95);if(!vale())return;escribe(c.slice(0,i)); } };
  const elige=(e,s)=>{ const b=e.closest&&e.closest(s);if(!b)return false;b.click();ella.toque();return true; };
  const eligeBanco=i=>{ banco=TT_BANCOS[i];pinta($('[data-c="elige"] .sube'),E(TtElige,{si:i})); };
  const alDia=async()=>{ if(!g.ocupa())return;const id=g.id();ella.toque();const s=$(".bk-rf svg");if(!quieto){ s.animate([{transform:"none"},{transform:"rotate(360deg)"}],{duration:620,easing:"ease-in-out"});await espera(560); }if(id!==g.id()||!S.viva())return;bancos(1,true);await espera(quieto?200:340);if(id===g.id()&&S.viva())g.avanza(); };
  const g=ttGuia(S,{ir,abre,barra:()=>pag==="Plan"?P.barra():pag==="Gastos"||pag==="Mes"||pag==="Cartera"?$('[data-p="'+pag+'"] .botnav'):pag==="Inicio"?app(".botnav"):null,acaba:(id,r)=>termina(id,r)});
  const dice=(id,i)=>()=>cual(id).s[i], di=k=>()=>t(k), nace=()=>{ if(!quieto)[...$$(".tt-gastos .v4-mov")].slice(0,2).forEach((e,i)=>e.animate([{opacity:0,transform:"translateY(-14px) scale(.96)"},{opacity:1,transform:"none"}],{duration:380,delay:300+i*260,fill:"backwards",easing:"cubic-bezier(.3,1.35,.5,1)"})); };
  const supermercado=()=>$('.tt-gastos .gx-cat[data-cat="super"]');
  const P=ttPlan(S,{g:()=>g,pinta,barraEn,di,dice,gastos:o=>{ pinta($(".tt-mov"),E(TtGastos,o)); }}), D=ttDinero(S,{g:()=>g,pinta,barraDe,di,dice,ardilla});
  const otroMas=()=>$('[data-p="Mes"] .botnav-fab');
  const JUEGO={
  // El recorrido de la app. Todo de prueba salvo el final, que señala a la ardilla de Inicio en su sitio.
  conoce:{puntos:6,pasos:[
   {n:0,pag:"Mes",antes:()=>{ presu=900;mes(0);$(".tt-mes0").scrollTop=0; },foco:()=>$(".tt-mes .v42-net"),m:6,r:26,t:dice("conoce",0)},
   {n:1,pag:"Mes",tocalo:1,foco:otroMas,m:8,r:40,como:"sobre",x:F=>F.x+F.w+g.talla()*.44,suelo:()=>donde($('[data-p="Mes"] .botnav'))[1]+7,t:dice("conoce",1)},
   {n:1,pag:"Inicio",capa:"apuntar",foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-amount"),hs(".v4-ficha-concept")],como:"sobre",solo:true,t:()=>tf("tt_con_cafe",{x:tf("f_cta_add",{x:""}).trim()}),
    tras:async vale=>{ await despacio(vale);if(vale())g.marca(hs(".v4-cta"),4,20); },toca:e=>e.closest(".v4-cta")?g.avanza():g.late()},
   {n:1,pag:"Mes",solo:true,t:di("tt_gasto_fin"),tras:()=>{ ella.feliz(2200);ella.colazo(); }},
   {n:2,pag:"Gastos",antes:()=>{ limite=0;gastos("cats"); },foco:()=>$(".tt-gastos .gx-cats-lista"),m:5,r:24,t:dice("conoce",2)},
   {n:3,pag:"Plan",antes:()=>P.plan("recibos",1),foco:()=>app(".tt-plan .v4-plan-tabs"),m:6,r:24,t:dice("conoce",3)},
   {n:4,pag:"Cartera",foco:()=>$('[data-p="Cartera"] .v4-card-hero'),m:6,r:28,t:dice("conoce",4)},
   {n:5,pag:"Inicio",tocalo:1,foco:ardilla,m:7,r:40,t:dice("conoce",5)}]},
  banco:{puntos:5,pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:circulo,m:7,r:40,t:di("tt_banco_0")},
   {n:1,pag:"Bancos",antes:()=>bancos(0),tocalo:1,foco:()=>$(".tt-con"),m:8,r:20,t:dice("banco",1)},
   {n:2,pag:"Bancos",capa:"elige",antes:()=>bancos(0),foco:()=>$('[data-c="elige"] .sube'),aro:()=>$(".bk-tile"),ar:20,am:3,como:"sobre",t:di("tt_banco_eliges"),toca:e=>{ const b=e.closest(".bk-tile");if(b&&b.dataset.b){ eligeBanco(+b.dataset.b);g.avanza(); }else g.late(); },va:()=>{ eligeBanco(0);g.avanza(); }},
   {n:2,pag:"Bancos",capa:"permiso",antes:()=>bancos(0),foco:()=>$('[data-c="permiso"] .sube'),aro:()=>$(".tt-dar"),ar:20,am:4,como:"sobre",solo:true,t:di("tt_banco_das"),toca:e=>e.closest(".tt-dar")?g.avanza():g.late()},
   {n:3,pag:"Bancos",antes:()=>bancos(1),tocalo:1,foco:()=>$(".bk-upd"),aro:()=>$(".bk-rf"),m:6,am:4,ar:30,t:dice("banco",3),va:alDia},
   {n:3,pag:"Gastos",antes:nace,foco:()=>[$(".tt-gastos .gx-dia-h"),...[...$$(".tt-gastos .v4-mov")].slice(0,2)],solo:true,t:di("tt_banco_entran")},
   {n:4,pag:"Bancos",antes:()=>bancos(2),foco:()=>$(".tt .bk-row")||$(".bk-row"),m:6,r:26,t:dice("banco",4)}]},
  gasto:{puntos:4,pasos:[
   {n:0,pag:"Inicio",tocalo:1,foco:()=>app(".botnav-fab"),m:8,r:40,como:"sobre",x:F=>F.x+F.w+g.talla()*.44,suelo:()=>donde(app(".botnav"))[1]+7,t:dice("gasto",0)},
   {n:1,pag:"Inicio",capa:"apuntar",foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-amount"),hs(".v4-ficha-concept")],como:"sobre",t:dice("gasto",1),tras:despacio},
   {n:2,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>hs(".v4-ficha-pay"),como:"sobre",t:dice("gasto",2),toca:e=>elige(e,".v4-ficha-pay .v4-ficha-meta-pill")?g.avanza():g.late()},
   {n:3,pag:"Inicio",capa:"apuntar",antes:golpe,foco:()=>app(".v4-exp-sheet"),aro:()=>[hs(".v4-ficha-cats"),hs(".v4-cta")],como:"sobre",t:dice("gasto",3),toca:e=>e.closest(".v4-cta")?g.avanza():elige(e,".v4-ficha-cats .v4-ficha-cat")||g.late()}]},
  sitio:{puntos:4,pasos:[
   {n:0,pag:"Gastos",antes:()=>{ supCat="otros";gastos(); },tocalo:1,foco:()=>$(".tt-gastos .v4-mov"),m:5,r:22,t:dice("sitio",0)},
   {n:1,pag:"Gastos",capa:"cat",antes:()=>{ supCat="otros";gastos(); },foco:()=>$('[data-c="cat"] .sube'),aro:()=>[$('[data-c="cat"] .v4-ficha-cat-title'),$('[data-c="cat"] .v4-ficha-cats')],como:"sobre",t:dice("sitio",1),
    toca:e=>{ const b=e.closest(".v4-ficha-cat");if(b){ ponCat(b.dataset.testid.split("-").pop());return g.marca($(".tt-hoja .v4-ficha-done"),5,18); }e.closest(".v4-ficha-done")&&supCat!=="otros"?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:2,pag:"Gastos",antes:()=>{ if(supCat==="otros")supCat="super";gastos(); },foco:()=>$(".tt-gastos .v4-mov"),m:5,r:22,t:dice("sitio",2)},
   {n:3,pag:"Gastos",antes:()=>{ supCat="super";gastos(); },tocalo:1,foco:()=>$('.tt-gastos [data-gx-tab="cats"]'),m:6,r:20,t:dice("sitio",3)},
   {n:3,pag:"Gastos",antes:()=>{ limite=0;gastos("cats"); },foco:supermercado,m:4,r:20,solo:true,manten:1,t:()=>tf("tt_sitio_manten",{x:catName("super")}),toca:e=>e.closest(".gx-cat")===supermercado()?g.avanza():g.late()},
   {n:3,pag:"Gastos",capa:"limite",antes:()=>gastos("cats"),foco:()=>$('[data-c="limite"] .sube'),aro:()=>$('[data-c="limite"] .ask-chips'),ar:20,am:5,como:"sobre",solo:true,t:()=>tf("tt_sitio_cuanto",{x:t("save")}),
    toca:e=>{ const b=e.closest(".chip");if(b){ ponLim(+b.dataset.n);return g.marca($('[data-c="limite"] .tt-ok'),4,18); }e.closest(".tt-ok")&&limite?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:3,pag:"Gastos",antes:()=>{ limite=limite||200;gastos("cats"); },foco:supermercado,m:4,r:20,solo:true,t:di("tt_sitio_ya")}]},
  despensa:{puntos:4,pasos:[
   {n:0,pag:"Mes",antes:()=>{ presu=900;mes(0); },tocalo:1,foco:()=>$(".tt-mes .desp"),m:6,r:28,t:()=>tf("tt_desp_toca",{x:t("v42_this_month")})},
   {n:0,pag:"Mes",capa:"presu",foco:()=>$('[data-c="presu"] .sube'),aro:()=>$('[data-c="presu"] .v4-ob-stepper'),como:"sobre",solo:true,t:()=>tf("tt_desp_pon",{x:t("save")}),
    toca:e=>{ const b=e.closest("[data-d]");if(b){ ponPresu(presu+ +b.dataset.d);return ella.toque(); }e.closest(".v4-cta")?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:1,pag:"Mes",antes:()=>mes(0),foco:()=>$(".tt-mes .v4-budget-txt"),m:9,r:18,t:dice("despensa",1)},
   {n:2,pag:"Mes",antes:()=>mes(1),foco:()=>$(".tt-mes .desp"),m:6,r:26,t:dice("despensa",2)},
   {n:3,pag:"Mes",antes:()=>mes(1),foco:()=>$(".tt-mes .desp"),aro:()=>$(".tt-mes .desp-franja .btn"),m:6,r:26,am:4,ar:22,t:dice("despensa",3),toca:e=>e.closest(".desp-franja .btn")?usa():g.late(),va:usa}]},
  subs:{puntos:5,trae:()=>trozoCarga("calendario-subs.js","CalendarioSubs"),pasos:[
   {n:0,pag:"Gastos",antes:()=>{ inc="";subs(calen,()=>g.fondo()-120-g.talla()*.72); },foco:calen,m:5,r:24,t:di("tt_subs_aqui")},
   {n:1,pag:"Gastos",antes:()=>{ inc="";subs(); },foco:()=>[$(".tt-subs .gx-num"),$(".tt-subs .gx-status")],m:6,r:22,t:di("tt_subs_paga")},
   {n:2,pag:"Gastos",antes:()=>{ inc="";subs(pregunta,media); },tocalo:1,foco:pregunta,m:5,r:24,t:dice("subs",2)},
   {n:3,pag:"Gastos",capa:"incluye",antes:()=>{ if(!pregunta())subs(pregunta,media); },foco:()=>$('[data-c="incluye"] .sube'),aro:()=>$('[data-c="incluye"] .cs-pill'),ar:25,como:"sobre",solo:true,t:()=>tf("tt_subs_marca",{y:TT_INCLUIDAS[0],x:t("save")}),
    toca:e=>{ const b=e.closest(".cs-pill");if(b){ ponInc(b.textContent);return g.marca($('[data-c="incluye"] .cs-btn.p'),4,20); }e.closest(".cs-btn.p")&&inc?g.avanza():g.late(); },va:()=>g.avanza()},
   {n:4,pag:"Gastos",antes:()=>{ inc=inc||TT_INCLUIDAS[0];subs(incluida,media); },foco:incluida,m:5,r:24,t:di("tt_subs_ya")}]}};
  Object.assign(JUEGO,P.juego,D.juego);
  /* La primera vez en Fuvy: los mismos pasos entre un saludo y qué hacer después. */
  const estreno=()=>({puntos:6,pasos:[
   {pag:"Inicio",t:di("tt_con_hola"),b:()=>[[t("tt_con_si"),()=>g.avanza()],[t("tt_con_no"),()=>g.termina({salta:true})]],tras:()=>{ ella.saluda();ella.menea(); }},
   ...JUEGO.conoce.pasos,
   {pag:"Inicio",t:di("tt_con_fin"),b:()=>[[t("tt_ver"),()=>g.termina({hecho:true,sigue:"banco"})],[t("tt_con_no"),()=>g.termina({hecho:true})]],tras:()=>{ apunta("conoce");confeti();ella.voltereta(); }}]});
  const dib=x=>`<span class="dib"><svg viewBox="0 0 160 98" aria-hidden="true">${TT_DIB[x.id]}</svg></span>`;
  $(".grupos").innerHTML=[...new Set(TUTS.map(x=>x.g))].map(q=>{ const l=TUTS.filter(x=>x.g===q);return`<h2 class="grupo">${q}</h2><div class="rej">${l.map((x,i)=>`<button type="button" class="tu${l.length%2&&i===l.length-1?" ancha":""}" data-tu="${x.id}" style="--k:var(--${x.k})">${dib(x)}<b>${x.n}</b><em>${tf("tt_pasos",{n:JUEGO[x.id]?JUEGO[x.id].puntos:x.s.length})}</em><span class="pil"></span><span class="hec">✓ ${t("tt_hecho")}</span></button>`).join("")}</div>`; }).join("");
  const refresca=()=>{ $$(".tu").forEach(e=>{ const v=hechos.has(e.dataset.tu);e.classList.toggle("hecho",v);e.querySelector(".pil").textContent=t(v?"tt_repetir":"tt_empezar");e.querySelector(".hec").toggleAttribute("hidden",!v); });const n=cuantos();$(".avan span").textContent=tf("tt_avance",{n,m:TUTS.length});$(".avan i").style.transform=`scaleX(${n/TUTS.length})`; };
  const tarjeta=id=>$(`[data-tu="${id}"]`);
  /* vuelves a la sección con su tarjeta a la vista */
  const aLaVista=id=>{ const e=tarjeta(id),y0=donde(e)[1]+pTut.scrollTop;pTut.scrollTop=y0+e.offsetHeight+20>alto()?y0-alto()*.42:0; };
  /* a su sitio; si ha quedado fuera de la vista, ya está allí sentada: nunca cruza la pantalla corriendo */
  const aCasa=async o=>{ ella.baja(120);const y=donde(CASA.e)[1];if(y<0){ ella.pon(CASA);return true; }return ella.ve(CASA,o); };
  /* celebrar al volver: corto, y distinto en cada uno */
  const fiesta={conoce:()=>{ corro(["🏠","💶","🌰"]);ella.voltereta(); },banco:()=>{ corro(["💳","🏦","💶"]);ella.voltereta(); },gasto:()=>{ corro(["☕","🛒","🚌"]);ella.saltitos(); },sitio:()=>{ corro(["🧥","🍻","💊"]);ella.colazo(); },despensa:()=>{ corro(["🌰","🛒","💶"]);ella.voltereta(); },subs:()=>{ corro(["🎬","🎵","☁️"]);ella.saltitos(); },
   recibos:()=>{ corro(["💡","💧","📱"]);ella.saltitos(); },deuda:()=>{ confeti();ella.voltereta(); },meta:()=>{ corro(["✈️","🎯","🏖️"]);ella.saltitos(); },
   inver:()=>{ corro(["📈","🪙","📊"]);ella.colazo(); },pregunta:()=>{ ella.saluda();ella.feliz(1700);ella.menea(); }};
  const premia=async(id,entra)=>{ const nuevo=!hechos.has(id),e=tarjeta(id),k=++gx;refresca();aLaVista(id);const llega=await aCasa({alto:entra?44:30});if(!S.viva())return;apunta(id);if(k!==gx||g.activo())return;refresca();if(!llega||pag!=="Tut")return;
    if(!quieto)e.animate([{transform:"none"},{transform:"scale(1.045)",offset:.4},{transform:"none"}],{duration:480,easing:"ease-in-out"});if(entra&&fiesta[id])fiesta[id]();else ella.colazo();if(nuevo&&cuantos()===TUTS.length)confeti();
    if(entra&&id==="gasto")d().showToast(t("tt_gasto_fin")); };
  /* una capa puesta: lo de debajo no se lee ni se tabula */
  const modo=m=>{ avisa(m);document.documentElement.classList.toggle("tt-guia",m==="guia");pTut.inert=!!m; };
  const empieza=async(id,q)=>{ const k=++gx,j=JUEGO[id];
    // Lo que va aparte se pide antes de salir de aquí: si no llega, se dice por qué y sigues donde estabas. Con la actualización
    // a medias hay red de sobra: «sin conexión» mandaba a mirar el wifi, y lo que toca es reintentar.
    if(j.trae){ try{ await j.trae(); }catch(e){ if(S.viva()&&k===gx){ if(e.medias)trozoFalta(e,()=>{ if(S.viva()&&k===gx)empieza(id,q); });else d().showToast(t("err_offline")); }return; }if(!S.viva()||k!==gx)return; }
    modo("guia");abre(undefined);ella.para();g.empieza(id,j,q); };
  /* su botón de Inicio: de ahí sale la primera vez y ahí vuelve */
  const enBoton=()=>{ const e=ardilla();if(!e)return{a:90,x:ancho()/2-45,y:-140,lado:1};const [x,y,w]=ahora(e);return{a:w,x,y,lado:1}; };
  let primera=!!d().primera;
  const termina=(id,r)=>{ if(primera){ primera=false;d().alVerlo();if(!r.sigue){ if(!hechos.has("conoce"))d().showToast(t("tt_con_salta"));ir("Inicio");return ella.ve(enBoton(),{alto:40}).then(()=>{ if(S.viva())d().onClose(); }); }modo("");ir("Tut");refresca();return empieza(r.sigue); }
    modo("");ir("Tut");
    // Un pequeño vuelve a la hoja de la que salió, con su marca puesta y a la vista.
    const madre=cual(id).madre;if(madre){ if(r.hecho)apunta(id);refresca();aLaVista(madre);ficha(madre,id);if(r.hecho&&!quieto)ella.colazo();return; }if(r.hecho)return premia(id,true);refresca();aLaVista(id);ficha(id); };
  /* dos toques seguidos no abren ni cierran lo que hay debajo */
  const doble=()=>performance.now()-tHoja<350;
  /* la hoja de cada uno: ella se sienta en el borde y mira los pasos. Cada paso se toca */
  const ficha=(id,mini)=>{ const x=cual(id),j=!!JUEGO[id];gx++;fichaDe=id;tHoja=performance.now();F.style.cssText=S.vuelo.style.cssText="";F.setAttribute("aria-label",x.n);
    F.innerHTML=`<i class="asa"></i><div style="--k:var(--${x.k})">${dib(x)}</div><h1 tabindex="-1">${x.n}</h1><p class="q">${x.q}</p>${j?`<p class="tq">${t("tt_toca")}</p>`:""}<ol>${x.s.map((s,i)=>j?`<li class="to"><button type="button" data-paso="${i}"><i>${i+1}</i><span>${s}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></li>`:`<li><i>${i+1}</i><span>${s}</span></li>`).join("")}</ol>${x.mas?`<h2 class="ade">${t("tt_ademas")}</h2>${x.mas.map(y=>`<button type="button" class="peq${hechos.has(y.id)?" ya":""}" data-mini="${y.id}"${hechos.has(y.id)?` aria-label="${y.n} ${t("tt_hecho")}"`:""}><i aria-hidden="true">✓</i><span>${y.n}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`).join("")}`:""}<div class="pie"><button type="button" class="btn pri" data-ver>${j?t(hechos.has(id)?"tt_otra":"tt_ver"):t("tt_c_vale")}</button>${j?`<button type="button" class="btn nada" data-no>${t("tt_cerrar")}</button>`:""}</div>`;
    modo("ficha");abre("ficha");const b=F.querySelector(".dib"),s=F.scrollHeight-F.clientHeight;if(s>0&&s<=44)b.style.height=Math.max(48,b.offsetHeight-s)+"px";const m=mini&&F.querySelector(`[data-mini="${mini}"]`);F.scrollTop=m?F.scrollHeight:0;(m||F.querySelector("h1")).focus({preventScroll:true});
    const y=alto()-F.offsetHeight,a=Math.min(98,Math.floor(y/1.075));ella.baja();ella.ve({a,x:ancho()-26-a,y:y+4-.93*a,lado:1},{alto:36}).then(v=>{ if(v&&S.viva()&&capa==="ficha"){ ella.mira(ancho()*.3,y+190);ella.menea(); } }); };
  /* q: "ver" (el botón verde), el número de un paso, o nada para cerrar */
  const cierraFicha=q=>{ if(doble())return;tHoja=performance.now();const id=fichaDe,j=JUEGO[id];if(JUEGO[q]&&cual(q).madre===id)return empieza(q);if(j&&q==="ver")return empieza(id);if(j&&q!==undefined)return empieza(id,{suelto:true,desde:j.pasos.findIndex(p=>p.n===q)});
    modo("");abre(undefined);const e=tarjeta(id);if(e)e.focus({preventScroll:true});return q?premia(id):aCasa({alto:30}); };
  raiz.addEventListener("click",ev=>{ const b=ev.target.closest("button,.velo");if(!b||g.activo())return;
    if(b.closest('[data-c="ficha"]')){ if(b.dataset.paso)cierraFicha(+b.dataset.paso);else if(b.dataset.mini)cierraFicha(b.dataset.mini);else if(b.hasAttribute("data-ver"))cierraFicha("ver");else cierraFicha();return; }
    if(b.dataset.tu){ if(doble())return;tHoja=performance.now();return hechos.has(b.dataset.tu)||!JUEGO[b.dataset.tu]?(tHoja=0,ficha(b.dataset.tu)):empieza(b.dataset.tu); }
    if(b.closest(".barra-t"))fuera(); });
  // Con un aviso de la app encima, Escape y el tabulador son suyos.
  const tecl=ev=>{ if(g.activo()||ev.isComposing||document.querySelector(".askback"))return;if(ev.key==="Escape"){ ev.preventDefault();ev.stopPropagation();capa==="ficha"?cierraFicha():fuera(); }else if(ev.key==="Tab")mcTabTrap(ev,capa==="ficha"?F:pTut); };
  document.addEventListener("keydown",tecl,true);
  /* La hoja, bajada con el dedo: ella va sentada en su borde. Al soltarla para irse, el velo se va a la vez que la hoja. */
  const baja=()=>{ if(capa!=="ficha")return;ella.para();S.vuelo.style.cssText="";tHoja=0;cierraFicha(); };
  const sigueDedo=()=>{ if(capa!=="ficha")return;const a=F.style,b=S.vuelo.style;if(a.transform.includes("110%"))return baja();b.transition=F.classList.contains("dragging")?"none":a.transition;b.transform=a.transform; };
  refresca();
  if(primera){ ella.pon(enBoton());modo("guia");g.empieza("conoce",estreno()); }
  else{ ir("Tut");ella.pon(CASA);$(".barra-t h1").focus({preventScroll:true});ella.menea(); }
  return { atras(){ if(g.activo())g.termina({salta:true});else if(capa==="ficha")cierraFicha(); },baja,sigueDedo,hoja:F,
    fin(){ g.fin();document.removeEventListener("keydown",tecl,true);document.documentElement.classList.remove("tt-guia");abreApuntar(false);P.fin();const l=[...raices.values()];setTimeout(()=>l.forEach(r=>r.unmount()),0); } };
}
function TutorialesHoja(props){
  const raiz=useRef(null), vivo=useRef(null), datos=useRef(null);
  const [clave,setClave]=useState("");
  datos.current=props;
  const hoja=useSheetSwipe(clave==="ficha",function(){ vivo.current.baja(); },{nativeScroll:true,soloVelo:true});
  // Solo con la lista a la vista: en una guía el dedo es de la app que se enseña, y con una hoja puesta, de la hoja.
  const lado=useEdgePageClose(true,function(){ datos.current.onClose(); },clave==="",raiz,{plainScroll:true,opaca:true});
  useEffect(function(){
    ttEstilo();
    raiz.current.innerHTML=ttPaginaHtml();
    const S=ttEscena(raiz.current), h=ttTutoriales(S,function(){ return datos.current; },setClave,lado.close);
    vivo.current=h;hoja.sheetRef.current=h.hoja;
    return function(){ h.fin(); S.fin(); };
  },[]);
  useBackClose(true,lado.close);
  useBackClose(!!clave,function(){ vivo.current.atras(); },clave);
  const toques={};
  ["onTouchStart","onTouchMove","onTouchEnd","onTouchCancel"].forEach(function(k){
    toques[k]=function(e){ const h=vivo.current; if(clave!=="ficha"||!h.hoja.contains(e.target)) return; hoja.sheetTouch[k](e); h.sigueDedo(); };
  });
  return ReactDOM.createPortal(React.createElement("div",Object.assign(toques,{className:"tt tt-tut",ref:raiz,role:"dialog","aria-modal":"true","aria-label":t("tt_tit")})),document.body);
}
