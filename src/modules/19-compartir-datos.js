/* COMPARTIR CARTERA CON OTRO CORREO (P4 de docs/ios/CARTERA-COMPARTIDA.md, 05/12/2026).
   La hoja de Ajustes para invitar, unirse, ver con quién se comparte y salir. Sus padres entran cada
   uno con SU correo y ven las mismas cuentas: quien invita sigue con su cartera y la otra persona
   pasa a trabajar sobre ella.

   - Todo va por las RPC de la 0035 que ya envuelve `cloud` (00-core): `createDataInvite`,
     `joinDataShare`, `leaveDataShare`, `kickDataMember` (en CLOUD_WRITES) y la lectura
     `dataMembers`. Devuelven `{ok, code}`: los `code` se traducen aquí a frases sin jerga.
   - Sin la 0035 en el servidor (RPC o tabla que no existe) la hoja lo dice y no toca nada.
   - Unirse o salir cambia de quién es la cartera que se ve. NO se apunta el dueño nuevo aquí: se
     recarga la app y la pregunta de arranque (`datosPregunta`, 11-app-main) ve que la respuesta
     cambió y baja la otra cartera como un inicio de sesión, sin mezclar lo local (la puerta común
     `mcApartarSiAjeno` / `mcLocalEsDeDatos`). Si se apuntara antes de recargar, al salir se bajaría
     la cartera propia con el estado de la otra delante. */

// Servidor sin la 0035: función o tabla que no existen.
function cdSinServidor(e){
  if(!e) return false;
  const c=String(e.code||""),st=Number(e.status),m=String(e.message||"");
  return c==="PGRST202"||c==="PGRST205"||c==="42883"||c==="42P01"||st===404
    ||/could not find the (function|table)|schema cache|does not exist/i.test(m);
}
// Lo que contesta el servidor con `ok:false`, en palabras de la app.
function cdMotivo(r){
  const c=r&&r.code;
  return c==="invalid_code"?"cd_code_bad":c==="too_many_attempts"?"cd_wait":c==="already_member"?"cd_already"
    :c==="owner_with_members"?"cd_owner_members":c==="client_outdated"?"cd_update":"cd_err";
}
// El código en grupos de cuatro para leerlo en voz alta; al unirse se quitan los espacios.
function cdCodigoVer(c){ return String(c||"").replace(/(.{4})(?=.)/g,"$1 "); }
function cdCodigoLimpio(c){ return String(c||"").replace(/[^A-Za-z0-9]/g,"").toUpperCase(); }
function cdFecha(iso, conHora){
  const d=new Date(iso);
  if(!isFinite(d.getTime())) return "";
  return conHora?d.toLocaleString(loc(),{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})
    :d.toLocaleDateString(loc(),{day:"numeric",month:"short"});
}
/* Quién soy en esto, con las filas que la RLS deja ver: el miembro ve la suya y el titular las de
   sus miembros. Sin filas, nadie comparte nada conmigo. */
function cdRol(filas, me){
  const mia=(filas||[]).find(function(f){ return f&&f.member_id===me; });
  if(mia) return { rol:"miembro", desde:mia.joined_at||null, miembros:[] };
  const otros=(filas||[]).filter(function(f){ return f&&f.owner_id===me&&f.member_id&&f.member_id!==me; });
  return { rol:otros.length?"titular":"solo", desde:null, miembros:otros };
}

