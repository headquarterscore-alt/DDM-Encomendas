import {counterSheets,sheetImage} from './folha.js';
import {drawingButton,drawingEditor,bindDrawing} from './instrucoes.js';
import {orderDelivery} from './envio.js';
import {showProductReport} from './consulta-pedidos.js';
import {showSmsReceipts} from './rececao-sms.js';
import {preparationText,readFishNotes,counted,pieceName,weightLabel,fishQuantity} from './preparacao.js';
import {fishEditor,bindFish} from './peixe.js';
import {readPendingSms,smsCard,smsPreparationPending,smsScheduleLabel} from './sms.js';
import {splitSmsPreparation} from './linhas-sms.js';
import {lisbonDay,shiftDay} from './datas.js';
import "./mobile-menu.js";
import {teamAuth} from './team-auth.js';
import {queueFeed} from './tempo-real.js';
import {decodeNameDrawing,encodeNameDrawing,openPad} from './handwriting.js';
const smsPreview=typeof simulatedOrders==="undefined"?null:simulatedOrders;
const stations = {bancada:"Peixe-Marisco",barcas:"Barcas"};
const states = ["Por preparar","Por preparar","Prontas"];
const preparationStates=[0,2];
const categories = ["Barcas","Peixe fresco","Marisco fresco","Marisco cozido","Congelados"];
const catalog = [
  {id:"bp",cat:0,name:"Barca pequena",unit:"un.",size:"50 × 17 cm",budget:50},
  {id:"bm",cat:0,name:"Barca média",unit:"un.",size:"75 × 24 cm",budget:100},
  {id:"bg",cat:0,name:"Barca grande",unit:"un.",size:"100 × 24 cm",budget:200},
  {id:"dourada",cat:1,name:"Dourada",unit:"kg"},{id:"robalo",cat:1,name:"Robalo",unit:"kg"},{id:"salmao",cat:1,name:"Salmão",unit:"kg"},{id:"linguado",cat:1,name:"Linguado",unit:"kg"},{id:"sardinha",cat:1,name:"Sardinha",unit:"kg"},
  {id:"ameijoa",cat:2,name:"Amêijoa",unit:"kg"},{id:"ostras",cat:2,name:"Ostras",unit:"dz."},{id:"lagosta",cat:2,name:"Lagosta viva",unit:"un."},{id:"mexilhao",cat:2,name:"Mexilhão",unit:"kg"},
  {id:"gamba",cat:2,name:"Gamba da costa",unit:"kg"},
  {id:"camarao",cat:3,name:"Camarão cozido",unit:"kg"},{id:"sapateira",cat:3,name:"Sapateira cozida",unit:"un."},{id:"lavagante",cat:3,name:"Lavagante cozido",unit:"un."},
  {id:"polvo",cat:4,name:"Polvo congelado",unit:"kg"},{id:"tigre",cat:4,name:"Camarão tigre congelado",unit:"kg"},{id:"lulas",cat:4,name:"Lulas congeladas",unit:"kg"}
];
const cuts=["Inteiro","Amanhado","Em filetes","Em postas","Em tranches"];
// Um rascunho antigo pode referir pelo identificador personalizado um artigo entretanto incluído no catálogo.
const product=id=>catalog.find(p=>p.id===id)||(id?.startsWith("custom-")?catalog.find(p=>id==="custom-"+catKeys[p.cat]+"-"+p.name):undefined);
const group=i=>product(i.product).cat===0?"barcas":"bancada";
const label=i=>i.name||product(i.product)?.name||"Artigo";
const unit=i=>i.unit||product(i.product)?.unit||"";
const fmtQty=n=>Number(n).toLocaleString("pt-PT",{maximumFractionDigits:2});
const code=id=>refs.get(id)||String(id);
const globalState=o=>Object.values(o.tasks).every(v=>v===2)?2:0;
const typeName=o=>o.type==="restaurante"?"Restaurante":"Particular";
function lineDescription(i){
 const p=product(i.product);
 if(p.cat===0)return [i.people?partyLabel(i.people):"",i.use,fmtQty(i.budget)+" €"].filter(Boolean).join(" · ");
 const quantity=counted(i)?fmtQty(i.qty)+" "+pieceName(i)+(Number(i.qty)===1?"":"s")+" · "+weightLabel(i):fmtQty(i.qty)+" "+unit(i);
 return [quantity,i.cut,preparationText(i)].filter(Boolean).join(" · ");
}

const paths={
 chart:'<path d="M4 3v17h17M8 16v-4m5 4V7m5 9V4"/>',
 oven:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 8h18M7 5.5h.5m3 0h.5m4.5 0H17"/><rect x="6" y="11" width="12" height="7" rx="1"/>',
 fillet:'<path d="M3 17c2-5 7-10 15-12l3 1-1 4C15 15 10 18 4 19Z"/><path d="m10 10 2 4m2-7 2 4"/>',
 wifi:'<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1"/>',
 warning:'<path d="M12 3 2 21h20L12 3Zm0 7v4m0 3h.01"/>',
 undo:'<path d="M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-3"/>',
 columns:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16"/>',
 list:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
 store:'<path d="m3 9 2-5h14l2 5m-17 1v10h16V10M3 9v1a3 3 0 0 0 5 2 3 3 0 0 0 4 0 3 3 0 0 0 4 0 3 3 0 0 0 5-2V9ZM9 20v-5h5v5"/>',
 plus:'<path d="M12 5v14m-7-7h14"/>', expand:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/>',
 shrink:'<path d="M4 8h4V4m12 4h-4V4M4 16h4v4m12-4h-4v4"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>', check:'<path d="m5 12 4 4L19 6"/>',
 circle:'<circle cx="12" cy="12" r="8"/>', checked:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 boat:'<path d="m3 15 9 3 9-3-2 4H5ZM6 14l3-6h6l3 6m-8-6V5h4v3"/>', fish:'<path d="M3 12s5-6 10-6c3 0 5 3 6 5l3-3v8l-3-3c-2 3-4 5-7 5-5 0-9-6-9-6Z"/><path d="M13 7q-3 5 0 10"/><circle cx="8" cy="11" r=".6"/>',
 user:'<circle cx="12" cy="8" r="3.4"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
 shop:'<path d="M4 9h16l-2-5H6ZM5 9v11h14V9m-9 11v-6h5v6"/>',
 truck:'<path d="M2 5h12v11H2Zm12 4h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
 search:'<circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4 4"/>', filter:'<path d="M3 6h18M6 12h12m-8 6h4"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>',chev:'<path d="m7 10 5 5 5-5"/>',right:'<path d="m9 6 6 6-6 6"/>', flag:'<path d="M5 21V4m0 1c5-4 9 4 14 0v9c-5 4-9-4-14 0"/>',play:'<path d="m8 5 10 7-10 7Z"/>',
 note:'<path d="M5 3h14v13l-5 5H5Zm9 18v-5h5M8 8h8m-8 4h6"/>', detail:'<path d="M4 12s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6Z"/><circle cx="12" cy="12" r="2"/>', bando:'<path d="m3 7 9-4 9 4-9 4Zm1 4v6l8 4 8-4v-6m-8 0v10"/>',
 fork:'<path d="M5 3v6m3-6v6m3-6v6c0 3-6 3-6 0m3 3v9m10 0V3c-4 2-4 7-4 10h4"/>',users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5v2"/>',
 banknote:'<rect x="1.5" y="5" width="21" height="14" rx="2"/><circle cx="12" cy="12" r="3.2"/><path d="M2 9a4 4 0 0 0 4-4m12 0a4 4 0 0 0 4 4M2 15a4 4 0 0 1 4 4m12 0a4 4 0 0 1 4-4"/>',
 pencil:'<path d="m15 5 4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z"/>',
 snow:'<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3"/>',
 waves:'<path d="M2 7q3 3 6 0 3 3 6 0 3 3 8 0M2 12q3 3 6 0 3 3 6 0 3 3 8 0M2 17q3 3 6 0 3 3 6 0 3 3 8 0"/>',
 bag:'<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',minus:'<path d="M5 12h14"/>',trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>',pin:'<path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 0 1 14 0Z"/><circle cx="12" cy="9" r="2"/>', info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v1"/>',refresh:'<path d="M3 10a9 9 0 0 1 15-5l3 3m0-5v5h-5M21 14a9 9 0 0 1-15 5l-3-3m0 5v-5h5"/>',pot:'<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Zm-2 2h2m16 0h2M5 8h14m-9-3h4"/>'
};
const icon=(name,size=18)=>'<svg xmlns="http://www.w3.org/2000/svg" class="ico" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||'')+'</svg>';
document.querySelectorAll("[data-icon]").forEach(el=>el.replaceWith(new DOMParser().parseFromString(icon(el.dataset.icon),"image/svg+xml").documentElement));


const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function displayName(name){
 const drawing=decodeNameDrawing(name);
 return drawing?`<img class="name-drawing" src="${drawing}" alt="Nome manuscrito">`:esc(name);
}
const cls=["wait","work","ready"];
const categoryIcons=["boat","fish","waves","pot","snow"];
const dayNow=()=>lisbonDay();
let page="encomendas",station="bancada",day=dayNow(),orders=[],loaded=false,synced=false,loading=false,serial=0;
let lastClockDay=day,followToday=true;
let allQueueDays=false;
const showingAllDays=()=>page==="encomendas"&&allQueueDays;
let syncError=false;let filter="all",listState="all",focusMode=false,detailId=null,busy=false,dialogMode="",draft=null;
let savingId=null,saveMessage="";
try{station=localStorage.getItem("ddm-posto")==="barcas"?"barcas":"bancada";focusMode=localStorage.getItem("ddm-modo-posto")==="true";}catch{}
try{allQueueDays=localStorage.getItem("ddm-fila-todos-os-dias")==="true";}catch{}
const dialog=$("#dialog"),panel=$("#dialogContent"),main=$("#main");
const wideQueue=matchMedia("(min-width: 980px)");
const phoneQueue=matchMedia("(max-width: 690px), (max-width: 960px) and (max-height: 500px) and (pointer: coarse)");
phoneQueue.addEventListener("change",()=>{if(focusMode)render();});

