/* EJECUTOR DEL ASISTENTE DE ÓRDENES (#938, fase 1). Va detrás del intérprete en public/asistente.js.
   Solo conoce las herramientas de HERRAMIENTAS y ninguna escribe sin el «Sí» de la tarjeta. Entre que
   se pinta la tarjeta y se pulsa puede llegar el banco o el otro móvil: `vigente` se repite sobre el
   estado que de verdad se va a cambiar, y si algo de lo enseñado es ya distinto no se toca nada. */
(function(){
  const A=globalThis.MC_ASIST, ESPERA_MS=16, VUELTAS=120;
  const di=function(x){ return x.s!=null?x.s:x.v?tf(x.k,x.v):t(x.k); };
  // La misma forma que pinta «Pregúntame». `low:false`: una orden nunca ofrece la ayuda en línea.
  const responder=function(ui,frase,mas){ ui.pinta(Object.assign({phrase:di(frase),action:null,topicIds:[],stepsId:null,low:false},mas)); };
  const di1=function(ui,k,mas){ responder(ui,{k:k},mas); };
  const por=function(l,id){ return (l||[]).find(function(o){ return o&&o.id===id; }); };
  const espera=function(listo){
    return new Promise(function(ok){ let n=0; (function mira(){ if(listo()||++n>VUELTAS) ok(); else setTimeout(mira,ESPERA_MS); })(); });
  };
  /* `paso(estadoVivo)` → {state,subir} o null. React puede ejecutar el updater después de volver de
     `set`, así que lo que sube a la nube sale de lo que se escribió, no de un cálculo aparte. */
  function escribe(paso, sube){
    let r, tarde=false;
    A.set(function(s){
      if(tarde) return s;
      try{ r=paso(s)||null; }catch(e){ r=null; }
      return r?r.state:s;
    });
    return espera(function(){ return r!==undefined; }).then(function(){
      if(r===undefined) tarde=true;   // se contesta «no he tocado nada»: que no escriba luego
      if(r&&sube&&cloud.enabled()) (r.subir||[]).forEach(function(e){ cloud[sube](e).catch(function(){}); });
      return r||null;
    });
  }

  /* ---------- Herramientas: hace(propuesta, sigue) → promesa de null (no se tocó nada) o {deshacer?} ---------- */
  function enlazar(p, sigue){
    const a=p.args, dueno=A.st.current._historyOwner;
    return escribe(function(s){ return sigue(s)?A.api.aplicaEnlace(s,a):null; },"setExpenseRecibo").then(function(r){
      // Cambiar de un recibo a otro, o quitarle el sitio a otro cargo, no tiene Deshacer en la app: aquí tampoco.
      return r&&{deshacer:a.modo==="cambiar"||a.cede?null:function(){
        return escribe(function(s){ return s._historyOwner===dueno?desenlaza(s,a):null; },"setExpenseRecibo");
      }};
    });
  }
  // Los Deshacer de «Sí, es este» y «Ya llegó» (ficha del recibo): solo si el enlace sigue como se dejó.
  function desenlaza(s, a){
    let base=s;
    if(a.modo==="enlazar"){
      const f=por(s.fixed,a.fixedId), q=f&&f.paymentProofs&&f.paymentProofs[a.y*12+a.m];
      if(!(q&&q.kind==="expense"&&q.expenseId===a.expenseId)) return null;
      base=linkFixedPayment(s,a.expenseId,null,a.y,a.m,a.today);
    }
    const d=desmarcarCargoEnlazado(base,a.expenseId,a.fixedId,s);
    return d?{state:d.state,subir:[d.e]}:base===s?null:{state:base,subir:[]};
  }
  function cuota(p, sigue){
    return escribe(function(s){
      const r=sigue(s)?marcarCuotaAMano(s,p.args.expenseId,p.args.debtId):null;
      return r&&{state:r.state,subir:[r.e]};
    },"setExpenseDeuda").then(function(r){ return r&&{}; });
  }
  /* `setCat` trae su propio `set`, así que aquí no se puede mirar dentro. Se mira justo antes y solo
     se sigue si React contestó en el acto y con el estado ya pintado: sin cambios en cola, lo
     comprobado es exactamente lo que `setCat` va a cambiar. Si no, se reintenta. */
  function recategorizar(p, sigue){
    const id=p.args.expenseId, cat=p.args.cat;
    return new Promise(function(ok){
      let n=0;
      (function prueba(){
        let visto, vale=false;
        A.set(function(s){ visto=s; vale=sigue(s); return s; });
        if(visto&&visto===A.st.current){
          if(!vale||!A.setCat){ ok(null); return; }
          A.setCat(por(visto.expenses,id),cat);
          // Este mira justo lo que dejó `setCat`: mirando la pantalla, un cambio posterior a la misma fila
          // hacía contestar «no he tocado nada» con la categoría ya escrita y subida.
          let hecho;
          A.set(function(s){ if(hecho===undefined) hecho=(por(s.expenses,id)||{}).category===cat; return s; });
          espera(function(){ return hecho!==undefined; }).then(function(){ ok(hecho?{}:null); });
        } else if(++n>VUELTAS) ok(null); else setTimeout(prueba,ESPERA_MS);
      })();
    });
  }
  // Con `tarjetaPropia` pregunta la app y escribe ella tras su «Sí»: aquí solo se abre.
  function traspaso(p){
    const x=por(A.st.current.expenses,p.args.expenseId);
    if(p.args.modo==="propio") A.traspaso(x);
    // Sin esta condición `setCat` pasaría la fila a traspaso sin preguntar.
    else if(canRecognizeWithdrawal(x,A.st.current)&&canRecognizeWithdrawal(x)) A.setCat(x,"traspaso");
    else return false;
    return true;
  }
  function crearDeuda(p, sigue){
    const id=uid(), dueno=A.st.current._historyOwner;
    let creada=null;
    return escribe(function(s){
      if(!sigue(s)) return null;
      const r=deudaNueva(Object.assign({},p.args.form,{id:id}));
      if(r.error) return null;
      const ns=deudaCrear(s,r.debt);
      if(ns===s) return null;
      creada=r.debt;
      return {state:ns};
    }).then(function(r){
      return r&&creada&&{
        abrir:"debts",
        deshacer:function(){
          return escribe(function(s){
            if(s._historyOwner!==dueno) return null;
            const cur=por(s.debts,id);
            if(!cur||JSON.stringify(cur)!==JSON.stringify(creada)) return null;
            const ns=planSyncDeleteDebt(s,id);
            return ns!==s?{state:ns}:null;
          });
        }
      };
    });
  }
  function crearMeta(p, sigue){
    const id=uid(), dueno=A.st.current._historyOwner;
    let creada=null;
    return escribe(function(s){
      if(!sigue(s)) return null;
      const g=metaNueva(Object.assign({},p.args.form,{id:id}));
      const ns=metaCrear(s,g);
      if(ns===s) return null;
      creada=g;
      return {state:ns};
    }).then(function(r){
      return r&&creada&&{
        abrir:"goals",
        deshacer:function(){
          return escribe(function(s){
            if(s._historyOwner!==dueno) return null;
            const cur=por(s.goals,id);
            if(!cur||metaTieneAportes(s,id)||JSON.stringify(cur)!==JSON.stringify(creada)) return null;
            const ns=goalSyncQuita(s,id);
            return ns!==s?{state:ns}:null;
          });
        }
      };
    });
  }
  const HERRAMIENTAS={enlazar:enlazar, cuota:cuota, recategorizar:recategorizar, traspaso:traspaso, crearDeuda:crearDeuda, crearMeta:crearMeta};
  let borrador=null, borradorDueno=null;

  function propon(p, ui){
    const n=p.herramienta, dueno=A.st.current._historyOwner;
    if(!Object.prototype.hasOwnProperty.call(HERRAMIENTAS,n)||(n==="recategorizar"||n==="traspaso")&&!(A.setCat&&A.traspaso)) return di1(ui,"as_fuera");
    const sigue=function(s){ return s._historyOwner===dueno&&!!A.api.vigente(p,s); };
    // Una opción puede pulsarse mucho después de pintarse.
    if(!sigue(A.st.current)) return di1(ui,"as_ha_cambiado");
    if(p.tarjetaPropia) return di1(ui,traspaso(p)?"as_tarjeta":"as_ha_cambiado");
    let hecho=false;
    askConfirm({title:t("as_hago"),points:p.puntos.map(function(q){ return q.map(di); }),ok:t("help_consent_yes"),cancel:t("f_no")}).then(function(si){
      if(hecho) return;
      hecho=true;
      if(si!==true){ di1(ui,"as_negacion"); return; }
      return HERRAMIENTAS[n](p,sigue).then(function(r){
        if(!r) di1(ui,"as_ha_cambiado");
        else{
          const mas={};
          if(r.abrir) mas.action=r.abrir;
          if(r.deshacer) mas.extra=botonDeshacer(r.deshacer,ui);
          di1(ui,"as_hecho",mas);
        }
      });
    });
  }
  function botonDeshacer(deshacer, ui){
    let ya=false;
    return React.createElement("button",{type:"button",className:"btn btn-ghost aely-help-cta","data-testid":"asist-deshacer",onClick:function(){
      if(ya) return; ya=true;
      deshacer().then(function(r){ di1(ui,r?"as_deshecho":"as_ha_cambiado"); });
    }},t("f_undo"));
  }
  function botonCancelar(ui){
    return React.createElement("button",{type:"button",className:"btn btn-ghost aely-help-cta","data-testid":"asist-cancelar",onClick:function(){
      borrador=null; borradorDueno=null;
      di1(ui,"as_cancelado");
    }},t("fj_cancel"));
  }
  function trata(r, ui, dueno){
    if(r.borrador){ borrador=r.borrador; borradorDueno=dueno; }
    else{ borrador=null; borradorDueno=null; }
    if(r.propuesta){ propon(r.propuesta,ui); return; }
    const mas={};
    // El alta de recibos es un formulario de su pantalla: se ofrece el botón que lleva allí.
    if(r.abrir) mas.action=r.abrir==="meta"?"goals":"receipts";
    if(r.borrador) mas.extra=botonCancelar(ui);
    if(r.opciones) mas.extra=React.createElement("div",{className:"aely-help-topics","data-testid":"asist-opciones"},r.opciones.map(function(o,i){
      return React.createElement("button",{key:i,type:"button",className:"rchip aely-help-topic",onClick:function(){ trata(o.respuesta,ui,dueno); }},o.etiqueta);
    }));
    if(r.filas) mas.extra=React.createElement("ul",{className:"hint aely-help-steps","data-testid":"asist-filas"},r.filas.map(function(x){
      return React.createElement("li",{key:x.id},(x.entra?"+":"")+x.texto);
    }));
    responder(ui,r.frase,mas);
  }
  A.api.limpia=function(){ borrador=null; borradorDueno=null; };
  /* → true si la frase era cosa suya (contesta por `ui.pinta`); false: que conteste la ayuda. */
  A.api.responde=function(texto, ui){
    const s=A.st&&A.st.current;
    if(!s||!A.set) return false;
    if(borrador&&borradorDueno!==s._historyOwner){ borrador=null; borradorDueno=null; }
    const r=A.api.interpreta(texto,s,undefined,borrador);
    if(r) trata(r,ui,s._historyOwner);
    return !!r;
  };
})();
