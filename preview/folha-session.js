import {acceptSample,orderDemo,connectionKey,editPreview,isCut,mixedSample,offlineTrashDemo,openCounterDemo,openDaysDemo,openPreparationDemo,openReportDemo,samples,storageKey,testingConnection,trashDemo} from './folha-store.js';
import {putPending} from '../src/outbox.js';
import {smsUserId,smsDemo,openSmsDemo,addPreviewSms} from './sms-store.js';
import {siteLine,siteSample} from './pedido-site.js';

const key=offlineTrashDemo?"ddm-preview-caixote-incoming-v1":orderDemo?`ddm-preview-${orderDemo}-incoming-v1`:"ddm-preview-incoming-v1";
const userId=smsDemo?smsUserId:offlineTrashDemo?"local-preview-caixote-offline":orderDemo?`local-preview-${orderDemo}`:"local-counter-preview";
const clock=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dayInLisbon=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon"}).format(new Date());
const mixedDemo=new URLSearchParams(location.search).get("pedido")==="misto";
const siteDemo=orderDemo==="site";
const esc=value=>String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

function pendingOrders(){
 const saved=JSON.parse(localStorage.getItem(key)||"[]");
 // Earlier previews stored a single Mar Azul message.
 return Array.isArray(saved)?saved:saved?.id?[{...saved,sample:0}]:[];
}
function addSample(index,day){
 const pending=pendingOrders();
 pending.push({id:crypto.randomUUID(),day,receivedAt:Date.now(),...(siteDemo?{site:siteSample}:{sample:index})});
 localStorage.setItem(key,JSON.stringify(pending));
}
function openMixedDemo(){
 const day=dayInLisbon();
 if(localStorage.getItem(key+"-mixed-day")===day)return;
 addSample(mixedSample,day);
 localStorage.setItem(key+"-mixed-day",day);
}
function openTrashDemo(){
 const day=dayInLisbon();
 // Stable fixture IDs let reopening the link preserve both active and removed orders.
 for(const suffix of ["000000000001","000000000002"]){
  const id=day.replaceAll("-","")+"-0000-4000-8000-"+suffix;
  acceptSample(id,day,samples[mixedSample]);
 }
}
async function openOfflineTrashDemo(){
 const day=dayInLisbon(),marker=storageKey+"-dia";
 if(localStorage.getItem(marker)===day)return;
 localStorage.setItem(connectionKey,"1");
 const sample=samples[mixedSample];
 for(const suffix of ["000000000001","000000000002"]){
  const token=day.replaceAll("-","")+"-0000-4000-9000-"+suffix;
  await putPending(userId,"rpc/create_order",{payload:{
   customer_name:sample.name,customer_type:sample.kind,fulfilment:"recolha",business_date:day,
   scheduled_time:sample.time,source:"equipa",priority:"normal",client_token:token,
   items:sample.lines.map(line=>line.item)
  }});
 }
 localStorage.setItem(marker,day);
}
function orderCard(order){
 const sample=order.site||samples[order.sample];
 const lines=order.site?sample.lines.map(siteLine):sample.lines;
 const card=document.createElement("article");
 card.className="incoming-card";
 card.dataset.incomingId=order.id;
 const received=new Date(order.receivedAt);
 const receivedTime=Number.isFinite(received.getTime())?"Recebido às "+clock.format(received):"";
 const pickupDay=order.day===dayInLisbon()?"":new Intl.DateTimeFormat("pt-PT",{day:"numeric",month:"short",timeZone:"Europe/Lisbon"}).format(new Date(order.day+"T12:00:00Z"))+" · ";
 const state=order.contacted?(order.site?"Contacto simulado":"Contactado"):"Novo";
 card.innerHTML=`<header class="incoming-meta"><span>${state} · ${order.site?"Site":"SMS"}</span><small>${receivedTime}</small></header>
  <div class="incoming-title"><div><h3>${esc(sample.name)}</h3><span>Levantamento</span> <strong>${pickupDay}${esc(sample.time)}</strong></div></div>
  <div class="incoming-body">${sample.lines.length===1&&sample.lines[0].item.category==="barcas"?'<div class="incoming-boat"><img alt="" src="./barca_media.png"></div>':""}
   ${lines.map(line=>`<div class="incoming-item"><strong>${esc(line.summary)}</strong>${line.details?`<p>${esc(line.details)}</p>`:""}</div>`).join("")}
   ${sample.preferred?`<p><b>Prefere</b> · ${esc(sample.preferred.join(", "))}</p><p><b>Evitar</b> · ${esc(sample.avoid.join(", "))}</p><p>${esc(sample.note)}</p>`:""}
   ${order.site?"":`<details><summary>Ver SMS</summary><p>${esc(sample.text)}</p></details>`}
   ${order.contacted&&!order.site?`<p class="incoming-answer">Resposta simulada · «Confirmo as ${esc(sample.time)}, obrigado!»</p>`:""}
  </div>
  <div class="incoming-actions">
   <button type="button" data-decision="accept"><i aria-hidden="true">✓</i>Aceitar</button>
   <button type="button" data-decision="contact" ${order.contacted?"disabled":""}><i aria-hidden="true">☎</i>Contactar</button>
   <button type="button" data-decision="reject"><i aria-hidden="true">×</i>Recusar</button>
  </div>`;
 return card;
}