// Keep keyboard and screen-reader navigation in the same order as the two visible groups.
function alignStationControls(){
 const choices=main.querySelector(".stations");
 if(!choices)return;
 const header=main.querySelector(".station-header");
 const stationsFirst=wideQueue.matches&&document.documentElement.classList.contains("fila-compacta");
 if((choices.nextElementSibling===header)===stationsFirst)return;
 const focused=choices.contains(document.activeElement)?document.activeElement:null;
 if(stationsFirst)header.before(choices);
 else header.after(choices);
 focused?.focus({preventScroll:true});
}
wideQueue.addEventListener("change",alignStationControls);
new MutationObserver(alignStationControls).observe(document.documentElement,{attributeFilter:["class"]});
const dateText=(d,opts)=>new Intl.DateTimeFormat("pt-PT",opts).format(new Date(d+"T12:00:00Z"));
const findOrder=id=>orders.find(o=>o.id===id);
const byTime=(a,b)=>Number(b.priority)-Number(a.priority)||a.day.localeCompare(b.day)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id);
const fullDate=d=>dateText(d,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
function notice(msg){const t=$("#toast");t.textContent=msg;t.classList.add("on");clearTimeout(notice.timer);notice.timer=setTimeout(()=>t.classList.remove("on"),4200);}
const base="https://c--1d4e2f3e-c086-4293-8fd9-9ee55c295b01-prod.lovable.cloud", publicKey="sb_publishable_dt7LHmnqzFD-dD54yp77GA_YIya6oQJ";

const refs=new Map(), rawOrders=new Map();
const catKeys=["barcas","peixe_fresco","marisco_fresco","marisco_cozido","congelados"];
const statusKeys=["por_iniciar","em_preparacao","pronta"];
const unitKeys={"un.":"un","dz.":"dz","kg":"kg"};
let teamSession=null,sessionEpoch=0;
let pendingOrders=[];
let pendingRemovals=[];
let inbox=[],inboxError="",inboxRetryAt=0;
let lastAcceptedSms=null;
const smsChoices=new Map(),savingSms=new Set();
const removedIds=new Set(),removedTokens=new Set();
const locallyRemoved=row=>removedIds.has(row.id)||removedTokens.has(row.client_token);
const deliveryQueue=orderDelivery({
 userId:()=>teamSession?.user.id,connected:()=>synced&&navigator.onLine,
 send:sendPending,forgetDraft,onDelivered:()=>void sync(),
 trash:(token,id,original)=>rest("rpc/trash_order",id?{p_order_id:id}:{p_client_token:token,...(original?{p_original:original}:{})}),
 onList:(list,removals=[])=>{
  pendingOrders=list;pendingRemovals=removals;
  for(const entry of removals){
   if(entry.orderId)removedIds.add(entry.orderId);
   else removedTokens.add(entry.token);
  }
  const remaining=orders.filter(o=>!locallyRemoved(rawOrders.get(o.id)||o));
  if(remaining.length!==orders.length){orders=remaining;render();}
  renderPending();
 },
 onError:error=>{if(teamSession)notice(error.message);}
});
function showSession(next){
 const previous=teamSession?.user.id;
 teamSession=next;
 updateFeed();
 document.body.classList.toggle("session-locked",!next);
 $("#loginPanel").hidden=!!next;$("#signOut").hidden=!next;
 if(previous===next?.user.id)return;
 filter="all";
 clearTimeout(refreshTimer);refreshTimer=null;
 sessionEpoch++;serial++;fetchDay=null;orders=[];rawOrders.clear();refs.clear();loaded=false;synced=false;networkProblem=false;
 removedIds.clear();removedTokens.clear();trashTarget=null;
 inbox=[];inboxError="";inboxRetryAt=0;lastAcceptedSms=null;savingSms.clear();smsChoices.clear();
 counter.reset();drafts.clear();draft=null;quick=null;qEntry=null;detailId=null;saveMessage="";savingId=null;clearUndo();lastSync=0;
 if(dialog.open)dialog.close();panel.replaceChildren();main.replaceChildren();
 $("#networkStatus").hidden=true;$("#writeStatus").textContent="";$("#toast").classList.remove("on");
 const epoch=sessionEpoch;
 deliveryQueue.reset().then(()=>{if(next&&epoch===sessionEpoch)route();});
}
async function rest(path,payload,affectsConnection=true){
 const epoch=sessionEpoch,token=teamSession?.access_token;
 if(!token)throw Error("Inicia sessão.");
 let r,text;try{r=await fetch(base+"/rest/v1/"+path,{signal:AbortSignal.timeout(8000),method:payload?"POST":"GET",headers:{apikey:publicKey,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:payload?JSON.stringify(payload):undefined,cache:"no-store"});text=await r.text();}catch{
  if(epoch===sessionEpoch&&affectsConnection){synced=false;networkProblem=true;renderSync();}
  throw Error("Sem ligação à loja. Verifica a ligação à internet.");
 }
 if(epoch!==sessionEpoch)throw Error("Inicia sessão.");
 if(r.status===401){auth.reject(token);throw Error("Inicia sessão.");}
 let j=null;if(text){try{j=JSON.parse(text);}catch{}}
 if(r.status===404&&path==="rpc/create_order_with_drawings")throw Object.assign(Error("A loja ainda não está preparada para receber desenhos por artigo. O pedido mantém-se neste aparelho."),{status:404});
 if(!r.ok&&path.startsWith("rpc/create_order")&&j?.code&&j.code!=="P0001")throw Object.assign(Error("Não foi possível registar a encomenda. Confirme os dados e tente novamente."),{status:r.status});
 if(r.status===404&&path==="rpc/create_counter_sheet")throw Object.assign(Error("A folha aguarda a atualização da base de dados."),{status:r.status});
 if(r.status===404&&path==="rpc/trash_order")throw Object.assign(Error("O caixote aguarda a atualização da base da loja."),{status:r.status});
 if(!r.ok)throw Object.assign(Error(j?.message||"O servidor não respondeu como esperado (erro "+r.status+"). Tenta novamente."),{status:r.status,code:j?.code});
 if(text&&j===null)throw Error("Resposta inesperada do servidor. Tenta novamente.");
 return j??{};
}
function convertRow(o){
 const id=o.id;refs.set(id,o.ref);rawOrders.set(id,o);
 const tasks=Object.fromEntries(o.station_tasks.map(t=>[t.station,statusKeys.indexOf(t.status)]));
 const taskVersions=Object.fromEntries(o.station_tasks.map(t=>[t.station,t.version]));
 const smsUndoAvailable=!!o.sms_inbox_id&&o.status==="ativa"&&smsPreparationPending(o.station_tasks);
 const items=o.sms_inbox_id?[]:o.order_items.sort((a,b)=>a.position-b.position).map((i,k)=>{
 const fish=i.category==="peixe_fresco"?readFishNotes(i):{};
 const storedUnit=counted(fish)?"kg":i.unit;
 let p=catalog.find(p=>p.name===i.product&&catKeys[p.cat]===i.category);
 if(!p){p={id:"custom-"+i.category+"-"+i.product,cat:catKeys.indexOf(i.category),name:i.product,unit:{"kg":"kg","un":"un.","dz":"dz."}[storedUnit]||"un."};catalog.push(p);}
 return {product:p.id,line:k+1,drawing:i.instruction_drawing||"",qty:Number(i.quantity||1),unit:({kg:"kg",un:"un.",dz:"dz."})[storedUnit]||storedUnit,note:i.notes||"",...fish,people:i.people,size:p.size||i.barca_size||"",use:i.meal_type==="petisco"?"Petisco":"Refeição",budget:i.budget,cut:i.cut?i.cut[0].toUpperCase()+i.cut.slice(1):"",done:tasks[catKeys[p.cat]==="barcas"?"barcas":"bancada"]===2};});
 return {id,taskVersions,smsUndoAvailable,sms:o.sms_inbox_id,sheet:o.counter_sheet,revision:o.history_version??0,cancelled:o.status==="cancelada",phone:normalizedPhone(o.customer_phone||o.notes?.match(/(?:^|\n)Contacto: ([^\n]+)/)?.[1]),avoid:o.shellfish_avoid||[],liked:o.shellfish_preferred||[],occasion:o.occasion,occasionOther:o.occasion_other,party:o.party_size,reason:o.cancel_reason,version:o.station_tasks.reduce((s,t)=>s+t.version,0),name:o.customer_name,type:o.customer_type,day:o.business_date,time:o.counter_time_unset?"Hora a combinar":o.scheduled_time.slice(0,5),delivery:o.fulfilment==="entrega"?"Entrega":"Levantamento",address:o.address,priority:o.priority!=="normal",note:o.notes,channel:o.sms_inbox_id?"SMS":o.source==="cliente"?"Cliente":"Equipa",handed:o.status==="entregue",items,tasks};
}
async function readVisibleOrder(uuid){
 const rows=await rest("orders?select=*,station_tasks(*),order_items(*)&id=eq."+encodeURIComponent(uuid));
 return rows[0]&&!rows[0].trashed_at&&!locallyRemoved(rows[0])?convertRow(rows[0]):null;
}
async function readOne(uuid){
 const order=await readVisibleOrder(uuid);
 if(!order)throw Error("Esta encomenda já saiu da lista.");
 return order;
}
// O formulário rápido da equipa não tem estes campos. Omiti-los mantém o formato antigo da RPC,
// que continua a aceitar encomendas sem ocasião, pessoas nem marisco.
function questionnaireFields(data){
 const phone=normalizedPhone(data.phone);
 if(data.party===undefined)return phone?{customer_phone:phone}:{};
 return {customer_phone:phone||null,party_size:Number(data.party)||null,occasion:data.occasion,occasion_other:data.occasion==="outro"?(data.occasionOther.trim()||null):null,shellfish_preferred:preferences(data,"liked"),shellfish_avoid:preferences(data,"avoid")};
}
function orderPayload(data){
 const items=data.items.map(i=>{
  const p=product(i.product),fish=counted(i)?fishQuantity(i):null,boat=p.cat===0;
  return {
   category:catKeys[p.cat],product:label(i),quantity:fish?.quantity??i.qty,
   unit:fish?.unit??unitKeys[p.unit],cut:p.cat===1?(i.cut?.toLowerCase()||null):null,
   ...(i.drawing?{instruction_drawing:i.drawing}:{}),
   barca_size:boat?({bp:"pequena",bm:"media",bg:"grande"}[i.product]):null,
   meal_type:boat?(i.use==="Petisco"?"petisco":"refeicao"):null,
   people:boat?i.people:null,budget:boat?limitBoatBudget(p.id,i.budget):null,
   notes:[fish?.description,preparationText(i)].filter(Boolean).join("\n")
  };
 });
 return {payload:{
  customer_name:data.name.trim(),customer_type:data.type,fulfilment:data.delivery==="Entrega"?"entrega":"recolha",
  address:data.delivery==="Entrega"?data.address:"",scheduled_time:data.time,business_date:data.day,
  source:data.channel==="Cliente"?"cliente":"equipa",priority:data.priority?"alta":"normal",
  notes:data.note,...questionnaireFields(data),client_token:data.requestKey,items
 }};
}
async function sendPending(entry){
 if(entry.path==="rpc/create_order"&&!Array.from(rawOrders.values()).some(o=>Object.hasOwn(o,"shellfish_avoid"))){
  try{await rest("orders?select=shellfish_avoid&limit=0");}
  catch(e){if(e.status===400)throw Object.assign(Error("O questionário aguarda a atualização da base de dados."),{status:400});throw e;}
 }
 if(entry.user!==teamSession?.user.id)throw Error("Inicia sessão.");
 // Keep the existing outbox and cancellation contract. Never silently drop a drawing on older servers.
 if(entry.path==="rpc/create_order"&&entry.payload.payload.items.some(i=>i.instruction_drawing)){
  return rest("rpc/create_order_with_drawings",entry.payload);
 }
 return rest(entry.path,entry.payload);
}
const ordersDay=()=>showingAllDays()?null:day;
async function readOrderRows(selected,isCurrent){
 const select="orders?select=*,station_tasks(*),order_items(*)";
 if(selected!==null)return rest(select+"&business_date=eq."+encodeURIComponent(selected),undefined,false);
 const pageSize=100;
 const query=select+"&status=eq.ativa&trashed_at=is.null&order=id.asc&limit="+pageSize;
 const rows=[];
 let after="";
 do{
  const batch=await rest(query+(after?"&id=gt."+encodeURIComponent(after):""),undefined,false);
  if(!isCurrent())return [];
  rows.push(...batch);
  if(batch.length<pageSize)break;
  after=batch.at(-1).id;
 }while(true);
 // Keep the short undo window after handoff while the queue reads only active orders.
 const handed=undoAction?.order;
 if(handed?.handed&&canUndo(handed)&&!rows.some(row=>row.id===handed.id)){
  const recent=await rest(select+"&id=eq."+encodeURIComponent(handed.id),undefined,false);
  rows.push(...recent);
 }
 return rows;
}
async function changeOrder(id,data){
 if(!synced)throw Error("Sem ligação à base de dados. Volta a ligar antes de confirmar.");
 const row=rawOrders.get(id);if(!row)throw Error("Encomenda indisponível.");
 if(["handoff","undo","cancel","reopen"].includes(data.action)){
  await rest("rpc/change_order_status",{p_order_id:row.id,p_action:data.action,p_station:data.deviceStation,p_version:data.revision,p_reason:data.reason||null});
 }
 else{
 const t=row.station_tasks.find(t=>t.station===data.station);
 if(!t)throw Error("Posto indisponível.");
 if(!["advance","back"].includes(data.action))throw Error("Ação indisponível.");
 const status=data.action==="advance"?"pronta":data.previousStatus||"por_iniciar";
 await rest("rpc/update_task",{p_task_id:t.id,p_expected_version:data.taskVersion,p_patch:{status,device_station:data.deviceStation}});
 }
 return readOne(row.id);
}
function route(){
 if(!teamSession)return;
 const wasAllDays=showingAllDays();
 lastAcceptedSms=null;
 clearUndo();
 const [raw,param]=location.hash.slice(1).split("/");page=["cliente","historico"].includes(raw)?raw:"encomendas";
 if(page==="encomendas"){
  if(Object.hasOwn(stations,param)){
   station=param;
   try{localStorage.setItem("ddm-posto",station);}catch{}
  }else{
   try{station=localStorage.getItem("ddm-posto")==="barcas"?"barcas":"bancada";}catch{}
  }
  try{focusMode=localStorage.getItem("ddm-modo-posto")==="true";}catch{}
  if(raw==="preparacao")history.replaceState(null,"","#encomendas/"+station);
 }else{focusMode=false;filter="all";}
 if(wasAllDays!==showingAllDays())clearDayResults();
 document.body.classList.toggle("focus",focusMode);if(dialog.open)dialog.close();render();sync();if(page==="cliente")startOrder();
 if(page==="historico"&&param==="sms")openSmsHistory();
}
function selectStation(s){
 if(!Object.hasOwn(stations,s))return;if(s!==station){clearUndo();lastAcceptedSms=null;}station=s;try{localStorage.setItem("ddm-posto",s)}catch{}
 history.replaceState(null,"","#encomendas/"+s);render();
}

let lastSync=0,fetchDay=null,networkProblem=false;
let refreshTimer=null;
const feed=smsPreview?null:queueFeed(base,publicKey,requestRefresh);
function updateFeed(){
 feed?.use(!document.hidden&&navigator.onLine?teamSession?.access_token||null:null);
}
// Coalesce bursts. If the event arrived during pagination or a write, read
// again afterwards rather than discarding it or replacing the newer state.
function requestRefresh(){
 if(refreshTimer||!teamSession||document.hidden||!navigator.onLine)return;
 refreshTimer=setTimeout(()=>{
  refreshTimer=null;
  if(document.hidden||!teamSession||!navigator.onLine)return;
  if(busy||fetchDay)return requestRefresh();
  void sync();
 },75);
}
async function fetchInbox(){
 if(page!=="encomendas"||(!showingAllDays()&&day!==dayNow())||(smsPreview&&!smsPreview.smsDemo)||Date.now()<inboxRetryAt)return null;
 try{
  const messages=await readPendingSms(path=>rest(path,undefined,false));
  return {messages,error:""};
 }catch(error){
  if(error.status===404&&["PGRST205","42P01"].includes(error.code))return {messages:[],error:"",retryAt:Date.now()+60000};
  return {messages:inbox,error:"Não foi possível atualizar os SMS. A tentar novamente…"};
 }
}
async function sync(){
 if(busy||!teamSession)return;
 if(!navigator.onLine){synced=false;networkProblem=true;renderSync();return;}
 const selected=ordersDay();if(fetchDay?.day===selected)return;
 const reading={day:selected};fetchDay=reading;
 const current=++serial;
 const isCurrent=()=>current===serial&&ordersDay()===selected;
 try{
 const [rows,messages]=await Promise.all([readOrderRows(selected,isCurrent),fetchInbox()]);
 if(!isCurrent())return;
 const fresh=rows.filter(row=>!row.trashed_at&&!locallyRemoved(row)).map(convertRow);
 const receipt=lastAcceptedSms;
 const previousReceiptRevision=receipt?.order?.revision;
 if(receipt){
  const accepted=fresh.find(order=>order.id===receipt.id)||
   (selected===null||receipt.order?.day===selected?null:await readVisibleOrder(receipt.id));
  if(!isCurrent())return;
  if(receipt===lastAcceptedSms){
   if(accepted?.smsUndoAvailable&&((selected!==null&&accepted.day!==selected)||accepted.tasks[station]===undefined))receipt.order=accepted;
   else lastAcceptedSms=null;
  }
 }
 const inboxChanged=messages&&(JSON.stringify(inbox)!==JSON.stringify(messages.messages)||inboxError!==messages.error);
 if(messages){
  inbox=messages.messages;inboxError=messages.error;inboxRetryAt=messages.retryAt||0;
  for(const id of smsChoices.keys())if(!inbox.some(message=>message.id===id))smsChoices.delete(id);
 }
 const changed=previousReceiptRevision!==lastAcceptedSms?.order?.revision||inboxChanged||JSON.stringify(orders)!==JSON.stringify(fresh)||!synced;
 orders=fresh;loaded=true;synced=true;networkProblem=false;lastSync=Date.now();
 if(changed){
  // Keep the open filters and native date picker in place while another station updates the queue.
  if(openQueueFilters()||$("#orderDay")?.matches(":focus"))rerenderResults();else render();
  if(dialog.open&&dialogMode==="detail"&&!busy){if(findOrder(detailId))drawDetail();else dialog.close();}
  if(dialog.open&&dialogMode==="sheet-reader"&&!findOrder(detailId)?.sheet)dialog.close();
 }
 void deliveryQueue.resume();
 }catch{if(!isCurrent())return;synced=false;networkProblem=true;if(!loaded)render();}
 finally{if(fetchDay===reading)fetchDay=null;renderSync();}
}
function renderSync(){
 if(!teamSession)return;
 refreshDeadlines();
 document.querySelectorAll(".sync").forEach(el=>{el.classList.toggle("off",!synced);el.innerHTML=icon("wifi",18)+(synced?"Ligado":networkProblem?"Sem ligação":"A ligar");el.title=(synced&&feed?.active()?"Tempo real · ":"")+(lastSync?"Última leitura às "+new Date(lastSync).toLocaleTimeString("pt-PT",{timeZone:"Europe/Lisbon"}):"Ligação à base de dados da equipa");});
 const b=document.getElementById("networkStatus");
 b.hidden=!networkProblem;b.querySelector("span").textContent="Podes continuar a registar encomendas neste aparelho.";
 document.querySelectorAll("[data-advance],[data-task],[data-handoff],[data-confirm],[data-quick-undo],#historyConfirm button[type=submit]").forEach(el=>{el.disabled=busy||!synced;});
 document.querySelectorAll("[data-retry-order]").forEach(el=>{el.disabled=!synced;});
 document.querySelectorAll("[data-sms-id]").forEach(card=>{
  const saving=savingSms.has(card.dataset.smsId);
  card.querySelectorAll("button,select,input").forEach(control=>{control.disabled=saving||!synced||!!inboxError;});
  card.querySelector("[data-sms-saving]").textContent=saving?"A guardar…":"";
 });
 document.querySelectorAll("[data-saving]").forEach(el=>{el.textContent=el.dataset.saving===savingId?saveMessage:"";});
 document.querySelectorAll("[data-undo-sms]").forEach(el=>{
  const saving=savingSms.has(el.dataset.messageId);
  el.disabled=busy||!synced||saving;
  el.querySelector("span").textContent=saving?"A anular…":"Anular";
  if(saving)el.closest("[data-order]")?.querySelector("[data-advance]")?.setAttribute("disabled","");
 });
 const status=$("#writeStatus");status.textContent=saveMessage;
}
function trashButton(id,pending=false){
 return `<button type="button" class="trash-button" ${pending?"data-trash-pending":"data-trash-order"}="${esc(id)}" title="Retirar encomenda" aria-label="Retirar encomenda">${icon("trash",21)}</button>`;
}
function renderPending(){
 const box=$("#pendingOrders");
 const firstPending=pendingOrders.length&&!Number(box.dataset.orderCount);
 box.dataset.orderCount=pendingOrders.length;
 box.hidden=(!pendingOrders.length&&!pendingRemovals.length)||page==="cliente";
 if(!pendingOrders.length&&!pendingRemovals.length){box.open=false;box.lastElementChild.replaceChildren();return;}
 if(firstPending)box.open=true;
 const removals=pendingRemovals.length;
 const attention=[...pendingOrders,...pendingRemovals].some(entry=>entry.error);
 box.firstElementChild.textContent=[
  pendingOrders.length?pendingOrders.length+" por enviar":"",
  removals?(removals===1?"1 remoção":removals+" remoções")+" por sincronizar":"",
  attention?"Requer atenção":""
 ].filter(Boolean).join(" · ");
 box.lastElementChild.innerHTML=pendingOrders.map(entry=>{
  const p=entry.payload.payload;
  const items=p.drawing?sheetImage(p.drawing):p.items.map(i=>esc([i.quantity,i.unit,i.product,i.cut,i.notes].filter(Boolean).join(" "))+sheetImage(i.instruction_drawing,true)).join("<br>");
  const retry=entry.error?`<p>${esc(entry.error)}</p><button type="button" class="btn" data-retry-order="${esc(entry.token)}" ${synced?"":"disabled"}>Tentar enviar</button>`:"";
  return `<article><div class="trash-heading"><strong>${displayName(p.name||p.customer_name)}</strong>${trashButton(entry.token,true)}</div><small>${esc(p.day||p.business_date)} ${esc(p.time||p.scheduled_time||"")}</small><div>${items}</div>${retry}</article>`;
 }).join("")+pendingRemovals.filter(entry=>entry.error).map(entry=>`<article><strong>Remoção por sincronizar</strong><p>${esc(entry.error)}</p><button type="button" class="btn" data-retry-order="${esc(entry.token)}" ${synced?"":"disabled"}>Tentar novamente</button></article>`).join("");
}
const button=(name,text,act,extra="")=>`<button type="button" class="btn ${extra}" data-act="${act}">${name?icon(name):""}${text}</button>`;
function header(){
 const client=page==="cliente",list=page==="historico";
 const title=client?"Cliente":list?"Histórico":stations[station];
 const boat=!list&&station==="barcas";
 const newOrderLabel=boat?"Encomendar barca":"Nova encomenda";
 const sync='<span class="sync" role="status"></span>';
 const connection=smsPreview&&!client&&!list?`<div class="preview-connection">${sync}${button("","Simular SMS","simulate-sms")}</div>`:sync;
 return `<div class="pagehead station-header">${focusMode?"":`<h1>${title}</h1>`}<div class="header-date">${icon("calendar",30)}<span data-today></span></div><div class="header-clock" aria-label="Hora atual em Lisboa">${icon("clock",34)}<time data-clock></time></div><div class="head-actions">${connection}${!client&&!list?`<button class="btn square" title="${focusMode?"Sair do modo posto":"Modo posto em ecrã inteiro"}" aria-label="${focusMode?"Sair do modo posto":"Modo posto em ecrã inteiro"}" data-act="focus">${icon(focusMode?"shrink":"expand",30)}</button>`:""}${client?"":`<button type="button" class="btn primary new-order" data-act="${boat?"boat-order":"new"}" aria-label="${newOrderLabel}" title="${newOrderLabel}">${icon("plus",36)}</button>`}</div></div>`;
}
function updateClock(){
 const now=new Date();
 const date=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",weekday:"long",day:"numeric",month:"long"}).format(now);
 document.querySelectorAll("[data-today]").forEach(el=>{el.textContent=date.charAt(0).toUpperCase()+date.slice(1);});
 document.querySelectorAll("[data-clock]").forEach(el=>{el.textContent=new Intl.DateTimeFormat("pt-PT",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);el.dateTime=now.toISOString();});
}
function stationCards(){return `<div class="stations" role="group" aria-label="Selecionar posto">${Object.entries(stations).map(([k,title],i)=>`<button data-station="${k}" class="station ${k} ${station===k?"selected":""}" aria-label="Posto ${i+1} · ${title}" aria-pressed="${station===k}">
<div class="station-art" aria-hidden="true"></div><div class="station-copy"><span class="station-num"><span class="tiny-rule"></span>POSTO 0${i+1}</span><strong>${title}</strong><span class="station-desc">${k==="barcas"?"Preparação das barcas":"Peixe, marisco e congelados"}</span></div><span class="station-state">${station===k?icon("check",13):""}</span></button>`).join("")}</div>`;}
function statusPill(n){return `<span class="status-pill ${cls[n===2?2:0]}"><b></b>${n===2?"Pronta":"Por preparar"}</span>`;}
const modeIcon=o=>o.delivery==="Entrega"?"truck":"shop";
function queueDates(){
 const today=dayNow();
 return {today,tomorrow:shiftDay(today,1)};
}
function relativeDayLabel(date,{today,tomorrow}){
 if(date===today)return "Hoje";
 if(date===tomorrow)return "Amanhã";
 return "";
}
function dayControls(queue,compact=false){
 const dates=queueDates();
 const all=queue&&showingAllDays();
 const relative=relativeDayLabel(day,dates);
 let text=compact?"Escolher dia":queue?"":relative;
 if(!all&&!relative)text=dateText(day,{day:"2-digit",month:queue?"2-digit":"short",timeZone:"Europe/Lisbon"});
 const picker=`<label class="date-pick" title="Escolher dia">${icon("calendar",18)}${esc(text)}${queue?"":icon("chev",13)}<input type="date" id="orderDay" aria-label="Dia das encomendas" value="${all?"":esc(day)}"></label>`;
 if(!queue)return picker;
 const choices=[["all","Todos os dias",all],["today","Hoje",!all&&day===dates.today],["tomorrow","Amanhã",!all&&day===dates.tomorrow]];
 const buttons=choices.map(([key,label,active])=>`<button type="button" class="btn" data-queue-day="${key}" aria-pressed="${active}">${label}</button>`).join("");
 return `<div class="queue-days" role="group" aria-label="Escolher dia da fila">${buttons}${picker}</div>`;
}
function toolbar(total){
 const queue=page==="encomendas";
 const heading=`<div class="queue-title"><h2>${queue?"Encomendas":"Histórico"}</h2><span class="total">${total}</span></div>`;
 if(!queue)return `<div class="queuehead">${heading}<div class="tools">${dayControls(false)}</div></div>`;
 const compact=focusMode&&phoneQueue.matches;
 const filters=["Todas",...preparationStates.map(n=>states[n])].map((label,index)=>{
  const value=index===0?"all":statusKeys[preparationStates[index-1]];
  return `<button class="btn" data-filter="${value}" aria-pressed="${filter===value}">${label}</button>`;
 }).join("");
 const controls=`<div id="queueFilters" class="queue-filterbar"><div class="queue-filters" role="group" aria-label="Estado da preparação">${filters}</div>${dayControls(true,compact)}</div>`;
 if(!compact)return `<div class="queuehead">${heading}</div>${controls}`;
 const stateLabel=filter==="all"?"Todas":states[statusKeys.indexOf(filter)];
 const dayLabel=showingAllDays()?"Todos os dias":relativeDayLabel(day,queueDates())||dateText(day,{day:"2-digit",month:"2-digit"});
 return `<div class="queuehead phone-queuehead">
  <div>${heading}<span id="queueSelection">${stateLabel} · ${esc(dayLabel)}</span></div>
  <button type="button" class="btn" id="queueFilterToggle" aria-expanded="false" aria-controls="queueFilters" aria-describedby="queueSelection">${icon("filter",21)} Filtros ${icon("chev",16)}</button>
  ${controls}</div>`;
}
const openQueueFilters=()=>$('#queueFilterToggle[aria-expanded="true"]');
function closeQueueFilters(restoreFocus=false){
 const toggle=openQueueFilters();
 if(!toggle)return;
 toggle.setAttribute("aria-expanded","false");
 if(restoreFocus)toggle.focus({preventScroll:true});
}
function dismissQueueFilters(event){
 if(!event.target.closest("#queueFilterToggle, #queueFilters"))closeQueueFilters();
}
document.addEventListener("focusin",dismissQueueFilters);
document.addEventListener("keydown",event=>{
 if(event.key==="Escape"&&openQueueFilters()){
  event.preventDefault();
  closeQueueFilters(true);
 }
});
const handoffLabel=o=>o.sms||o.delivery==="Entrega"?"Confirmar entrega":"Confirmar levantamento";
function avoidNote(o){
 return o.avoid.length?`<p class="avoid-note"><strong>Marisco a evitar</strong> · ${esc(o.avoid.join(", "))}</p>`:"";
}
function boatContact(o){
 if(!o.phone)return "";
 return `<span class="boat-contact" data-contact-order="${o.id}"><strong class="boat-late" hidden>${icon("warning",15)} Atrasada</strong><a href="tel:${esc(o.phone)}">Ligar ao cliente</a></span>`;
}
function contactActions(o){
 const dial=o.phone?`<a class="btn" href="tel:${esc(o.phone)}">Ligar</a>`:"";
 return `${avoidNote(o)}
 <div class="contact-actions" data-contact-order="${o.id}"><strong hidden>Atrasada</strong>${dial}</div>`;
}
function refreshDeadlines(){
 const now=new Date();
 const today=lisbonDay(now),hour=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);
 document.querySelectorAll("[data-contact-order]").forEach(el=>{
  const o=findOrder(el.dataset.contactOrder);
  const late=o&&o.time!=="Hora a combinar"&&!o.handed&&!o.cancelled&&(o.day<today||(o.day===today&&o.time<hour));
  el.classList.toggle("late",Boolean(late));el.querySelector("strong").hidden=!late;
  const a=el.querySelector("a");if(a&&!el.classList.contains("boat-contact"))a.textContent=late?"Ligar ao cliente":"Ligar";
 });
}
function itemPicture(order,item){
 const ink=sheetImage(item.drawing,true);
 return ink?`<button class="counter-zoom" data-read-sheet="${order.id}" data-read-line="${item.line}" aria-label="Ampliar instruções de ${esc(label(item))}">${ink}</button>`:"";
}
function counterProduct(item,order){
 const unitLabel=counted(item)?pieceName(item)+(item.qty===1?"":"s"):unit(item);
 const cut=item.cut==="Em filetes"
  ?`<span class="prep-mark fillet">${icon("fillet",18)}Em filetes</span>`
  :esc(item.cut);
 const oven=item.oven?`<span class="prep-mark oven">${icon("oven",18)}Para forno</span>`:"";
 return `<div class="ticket-product">
  <div class="product-heading"><h4>${esc(label(item))}</h4><strong class="product-quantity">${fmtQty(item.qty)} <span>${esc(unitLabel)}</span></strong></div>
  ${counted(item)?`<p>${weightLabel(item)}</p>`:""}
  ${cut||oven||item.origin||item.scales?`<div class="product-preparation">${cut}${item.scales?"<span>Com escama</span>":""}${oven}${item.origin?`<span class="prep-mark">${esc(item.origin)}</span>`:""}</div>`:""}
  ${item.note?`<p class="product-note">${esc(item.note)}</p>`:""}
  ${itemPicture(order,item)}
 </div>`;
}
function smsTicketText(order,originalOpen){
 const mixed=Object.hasOwn(order.tasks,"bancada")&&Object.hasOwn(order.tasks,"barcas");
 const excerpt=mixed&&splitSmsPreparation(order.note)?.[station];
 const original=`<p class="sms-text">${esc(order.note)}</p>`;
 if(!excerpt)return original;
 return `<p class="sms-text sms-excerpt">${esc(excerpt)}</p>
 <details class="sms-original"${originalOpen?" open":""}><summary><span class="when-closed">Ver SMS original</span><span class="when-open">Ocultar SMS original</span></summary>${original}</details>`;
}
function queueSchedule(order,dates){
 const time=order.sheet&&order.time==="Hora a combinar"?"":esc(order.time);
 if(!showingAllDays())return time;
 const [year,month,date]=order.day.split("-");
 const calendarDate=year===dates.today.slice(0,4)?`${date}/${month}`:`${date}/${month}/${year}`;
 const label=relativeDayLabel(order.day,dates)||calendarDate;
 const dateTag=`<time datetime="${esc(order.day)}">${esc(label)}</time>`;
 return time?`${dateTag} · ${time}`:dateTag;
}
function orderCard(o,n,originalOpen,dates){
 const lines=o.items.filter(i=>group(i)===station);
 const other=station==="barcas"?"bancada":"barcas";
 const schedule=queueSchedule(o,dates);
 return `<article class="ticket ${cls[n]} ${station}-ticket${o.sms?" sms-ticket":""}${o.sheet?" counter-ticket":""}" data-order="${o.id}" aria-label="${esc(code(o.id)+" · "+(decodeNameDrawing(o.name)?"Nome manuscrito":o.name))}">${o.sheet?"":`<div class="ticket-top">${station==="barcas"?"":`<button class="ref" data-detail="${o.id}" aria-label="Abrir ${esc(code(o.id))}">${esc(code(o.id))}</button>`}${o.priority?`<span class="priority">${icon("flag",13)}Prioritária</span>`:""}${o.tasks[other]!==undefined?`<span class="mixed">Dois postos</span>`:""}</div>`}
 <div class="trash-heading"><button class="ticket-customer" data-detail="${o.id}"><strong>${displayName(o.name)}</strong></button>${trashButton(o.id)}</div>
 ${schedule?`<div class="ticket-deadline"><strong>${schedule}</strong><span>${o.sms?"SMS":icon(modeIcon(o),18)+esc(o.delivery)}</span></div>`:""}
 <div class="ticket-products">${o.sms?smsTicketText(o,originalOpen):o.sheet?`<button class="counter-zoom" data-read-sheet="${o.id}" aria-label="Ampliar folha">${sheetImage(o.sheet)}</button>`:lines.map((i,index)=>station==="barcas"?`<div class="boat-line"><strong>${fmtQty(i.budget)} €</strong><div class="boat-title"><h4>${esc(label(i))}${i.qty>1?` × ${fmtQty(i.qty)}`:""}</h4>${index===0?boatContact(o):""}</div>${i.people?`<small>${partyLabel(i.people)}</small>`:""}${i.note?`<p class="product-note">${esc(i.note)}</p>`:""}${itemPicture(o,i)}</div>`:counterProduct(i,o)).join("")}</div>
 ${o.sheet?"":o.sms?contactActions(o):station==="barcas"?avoidNote(o):contactActions(o)}
 ${o.note&&!o.sheet&&!o.sms?`<p class="ticket-note">${esc(o.note)}</p>`:""}
 ${n<2?`<div class="ticket-preparation"><button class="ticket-action primary" data-advance="${o.id}">Pronta</button>${o.smsUndoAvailable?smsUndoButton(o):""}</div>`:""}
 ${n===2?`<div class="ticket-completion"><p class="completion">${icon("check",18)} ${o.handed?"Entregue":station==="barcas"?"Barcas concluídas":"Preparação concluída"}</p>${canUndo(o)&&(!undoAction.target||undoAction.target===station)?`<button type="button" class="btn card-undo" data-quick-undo="${o.id}">${icon("undo",21)} Desfazer</button>`:""}</div>
 ${o.handed?"":globalState(o)===2?`<button class="ticket-action primary" data-handoff="${o.id}">${handoffLabel(o)}</button>`:`<p class="awaiting">A aguardar ${other==="barcas"?"as Barcas":"Peixe-Marisco"}</p>`}`:""}
 ${o.tasks[other]!==undefined&&n!==2?`<p class="other-station">${stations[other]}: ${states[o.tasks[other]]}</p>`:""}
 <p class="card-save" data-saving="${o.id}"></p></article>`;
}
function empty(text){return `<div class="empty">${icon("bando",24)}<span>${text}</span></div>`;}
function smsUndoButton(o){
 return `<button type="button" class="btn card-undo sms-undo" data-undo-sms="${esc(o.id)}" data-message-id="${esc(o.sms)}" data-revision="${o.revision}" aria-label="Anular aceitação do SMS">${icon("undo",19)}<span>Anular</span></button>`;
}
async function undoSms(button){
 const id=button.dataset.undoSms,sms=button.dataset.messageId;
 if(!synced||busy||savingSms.has(sms))return;
 const epoch=sessionEpoch,originDay=ordersDay(),originStation=station;
 const order=findOrder(id)||lastAcceptedSms?.order;
 let restored=false;
 savingSms.add(sms);renderSync();
 try{
  await rest("rpc/undo_shop_sms",{p_id:sms,p_order_id:id,p_expected_revision:Number(button.dataset.revision)});
  if(epoch!==sessionEpoch)return;
  removedIds.add(id);
  orders=orders.filter(o=>o.id!==id);
  if(lastAcceptedSms?.id===id)lastAcceptedSms=null;
  if(page==="encomendas"&&ordersDay()===originDay&&station===originStation){
   filter="all";
   const today=dayNow();
   if(!showingAllDays()&&day!==today){day=today;orders=[];loaded=false;}
   if(order?.id===id){
    const destinations=Object.keys(order.tasks);
    smsChoices.set(sms,{station:destinations.length===2?"ambos":destinations[0],
     day:order.day<today?today:order.day,time:order.time==="Hora a combinar"?"":order.time});
   }
   restored=true;
  }
  render();
 }catch(error){
  if(epoch===sessionEpoch)notice(error.code==="P0001"?error.message:"Não foi possível confirmar a anulação. Verifica o estado do pedido.");
 }finally{
  if(epoch===sessionEpoch){
   savingSms.delete(sms);serial++;fetchDay=null;renderSync();await sync();
   if(restored&&page==="encomendas"&&station===originStation&&document.activeElement===document.body)
    document.querySelector(`[data-sms-id="${CSS.escape(sms)}"]`)?.focus();
  }
 }
}
async function decideSms(button){
 const card=button.closest("[data-sms-id]");
 const id=card.dataset.smsId,action=button.dataset.smsAction;
 if(savingSms.has(id)||!synced||inboxError)return;
 const destination=card.querySelector("[data-sms-station]").value;
 const dayInput=card.querySelector("[data-sms-day]"),timeInput=card.querySelector("[data-sms-time]");
 if(action==="aceitar"){
  dayInput.min=dayNow();
  if(!dayInput.checkValidity()||!timeInput.checkValidity()){
   card.querySelector(".sms-schedule").open=true;
   (dayInput.checkValidity()?timeInput:dayInput).reportValidity();
   return;
  }
 }
 const epoch=sessionEpoch,originDay=ordersDay(),originStation=station;
 savingSms.add(id);renderSync();
 try{
  const result=await rest("rpc/decide_shop_sms",{p_id:id,p_action:action,p_station:destination,p_day:dayInput.value||null,p_time:timeInput.value||null,p_expected_round:Number(card.dataset.decisionRound)});
  if(epoch!==sessionEpoch)return;
  if(result.status==="contactado")inbox=inbox.map(message=>message.id===id?{...message,status:"contactado"}:message);
  else inbox=inbox.filter(message=>message.id!==id);
  if(result.status==="aceite"&&page==="encomendas"&&ordersDay()===originDay&&station===originStation)lastAcceptedSms={id:result.order_id,order:null};
  render();
 }catch{
  if(epoch===sessionEpoch)notice("Não foi possível confirmar a alteração ao SMS. Verifica o estado do pedido.");
 }finally{
  if(epoch===sessionEpoch){
   savingSms.delete(id);serial++;fetchDay=null;renderSync();await sync();
  }
 }
}
function pendingCards(){
 const selected=ordersDay();
 const local=smsPreview?.cardsFor(selected)||[];
 const today=dayNow();
 return selected===null||selected===today?[...inbox.map(message=>smsCard(message,smsChoices.get(message.id),station,today,esc)),...local]:local;
}
function boardContent(pending=pendingCards()){
 const dates=queueDates();
 const openOriginals=new Set(Array.from(main.querySelectorAll(`.${station}-ticket .sms-original[open]`),el=>el.closest("[data-order]").dataset.order));
 const shown=orders.filter(o=>!o.cancelled && (!o.handed||canUndo(o)) && o.tasks[station]!==undefined).sort(byTime);
 const lanes=preparationStates.map(n=>{
  const title=states[n];
  const excluded=filter!=="all" && filter!==statusKeys[n];
  const row=excluded?[]:shown.filter(o=>n===2?o.tasks[station]===2:o.tasks[station]!==2);
  let message="Sem encomendas";
  if(!loaded)message=networkProblem?"Sem ligação. Verifica a ligação à internet.":"A ligar ao posto…";
  if(excluded)message="Fora do filtro";
  const cards=row.map(o=>orderCard(o,n,openOriginals.has(o.id),dates));
  if(n===0&&!excluded)cards.unshift(...pending);
  return `<section class="lane ${cls[n]}${excluded?" filtered-out":""}">
   <div class="lane-head"><div><span class="state-dot"></span><h3>${title}</h3></div><span class="lane-count">${cards.length}</span></div>
   <div class="lane-body">${cards.join("")||empty(message)}</div>
  </section>`;
 });
 const accepted=lastAcceptedSms?.order;
 const receipt=accepted?`<div class="sms-acceptance"><div><strong>${esc(accepted.name)}</strong><small>Aceite · ${Object.keys(accepted.tasks).map(key=>stations[key]).join(" + ")} · ${esc(smsScheduleLabel(accepted.day,accepted.time,dates.today))}</small></div>${smsUndoButton(accepted)}</div>`:"";
 return `${inboxError&&(showingAllDays()||day===dates.today)?`<p class="error" role="status">${esc(inboxError)}</p>`:""}${receipt}<div class="board">${lanes.join("")}</div>`;
}
function listContent(){
 const stateKey=o=>o.cancelled?"cancelada":o.handed?"entregue":statusKeys[globalState(o)];
 const items=orders.filter(o=>listState==="all"||listState===stateKey(o)).sort(byTime);
 const actions=`<div class="history-tools">${button("users","Clientes e restaurantes","counter-history")}${button("chart","Mais pedidos","product-report")}${button("list","SMS recebidos","sms-receipts")}</div>`;
 return `${actions}<div class="list-tabs">${[["all","Todas"],...preparationStates.map(n=>[statusKeys[n],states[n]]),["entregue","Entregues"],["cancelada","Canceladas"]].map(([key,t])=>`<button data-list="${key}" aria-pressed="${key===listState}" class="${key===listState?"active":""}">${t}</button>`).join("")}</div><div class="order-table"><div class="table-row table-head"><span>Encomenda</span><span>Cliente</span><span>Hora prevista</span><span>Postos</span><span>Estado</span></div>${items.map(o=>`<div class="history-order"><button data-detail="${o.id}" class="table-row"><strong>${code(o.id)}</strong><span>${displayName(o.name)}</span><span>${esc(o.time)}<small>${o.sms?"SMS":esc(o.delivery)}</small></span><span>${Object.keys(o.tasks).map(k=>stations[k]).join(" + ")}</span><span>${o.cancelled?"Cancelada":o.handed?`<span class="delivered">${icon("check",14)} Entregue</span>`:statusPill(globalState(o))}</span></button>${trashButton(o.id)}</div>`).join("")||empty("Sem encomendas para estes critérios.")}</div>`;
}
function clientContent(){return `<section class="client-intro"><div><h2>Faça a sua encomenda</h2><p>Escolha uma barca, peixe ou marisco para levantar na loja ou receber por entrega.</p>${button("bag","Começar encomenda","new","primary")}</div></section>`;}
function queueTotal(pending){
 return pending.length+orders.filter(o=>!o.cancelled&&!o.handed&&o.tasks[station]!==undefined).length;
}
function render(){
 if(!teamSession)return;
 main.classList.toggle("order-queue",page==="encomendas");
 const focusedDay=document.activeElement?.dataset.queueDay;
 const focusedToggle=document.activeElement?.id==="queueFilterToggle";
 $("#pendingOrders").hidden=(!pendingOrders.length&&!pendingRemovals.length)||page==="cliente";
 document.title=(page==="encomendas"?"Encomendas":page==="cliente"?"Cliente":"Histórico")+" · Delicias do Mar";
 document.querySelectorAll("[data-nav]").forEach(a=>{a.classList.toggle("active",a.dataset.nav===page);if(a.dataset.nav===page)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
 const pending=page==="encomendas"?pendingCards():[];
 const total=page==="encomendas"?queueTotal(pending):orders.length;
 main.innerHTML=header()+(page==="cliente"?clientContent():(page==="encomendas"&&!focusMode?stationCards():"")+toolbar(total)+`<div id="results">${page==="encomendas"?boardContent(pending):listContent()}</div>`)+`<footer><span>Delicias do Mar <b>·</b> Loulé</span><span>${icon("waves",19)} Central de encomendas</span></footer>`;
 alignStationControls();updateClock();renderSync();
 if(focusedDay)main.querySelector(`[data-queue-day="${focusedDay}"]`)?.focus({preventScroll:true});
 if(focusedToggle)$("#queueFilterToggle")?.focus({preventScroll:true});
}
function rerenderResults(){
 const el=$("#results");
 if(el&&page==="encomendas"){
  const pending=pendingCards();
  main.querySelector(".queue-title .total").textContent=queueTotal(pending);
  el.innerHTML=boardContent(pending);
 }else if(el)el.innerHTML=listContent();
 renderSync();
}
function clearDayResults(){
 ++serial;fetchDay=null;lastAcceptedSms=null;orders=[];loaded=false;synced=false;
}
function setDay(d,live=false){
 const all=!d;
 if(all&&page!=="encomendas")return;
 const scopeChanged=page==="encomendas"&&all!==allQueueDays;
 if(scopeChanged){
  allQueueDays=all;
  try{localStorage.setItem("ddm-fila-todos-os-dias",String(all));}catch{}
 }
 if(!all)followToday=live;
 if(!scopeChanged&&(all||d===day))return;
 if(!all)day=d;
 clearDayResults();render();sync();
}
function refreshQueueDay(){
 if(!teamSession||page!=="encomendas"||busy||document.hidden)return;
 if(dialog.open&&(dialogMode!=="sheet-reader"||!showingAllDays()))return;
 const today=dayNow();
 if(lastClockDay===today)return;
 if(dialog.open){
  const order=findOrder(detailId);
  if(order)panel.querySelector(".sheet-reader .modal-head p").innerHTML=queueSchedule(order,queueDates());
 }
 const advance=followToday&&day===lastClockDay;
 lastClockDay=today;
 if(advance&&!showingAllDays()){setDay(today,true);return;}
 if(advance)day=today;
 render();
}
function updateOrder(o){if(!showingAllDays()&&o.day!==day)return;const i=orders.findIndex(x=>x.id===o.id);if(i<0)orders.push(o);else if(orders[i].version<=o.version)orders[i]=o;}
async function mutate(o,action,extra={}){
 if(busy||!o||(o.handed&&action!=="undo")||(o.cancelled&&action!=="reopen"))return;
 const target=extra.station||station;
 if(action==="handoff"&&globalState(o)!==2)return;
 busy=true;savingId=o.id;saveMessage="A guardar…";++serial;renderSync();
 try{
 const originPage=page,originDay=ordersDay(),deviceStation=station;
 const order=await changeOrder(o.id,{taskVersion:o.taskVersions[target],revision:o.revision,action,station:target,deviceStation,...extra});
 ++serial;updateOrder(order);saveMessage="Alteração guardada.";
 if(ordersDay()===originDay){synced=true;networkProblem=false;lastSync=Date.now();}
 if(["advance","handoff"].includes(action)&&page===originPage&&station===deviceStation&&ordersDay()===originDay){
  if(dialog.open)dialog.close();
  if(action==="handoff")offerUndo(order);
  else if(!order.handed&&!order.cancelled&&order.tasks[target]===2&&order.taskVersions[target]===o.taskVersions[target]+1){
   offerUndo(order,target,statusKeys[o.tasks[target]]);
  }
 }
 if(action==="undo"||(action==="back"&&extra.previousStatus))clearUndo();
 render();if(dialog.open&&dialogMode==="detail")drawDetail();
 if(action==="cancel")notice("Encomenda cancelada.");
 if(action==="reopen")notice("Encomenda reaberta.");
 }catch(e){saveMessage="Não foi possível confirmar. A atualizar o estado…";notice(e.message||"Não foi possível guardar.");busy=false;await sync();if(dialog.open&&dialogMode==="detail")drawDetail();saveMessage="Confirma o estado antes de tentar novamente.";}
 finally{busy=false;renderSync();if(!loaded)void sync();}
}
function openDialog(mode){dialogMode=mode;dialog.classList.toggle("form-dialog",mode==="order");if(!dialog.open)dialog.showModal();dialog.scrollTop=0;}
const modalHead=(eyebrow,title)=>`<div class="modal-head"><div><div class="kicker">${eyebrow}</div><h2 id="dialog-title">${title}</h2></div><button class="close" type="button" data-act="close" aria-label="Fechar">${icon("close",20)}</button></div>`;
let trashTarget=null;
function askTrash(id,entry,order){
 if(page==="cliente"||!teamSession||(!entry&&!order))return;
 const data=entry?.payload.payload;
 const name=data?.name||data?.customer_name||order?.name;
 const date=data?.day||data?.business_date||order?.day;
 const time=data?.time||data?.scheduled_time||order?.time||"Hora a combinar";
 const drawing=data?.drawing||order?.sheet;
 const items=data?.items?.map(i=>[i.quantity,i.unit,i.product,i.budget?i.budget+" €":"",i.cut].filter(Boolean).join(" "))
  ||order?.items?.map(i=>label(i)+" · "+lineDescription(i))||[];
 const ref=entry?"Neste aparelho · "+entry.token.slice(-6):order.ref||code(id);
 trashTarget={id,entry,epoch:sessionEpoch,saving:false};
 openDialog("trash");
 panel.innerHTML=modalHead(esc(ref),"Retirar encomenda?")+`<div class="modal-body trash-confirmation">
  <strong class="trash-customer">${displayName(name)}</strong>
  <p>${date?dateText(date,{day:"numeric",month:"long"})+" · ":""}${esc(time)}</p>
  ${order?.sms?`<p class="sms-text">${esc(order.note)}</p>`:drawing?sheetImage(drawing):`<ul>${items.map(item=>`<li>${esc(item)}</li>`).join("")}</ul>`}
  <p>A encomenda sai dos postos e do histórico.</p>
  <p data-trash-error role="alert"></p><div class="trash-actions">
  <button type="button" class="btn" data-act="close">Manter encomenda</button>
  <button type="button" class="btn" data-trash-confirm>Confirmar remoção</button></div></div>`;
 panel.querySelector(".trash-actions [data-act=close]").focus();
}
async function commitTrash(){
 const target=trashTarget;
 if(!target||target.saving||target.epoch!==sessionEpoch||dialogMode!=="trash")return;
 target.saving=true;
 const confirm=panel.querySelector("[data-trash-confirm]");
 confirm.disabled=true;confirm.textContent="A retirar…";
 try{
  if(target.entry)await deliveryQueue.discard(target.entry.token,target.entry);
  else await deliveryQueue.discardOrder(target.id);
  if(target.epoch!==sessionEpoch)return;
  if(target.entry)removedTokens.add(target.entry.token);
  else removedIds.add(target.id);
  orders=orders.filter(o=>!locallyRemoved(rawOrders.get(o.id)||o));
  if(undoAction?.order.id===target.id)clearUndo();
  if(trashTarget===target&&dialogMode==="trash")dialog.close();
  render();notice("Remoção guardada.");void sync();
 }catch(error){
  if(trashTarget!==target||dialogMode!=="trash"||target.epoch!==sessionEpoch)return;
  panel.querySelector("[data-trash-error]").textContent=error.message;
  confirm.disabled=false;confirm.textContent="Confirmar remoção";
 }finally{target.saving=false;}
}
const undoLabel=o=>o.delivery==="Entrega"?"Desfazer entrega":"Desfazer levantamento";
let undoAction=null,undoTimer;
function clearUndo(){
 clearTimeout(undoTimer);undoAction=null;
}
function canUndo(current){
 if(!undoAction||!current||current.id!==undoAction.order.id||current.cancelled||Date.now()>=undoAction.until)return false;
 const {order,target}=undoAction;
 if(target)return !current.handed&&current.tasks[target]===2&&current.taskVersions[target]===order.taskVersions[target];
 return current.handed&&current.revision===order.revision;
}
function offerUndo(order,target,previousStatus){
 clearUndo();undoAction={order,target,previousStatus,until:Date.now()+8000};
 undoTimer=setTimeout(()=>{clearUndo();rerenderResults();},8000);
}
let confirmOrder=null;
function confirmHistory(o,action){
 confirmOrder=o;openDialog("confirm");
 const cancel=action==="cancel";
 panel.innerHTML=modalHead(esc(code(o.id)),cancel?"Cancelar encomenda":undoLabel(o))+`<form class="modal-body" id="historyConfirm" data-action="${action}">
 <p>${displayName(o.name)} · ${esc(o.time)}</p>
 ${cancel?`<label class="field"><span id="reasonLabel">Motivo</span><select id="cancelReason" aria-labelledby="reasonLabel" required><option value="">Escolher motivo</option><option>Pedido do cliente</option><option>Artigo indisponível</option><option>Encomenda duplicada</option><option>Outro</option></select></label><label class="field" id="otherReason" hidden>Qual é o motivo?<input maxlength="200"></label>`:"<p>A encomenda voltará à fila de prontas.</p>"}
 <div class="history-actions"><button type="button" class="btn" data-detail="${o.id}">Voltar</button><button type="submit" class="btn primary">${cancel?"Confirmar cancelamento":"Confirmar"}</button></div></form>`;
 renderSync();
}
function openSheetReader(order,item){
 const src=item?item.drawing:order?.sheet;
 if(!src)return;
 detailId=order.id;
 const schedule=queueSchedule(order,queueDates());
 panel.innerHTML=`<section class="sheet-reader">
  <header class="modal-head"><div><h2 id="dialog-title">${displayName(order.name)}</h2>${schedule?`<p>${schedule}</p>`:""}</div>
  <button type="button" class="btn" data-act="close">Fechar</button></header>
  <div class="sheet-reader-paper">${item?`<h3>${esc(label(item))}</h3>`:""}${sheetImage(src,!!item)}</div></section>`;
 openDialog("sheet-reader");
 panel.querySelector("[data-act=close]").focus();
}
function openDetail(id){detailId=id;openDialog("detail");drawDetail();}
function openSmsHistory(){
 openDialog("sms-receipts");
 panel.innerHTML=modalHead("Histórico","SMS recebidos")+'<div class="modal-body sms-receipts"></div>';
 showSmsReceipts({body:panel.querySelector(".sms-receipts"),dialog,rest,esc,openOrder:openSmsOrder,
  checkService:smsPreview?undefined:checkSmsService});
}
async function openSmsOrder(receipt,isCurrent){
 const order=await readVisibleOrder(receipt.id);
 if(!isCurrent()||!order||order.sms!==receipt.sms_inbox_id)return false;
 // A encomenda pode ser para outro dia e ter saído do filtro do Histórico.
 serial++;fetchDay=null;listState="all";
 if(day!==order.day){day=order.day;orders=[];loaded=false;}
 history.replaceState(null,"","#historico");
 updateOrder(order);render();openDetail(order.id);void sync();
 return true;
}
async function checkSmsService(){
 const response=await fetch("/api/sms",{method:"HEAD",cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(8000)});
 if(response.headers.get("X-DDM-SMS-Check")==="configuration"){
  if(response.status===204)return "A entrada de SMS está configurada para este endereço.";
  if(response.status===503)return "Falta configurar a entrada de SMS para este endereço.";
 }
 throw Error("Não foi possível verificar a configuração da entrada de SMS.");
}
function detailLine(o,item,s,ready){
 const name=label(item);
 const repeat=page==="historico"&&canRepeatItem(o,item)
  ?`<button type="button" class="btn repeat-item" data-repeat-line="${item.line}" aria-label="Repetir ${esc(name)}">${icon("refresh",17)}Repetir</button>`:"";
 return `<div class="task-line">${icon(ready?"checked":s==="barcas"?"boat":"fish",18)}<div class="task-item-copy"><strong>${esc(name)}${item.qty>1&&s==="barcas"?" × "+fmtQty(item.qty):""}</strong><small>${esc(lineDescription(item))}${s==="barcas"&&item.note?" · "+esc(item.note):""}</small>${sheetImage(item.drawing,true)}</div>${repeat}</div>`;
}
function workControls(o,s){
 const n=o.tasks[s];
 return `<div class="task-head"><h3>${icon(s==="barcas"?"boat":"fish")} ${stations[s]}</h3>${statusPill(n)}</div>
 <div class="task-lines">${o.sheet?sheetImage(o.sheet):o.items.filter(i=>group(i)===s).map(i=>detailLine(o,i,s,n===2)).join("")}</div>
 ${o.handed||o.cancelled?"":`<div class="task-btns">${n===2?`<button class="btn minor" data-task="back" data-s="${s}">Reabrir preparação</button>`:""}${n<2?`<button class="btn dark" data-task="advance" data-s="${s}">${icon("check",15)}Pronta</button>`:""}</div>`}`;
}
function drawDetail(){
 const o=findOrder(detailId);if(!o)return;
 const pos=dialog.scrollTop;
 const state=o.cancelled?"Cancelada":o.handed?"Entregue":globalState(o)===2?"Pronta para entrega":"Por preparar";
 panel.innerHTML=modalHead(`${code(o.id)} · ${esc(o.channel)}`,displayName(o.name))+`<div class="modal-body"><div class="detail-info"><span>${icon("calendar",16)}${dateText(o.day,{day:"numeric",month:"short"})} · ${esc(o.time)}</span>${o.sms?"":`<span>${icon(modeIcon(o),16)}${esc(o.delivery)}</span>`}<span>${icon("user",16)}${typeName(o)}</span></div>
 ${o.address?`<p class="detail-contact">${esc(o.address)}</p>`:""}${o.note&&!o.sheet?`<div class="note">${icon("note",17)}<div><strong>${o.sms?"SMS original":"Notas de preparação"}</strong><p>${esc(o.note)}</p></div></div>`:""}
 ${o.tasks.barcas!==undefined?avoidNote(o)+boatContact(o):contactActions(o)}
 ${o.party?`<p>${esc(o.party)} pessoas · ${esc(occasions[o.occasion]||"")} ${esc(o.occasionOther||"")}</p>`:""}
 ${o.liked.length?`<p>Marisco preferido: ${esc(o.liked.join(", "))}</p>`:""}
 ${page==="historico"&&canRepeatOrder(o)?`<button type="button" class="btn dark repeat-order" data-repeat-order>${icon("refresh",18)}Repetir encomenda</button>`:""}
 ${Object.keys(o.tasks).sort((a,b)=>a===station?-1:b===station?1:0).map(s=>`<section class="task">${workControls(o,s)}</section>`).join("")}
 <div class="global"><div><small>Estado da encomenda completa</small><strong>${state}</strong></div>${globalState(o)===2&&!o.handed&&!o.cancelled?`<button class="btn primary" data-task="handoff">${icon("bag",16)} ${handoffLabel(o)}</button>`:""}</div>
 ${o.cancelled?`<p>Motivo: ${esc(o.reason)}</p>`:""}
 <div class="history-actions">${trashButton(o.id)}${o.cancelled?'<button class="btn" data-task="reopen">Reabrir</button>':o.handed?`<button class="btn" data-confirm="undo">${undoLabel(o)}</button>`:'<button class="btn" data-confirm="cancel">Cancelar encomenda</button>'}</div></div>`;
 dialog.scrollTop=pos;
 renderSync();
}

const mkKey=()=>globalThis.crypto?.randomUUID?.()||"demo-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);

const occasions={refeicao:"Refeição",evento:"Evento",petisco:"Petisco",outro:"Outro"};
const capacities={bp:3,bm:6,bg:10};
const boatBudgets={bp:[50,100],bm:[100,200],bg:[200,400]};
const steps=["Pessoas","Ocasião","Marisco","Artigos","Contacto e horário","Resumo"];
const stepTitles=["Quantas pessoas são?","Qual é a ocasião?","Que marisco prefere?","Escolha a sua barca","Quando vem levantar a barca?","A sua barca"];
const drafts=new Map();
let draftScope="",draftStep=1,hadFormError="";
const keyFor=(scope,user=teamSession.user.id)=>"ddm-questionario-2-"+user+"-"+scope;
function forgetDraft({user,token,path}){
 const scopes=path==="rpc/create_counter_sheet"?["Folha"]:["Rapida","Equipa","Cliente"];
 for(const scope of scopes){
  const key=keyFor(scope,user);
  try{
   const saved=JSON.parse(localStorage.getItem(key));
   if((saved?.draft||saved?.quick||saved)?.requestKey===token)localStorage.removeItem(key);
  }catch{}
 }
}
function persistDraft(){
 if(!draft)return;
 const snapshot={draft,step:draftStep};
 drafts.set(draftScope,snapshot);
 try{localStorage.setItem(keyFor(draftScope),JSON.stringify(snapshot));}catch{}
}
function startOrder(scope="Cliente"){
 if(!teamSession)return;
 let saved=drafts.get(scope);
 try{
  const oldKey="ddm-questionario-1-"+scope;
  const legacy=localStorage.getItem(oldKey);
  if(legacy&&!localStorage.getItem(keyFor(scope))){localStorage.setItem(keyFor(scope),legacy);localStorage.removeItem(oldKey);}
  saved=JSON.parse(localStorage.getItem(keyFor(scope)));
 }catch{}
 const t=new Date(Date.now()+3600000);
 draftScope=scope;draftStep=saved?.step||1;hadFormError="";
 draft=saved?.draft||{channel:scope,requestKey:mkKey(),party:null,occasion:"",occasionOther:"",liked:[],avoid:[],likedText:"",avoidText:"",
  boatCount:1,boatUse:"",itemCategory:1,items:[],name:"",type:"particular",phone:"",delivery:"Levantamento",address:"",
  day:defaultOrderDay(t),time:new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(t),note:"",priority:false};
 for(const item of draft.items){
  if(item.catalogEntry&&!product(item.product))catalog.push(item.catalogEntry);
 }
 openDialog("order");drawForm();
}
function normalizedPhone(value){
 const digits=String(value??"").replace(/[\s()-]/g,"");
 if(/^[0-9]{9}$/.test(digits))return "+351"+digits;
 return /^\+[1-9][0-9]{7,14}$/.test(digits)?digits:"";
}
const preferences=(o,k)=>[...o[k],o[k+"Text"].trim()].filter(Boolean);
function limitBoatBudget(id,value){
 const [min,max]=boatBudgets[id];
 return Math.min(max,Math.max(min,Number(value)||min));
}
function boatForBudget(budget){
 if(budget<boatBudgets.bm[0])return "bp";
 return budget<boatBudgets.bg[0]?"bm":"bg";
}
function budgetForBoat(id,value){
 const [min,max]=boatBudgets[id];
 return Math.min(id==="bg"?max:max-10,Math.max(min,value));
}
function allItems(){
 const suggested=Math.max(boatBudgets.bp[0],Number(draft.party)*20);
 const initial=Object.hasOwn(boatBudgets,draft.boatChoice)?budgetForBoat(draft.boatChoice,suggested):suggested;
 const budget=Math.min(boatBudgets.bg[1],Math.max(0,Math.round(Number(draft.adjustedBudget??initial)/10)*10));
 const size=boatForBudget(budget);
 return [{product:size,qty:1,people:Number(draft.party)||null,budget,use:draft.occasion==="petisco"?"Petisco":"Refeição",note:""},...draft.items];
}
const input=(label,key,value,attrs="")=>`<label class="field"><span>${label}</span><input data-field="o.${key}" value="${esc(value)}" ${attrs}></label>`;
function options(group,values,selected){
 return `<div class="quiz-options">${values.map(([key,label])=>`<button type="button" data-pick="${group}" data-value="${esc(key)}" aria-pressed="${Array.isArray(selected)?selected.includes(key):key===selected}">${esc(label)}</button>`).join("")}</div>`;
}
function partyStep(){
 return `<label class="party-slider"><output>${draft.party?partyLabel(draft.party):"Por indicar"}</output><input aria-label="Número de pessoas" data-field="o.party" type="range" min="0" max="12" value="${Number(draft.party)||0}"><small>Opcional · Até 12 pessoas</small></label>`;
}
function shellfish(group,title){
 const names=catalog.filter(p=>p.cat===2||p.cat===3||["polvo","tigre","lulas"].includes(p.id)).map(p=>[p.name,p.name]);
 return `<fieldset><legend>${title}</legend>${options(group,[["none","Sem preferência"],...names],draft[group].length||draft[group+"Text"]?draft[group]:["none"])}
 ${input("Outro (opcional)",group+"Text",draft[group+"Text"],'maxlength="60"')}</fieldset>`;
}
function articleStep(){
 const {product:selected,budget}=allItems()[0];
 const max=boatBudgets.bg[1],minimumOrder=boatBudgets.bp[0];
 const photos={bp:"barca_pequena.png",bm:"barca_media.png",bg:"barca_grande.png"};
 const cards=Object.keys(capacities).map(id=>`
  <button type="button" data-pick="boatChoice" data-value="${id}" aria-pressed="${selected===id}">
   <img src="./${photos[id]}" alt="">
   <b>${product(id).name}</b>
  </button>`).join("");
 return `<div class="budget-title"><span>Valor da barca</span><output for="boatBudget">${fmtQty(budget)} €</output></div>
 <div class="boat-options">${cards}</div>
 <label class="boat-budget">
 <input id="boatBudget" type="range" data-field="o.adjustedBudget" aria-label="Ajustar valor da barca" aria-valuetext="${fmtQty(budget)} € · ${product(selected).name}" min="0" max="${max}" step="10" value="${budget}">
 <small><span>0 €</span><span>${max} €</span></small></label>
 <p class="budget-minimum" ${budget<minimumOrder?"":"hidden"}>O valor mínimo para encomendar é ${minimumOrder} €.</p>`;
}
function contactStep(){
 return ` <div class="form-grid">${input("Dia","day",draft.day,`type="date" min="${dayNow()}" max="${shiftDay(dayNow(),365)}" required`)}${input("Hora","time",draft.time,'type="time" required')}</div>
 <fieldset class="name-pad" data-ink><legend>Nome para a barca</legend>
 <canvas width="600" height="150" aria-label="Área para desenhar o nome da barca"></canvas>
 <button type="button" class="btn">Limpar desenho</button></fieldset>
 
 ${input("Telemóvel (opcional)","phone",draft.phone,'type="tel" inputmode="tel" maxlength="40" placeholder="Número português ou +indicativo e número"')}

 ${input("Notas (opcional)","note",draft.note,'maxlength="600"')}
 ${draftScope==="Equipa"?`<label class="checkfield"><input type="checkbox" data-field="o.priority" ${draft.priority?"checked":""}> Encomenda prioritária</label>`:""}
`;
}
const partyLabel=n=>fmtQty(n)+" "+(Number(n)===1?"pessoa":"pessoas");
function review(){
 const description=[draft.party?partyLabel(draft.party):"",occasions[draft.occasion],draft.occasion==="outro"?draft.occasionOther:""].filter(Boolean).join(" · ");
 return `<div class="boat-summary"><strong>${esc(label(allItems()[0]))} · ${fmtQty(allItems()[0].budget)} €</strong><span>${esc(description)}</span></div>${draft.items.map(i=>`<p><strong>${esc(label(i))}${product(i.product).cat===0?" × "+fmtQty(i.qty):""}</strong> · ${esc(lineDescription(i))}</p>`).join("")}
 <p>Marisco preferido: ${esc(preferences(draft,"liked").join(", ")||"À maneira da casa")}</p>${preferences(draft,"avoid").length?`<p>Marisco a evitar · ${esc(preferences(draft,"avoid").join(", "))}</p>`:""}
 <p class="review-pickup">${esc(draft.delivery)} · ${esc(draft.day)} às ${esc(draft.time)}${draft.delivery==="Entrega"?" · "+esc(draft.address):""}</p>
 <div class="review-name">${displayName(draft.name)}${draft.phone?`<p>${esc(draft.phone)}</p>`:""}</div>${draft.note?`<p>${esc(draft.note)}</p>`:""}${draft.priority?"<p>Encomenda prioritária</p>":""}`;
}
function drawForm(){
 const pages=[partyStep,
  ()=>options("occasion",Object.entries(occasions),draft.occasion)+(draft.occasion==="outro"?input("Descreva a ocasião","occasionOther",draft.occasionOther,'maxlength="100"'):""),
  ()=>quizSection("liked","Marisco preferido",shellfish("liked","Há algum marisco de que goste especialmente?"),preferences(draft,"liked").length>0)
   +quizSection("avoid","Marisco a evitar",shellfish("avoid","Há algum de que não goste ou não possa comer?"),preferences(draft,"avoid").length>0),
  articleStep,contactStep,review];
 panel.innerHTML=modalHead("PASSO "+draftStep+" DE 6 · "+steps[draftStep-1],stepTitles[draftStep-1])+`<form id="quizForm" class="modal-body quiz" data-step="${draftStep}" autocomplete="off">
 <progress value="${draftStep}" max="6" aria-label="Progresso"></progress>${pages[draftStep-1]()}
 <p id="quizError" role="alert">${esc(hadFormError)}</p><div class="form-foot">${draftStep>1?`<button type="button" class="btn" data-quiz-back ${busy?"disabled":""}>Voltar</button>`:""}
 <button class="btn primary" type="submit" ${busy?"disabled":""}>${busy?"A registar…":draftStep===6?"Confirmar encomenda":"Continuar"}</button></div></form>`;
 const pad=panel.querySelector("[data-ink]");
 if(pad)openPad(pad,decodeNameDrawing(draft.name),drawing=>{
  draft.name=drawing?encodeNameDrawing(drawing):"";
  persistDraft();
 });
 persistDraft();
}
function quizSection(key,title,content,initiallyOpen=false){
 const existing=panel.querySelector(`#quizForm[data-step="${draftStep}"] details[data-section="${key}"]`);
 return `<details class="quiz-section" data-section="${key}" ${(existing?existing.open:initiallyOpen)?"open":""}><summary>${title}</summary>${content}</details>`;
}
function nextQuizStep(){

 draftStep++;hadFormError="";drawForm();dialog.scrollTop=0;
 const title=panel.querySelector("h2");title.tabIndex=-1;title.focus({preventScroll:true});
}
function quizError(){
 if(draftStep===2&&!draft.occasion)return "Indique a ocasião.";
 if(draftStep===2&&draft.occasion==="outro"&&Array.from(draft.occasionOther).length>100)return "A descrição da ocasião pode ter até 100 caracteres.";
 if(draftStep===3){
  for(const key of ["liked","avoid"]){
   const items=preferences(draft,key);
   if(items.length>30)return "Escolha até 30 itens por lista de marisco.";
   if(items.some(s=>Array.from(s).length>60))return "Cada item de marisco pode ter até 60 caracteres.";
  }
 }
 if([4,6].includes(draftStep)&&allItems()[0].budget<boatBudgets.bp[0])return "Escolha um valor de pelo menos 50 € para encomendar.";
 if(draftStep===5){
  if(draft.phone.trim()&&!normalizedPhone(draft.phone))return "Indique 9 dígitos para Portugal ou + seguido do indicativo e do número (8 a 15 dígitos).";
  if(!decodeNameDrawing(draft.name))return "Desenhe o nome da barca para continuar.";
  if(draft.delivery==="Entrega"&&!draft.address.trim())return "Preencha a morada da entrega.";
 }
 return "";
}
function quizClick(b){
 if(busy)return;
 if(b.hasAttribute("data-quiz-back")){
  if(draftStep===1){dialog.close();return;}
  draftStep--;
 }else if(b.dataset.party){
  draft.party=Number(b.dataset.party);nextQuizStep();return;
 }else if(b.dataset.count){
  const key=b.dataset.count,max=draft.party;
  draft[key]=Math.max(1,Math.min(max,(Number(draft[key])||0)+Number(b.dataset.delta)));
 }else if(b.dataset.pick){
  const key=b.dataset.pick,v=b.dataset.value;
  if(key==="liked"||key==="avoid"){
   if(v==="none"){draft[key]=[];draft[key+"Text"]="";}
   else draft[key]=draft[key].includes(v)?draft[key].filter(x=>x!==v):[...draft[key],v];
  }else{
   if(key==="boatChoice"){
    const current=allItems()[0];
    if(current.product!==v)draft.adjustedBudget=budgetForBoat(v,Number(draft.party)*20);
   }
   else draft[key]=v;
   if(key==="occasion"&&v!=="outro"){nextQuizStep();return;}
  }
 }else if(b.dataset.add){
  if(draft.items.length>=48){notice("Máximo de 48 artigos adicionais.");return;}
  const p=product(b.dataset.add);
  const item={product:p.id,qty:1,cut:p.cat===1?cuts[0]:"",note:""};
  if(p.id.startsWith("custom-"))item.catalogEntry={...p};
  draft.items.push(item);
 }else if(b.dataset.drop!==undefined){draft.items.splice(Number(b.dataset.drop),1);}
 else return;
 hadFormError="";drawForm();
}
async function showReceipt(result,data){
 const epoch=sessionEpoch;
 let order;
 if(result.id){
  try{order=await readOne(result.id);}catch{/* A criação já foi confirmada pela loja. */}
 }
 if(!teamSession||epoch!==sessionEpoch||!dialog.open)return;
 if(order&&data.channel!=="Cliente"){
  if(!showingAllDays()&&day!==order.day){day=order.day;orders=[];loaded=false;}
  updateOrder(order);
 }
 const title=result.queued?"Guardada neste aparelho":"Encomenda confirmada";
 const ref=order?`<strong class="order-number">${esc(code(order.id))}</strong>`:"";
 const next=result.queued?"<p>O pedido segue para o posto quando a ligação voltar.</p>":"";
 dialogMode="success";
 panel.innerHTML=modalHead("ENCOMENDA",title)+`<div class="modal-body success">${ref}<p>${esc(data.delivery)} · ${esc(data.day)} às ${esc(data.time)}</p>${next}${button("check","Concluir","close","primary")}</div>`;
 render();
}
async function submitOrder(){
 if(busy)return;
 if(draft.day<dayNow()||draft.day>shiftDay(dayNow(),365)){
  draftStep=5;hadFormError="Escolha uma data válida para a encomenda.";drawForm();return;
 }
 const pending=draft,scope=draftScope;
 busy=true;hadFormError="";drawForm();
 try{
 const result=await deliveryQueue.submit("rpc/create_order",orderPayload({...pending,items:allItems()}));
 if(draft!==pending)return;
 if(drafts.get(scope)?.draft.requestKey===pending.requestKey)drafts.delete(scope);
 draft=null;draftStep=1;
 await showReceipt(result,pending);
 }catch(e){if(draft===pending){hadFormError=e.message||"Não foi possível registar o pedido.";busy=false;drawForm();dialog.scrollTop=0;}}finally{busy=false;}
}
// Catálogo da equipa: identificação, artigos e horário.
// O posto Barcas e o separador Cliente partilham o questionário, com rascunhos separados.
let quick=null,qEntry=null,qEdit=-1,qStep=1,qError="";
function persistQuick(){
 if(!quick||!teamSession)return;
 if(quick.touched&&quick.sheetKey)counter.keepCatalogLink(quick);
 try{localStorage.setItem(keyFor("Rapida"),JSON.stringify({quick,qEntry,qEdit,qStep}));}
 catch{notice("Sem espaço para guardar o rascunho. Mantenha esta janela aberta.");}
}
const opts=(items,v)=>items.map(([id,t])=>`<option value="${esc(id)}" ${String(v)===String(id)?"selected":""}>${esc(t)}</option>`).join("");
const qinput=(label,key,value,attrs="")=>`<label class="field"><span>${label}</span><input data-qf="${key}" value="${esc(value)}" ${attrs}></label>`;
function qDefault(id){
 const p=product(id);
 return {product:id,name:p.name,measure:"weight",weight:1,qty:1,cut:p.cat===1?cuts[0]:"",people:p.cat===0?capacities[p.id]||3:1,use:"Refeição",budget:p.budget||0,note:"",
  ...(p.id.startsWith("custom-")?{catalogEntry:{...p}}:{})};
}
function restoreQuick(){
 if(quick)return;
 try{
  const saved=JSON.parse(localStorage.getItem(keyFor("Rapida")));
  if(!saved?.quick?.requestKey||!Array.isArray(saved.quick.items))return;
  quick=saved.quick;qEntry=saved.qEntry;qEdit=saved.qEdit??-1;qStep=saved.qStep===2?2:1;
  // Earlier versions opened an untouched draft with a preselected sea bass.
  if(quick.touched===false&&!quick.items.length)qEntry=null;
  for(const item of [...quick.items,qEntry]){
   if(item?.catalogEntry&&!product(item.product))catalog.push(item.catalogEntry);
  }
 }catch{}
}
function defaultOrderDay(time){
 const earliest=lisbonDay(time);
 return !showingAllDays()&&day>earliest?day:earliest;
}
function newQuick(){
 const t=new Date(Date.now()+3600000);
 return {requestKey:mkKey(),touched:false,channel:"Equipa",name:"",phone:"",type:"particular",delivery:"Levantamento",address:"",
  day:defaultOrderDay(t),time:new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Lisbon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(t),note:"",priority:false,items:[]};
}
function clearCustomerDetails(){
 quick.phone="";quick.address="";
}
function setCustomer({name,type,contact,typed}){
 // Editing the spelling of a typed name keeps the details. Choosing a different
 // contact, removing the name or changing the customer type starts a new identity.
 if(quick.type!==type||(quick.contact||null)!==contact||!name.trim())clearCustomerDetails();
 Object.assign(quick,{name,type,contact,typed});
}
function linkSheet(sheet){
 const linked=quick.sheetKey===sheet.requestKey;
 const previous=linked?quick.sheetInputs:null;
 // Compare each field separately. Simply returning to the catalogue must not
 // overwrite its own edits with unchanged values from the sheet.
 const nameEdited=previous?previous.nameEdit!==sheet.nameEdit:!quick.nameFromCatalog||sheet.nameEdit;
 if((linked&&nameEdited)||(!linked&&!quick.name.trim())){
  if(previous&&previous.contact!==sheet.contact)clearCustomerDetails();
  setCustomer({name:sheet.name,type:sheet.kind,typed:sheet.typed,contact:sheet.selected?sheet.contact:null});
  quick.identifying=false;
 }
 if(!linked&&sheet.name.trim()&&(quick.name!==sheet.name||quick.type!==sheet.kind))return;
 if(previous){
  if(previous.day!==sheet.day)quick.day=sheet.day;
  if(previous.time!==sheet.time)quick.time=sheet.time;
 }else if(!quick.touched){
  if(sheet.time||sheet.day!==dayNow())quick.day=sheet.day;
  if(sheet.time)quick.time=sheet.time;
 }
 quick.sheetKey=sheet.requestKey;
 quick.sheetInputs={nameEdit:sheet.nameEdit,contact:sheet.contact,day:sheet.day,time:sheet.time};
}
function startQuick(){
 if(!teamSession)return;
 restoreQuick();
 const sheet=dialog.open&&dialogMode==="sheet"?counter.current():null;
 if(!quick||(quick.touched===false&&quick.sheetKey&&quick.sheetKey!==sheet?.requestKey)){
  quick=newQuick();qEntry=null;qStep=1;qEdit=-1;
 }
 qError="";
 if(sheet){
  linkSheet(sheet);
  // Keep the original canvases mounted so the strokes can still be undone.
  const form=panel.querySelector("#counterForm"),heading=panel.querySelector("#dialog-title");
  const catalogView=document.createElement("div"),scroll=dialog.scrollTop;
  catalogView.id="sheetCatalog";
  form.hidden=true;
  heading.replaceWith(catalogView);
  catalogView.onclick=event=>{
   if(busy||!event.target.closest(".back-to-sheet"))return;
   catalogView.replaceWith(heading);
   form.hidden=false;
   openDialog("sheet");
   counter.useCatalogName(quick);
   if(quick.sheetKey===sheet.requestKey){quick.sheetInputs.contact=sheet.contact;persistQuick();}
   dialog.scrollTop=scroll;
   panel.querySelector("[data-catalog]").focus({preventScroll:true});
  };
 }else panel.replaceChildren();
 openDialog("order");drawQuick();
 if(!sheet&&!quick.name.trim())void counter.refreshContacts();
}
function canRepeatItem(order,item){
 if(!order?.name||order.sms||order.sheet||decodeNameDrawing(order.name)||!item)return false;
 const p=product(item.product);
 return p?.cat>0&&p.cat<categories.length&&Object.hasOwn(unitKeys,p.unit)&&p.unit===item.unit&&item.qty>0;
}
function canRepeatOrder(order){
 return order?.items.length>=2&&order.items.length<=50&&order.tasks.barcas===undefined
  &&!order.party&&!order.occasion&&!order.occasionOther&&!order.avoid.length&&!order.liked.length
  &&order.items.every(item=>canRepeatItem(order,item));
}
function repeatedItem(item){
 return {...qDefault(item.product),qty:item.qty,measure:item.measure||"weight",weight:item.weight??1,
  weightRange:item.weightRange,origin:item.origin,scales:item.scales,
  cut:item.cut||"",oven:!!item.oven,note:item.note||"",drawing:item.drawing||""};
}
function startRepeat(order,item){
 if(!teamSession||busy||!(item?canRepeatItem(order,item):canRepeatOrder(order)))return;
 restoreQuick();
 function prepare(){
  quick={...newQuick(),repeat:true,touched:true,name:order.name,type:order.type,phone:order.phone||"",delivery:order.delivery,
   address:order.delivery==="Entrega"?order.address||"":"",items:item?[]:order.items.map(repeatedItem),note:item?"":order.note||""};
  qEntry=item?repeatedItem(item):null;
  qStep=item?1:2;qEdit=-1;
  startQuick();
 }
 // Os rascunhos de versões anteriores são sempre preservados até a equipa escolher.
 if(!quick||quick.touched===false){prepare();return;}
 openDialog("repeat-confirm");
 panel.innerHTML=modalHead("Equipa","Tem uma encomenda por terminar")+`<div class="modal-body"><p>Repetir ${item?esc(label(item)):"esta encomenda"} para ${esc(order.name)} substitui o rascunho do catálogo.</p><div class="form-foot"><button class="btn" type="button" data-resume-quick>Retomar rascunho</button><button class="btn primary" type="button" data-replace-quick>Substituir e repetir</button></div></div>`;
 panel.querySelector("[data-resume-quick]").onclick=startQuick;
 panel.querySelector("[data-replace-quick]").onclick=prepare;
}
const families=[[1,"Peixe Fresco"],[2,"Marisco Fresco"],[3,"Marisco Cozido"],[0,"Barcas"],[4,"Congelados"]];
function qPicker(){
 const family=families.find(([id])=>id===quick.family);
 if(!family)return `<div class="catalog-families" role="group" aria-label="Famílias">${families.map(([id,name])=>
  `<button type="button" data-qcategory="${id}"><span>${icon(categoryIcons[id],26)}</span>${name}${icon("right")}</button>`).join("")}</div>`;
 const products=catalog.filter(p=>p.cat===quick.family&&p.name!=="Folha de balcão");
 return `<button type="button" class="catalog-parent" data-qact="families">${icon("right")}${family[1]}</button>
  <div class="catalog-products" role="group" aria-label="Produtos">${products.map(p=>
   `<button type="button" class="btn" data-qproduct="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>`;
}
function qAmount(label,key,presets,whole=false){
 const value=qEntry[key],step=whole?1:0.01;
 return `<fieldset class="q-amount"><legend>${esc(label)}</legend>
  <div class="amount-row">${presets.map(n=>`<button type="button" data-qamount="i.${key}" value="${n}" aria-pressed="${Number(value)===n}">${fmtQty(n)}</button>`).join("")}
   <div class="amount-custom">
    <input type="number" inputmode="${whole?"numeric":"decimal"}" aria-label="${esc(label)}" placeholder="Outro" data-qf="i.${key}" value="${esc(value)}"
     min="${step}" max="${key==="weight"?100:9999}" step="${step}" required>
    <span aria-hidden="true">Outro</span>
   </div>
  </div></fieldset>`;
}
function qAmounts(p){
 if(p.cat===1)return fishEditor(qEntry,qAmount,icon);
 const whole=p.unit==="un.";
 return qAmount("Quantidade ("+p.unit+")","qty",whole?[1,2,3,4]:[0.5,1,2,3],whole);
}
function qEditor(continueButton){
 if(!qEntry)return qPicker();
 const p=product(qEntry.product);
 const cutOptions=cuts.map(x=>[x,x]);
 if(p.cat===1&&!cuts.includes(qEntry.cut))cutOptions.unshift([qEntry.cut,qEntry.cut||"Corte por indicar"]);
 const cut=p.cat===1?`<label class="field"><span>Preparação</span><select data-qf="i.cut">${opts(cutOptions,qEntry.cut)}</select></label>`:"";
 const instructions=qinput("Instruções do artigo (opcional)","i.note",qEntry.note,'maxlength="200" placeholder="Ex. embalar em separado"');
 return `<div class="editor">
 <div class="q-product-head">
  <button class="catalog-parent" type="button" data-qact="products" title="Trocar artigo">${icon("right")}${esc(qEntry.name||p.name)}</button>
  ${p.cat!==0?`<details><summary aria-label="Alterar nome do produto">${icon("pencil",18)} Alterar nome</summary>${qinput("Produto","i.name",qEntry.name,'required maxlength="100"')}</details>`:""}
 </div>
 ${p.cat===0?`<p class="boat-price">${icon("boat",16)} ${esc(p.size)} · Referência de ${p.budget} € em marisco por barca</p>${qAmount("N.º de barcas","qty",[1,2,3,4],true)}<div class="form-grid">${qinput("Pessoas por barca","i.people",qEntry.people,'type="number" min="1" max="300" step="1" required')}${qinput("Marisco por barca (€)","i.budget",qEntry.budget,`type="number" min="${boatBudgets[p.id][0]}" max="${boatBudgets[p.id][1]}" step="0.01" required`)}</div><label class="field"><span>Tipo de serviço</span><select data-qf="i.use">${opts(["Refeição","Petisco"].map(x=>[x,x]),qEntry.use)}</select></label>`:
 qAmounts(p)}
 <div class="item-notes">
  <details class="quiz-section"><summary>Notas do artigo</summary>${cut}${instructions}</details>
  ${drawingButton(icon)}
 </div>
 ${drawingEditor(icon)}
 <div class="item-actions"><button type="submit" class="btn outline">${qEdit<0?"Adicionar à encomenda":"Guardar artigo"}</button>
 ${continueButton}${qEdit>=0?'<button type="button" class="btn minor" data-qact="canceledit">Cancelar edição</button>':""}</div></div>`;
}
function catalogFooter(action){
 return `<div class="counter-footer"><div class="counter-bottom"><button type="button" class="text-action back-to-sheet">Voltar aos Post its</button>${action}</div></div>`;
}
function drawCatalogName(catalogView){
 const next='<button class="btn primary" type="submit">Continuar</button>';
 const person={kind:quick.type,name:quick.name,typed:quick.typed&&!decodeNameDrawing(quick.name)};
 (catalogView||panel).innerHTML=modalHead("Catálogo","Para quem é?")+`<form id="qNameForm" class="counter-form">
  ${counter.nameFields(person,"catalog")}
  <p data-name-error role="alert"></p>
  ${catalogView?catalogFooter(next):`<div class="form-foot">${next}</div>`}</form>`;
 const form=$("#qNameForm"),pad=$("#catalogNamePad"),field=$("#catalogName");
 counter.updateRecents();
 function write(name){
  setCustomer({name,type:quick.type,contact:null,typed:quick.typed});quick.touched=true;
  form.querySelector("[data-name-error]").textContent="";
  persistQuick();
 }
 if(pad)openPad(pad,decodeNameDrawing(quick.name),png=>write(png?encodeNameDrawing(png):""),
  {undo:true,minDisplayHeight:105,clearName:form.querySelector("[data-clear-name]")});
 if(field)field.oninput=()=>write(field.value);
 function proceed(){
  if(!quick.name.trim()){
   form.querySelector("[data-name-error]").textContent="Indique o nome para continuar.";
   field?.focus();return;
  }
  quick.identifying=false;quick.touched=true;drawQuick();dialog.scrollTop=0;
 }
 form.onsubmit=event=>{event.preventDefault();proceed();};
 form.onclick=event=>{
  const b=event.target.closest("button");if(!b)return;
  if(b.dataset.contact){
   const c=counter.contact(b.dataset.contact);if(!c)return;
   setCustomer({type:c.kind,name:c.name,contact:c.contact_id,typed:!decodeNameDrawing(c.name)});
   proceed();return;
  }
  if(b.dataset.choice&&b.dataset.choice!==quick.type){
   quick.type=b.dataset.choice;quick.typed=false;
  }else if(b.hasAttribute("data-type-name")||b.hasAttribute("data-draw-name")){
   quick.typed=b.hasAttribute("data-type-name");
  }else return;
  write("");drawQuick();
  if(quick.typed)$("#catalogName")?.focus();
 };
}
function drawQuick(){
 if(!quick)return;
 persistQuick();
 const catalogView=panel.querySelector("#sheetCatalog");
 if(quick.identifying||!quick.name.trim()){drawCatalogName(catalogView);return;}
 const cart=quick.items.map((i,k)=>`<div class="cart-row"><div><strong>${esc(label(i))} ${product(i.product).cat===0&&i.qty>1?"× "+fmtQty(i.qty):""}</strong><small>${esc(lineDescription(i))}</small>${sheetImage(i.drawing,true)}</div><button type="button" class="textbtn" data-qedit="${k}">Editar</button><button type="button" class="close" data-qremove="${k}" aria-label="Remover ${esc(label(i))}">${icon("trash",16)}</button></div>`).join("");
 const repeat=quick.repeat&&!catalogView;
 const head=repeat?modalHead("Equipa","Nova encomenda"):modalHead("Catálogo",`<button class="catalog-customer" type="button" data-qact="name" aria-label="Alterar nome"><span>${displayName(quick.name)}</span>${icon("pencil",18)}</button>`);
 const next=qEntry?'<button type="submit" form="qItemForm" class="btn primary" data-qfinish>Continuar</button>':qEdit>=0?'<button type="button" data-qact="canceledit" class="btn">Cancelar edição</button>':quick.items.length?'<button type="button" data-qact="next" class="btn primary">Continuar</button>':"";
 const edit='<button type="button" class="btn minor" data-qact="prev">Editar artigos</button>';
 const confirm=`<button type="submit" class="btn primary" ${busy?"disabled":""}>${icon("check",16)}${busy?"A registar…":"Confirmar encomenda"}</button>`;
 (catalogView||panel).innerHTML=head+`<div class="modal-body"><h3 class="catalog-section">${qStep===1?(qEntry?"Artigo":quick.family==null?"Famílias":"Produtos"):repeat?"Cliente e horário":"Horário e entrega"}</h3>${qError?`<div class="error" role="alert">${esc(qError)}</div>`:""}
 ${qStep===1?`<form id="qItemForm">${qEditor(catalogView?"":next)}</form>${quick.items.length?`<div class="cart-title"><strong>Artigos na encomenda</strong><span class="total">${quick.items.length}</span></div><div class="cart-lines">${cart}</div>`:""}
 ${catalogView?catalogFooter(next):!qEntry&&next?`<div class="form-foot">${next}</div>`:""}`:
 `<form id="qOrderForm">${repeat?`<div class="form-grid">${qinput("Nome do cliente ou restaurante","o.name",quick.name,'maxlength="80" required autocomplete="name"')}<label class="field"><span>Cliente</span><select data-qf="o.type">${opts([["particular","Particular"],["restaurante","Restaurante"]],quick.type)}</select></label></div>`:""}
 <div class="form-grid">${qinput("Telemóvel (opcional)","o.phone",quick.phone,'type="tel" maxlength="25" autocomplete="off" placeholder="9 dígitos ou +indicativo"')}<label class="field"><span>Modalidade</span><select data-qf="o.delivery">${opts(["Levantamento","Entrega"].map(x=>[x,x]),quick.delivery)}</select></label></div>
 ${quick.delivery==="Entrega"?qinput("Morada de entrega","o.address",quick.address,'maxlength="200" autocomplete="street-address" required'):""}
 <div class="form-grid">${qinput("Dia","o.day",quick.day,`type="date" min="${dayNow()}" max="${shiftDay(dayNow(),365)}" required`)}${qinput("Hora pretendida","o.time",quick.time,'type="time" required')}</div><label class="field"><span>Notas de preparação (opcional)</span><textarea data-qf="o.note" maxlength="600" rows="2">${esc(quick.note)}</textarea></label><label class="checkfield"><input type="checkbox" data-qf="o.priority" ${quick.priority?"checked":""}> Encomenda prioritária</label>
 <div class="summary"><strong>${quick.items.length===1?"1 artigo":quick.items.length+" artigos"}</strong><ul class="quick-summary-lines">${quick.items.map(i=>`<li><b>${esc(label(i))}${product(i.product).cat===0&&i.qty>1?" × "+fmtQty(i.qty):""}</b><span>${esc(lineDescription(i))}</span>${sheetImage(i.drawing,true)}</li>`).join("")}</ul></div>
 ${catalogView?edit+catalogFooter(confirm):`<div class="form-foot">${edit}${confirm}</div>`}</form>`}</div>`;
 if(qStep===1&&qEntry){
  const form=$("#qItemForm"),save=()=>{quick.touched=true;persistQuick();};
  if(product(qEntry.product).cat===1)bindFish(form,qEntry,save);
  bindDrawing(form,qEntry,save);
 }
}
async function submitQuick(){
 if(busy||!quick)return;
 if(quick.phone.trim()&&!normalizedPhone(quick.phone)){qError="Telemóvel inválido. Use 9 dígitos ou + e o indicativo, ou deixe em branco.";drawQuick();return;}
 if(quick.day<dayNow()||quick.day>shiftDay(dayNow(),365)){qError="Escolha uma data válida para a encomenda.";drawQuick();return;}
 const pending=quick;busy=true;qError="";drawQuick();
 (panel.querySelector("#sheetCatalog")||panel).querySelectorAll("input,select,textarea,button").forEach(el=>el.disabled=true);
 try{
  const result=await deliveryQueue.submit("rpc/create_order",orderPayload(pending));
  if(quick!==pending)return;
  counter.finishCatalog(pending);
  quick=null;qEntry=null;qStep=1;
  await showReceipt(result,pending);
 }catch(e){if(quick===pending){qError=e.message||"Não foi possível registar o pedido.";busy=false;drawQuick();dialog.scrollTop=0;}}finally{busy=false;}
}
document.addEventListener("input",e=>{
 const t=e.target;
 if(quick&&t.dataset.qf&&t.closest("#qItemForm,#qOrderForm")){
  const [who,k]=t.dataset.qf.split(".");
  quick.touched=true;
  (who==="i"?qEntry:quick)[k]=t.type==="checkbox"?t.checked:t.value;
  const amounts=t.closest(".amount-row");
  if(amounts)for(const option of amounts.querySelectorAll("[data-qamount]")){
   option.setAttribute("aria-pressed",Number(option.value)===t.valueAsNumber);
  }
  if(who==="o"&&(k==="day"||k==="time"))counter.updateSchedule(quick,k);
  persistQuick();return;
 }
 if(!t.closest("#quizForm")||!draft)return;
 if(t.dataset.field){const k=t.dataset.field.slice(2);draft[k]=t.type==="checkbox"?t.checked:t.value;}
 if(t.dataset.item!==undefined)draft.items[Number(t.dataset.item)][t.dataset.prop]=t.dataset.prop==="qty"?Number(t.value):t.value;
 if(t.dataset.field==="o.party"){draft.party=Number(t.value)||null;delete draft.adjustedBudget;delete draft.boatChoice;t.previousElementSibling.textContent=draft.party?partyLabel(draft.party):"Por indicar";}
 if(t.dataset.field==="o.adjustedBudget"){
  const amount=fmtQty(t.value)+" €";
  const selected=boatForBudget(Number(t.value));
  panel.querySelector(".budget-title output").textContent=amount;
  panel.querySelector(".budget-minimum").hidden=Number(t.value)>=boatBudgets.bp[0];
  $("#quizError").textContent="";
  t.setAttribute("aria-valuetext",amount+" · "+product(selected).name);
  panel.querySelectorAll(".boat-options button").forEach(card=>card.setAttribute("aria-pressed",card.dataset.value===selected));
 }
 if(["o.likedText","o.avoidText"].includes(t.dataset.field)){
  const key=t.dataset.field==="o.likedText"?"liked":"avoid";
  t.closest("fieldset").querySelector('[data-value="none"]').setAttribute("aria-pressed",!preferences(draft,key).length);
 }
 persistDraft();
});
document.addEventListener("toggle",e=>{
 if(e.target.isConnected&&e.target.matches(".sms-schedule")){
  const id=e.target.closest("[data-sms-id]").dataset.smsId;
  smsChoices.set(id,{...smsChoices.get(id),open:e.target.open});
 }
},true);
document.addEventListener("change",e=>{
 const t=e.target;
 if(t.id==="cancelReason"){const other=$("#otherReason");other.hidden=t.value!=="Outro";other.querySelector("input").required=!other.hidden;return;}
 const sms=t.closest("[data-sms-id]");
 if(sms){
  const id=sms.dataset.smsId;
  const choice={...smsChoices.get(id),open:sms.querySelector("details").open};
  if(t.matches("[data-sms-station]")){
   choice.station=t.value;
   sms.querySelector("[data-sms-station-label]").textContent="Preparar em";
  }else if(t.matches("[data-sms-day],[data-sms-time]")){
   choice.day=sms.querySelector("[data-sms-day]").value;
   choice.time=sms.querySelector("[data-sms-time]").value;
   sms.querySelector("summary span").textContent=smsScheduleLabel(choice.day,choice.time,dayNow());
   sms.querySelector("summary small")?.remove();
  }
  smsChoices.set(id,choice);
  return;
 }
 if(t.id==="orderDay"){closeQueueFilters(true);setDay(t.value);return;}
 if(quick&&t.dataset.qf==="o.delivery"){quick.delivery=t.value;drawQuick();return;}

});
document.addEventListener("submit",e=>{
 if(e.target.id==="historyConfirm"){
  e.preventDefault();
  const action=e.target.dataset.action;
  const reason=$("#cancelReason")?.value==="Outro"?$("#otherReason input").value.trim():$("#cancelReason")?.value;
  if(action==="cancel"&&!reason){notice("Indique um motivo.");return;}
  dialogMode="detail";drawDetail();mutate(confirmOrder,action,{reason});return;
 }
 if(e.target.id==="qItemForm"&&quick){
  e.preventDefault();
  if(!qEntry||busy)return;
  if(qEdit<0&&quick.items.length>=50){notice("Máximo de 50 artigos por encomenda.");return;}
  const item={...qEntry,qty:Number(qEntry.qty),weight:Number(qEntry.weight||1),people:Number(qEntry.people),budget:Number(qEntry.budget)};
  quick.touched=true;
  if(qEdit>=0)quick.items[qEdit]=item;else quick.items.push(item);
  qEdit=-1;qEntry=null;quick.family=null;qStep=e.submitter?.hasAttribute("data-qfinish")?2:1;
  drawQuick();dialog.scrollTop=0;return;
 }
 if(e.target.id==="qOrderForm"&&quick){e.preventDefault();submitQuick();return;}
 if(e.target.id==="quizForm"){
  e.preventDefault();if(busy)return;
  hadFormError=quizError();if(hadFormError){$("#quizError").textContent=hadFormError;return;}
  if(draftStep===6){submitOrder();return;}
  nextQuizStep();
 }
});
document.addEventListener("click",async e=>{
 dismissQueueFilters(e);
 // A tap on "Outro" should replace the preset, not append a digit to it.
 if(e.target.matches(".amount-custom input")&&e.target.closest(".amount-row").querySelector('[aria-pressed="true"]')){
  e.target.select();
  return;
 }
 const picker=e.target.closest("#quizForm .field,#qOrderForm .field,#counterForm .counter-schedule .field,.sms-schedule label")?.querySelector('input[type="date"],input[type="time"]');
 if(picker?.showPicker){try{picker.focus();picker.showPicker();e.preventDefault();return;}catch{/* Preferência nativa do navegador. */}}
 if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom){if(!busy&&!counter.isSaving())dialog.close();}return;}
 const b=e.target.closest("button");if(!b)return;
 if(b.hasAttribute("data-trash-confirm")){await commitTrash();return;}
 if(b.dataset.trashPending){
  const entry=pendingOrders.find(item=>item.token===b.dataset.trashPending);
  if(entry)askTrash(null,entry,null);
  return;
 }
 if(b.dataset.trashOrder){
  const id=b.dataset.trashOrder;
  askTrash(id,null,findOrder(id)||counter.historyOrder(id));return;
 }
 if(b.dataset.retryOrder){b.disabled=true;await deliveryQueue.resume(b.dataset.retryOrder);renderSync();return;}
 if(b.dataset.undoSms){await undoSms(b);return;}
 if(b.dataset.smsAction){await decideSms(b);return;}
 if(smsPreview&&b.dataset.act==="simulate-sms"){
  await smsPreview.simulate();if(filter==="pronta")filter="all";
  if(!showingAllDays()&&day!==dayNow())setDay(dayNow(),true);else if(smsPreview.smsDemo){fetchDay=null;await sync();}else render();
  return;
 }
 if(smsPreview&&b.dataset.decision){
  const result=await smsPreview.decide(b.closest("[data-incoming-id]")?.dataset.incomingId,b.dataset.decision,station);
  if(result?.message)notice(result.message);
  if(result?.station){filter="all";selectStation(result.station);await sync();}else render();
  return;
 }
 if(b.dataset.station){selectStation(b.dataset.station);return;}
 if(b.id==="queueFilterToggle"){
  b.setAttribute("aria-expanded",String(!openQueueFilters()));
  return;
 }
 if(b.dataset.queueDay){
  closeQueueFilters(true);
  if(b.dataset.queueDay==="all"){setDay(null);return;}
  const today=dayNow(),live=b.dataset.queueDay==="today";
  setDay(live?today:shiftDay(today,1),live);return;
 }
 if(b.dataset.filter){
  closeQueueFilters(true);
  filter=b.dataset.filter;render();
  if(!$("#queueFilterToggle"))document.querySelector(`[data-filter="${filter}"]`).focus();
  return;
 }
 if(b.dataset.list){listState=b.dataset.list;rerenderResults();return;}
 if(b.hasAttribute("data-quick-undo")){
  if(busy||!synced)return;
  if(!canUndo(findOrder(b.dataset.quickUndo))){clearUndo();rerenderResults();return;}
  const {order,target,previousStatus}=undoAction;
  await mutate(order,target?"back":"undo",target?{station:target,previousStatus}:{});
  return;
 }
 if(b.dataset.confirm){confirmHistory(findOrder(detailId),b.dataset.confirm);return;}
 if(b.matches("[data-repeat-line],[data-repeat-order]")){
  if(page!=="historico"||dialogMode!=="detail"||busy)return;
  const source=findOrder(detailId);
  if(b.hasAttribute("data-repeat-order"))startRepeat(source);
  else{
   const item=source?.items.find(i=>i.line===Number(b.dataset.repeatLine));
   if(item)startRepeat(source,item);
  }
  return;
 }
 if(b.dataset.readSheet){
  const order=findOrder(b.dataset.readSheet);
  openSheetReader(order,order?.items.find(i=>i.line===Number(b.dataset.readLine)));return;
 }
 if(b.dataset.detail){openDetail(b.dataset.detail);return;}
 if(b.dataset.advance){await mutate(findOrder(b.dataset.advance),"advance",{station:b.dataset.s||station});return;}
 if(b.dataset.handoff){await mutate(findOrder(b.dataset.handoff),"handoff");return;}
 if(b.dataset.task){await mutate(findOrder(detailId),b.dataset.task,{station:b.dataset.s||station});return;}
 if(quick&&b.closest("#dialog")&&busy)return;
 if(quick&&b.closest("#qItemForm"))quick.touched=true;
 if(quick&&b.dataset.qamount){
  const input=b.closest(".amount-row").querySelector("input");
  input.value=b.value;
  input.dispatchEvent(new Event("input",{bubbles:true}));
  return;
 }
 if(quick&&b.dataset.qcategory!==undefined){
  quick.family=Number(b.dataset.qcategory);qEntry=null;drawQuick();dialog.scrollTop=0;return;
 }
 if(quick&&b.dataset.qproduct){
  qEntry=qDefault(b.dataset.qproduct);
  if(["robalo","dourada"].includes(qEntry.product))qEntry.measure="pieces";
  drawQuick();dialog.scrollTop=0;return;
 }
 if(quick&&b.dataset.qmeasure){
  if(qEntry.measure===b.dataset.qmeasure)return;
  qEntry.measure=b.dataset.qmeasure;qEntry.qty=1;drawQuick();return;
 }
 if(quick&&b.dataset.qedit!==undefined){qEdit=+b.dataset.qedit;qEntry={...quick.items[qEdit]};drawQuick();dialog.scrollTop=0;return;}
 if(quick&&b.dataset.qremove!==undefined){
  const removed=Number(b.dataset.qremove);quick.items.splice(removed,1);
  if(qEdit===removed){qEdit=-1;qEntry=null;quick.family=null;}else if(qEdit>removed)qEdit--;
  drawQuick();return;
 }
 if(quick&&b.dataset.qact){
  const a=b.dataset.qact;
  if(a==="name"){
   quick.identifying=true;quick.typed=!decodeNameDrawing(quick.name);qError="";
   drawQuick();dialog.scrollTop=0;
   if(!panel.querySelector("#sheetCatalog"))void counter.refreshContacts();
   return;
  }
  if(a==="products"||a==="families"||a==="canceledit"){
   if(a==="canceledit")qEdit=-1;
   quick.family=a==="products"?product(qEntry.product).cat:null;
   qEntry=null;qError="";drawQuick();dialog.scrollTop=0;return;
  }
  if(a==="next"&&!quick.items.length)return;
  qStep=a==="next"?2:1;qError="";drawQuick();dialog.scrollTop=0;return;
 }
 if(b.closest("#quizForm")&&b.type==="button"){quizClick(b);return;}
 const act=b.dataset.act;
 if(act==="new")page==="cliente"?startOrder():page==="historico"?startQuick():counter.open(showingAllDays()?dayNow():day);
 if(act==="counter-history")counter.directory();
 if(act==="sms-receipts"&&page==="historico"&&teamSession){
  history.replaceState(null,"","#historico/sms");openSmsHistory();
 }
 if(act==="product-report"&&page==="historico"&&teamSession){
  openDialog("product-report");
  panel.innerHTML=modalHead("Histórico","Produtos mais pedidos")+'<div class="modal-body report"></div>';
  showProductReport({panel,dialog,rest,today:dayNow,esc});
 }
 if(act==="boat-order")startOrder("Equipa");
 if(act==="close"&&!busy)dialog.close();
 if(act==="focus"){focusMode=!focusMode;try{localStorage.setItem("ddm-modo-posto",String(focusMode))}catch{}document.body.classList.toggle("focus",focusMode);render();try{if(focusMode&&!document.fullscreenElement)await document.documentElement.requestFullscreen();else if(!focusMode&&document.fullscreenElement)await document.exitFullscreen();}catch{}}
});
dialog.addEventListener("cancel",e=>{if(busy||counter.isSaving())e.preventDefault();});
dialog.addEventListener("close",()=>{if(!dialog.open){
 if(dialogMode==="sheet-reader"&&teamSession&&page==="encomendas"){
  (main.querySelector(`[data-read-sheet="${CSS.escape(detailId)}"]`)||main).focus({preventScroll:true});
 }
 if(dialogMode==="sms-receipts"&&teamSession&&location.hash==="#historico/sms")history.replaceState(null,"","#historico");
 detailId=null;dialogMode="";trashTarget=null;
}});
// O modo posto mantém-se mesmo quando o navegador sai do ecrã inteiro.
window.addEventListener("hashchange",route);
window.addEventListener("online",()=>{updateFeed();void sync();});
window.addEventListener("offline",()=>{feed?.use(null);++serial;fetchDay=null;synced=false;networkProblem=true;renderSync();});
document.addEventListener("visibilitychange",()=>{
 updateFeed();
 if(!document.hidden){refreshQueueDay();sync();}
});
document.querySelector("#retrySync").onclick=sync;
const counter=counterSheets({panel,dialog,openDialog,modalHead,esc,icon,displayName,trashButton,rest,today:dayNow,lastDay:()=>shiftDay(dayNow(),365),keyFor,mkKey,onCatalog:startQuick,submit:deliveryQueue.submit,
 async onSaved(result){
  const epoch=sessionEpoch;
  // The sheet used the shared name. Keep a separate catalogue order if it has products.
  restoreQuick();
  if(quick&&quick.sheetKey===counter.current().requestKey&&!qEntry&&!quick.items.length){
   forgetDraft({user:teamSession.user.id,token:quick.requestKey,path:"rpc/create_order"});
   quick=null;
  }
  if(result.id){
   let o;try{o=await readOne(result.id);}catch{/* A folha já foi registada na loja. */}
   if(epoch!==sessionEpoch)return;
   if(o){++serial;if(!showingAllDays()&&day!==o.day){day=o.day;orders=[];loaded=false;}updateOrder(o);}
  }
  filter="all";render();notice(result.queued?"Folha guardada neste aparelho.":"Folha guardada.");if(result.id)void sync();
 }
});
smsPreview?.onChange(()=>{if(page==="encomendas")render();void sync();});
const auth=teamAuth(base,publicKey,showSession);
// Keep short retries for a lost channel, failed reads and unconfirmed writes.
setInterval(()=>{
 if(document.hidden||busy||!teamSession||!navigator.onLine)return;
 if(!feed?.active()||!synced||inboxError||pendingOrders.some(e=>!e.error)||pendingRemovals.some(e=>!e.error))void sync();
},3500);
setInterval(()=>{if(!document.hidden&&feed?.active())requestRefresh();},30000);
setInterval(()=>{updateClock();refreshDeadlines();refreshQueueDay();},1000);
