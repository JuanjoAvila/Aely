/* ============================================================
   INFORME DEL MES — imagen 1080×1350 (para compartir por WhatsApp/IG) con los
   colores del tema activo. Todo en el dispositivo (canvas → share/descarga).
   Fuera del index desde el 23/12/2026: la pide `shareMonthReport` (02-ui-shared), que es quien lo abre desde Inicio y Ajustes.
   ============================================================ */
function informeMes(state, tt, showToast, opt){
  opt=opt||{};
  try{
    // Paleta FIJA por tema (mismos hex que el CSS). No se lee getComputedStyle: en algunos
    // móviles el "modo oscuro automático" del navegador reescribe/oscurece las variables CSS
    // y el informe salía con textos negros ilegibles. Así los colores son deterministas.
    const PAL={
      green:{ bg:"#0B1410", surface:"#122319", line:"#1f3a2c", text:"#E8F0EA", muted:"#8FA89A", mint:"#5FD08A", coral:"#E2705F" },
      dark: { bg:"#0A0A0C", surface:"#17171B", line:"#2B2B32", text:"#ECECEF", muted:"#9A9AA4", mint:"#5FD08A", coral:"#E2705F" },
      light:{ bg:"#F3F6F3", surface:"#FFFFFF", line:"#DCE4DD", text:"#15201A", muted:"#566A5E", mint:"#2FA866", coral:"#D2563F" },
      blue: { bg:"#0A1320", surface:"#13243B", line:"#213D5C", text:"#E6EEF8", muted:"#93A8C2", mint:"#5FD08A", coral:"#E2705F" },
      cyber:{ bg:"#0A0612", surface:"#150D26", line:"#33235A", text:"#F4F0FF", muted:"#B9ACDC", mint:"#39F5A0", coral:"#FF4D7D" }
    };
    const P=PAL[(state.settings&&state.settings.theme)||"green"]||PAL.green;
    const mint=P.mint, text=P.text, muted=P.muted, surface=P.surface, line=P.line, coral=P.coral, bg=P.bg;
    const W=1080,H=1350;
    const cv=document.createElement("canvas"); cv.width=W; cv.height=H;
    const g=cv.getContext("2d");
    const round=function(x,y,w,h,r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); };
    g.fillStyle=bg; g.fillRect(0,0,W,H);
    const grad=g.createLinearGradient(0,0,0,H*0.5); grad.addColorStop(0,"rgba(95,208,138,.14)"); grad.addColorStop(1,"rgba(0,0,0,0)");
    g.fillStyle=grad; g.fillRect(0,0,W,H*0.5);
    g.textBaseline="top";
    // Mes del informe: opt (mes cerrado) o el mes en curso. Nombre de fichero igual.
    // El reloj se mira UNA vez, en el toque (`opt.nowMs`): dibujando ya en enero salía enero, o diciembre a medias.
    const ahora=opt.nowMs!=null?opt.nowMs:Date.now();
    const winStart=opt.startMs!=null?opt.startMs:inicioDeMesMs(ahora);
    const winEnd=opt.endMs!=null?opt.endMs:null;
    const labelParts=madridYmdParts(winStart+5*864e5);
    const mes=monthLong(labelParts.m-1)+" "+labelParts.y;
    const ymFile=opt.ym||labelParts.ym;
    // La ardilla va con el color del texto: es blanca en los temas oscuros y se ve también en el claro.
    let xNombre=72;
    if(ARDILLA.d){
      const caja=ARDILLA.caja.split(" "), k=52/caja[3];
      g.save(); g.translate(72,64); g.scale(k,k); g.fillStyle=text; g.fill(new Path2D(ARDILLA.d)); g.restore();
      xNombre+=Math.round(caja[2]*k)+14;
    }
    g.fillStyle=mint;  g.font="800 44px Manrope, sans-serif"; g.fillText("Fuvy", xNombre, 70);
    g.fillStyle=muted; g.font="600 34px Manrope, sans-serif"; g.fillText(mes.charAt(0).toUpperCase()+mes.slice(1), 72, 130);
    // tarjeta: gastado este mes + barra de presupuesto
    g.fillStyle=surface; round(72,210,W-144,330,28); g.fill(); g.strokeStyle=line; g.lineWidth=2; round(72,210,W-144,330,28); g.stroke();
    g.fillStyle=muted; g.font="700 27px Manrope, sans-serif"; g.fillText(t("rp_spent").toUpperCase(), 116, 252);
    // Misma cifra que Resumen/Gastos (`monthBudgetStats`), no thisMonthSpent.
    const bs=winEnd!=null?closedMonthBudgetStats(state,winStart,winEnd)
      :monthBudgetStats(state,winStart+12*864e5,null,null,null,ahora);
    // La barra mide lo mismo que Inicio y la tarjeta del mes cerrado (`limiteDeStats`, 26/10/2026).
    if(winEnd==null) bs.against=limiteDeStats(bs,state).against;
    // La cifra lleva el rótulo «Gastado»: la misma que en Gastos y el Plan (21/12/2026).
    const spentShown=bs.gastado;
    g.fillStyle=text;  g.font="700 96px Manrope, sans-serif"; g.fillText(eur0(spentShown), 112, 300);
    const bud=bs.budget!=null?bs.budget:0;
    if(bud>0){
      const ratio=Math.min(1, Math.max(0, bs.against||0)/bud);
      g.fillStyle="rgba(128,128,128,.18)"; round(116,432,W-232,26,13); g.fill();
      g.fillStyle=ratio<1?mint:coral; round(116,432,Math.max(20,(W-232)*ratio),26,13); g.fill();
      g.fillStyle=muted; g.font="600 28px Manrope, sans-serif"; g.fillText(tf("rp_of_budget",{b:eur0(bud),p:Math.round(ratio*100)}), 116, 480);
    } else if(bs.budgetReason){
      g.fillStyle=muted; g.font="600 28px Manrope, sans-serif"; g.fillText(t(bs.budgetReason),116,480);
    }
    // top 3 categorías del mes (misma ventana que bs)
    const byCat={};
    const endCap=winEnd!=null?winEnd:Infinity;
    (state.expenses||[]).forEach(function(e){
      const ms=dateMs(e.date);
      if(ms<winStart||ms>=endCap) return;
      if(!(e.amount>0) || CAT_NEUTRAS[e.category]) return;
      if(typeof expenseCountsBudget==="function" && !expenseCountsBudget(e, state)) return;
      byCat[e.category||"otros"]=(byCat[e.category||"otros"]||0)+e.amount;
    });
    const top=Object.keys(byCat).map(function(k){ return [k,byCat[k]]; }).sort(function(a,b){ return b[1]-a[1]; }).slice(0,3);
    let y=610;
    g.fillStyle=text; g.font="800 36px Manrope, sans-serif"; g.fillText(t("rp_top"), 72, y); y+=70;
    const maxV=top.length?top[0][1]:1;
    top.forEach(function(c){
      const cat=catOf(c[0]);
      g.font="600 44px Manrope, sans-serif"; g.fillStyle=text; g.fillText(cat.icon, 72, y-4);
      g.font="700 34px Manrope, sans-serif"; g.fillText(catName(c[0]), 150, y);
      g.textAlign="right"; g.fillText(eur0(c[1]), W-72, y); g.textAlign="left";
      g.fillStyle="rgba(128,128,128,.18)"; round(150,y+48,W-222-72,16,8); g.fill();
      g.fillStyle=cat.color||mint; round(150,y+48,Math.max(14,(W-222-72)*(c[1]/maxV)),16,8); g.fill();
      y+=112;
    });
    if(!top.length){ g.fillStyle=muted; g.font="600 30px Manrope, sans-serif"; g.fillText("—", 72, y); y+=80; }
    // Tarjeta de patrimonio. El delta mensual se retiró: sin foto real del día 1 era engañoso.
    const py=Math.max(y+30, 1030);
    g.fillStyle=surface; round(72,py,W-144,190,28); g.fill(); g.strokeStyle=line; round(72,py,W-144,190,28); g.stroke();
    // Falta un saldo: se dice debajo si cabe en una línea; si no cabe, o no se conoce ninguno, no va la cifra.
    const falta=saldosFaltaTexto(tt); g.font="600 26px Manrope, sans-serif";
    const cabe=falta&&g.measureText(falta).width<=W-232, ty=cabe?py-14:py;
    g.fillStyle=muted; if(cabe) g.fillText(falta, 116, ty+150);
    g.font="700 27px Manrope, sans-serif"; g.fillText(t("rp_networth").toUpperCase(), 116, ty+38);
    g.fillStyle=text;  g.font="700 64px Manrope, sans-serif"; g.fillText(falta&&(!cabe||tt.ningunSaldo)?"—":eur0(tt.netWorth), 112, ty+80);
    g.fillStyle=muted; g.font="600 26px Manrope, sans-serif"; g.fillText(t("rp_footer")+" · v"+CONFIG.APP_VERSION, 72, H-72);
    const yo=opt.toque;
    cv.toBlob(function(b){
      // Entre el dibujo y la imagen también cabe otro toque, otra pantalla u otra cartera.
      if(yo){ const va=yo.sigue(); yo.fin(); if(!va) return; }
      if(!b){ if(showToast) showToast(errTxt()); return; }
      // Con el nombre de la app de hoy: «mi-cartera-…» era el de antes de llamarse Aely (y Aely, el de antes de Fuvy).
      const fname="fuvy-informe-"+ymFile+".png";
      monthReportPreview(b, fname, mes.charAt(0).toUpperCase()+mes.slice(1), showToast, yo);
    },"image/png");
  }catch(e){ if(opt.toque) opt.toque.fin(); if(showToast) showToast(errTxt(e)); }
}
/* Primero se ENSEÑA y luego se guarda (19/11/2026: «no guarda nada; que lo enseñe primero, que
   lo guarde después y que al tocar el archivo se abra»). Antes se lanzaba directo a compartir o
   a descargar sin ver qué salía. En iOS Compartir es la acción principal y abre la hoja
   del sistema. En el navegador es una alternativa si admite compartir ficheros. */