export const simulatedOrders={
 smsDemo,
 simulationLabel:siteDemo?"Simular pedido do site":"Simular SMS",
 simulationAction:siteDemo?"simulate-site":"simulate-sms",
 cardsFor(day){
  if(smsDemo)return [];
  return pendingOrders().filter(order=>!day||order.day===day).map(order=>orderCard(order).outerHTML);
 },
 simulate(){
  return editPreview(()=>{
   if(smsDemo)return addPreviewSms();
   if(siteDemo)return addSample(null,dayInLisbon());
   const index=mixedDemo?mixedSample:Number(localStorage.getItem(key+"-next")??mixedSample)%samples.length;
   addSample(index,dayInLisbon());
   if(!mixedDemo)localStorage.setItem(key+"-next",String((index+1)%samples.length));
  });
 },
 decide(id,decision,currentStation){
  return editPreview(()=>{
   const pending=pendingOrders(),order=pending.find(o=>o.id===id);
   if(!order)return;
   if(decision==="contact"){
    order.contacted=true;
    localStorage.setItem(key,JSON.stringify(pending));
    return;
   }
   const sample=order.site||samples[order.sample];
   const stations=decision==="accept"?acceptSample(id,order.day,sample):[];
   localStorage.setItem(key,JSON.stringify(pending.filter(o=>o.id!==id)));
   return {station:stations.includes(currentStation)?currentStation:stations[0],
    message:stations.length>1?"Pedido aceite · Peixe-Marisco e Barcas":sample.name+(decision==="accept"?" · Pedido aceite":" · Pedido recusado")};
  });
 },
 onChange(refresh){
  window.addEventListener("storage",e=>{if(e.key===storageKey||(!smsDemo&&e.key===key))refresh();});
 }
};

function addConnectionControl(banner){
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

export function teamAuth(_base,_publicKey,onChange){
 const banner=document.createElement("aside");
 banner.className="review-banner";banner.textContent="Pré-visualização · Pedidos só neste navegador";
 document.body.prepend(banner);
 if("serviceWorker" in navigator&&window.isSecureContext)navigator.serviceWorker.register("./sw.js").catch(()=>{});
 const start=()=>{
  if(testingConnection)addConnectionControl(banner);
  onChange({access_token:"local-preview",user:{id:userId}});
 };
 if(smsDemo)Promise.resolve(editPreview(openSmsDemo)).then(start);
 else if(offlineTrashDemo)Promise.resolve(editPreview(openOfflineTrashDemo)).then(start);
 else if(trashDemo)Promise.resolve(editPreview(openTrashDemo)).then(start);
 else if(siteDemo)Promise.resolve(editPreview(openMixedDemo)).then(start);
 else if(orderDemo==="dias")Promise.resolve(editPreview(()=>openDaysDemo(dayInLisbon()))).then(start);
 else if(orderDemo==="folha")Promise.resolve(editPreview(()=>openCounterDemo(dayInLisbon()))).then(start);
 else if(orderDemo==="top")Promise.resolve(editPreview(()=>openReportDemo(dayInLisbon()))).then(start);
 else if(orderDemo)Promise.resolve(editPreview(()=>openPreparationDemo(dayInLisbon()))).then(start);
 else if(mixedDemo)Promise.resolve(editPreview(openMixedDemo)).then(start);
 else queueMicrotask(start);
 return {reject(){}};
}
