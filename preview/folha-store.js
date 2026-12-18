// Only injected into the isolated review page. All reads and writes stay in this browser.
import {smsDemo,smsKey,readSmsState,readSmsPage,saveSmsState,decideSms,undoSms} from "./sms-store.js";
import {readReportPage,reportExamples} from "./mais-pedidos.js";
import {shiftDay} from "../src/datas.js";
const query=new URLSearchParams(location.search);
export const trashDemo=query.get("caixote")==="teste";
export const offlineTrashDemo=query.get("caixote")==="offline";
export const orderDemo=["ecra","dias","folha","top","repetir","preparacao"].find(scenario=>query.get(scenario)==="teste")||"";
// Start the date comparison with both days visible, respecting subsequent filter choices.
if(orderDemo==="dias"&&query.get("fila")==="todos"&&localStorage.getItem("ddm-fila-todos-os-dias")===null){
 localStorage.setItem("ddm-fila-todos-os-dias","true");
}
export const storageKey=smsDemo?smsKey:offlineTrashDemo?"ddm-preview-folhas-caixote-offline-v1":orderDemo?`ddm-preview-${orderDemo}-v1`:"ddm-preview-folhas-v1";
export const testingConnection=trashDemo||offlineTrashDemo||query.get("rede")==="teste";
export const connectionKey=offlineTrashDemo?"ddm-caixote-offline-ligacao":"ddm-preview-offline";
export const isCut=()=>testingConnection&&localStorage.getItem(connectionKey)==="1";
const discardedTokensKey=storageKey+"-tokens-retirados";
export function editPreview(work){
 return navigator.locks?navigator.locks.request("ddm-preview-write",work):work();
}
const demoContact={contact_id:"2462c668-63fd-4077-b5d4-6d0beb42cf19",kind:"restaurante",name:"Mar Azul"};
const fish={summary:"4 robalos de 1 kg cada",details:"Amanhados",item:{
 product:"Robalo",category:"peixe_fresco",quantity:4,unit:"kg",cut:"amanhado",notes:"4 peças · cerca de 1 kg por peça"
}};
const boat={summary:"Barca média",details:"5 pessoas · 100 €",item:{
 product:"Barca média",category:"barcas",quantity:1,unit:"un",people:5,budget:100,barca_size:"media",meal_type:"refeicao"
}};
// Keep the first two slots stable for pending messages saved by earlier previews.
export const samples=[
 {name:demoContact.name,kind:"restaurante",time:"18:00",lines:[fish],
  text:"Boa tarde! Para hoje às 18h, queria 4 robalos de 1 kg cada, amanhados."},
 {name:"Maria Santos",kind:"particular",time:"12:00",lines:[boat],
  text:"Uma barca de 100 € para 5 pessoas, hoje ao meio-dia. Preferimos camarão e sapateira, sem mexilhão. É para um aniversário.",
  preferred:["Camarão","Sapateira"],avoid:["Mexilhão"],note:"Refeição de aniversário"},
 {name:demoContact.name,kind:"restaurante",time:"18:00",lines:[fish,boat],
  text:"Boa tarde! Para as 18h, queria 4 robalos de 1 kg cada, amanhados, e uma barca média de 100 € para 5 pessoas. Obrigado!"}
];
export const mixedSample=samples.length-1;
function preparation(items){
 const stations=new Set(items.map(item=>item.category==="barcas"?"barcas":"bancada"));
 return {order_items:items.map((item,position)=>({...item,position})),
  station_tasks:[...stations].map(station=>({id:crypto.randomUUID(),station,status:"por_iniciar",version:0}))};
}
export function acceptSample(id,day,sample){
 const rows=JSON.parse(localStorage.getItem(storageKey)||"[]");
 const previous=rows.find(o=>o.id===id);
 if(previous)return previous.station_tasks.map(task=>task.station);
 const parts=preparation(sample.lines.map(line=>line.item));
 if(sample.delivered){
  for(const task of parts.station_tasks){task.status="pronta";task.version=1;}
 }
 rows.unshift({id,ref:"TESTE-"+(rows.length+1),customer_type:sample.kind,customer_name:sample.name,
  source:sample.source||"cliente",priority:"normal",fulfilment:"recolha",status:sample.delivered?"entregue":"ativa",history_version:sample.delivered?2:0,business_date:day,scheduled_time:sample.time,
  notes:sample.lines.length===1?sample.text:"",shellfish_preferred:sample.preferred||[],shellfish_avoid:sample.avoid||[],...parts});
 localStorage.setItem(storageKey,JSON.stringify(rows));
 return parts.station_tasks.map(task=>task.station);
}
export function openScreenDemo(day){
 const names=["Casa da Ria","Mar Azul","Joana Costa","Rui Lopes","Pátio do Mar","Ana Silva","Casa da Praia","Pedro Reis","Maré Alta","Inês Ramos"];
 const products=[
  {product:"Gamba da costa",category:"marisco_fresco",quantity:2,unit:"kg"},
  {...fish.item,notes:""},
  {product:"Dourada",category:"peixe_fresco",quantity:3,unit:"kg",cut:"amanhado"},
  {product:"Amêijoa",category:"marisco_fresco",quantity:1.5,unit:"kg"},
  {product:"Linguado",category:"peixe_fresco",quantity:2,unit:"kg"}
 ];
 names.forEach((name,index)=>{
  const id=day.replaceAll("-","")+"-0000-4000-8000-"+String(index+1).padStart(12,"0");
  const [size,label,people]=[["pequena","pequena",3],["media","média",6],["grande","grande",11]][index%3];
  const lines=[{item:products[index%products.length]},{item:{...boat.item,product:"Barca "+label,barca_size:size,people,budget:people*20}}];
  const kind=[0,1,4,6,8].includes(index)?"restaurante":"particular";
  acceptSample(id,day,{name,kind,source:"equipa",time:(14+Math.floor(index/2))+(index%2?":30":":00"),lines});
 });
}
export function openDaysDemo(today){
 const pairs=[
  [{name:"Casa da Ria",kind:"restaurante",time:"15:00",lines:[{item:{product:"Gamba da costa",category:"marisco_fresco",quantity:2,unit:"kg"}}]},
   {name:"João Costa",kind:"particular",time:"17:30",lines:[{item:{...boat.item,product:"Barca grande",barca_size:"grande",people:11,budget:220}}]}],
  [{name:demoContact.name,kind:"restaurante",time:"11:30",lines:[fish]},
   {name:"Maria Santos",kind:"particular",time:"12:00",lines:[boat]}]
 ];
 for(const day of [today,shiftDay(today,1)]){
  // The same calendar date keeps its orders when tomorrow becomes today.
  const pair=pairs[(Date.parse(day)/86400000)%2];
  pair.forEach((sample,index)=>{
   const id=day.replaceAll("-","")+"-0000-4000-8000-00000000000"+(index+1);
   acceptSample(id,day,{source:"equipa",text:"",...sample});
  });
 }
}
export function openPreparationDemo(day){
 const id=day.replaceAll("-","")+"-0000-4000-8000-000000000001";
 const delivered=orderDemo==="repetir";
 acceptSample(id,day,{name:demoContact.name,kind:"restaurante",source:"equipa",delivered,time:delivered?"12:00":"18:00",lines:[
  {item:{...fish.item,cut:"em filetes",notes:fish.item.notes+"\nPara forno"}},
  {item:{product:"Gamba da costa",category:"marisco_fresco",quantity:2,unit:"kg"}}
 ]});
}
export function openCounterDemo(day){
 const saved=JSON.parse(localStorage.getItem(storageKey)||"null");
 const contactsDemo=query.get("contactos")==="teste",marker=storageKey+"-contactos";
 if(saved&&(!contactsDemo||localStorage.getItem(marker)))return;
 const paper=document.createElement("canvas");
 paper.width=900;paper.height=160;
 const ink=paper.getContext("2d");
 ink.fillStyle="#102d3d";
 ink.font='49px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
 ink.fillText("4 robalos de 1 kg cada",28,60,840);
 ink.fillText("2 kg de gamba da costa",32,134,840);
 const yesterday=shiftDay(day,-1);
 const parts=preparation([{product:"Folha de balcão",category:"peixe_fresco",quantity:1,unit:"un"}]);
 parts.station_tasks[0].status="pronta";
 parts.station_tasks[0].version=1;
 const sample={id:crypto.randomUUID(),ref:"TESTE-1",customer_name:demoContact.name,customer_type:demoContact.kind,
  counter_contact_id:demoContact.contact_id,counter_sheet:paper.toDataURL("image/png"),counter_time_unset:false,
  business_date:yesterday,scheduled_time:"17:30",source:"equipa",priority:"normal",
  fulfilment:"recolha",status:"entregue",history_version:2,...parts};
 const rows=saved||[sample];
 if(contactsDemo){
  for(const [name,order] of [["O Farol","3 douradas amanhadas"],["Cais da Vila","4 kg de camarão"],["Pérola da Ria","6 robalos em filetes"],["Pátio do Mar","2 kg de amêijoa"]]){
   ink.clearRect(0,0,paper.width,paper.height);
   ink.fillText(order,28,76,840);
   rows.push({...sample,id:crypto.randomUUID(),ref:"TESTE-"+(rows.length+1),customer_name:name,
    counter_contact_id:crypto.randomUUID(),counter_sheet:paper.toDataURL("image/png"),
    station_tasks:[{...sample.station_tasks[0],id:crypto.randomUUID()}]});
  }
 }
 localStorage.setItem(storageKey,JSON.stringify(rows));
 if(contactsDemo)localStorage.setItem(marker,"1");
}
export function openReportDemo(day){
 const marker=storageKey+"-mes";
 if(localStorage.getItem(marker)===day.slice(0,7))return;
 const saved=JSON.parse(localStorage.getItem(storageKey)||"[]");
 const examples=reportExamples(day,preparation,demoContact);
 const ids=new Set(examples.map(row=>row.id));
 localStorage.setItem(storageKey,JSON.stringify([...saved.filter(row=>!ids.has(row.id)),...examples]));
 localStorage.setItem(marker,day.slice(0,7));
}
export async function fetch(url,options={}){
 if(isCut()||!navigator.onLine)throw new TypeError("Sem ligação.");
 return options.method==="POST"?editPreview(()=>respond(url,options)):respond(url,options);
}
function respond(url,options){
 const endpoint=new URL(url),path=endpoint.pathname.split("/").pop(),params=endpoint.searchParams;
 const smsState=smsDemo?readSmsState():null;
 const rows=smsState?smsState.orders:JSON.parse(localStorage.getItem(storageKey)||"[]");
 const body=JSON.parse(options.body||"{}");
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status});
 const save=()=>smsState?saveSmsState(smsState):localStorage.setItem(storageKey,JSON.stringify(rows));
 const eq=key=>params.get(key)?.match(/^eq\.(.+)$/)?.[1];
 if(path==="sms_inbox")return reply(readSmsPage(smsState?.messages||[],params));
 if(path==="decide_shop_sms"&&smsState)return decideSms(smsState,body,reply);
 if(path==="undo_shop_sms"&&smsState)return undoSms(smsState,body,reply);
 if(path==="counter_contacts"){
  const contacts=new Map(rows.filter(o=>o.counter_contact_id&&!o.trashed_at).map(o=>[o.counter_contact_id,{contact_id:o.counter_contact_id,kind:o.customer_type,name:o.customer_name}]));
  if(!contacts.has(demoContact.contact_id))contacts.set(demoContact.contact_id,demoContact);
  return reply([...contacts.values()].slice(Number(params.get("offset")),Number(params.get("offset"))+100));
 }
 if(path==="orders"){
  if(params.getAll("business_date").some(filter=>filter.startsWith("gte.")))return reply(readReportPage(rows,params));
  const ids=params.get("id")?.match(/^in\.\(([^)]*)\)$/);
  if(ids){
   const requested=new Set(ids[1].split(","));
   return reply(rows.filter(row=>!row.trashed_at&&requested.has(row.id))
    .map(({id,business_date,sms_inbox_id})=>({id,business_date,sms_inbox_id})));
  }
  const through=params.get("business_date")?.match(/^lte\.(.+)$/)?.[1];
  const after=params.get("id")?.match(/^gt\.(.+)$/)?.[1];
  let found=rows.filter(o=>!o.trashed_at&&["id","counter_contact_id","client_token"].every(key=>!eq(key)||eq(key)===o[key]));
  if(after)found=found.filter(o=>o.id>after);
  if(through)found=found.filter(o=>o.business_date<=through);
  else if(eq("business_date"))found=found.filter(o=>o.business_date===eq("business_date"));
  if(params.get("counter_sheet")==="not.is.null")found=found.filter(o=>o.counter_sheet!=null);
  const status=params.get("status");
  if(status?.startsWith("in.(")){
   const allowed=status.slice(4,-1).split(",");
   found=found.filter(o=>allowed.includes(o.status));
  }else if(status?.startsWith("eq."))found=found.filter(o=>o.status===eq("status"));
  if(params.has("order")){
   const sort=params.get("order").split(",").map(term=>term.split("."));
   found.sort((a,b)=>{
    for(const [key,direction] of sort){
     const diff=String(a[key]??"").localeCompare(String(b[key]??""));
     if(diff)return direction==="desc"?-diff:diff;
    }
    return 0;
   });
  }
  const offset=Number(params.get("offset"));
  const page=found.slice(offset,offset+Number(params.get("limit")||1000));
  return reply(params.get("select")==="counter_sheet"?page.map(({counter_sheet})=>({counter_sheet})):page);
 }
 const discardedTokens=JSON.parse(localStorage.getItem(discardedTokensKey)||"[]");
 if(path==="trash_order"){
  const id=body.p_order_id,token=body.p_client_token;
  if(Boolean(id)===Boolean(token))return reply({message:"Indique uma encomenda."},400);
  const original=body.p_original;
  if(original&&(!["rpc/create_order","rpc/create_counter_sheet"].includes(original.path)||original.payload?.payload?.client_token!==token)){
   return reply({message:"O pedido original não corresponde à remoção."},400);
  }
  const row=rows.find(o=>id?o.id===id:o.client_token===token);
  if(id&&!row)return reply({message:"Encomenda indisponível."},400);
  const discard=token||row?.client_token;
  if(discard&&!discardedTokens.includes(discard)){
   discardedTokens.push(discard);
   localStorage.setItem(discardedTokensKey,JSON.stringify(discardedTokens));
  }
  if(row&&!row.trashed_at){
   row.trashed_at=new Date().toISOString();
   row.history_version++;
   save();
  }
  return reply({trashed:true});
 }
 if((path==="create_order"||path==="create_order_with_drawings"||path==="create_counter_sheet")&&discardedTokens.includes(body.payload?.client_token)){
  return reply({code:"P0001",message:"Esta encomenda foi retirada."},400);
 }
 if(path==="create_order"||path==="create_order_with_drawings"){
  const p=body.payload;
  const previous=rows.find(o=>o.client_token===p.client_token);
  if(previous)return reply({id:previous.id,duplicate:true});
  const id=crypto.randomUUID();
  const {items,...order}=p;
  rows.unshift({...order,id,ref:"TESTE-"+(rows.length+1),status:"ativa",history_version:0,...preparation(items)});
  save();return reply({id});
 }
 if(path==="create_counter_sheet"){
  const p=body.payload;
  const duplicate=rows.find(o=>o.client_token===p.client_token);
  if(duplicate)return reply({id:duplicate.id,duplicate:true});
  const id=crypto.randomUUID();
  rows.unshift({id,ref:"TESTE-"+(rows.length+1),client_token:p.client_token,customer_name:p.name,customer_type:p.kind,fulfilment:"recolha",
   source:"equipa",priority:"normal",status:"ativa",history_version:0,business_date:p.day,scheduled_time:p.time||"23:59",counter_time_unset:!p.time,
   counter_sheet:p.drawing,counter_contact_id:p.contact_id,order_items:[{product:"Folha de balcão",category:"peixe_fresco",unit:"un",quantity:1,position:0}],
   station_tasks:[{id:crypto.randomUUID(),station:"bancada",status:"por_iniciar",version:0}]});
  save();return reply({id});
 }
 if(path==="update_task"){
  const order=rows.find(o=>!o.trashed_at&&o.station_tasks.some(t=>t.id===body.p_task_id));
  const t=order?.station_tasks.find(t=>t.id===body.p_task_id);
  if(!t||t.version!==body.p_expected_version)return reply({message:"A preparação mudou."},409);
  t.status=body.p_patch.status;t.version++;order.history_version++;save();return reply(t);
 }
 if(path==="change_order_status"){
  const o=rows.find(o=>o.id===body.p_order_id);
  if(!o||o.trashed_at||o.history_version!==body.p_version)return reply({message:"A encomenda mudou."},409);
  o.status=({handoff:"entregue",undo:"ativa",cancel:"cancelada",reopen:"ativa"})[body.p_action];o.cancel_reason=body.p_reason;o.history_version++;
  save();return reply(o);
 }
 return reply({message:"Esta pré-visualização permite experimentar a folha de balcão."},400);
}