function CompartirDatosSheet({uid, state, showToast, onClose}){
  const swipe=useSheetSwipe(true, onClose,{closeMs:320,snapMs:300,closeEase:"cubic-bezier(.22,1,.36,1)",snapEase:"cubic-bezier(.22,1,.36,1)"});
  useBackClose(true, swipe.close);
  const titleRef=useRef(null), titleId=React.useId();
  // fase: cargando | listo | falta (sin 0035) | error (sin red al leer)
  const [fase,setFase]=useState("cargando");
  const [info,setInfo]=useState({rol:"solo",desde:null,miembros:[]});
  const [me,setMe]=useState(null);
  const [busy,setBusy]=useState(false);
  const [invite,setInvite]=useState(null);
  const [unir,setUnir]=useState(false);
  const [codigo,setCodigo]=useState("");
  const [aviso,setAviso]=useState(null);
  const vivo=useRef(true);
  useEffect(function(){ vivo.current=true; return function(){ vivo.current=false; }; },[]);
  useEffect(function(){ if(titleRef.current) titleRef.current.focus({preventScroll:true}); },[]);

  const leer=function(){
    setFase("cargando");
    return cloud.session().then(function(s){
      const yo=s&&s.user&&s.user.id;
      if(!yo) throw new Error("sin sesión");
      return (typeof cloud.dataMembers==="function"?cloud.dataMembers():Promise.resolve([])).then(function(filas){
        if(!vivo.current) return;
        setMe(yo); setInfo(cdRol(filas,yo)); setFase("listo");
      });
    }).catch(function(e){ if(vivo.current) setFase(cdSinServidor(e)?"falta":"error"); });
  };
  useEffect(function(){ leer(); },[uid]);

  const fallo=function(e){
    if(!vivo.current) return;
    if(cdSinServidor(e)){ setFase("falta"); return; }
    setAviso(errTxt(e,"cd_err"));
  };
  // Unirse o salir: otra cartera. Se recarga y el arranque la baja como un inicio de sesión.
  const cambiar=function(msg){
    showToast(msg);
    swipe.close();
    setTimeout(function(){ try{ location.reload(); }catch(e){} },800);
  };

  const invitar=function(){
    setBusy(true); setAviso(null);
    cloud.createDataInvite().then(function(r){
      if(!vivo.current) return;
      if(r&&r.ok&&r.invite_code){ setInvite({code:String(r.invite_code),until:r.expires_at||null}); setUnir(false); return; }
      setAviso(t(cdMotivo(r)));
    }).catch(fallo).finally(function(){ if(vivo.current) setBusy(false); });
  };
  const copiar=function(){
    if(!invite) return;
    try{
      if(navigator.clipboard&&navigator.clipboard.writeText)
        navigator.clipboard.writeText(invite.code).then(function(){ showToast(t("cd_copied")); },function(){});
    }catch(e){}
  };
  const compartir=function(){
    if(!invite||!navigator.share) return;
    navigator.share({text:tf("cd_share_txt",{c:cdCodigoVer(invite.code)})}).catch(function(){});
  };
  const unirse=function(){
    const c=cdCodigoLimpio(codigo);
    // Los códigos son de 16; con menos de 12 el servidor ni lo mira: se avisa sin preguntarle.
    if(c.length<12){ setAviso(t("cd_code_short")); return; }
    setAviso(null);
    askConfirm({ title:t("cd_join_q"), sub:t("cd_join_sub"), ok:t("cd_join") }).then(function(yes){
      if(!yes||!vivo.current) return;
      setBusy(true);
      // Antes de cambiar, copia de lo propio (§6). Si no sale se sigue: unirse no borra nada suyo.
      const copia=me&&state&&typeof cloud.backupState==="function"?Promise.resolve().then(function(){ return cloud.backupState(me,state); }).catch(function(){}):Promise.resolve();
      copia.then(function(){ return cloud.joinDataShare(c); }).then(function(r){
        if(!vivo.current) return;
        if(r&&r.ok){ cambiar(t("cd_joined")); return; }
        setAviso(t(cdMotivo(r))); setBusy(false);
      }).catch(function(e){ fallo(e); if(vivo.current) setBusy(false); });
    });
  };
  const salir=function(){
    askConfirm({ title:t("cd_leave_q"), sub:t("cd_leave_sub"), ok:t("cd_leave_ok"), danger:true }).then(function(yes){
      if(!yes||!vivo.current) return;
      setBusy(true); setAviso(null);
      cloud.leaveDataShare().then(function(r){
        if(!vivo.current) return;
        // «No eras miembro»: ya te sacaron desde otro móvil. También toca volver a lo propio.
        if(r&&(r.ok||r.code==="not_member")){ cambiar(t("cd_left")); return; }
        setAviso(t(cdMotivo(r))); setBusy(false);
      }).catch(function(e){ fallo(e); if(vivo.current) setBusy(false); });
    });
  };
  const quitar=function(m){
    askConfirm({ title:t("cd_kick_q"), sub:t("cd_kick_sub"), ok:t("cd_kick"), danger:true }).then(function(yes){
      if(!yes||!vivo.current) return;
      setBusy(true); setAviso(null);
      cloud.kickDataMember(m.member_id).then(function(r){
        if(!vivo.current) return;
        if(r&&r.ok){ showToast(t("cd_kicked")); return leer(); }
        setAviso(t(cdMotivo(r)));
      }).catch(fallo).finally(function(){ if(vivo.current) setBusy(false); });
    });
  };

  const E=React.createElement;
  const hint=function(txt,extra){ return E("p",Object.assign({className:"hint",style:{margin:"0 0 12px",lineHeight:1.45}},extra||{}),txt); };
  const sep={marginTop:16,paddingTop:14,borderTop:"1px solid var(--line-soft)"};
  const avisoEl=aviso&&E("div",{className:"rise",role:"alert","data-cd-aviso":"1",style:{marginTop:10,color:"var(--coral)",fontSize:13.5,fontWeight:650,lineHeight:1.4}},aviso);

  const codigoEl=invite&&E("div",{className:"rise","data-cd-invite":"1",style:{marginTop:4}},
    E("div",{"data-cd-code":invite.code,style:{fontFamily:"ui-monospace,SFMono-Regular,Menlo,monospace",fontSize:24,fontWeight:800,letterSpacing:".08em",
      textAlign:"center",padding:"16px 10px",borderRadius:16,background:"var(--surface-2)",border:"1px solid var(--line)",userSelect:"all",WebkitUserSelect:"all",overflowWrap:"anywhere"}},
      cdCodigoVer(invite.code)),
    invite.until&&E("div",{className:"hint",style:{textAlign:"center",marginTop:8}},tf("cd_code_until",{d:cdFecha(invite.until,true)})),
    E("div",{style:{display:"flex",gap:8,marginTop:12}},
      E("button",{type:"button",className:"btn btn-primary",style:{flex:1},onClick:copiar},t("cd_copy")),
      typeof navigator!=="undefined"&&navigator.share&&E("button",{type:"button",className:"btn btn-ghost",style:{flex:1},onClick:compartir},t("cd_share"))));

  const unirEl=E("div",{style:sep},
    !unir&&E("button",{type:"button",className:"btn btn-ghost btn-block","data-act":"cd-tengo",disabled:busy,onClick:function(){ setUnir(true); setAviso(null); }},t("cd_have_code")),
    unir&&E("div",{className:"rise"},
      E("input",{className:"af-in","data-cd-input":"1",placeholder:t("cd_code_ph"),"aria-label":t("cd_code_ph"),value:codigo,autoCapitalize:"characters",autoCorrect:"off",spellCheck:false,
        onChange:function(e){ setCodigo(e.target.value.toUpperCase()); setAviso(null); },
        onKeyDown:function(e){ if(e.key==="Enter") unirse(); },
        style:{letterSpacing:".12em",fontWeight:700,textAlign:"center"}}),
      E("button",{type:"button",className:"btn btn-primary btn-block","data-act":"cd-unirme",style:{marginTop:8},disabled:busy||!codigo.trim(),onClick:unirse},t("cd_join"))));

  let cuerpo;
  if(fase==="cargando") cuerpo=hint(t("cd_loading"));
  else if(fase==="falta") cuerpo=E("div",{className:"rise","data-cd-falta":"1"},hint(t("cd_na")),
    E("button",{type:"button",className:"btn btn-ghost btn-block",onClick:swipe.close},t("cd_close")));
  else if(fase==="error") cuerpo=E("div",{className:"rise"},hint(t("cd_load_err")),
    E("button",{type:"button",className:"btn btn-ghost btn-block",onClick:leer},t("cd_retry")));
  else if(info.rol==="miembro") cuerpo=E("div",{"data-cd-rol":"miembro"},
    hint(info.desde?tf("cd_in_since",{d:cdFecha(info.desde)}):t("cd_in"),{style:{margin:"0 0 6px",lineHeight:1.45,fontSize:14.5,color:"var(--text)"}}),
    hint(t("cd_other_phones")),
    E("button",{type:"button",className:"btn btn-ghost btn-block","data-act":"cd-salir",style:{color:"var(--coral)"},disabled:busy,onClick:salir},t("cd_leave")),
    avisoEl);
  else cuerpo=E("div",{"data-cd-rol":info.rol},
    info.rol==="titular"
      ? E("div",{"data-cd-miembros":"1",style:{marginBottom:14}},
          E("div",{className:"gm-sec-h"},t("cd_with")),
          info.miembros.map(function(m){
            return E("div",{key:m.member_id,className:"liqrow","data-cd-miembro":"1",style:{alignItems:"center",gap:8,marginTop:8}},
              E("span",{style:{minWidth:0}},
                E("span",{style:{fontWeight:700}},t("cd_member")),
                m.joined_at&&E("span",{className:"muted"}," · "+tf("cd_since",{d:cdFecha(m.joined_at)}))),
              E("button",{type:"button",className:"chip",style:{flex:"0 0 auto"},disabled:busy,onClick:function(){ quitar(m); }},t("cd_kick")));
          }))
      : hint(t("cd_intro")),
    codigoEl||E("button",{type:"button",className:"btn btn-primary btn-block","data-act":"cd-invitar",disabled:busy,onClick:invitar},
      info.rol==="titular"?t("cd_invite_more"):t("cd_invite")),
    // Con alguien dentro de mi cartera no puedo unirme a otra (el servidor lo rechaza): ni se ofrece.
    info.rol==="solo"&&unirEl,
    avisoEl);

  return ReactDOM.createPortal(
    E("div",{className:"v4-sheet-back",onClick:swipe.close},
      E("div",Object.assign({className:"v4-sheet","data-sheet":"compartir-datos",role:"dialog","aria-modal":"true","aria-labelledby":titleId,ref:swipe.sheetRef,onClick:function(e){ e.stopPropagation(); }}, swipe.sheetTouch),
        E("div",{className:"v4-sheet-handle"}),
        E("h1",{id:titleId,ref:titleRef,tabIndex:-1,className:"serif",style:{fontSize:22,fontWeight:550,margin:"0 0 10px",outline:"none"}},t("cd_title")),
        cuerpo
      )
    ), document.body);
}