function monthReportPreview(blob, fname, title, showToast, yo){
  const url=URL.createObjectURL(blob);
  const file=typeof File==="function"?new File([blob], fname, {type:"image/png"}):null;
  const cap=typeof window!=="undefined"&&window.Capacitor;
  const ios=cap&&cap.getPlatform&&cap.getPlatform()==="ios";
  const canShare=!!(file&&!ios&&!natPlugin()&&navigator.canShare&&navigator.canShare({files:[file]}));
  askConfirm({title:title, img:url, ok:t(ios?"rp_share":"fj_save"), cancel:t("au_close"), alt:canShare?t("rp_share"):null})
    .then(function(v){
      // La imagen ya se ha desmontado con la hoja: la URL sobra.
      setTimeout(function(){ URL.revokeObjectURL(url); },0);
      // Con la vista previa abierta se cerró la sesión o entró otra cartera: esa imagen ya no es de quien mira.
      if(v&&yo&&!yo.suya()){ if(showToast) showToast(t("rp_otra")); return; }
      if(v===true) saveMonthReport(blob, fname, showToast);
      else if(v==="alt") navigator.share({files:[file], title:"Fuvy"}).catch(function(err){
        // Cancelar el menú de compartir no es un error; que falle de verdad, sí: se guarda.
        if(err&&err.name==="AbortError") return;
        saveMonthReport(blob, fname, showToast);
      });
    });
}
/* Guardar DE VERDAD. Hasta ahora era un `<a download>` con URL `blob:`, que en la WebView de la
   APK no hace nada, y aun así se decía «guardado en Descargas» con notificación incluida: en la
   carpeta no había nada. Desde la APK 65 los bytes cruzan al nativo (saveToDownloads → MediaStore)
   y su notificación abre el fichero al tocarla. Una APK anterior no tiene cómo: se dice, no se
   finge. En el navegador, la descarga de siempre, que ahí sí funciona. */
