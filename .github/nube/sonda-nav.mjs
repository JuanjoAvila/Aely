(function(){
var C=window.__CH,seen={},mo;
var esc=function(s){return s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");};
var P=[];
Object.keys(C).forEach(function(k){["es","en","ca"].forEach(function(l){if(!C[k][l])return;var tx=C[k][l][1],names=[];if(tx.replace(/\{\w+\}/g,"").trim().length<4)return;
 var parts=tx.split(/(\{\w+\})/).map(function(p){var m=p.match(/^\{(\w+)\}$/);if(m){names.push(m[1]);return "(.{0,60}?)";}return esc(p);}).join("");
 if(/\(\.\{0,60\}\?\)$/.test(parts))parts=parts.replace(/\?\)$/,")");
 P.push({k:k,l:l,re:new RegExp("(^|[^\\wáéíóúàèòçñ])"+parts+"(?![\\wáéíóúàèòçñ])"),names:names,n:tx.length});});});
P.sort(function(a,b){return b.n-a.n;});
function med(n){var r=document.createRange();r.selectNodeContents(n);var tops=[];Array.from(r.getClientRects()).forEach(function(q){if(q.width<1)return;if(!tops.some(function(t){return Math.abs(t-q.top)<4;}))tops.push(q.top);});
 var clip=0,e=n.parentElement,i=0;while(e&&i<4){var s=getComputedStyle(e);if(s.overflowX!=="visible"&&s.overflowX!=="auto"&&s.overflowX!=="scroll"&&e.scrollWidth>e.clientWidth+1)clip=1;if(s.webkitLineClamp!=="none"&&e.scrollHeight>e.clientHeight+2)clip=1;if(e.tagName==="BUTTON")break;e=e.parentElement;i++;}
 var b=r.getBoundingClientRect();if(b.right>innerWidth+1&&b.left<innerWidth-5&&b.left>=0){var x=n.parentElement,sc=0;while(x){var o=getComputedStyle(x).overflowX;if(o==="auto"||o==="scroll"){sc=1;break;}x=x.parentElement;}if(!sc)clip=1;}
 return [tops.length,clip];}
function scan(){if(!document.body)return;var w=document.createTreeWalker(document.body,4),n,out=[],list=[];while(n=w.nextNode()){if(n.nodeValue.trim().length>3&&!/SCRIPT|STYLE/.test(n.parentElement.tagName))list.push(n);}
 list.forEach(function(n){var v=n.nodeValue,m,p;for(var i=0;i<P.length;i++){if(m=v.match(P[i].re)){p=P[i];break;}}if(!p)return;
  var e=n.parentElement,id=p.k+"|"+e.tagName+"."+String(e.className).slice(0,40)+"|"+v;if(seen[id])return;var bb=e.getBoundingClientRect();if(bb.width<2||bb.left<-5||bb.left>innerWidth)return;seen[id]=1;
  var vals={};p.names.forEach(function(q,i){vals[q]=m[i+2];});
  var fill=function(t){return v.replace(m[0],m[1]+t.replace(/\{(\w+)\}/g,function(_,q){return vals[q]==null?"":vals[q];}));};
  var res={};["es","en","ca"].forEach(function(l){if(!C[p.k][l])return;n.nodeValue=fill(C[p.k][l][0]);var a=med(n);n.nodeValue=fill(C[p.k][l][1]);var b=med(n);res[l]=[a,b,n.nodeValue];});n.nodeValue=v;
  var bt=e.closest("button,[role=button],.chip");out.push({k:p.k,l:p.l,el:e.tagName+"."+e.className,btn:bt?String(bt.className||bt.tagName):"",w:Math.round(bb.width),iw:innerWidth,fs:getComputedStyle(document.documentElement).fontSize+"/"+document.documentElement.className.slice(0,30)+"/"+(document.documentElement.style.zoom||document.body.style.zoom||""),v:v,res:res});});
 if(mo)mo.takeRecords();if(out.length){try{navigator.sendBeacon("/__sonda",JSON.stringify(out));}catch(e){}}}
var last=0,tm=null;function pide(){if(tm)return;tm=setTimeout(function(){tm=null;try{scan();}catch(e){navigator.sendBeacon("/__sonda",JSON.stringify([{err:String(e)}]));}},350);}
document.addEventListener("DOMContentLoaded",function(){mo=new MutationObserver(pide);mo.observe(document.body,{childList:true,subtree:true,characterData:true});pide();});
})();
