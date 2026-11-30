import {acceptSample,connectionKey,isCut,mixedSample,samples,storageKey,testingConnection} from './folha-store.js';

const key="ddm-preview-incoming-v1";
const clock=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dayInLisbon=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon"}).format(new Date());
const mixedDemo=new URLSearchParams(location.search).get("pedido")==="misto";

function editInbox(edit){
 return navigator.locks?navigator.locks.request(key,edit):edit();
}

function pendingOrders(){
 const saved=JSON.parse(localStorage.getItem(key)||"[]");
 // Earlier previews stored a single Mar Azul message.
 return Array.isArray(saved)?saved:saved?.id?[{...saved,sample:0}]:[];
}
function addSample(index,day){
 const pending=pendingOrders();
 pending.push({id:crypto.randomUUID(),day,receivedAt:Date.now(),sample:index});
 localStorage.setItem(key,JSON.stringify(pending));
}
function openMixedDemo(){
 const day=dayInLisbon();
 if(localStorage.getItem(key+"-mixed-day")===day)return;
 addSample(mixedSample,day);
 localStorage.setItem(key+"-mixed-day",day);
}
function orderCard(order){
 const sample=samples[order.sample];
 const card=document.createElement("article");
 card.className="incoming-card";
 card.dataset.incomingId=order.id;
 const received=new Date(order.receivedAt);
 const receivedTime=Number.isFinite(received.getTime())?"Recebido às "+clock.format(received):"";
 const pickupDay=order.day===dayInLisbon()?"":new Intl.DateTimeFormat("pt-PT",{day:"numeric",month:"short",timeZone:"Europe/Lisbon"}).format(new Date(order.day+"T12:00:00Z"))+" · ";
 // Sample content is fixed in the isolated review fixture.
 card.innerHTML=`<header class="incoming-meta"><span>${order.contacted?"Contactado":"Novo"} · SMS</span><small>${receivedTime}</small></header>
  <div class="incoming-title"><div><h3>${sample.name}</h3><span>Levantamento</span> <strong>${pickupDay}${sample.time}</strong></div></div>
  <div class="incoming-body">${sample.lines.length===1&&sample.lines[0].item.category==="barcas"?'<div class="incoming-boat"><img alt="" src="./barca_media.png"></div>':""}
   ${sample.lines.map(line=>`<div class="incoming-item"><strong>${line.summary}</strong><p>${line.details}</p></div>`).join("")}
   ${sample.preferred?`<p><b>Prefere</b> · ${sample.preferred.join(", ")}</p><p><b>Evitar</b> · ${sample.avoid.join(", ")}</p><p>${sample.note}</p>`:""}
   <details><summary>Ver SMS</summary><p>${sample.text}</p></details>
   ${order.contacted?`<p class="incoming-answer">Resposta simulada · «Confirmo as ${sample.time}, obrigado!»</p>`:""}
  </div>
  <div class="incoming-actions">
   <button type="button" data-decision="accept"><i aria-hidden="true">✓</i>Aceitar</button>
   <button type="button" data-decision="contact" ${order.contacted?"disabled":""}><i aria-hidden="true">☎</i>Contactar</button>
   <button type="button" data-decision="reject"><i aria-hidden="true">×</i>Recusar</button>
  </div>`;
 return card;
}

export const simulatedOrders={
 cardsFor(day){
  return pendingOrders().filter(order=>order.day===day).map(order=>orderCard(order).outerHTML);
 },
 simulate(){
  return editInbox(()=>{
   const index=mixedDemo?mixedSample:Number(localStorage.getItem(key+"-next")??mixedSample)%samples.length;
   addSample(index,dayInLisbon());
   if(!mixedDemo)localStorage.setItem(key+"-next",String((index+1)%samples.length));
  });
 },
 decide(id,decision,currentStation){
  return editInbox(()=>{
   const pending=pendingOrders(),order=pending.find(o=>o.id===id);
   if(!order)return;
   if(decision==="contact"){
    order.contacted=true;
    localStorage.setItem(key,JSON.stringify(pending));
    return;
   }
   const sample=samples[order.sample];
   const stations=decision==="accept"?acceptSample(id,order.day,sample):[];
   localStorage.setItem(key,JSON.stringify(pending.filter(o=>o.id!==id)));
   return {station:stations.includes(currentStation)?currentStation:stations[0],
    message:stations.length>1?"Pedido aceite · Peixe-Marisco e Barcas":sample.name+(decision==="accept"?" · Pedido aceite":" · Pedido recusado")};
  });
 },
 onChange(refresh){
  window.addEventListener("storage",e=>{if(e.key===key||e.key===storageKey)refresh();});
 }
};

export function teamAuth(_base,_publicKey,onChange){
 const banner=document.createElement("aside");
 banner.className="review-banner";banner.textContent="Pré-visualização · Pedidos só neste navegador";
 if(testingConnection){
  const toggle=document.createElement("button");
  toggle.type="button";
  const update=()=>{toggle.textContent=isCut()?"Restabelecer ligação":"Simular perda de ligação";};
  const changed=()=>{update();window.dispatchEvent(new Event(isCut()||!navigator.onLine?"offline":"online"));};
  toggle.onclick=()=>{
   if(isCut())localStorage.removeItem(connectionKey);
   else localStorage.setItem(connectionKey,"1");
   changed();
  };
  window.addEventListener("storage",event=>{if(event.key===connectionKey)changed();});
  update();banner.append(toggle);
 }
 document.body.prepend(banner);
 if("serviceWorker" in navigator&&window.isSecureContext)navigator.serviceWorker.register("./sw.js").catch(()=>{});
 const start=()=>onChange({access_token:"local-preview",user:{id:"local-counter-preview"}});
 if(mixedDemo)Promise.resolve(editInbox(openMixedDemo)).then(start);
 else queueMicrotask(start);
 return {reject(){}};
}