function saveMonthReport(blob, fname, showToast){
  const say=function(m){ if(showToast) showToast(m); };
  const nat=natPlugin();
  const cap=typeof window!=="undefined"&&window.Capacitor;
  const ios=cap&&cap.getPlatform&&cap.getPlatform()==="ios";
  if(nat&&typeof nat.saveToDownloads==="function"){
    const rd=new FileReader();
    rd.onerror=function(){ say(ios?t("ios_share_error"):errTxt()); };
    rd.onload=function(){
      // Sin permiso de notificaciones (Android 13+) se guarda igual; solo falta el aviso.
      Promise.resolve(!ios&&typeof nat.ensureNotifPerm==="function"?nat.ensureNotifPerm():null).catch(function(){})
        .then(function(){
          return nat.saveToDownloads({name:fname, mime:"image/png", data:String(rd.result||""),
            title:ios?"Fuvy":t("rp_saved"), body:ios?fname:t("rp_saved_notif")});
        })
        .then(function(r){
          if(ios){ if(!(r&&r.cancelled)) say(t(r&&r.ok?"ios_shared":"ios_share_error")); return; }
          say(r&&r.inDownloads===false?t("rp_saved_app"):t("rp_saved"));
        },function(e){ say(ios?t("ios_share_error"):errTxt(e)); });
    };
    rd.readAsDataURL(blob);
    return;
  }
  if(ios||nat){ say(t(ios?"ios_share_error":"rp_need_apk")); return; }
  const u=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=u; a.download=fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); },1000);
  say(t("rp_saved"));
}
