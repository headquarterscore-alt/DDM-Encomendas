import {openPad,encodeNameDrawing,decodeNameDrawing} from './handwriting.js';
import {shiftDay} from './datas.js';

export function counterSheets({panel,dialog,openDialog,modalHead,esc,icon,displayName,trashButton,rest,today,lastDay,keyFor,mkKey,onSaved,onCatalog,submit}) {
 let sheet, contacts=[], revision=0, saving=false, untouched=false;
 const drawings=new WeakMap();
 const sheetLayouts=new WeakMap();
 window.addEventListener("resize",()=>{
  if(dialog.open)sheetLayouts.get(panel.querySelector("#counterForm:not([hidden])"))?.();
 });
 const historyOrders=new Map();
 const key=()=>keyFor("Folha");
 const persist=()=>{untouched=false;try{localStorage.setItem(key(),JSON.stringify(sheet));}catch{}};
 // Only explicit edits on the sheet supersede a correction made in the catalogue.
 function persistName(){
  sheet.nameEdit=(sheet.nameEdit||0)+1;
  if(!sheet.name.trim())sheet.contact=mkKey();
  persist();
 }
 const freshIdentity=()=>({contact:mkKey(),name:"",typed:false});
 const message=text=>{const el=panel.querySelector('[data-sheet-message]');if(el)el.textContent=text;};
 const choice=(value,label,active)=>`<button type="button" class="btn" data-choice="${value}" aria-pressed="${active}">${label}</button>`;
 const pad=(id,label,width,height)=>`<div class="counter-pad" id="${id}"><canvas aria-label="${label}" width="${width}" height="${height}"></canvas><button type="button" class="btn pad-undo" title="Desfazer último traço" aria-label="Desfazer último traço">${icon("undo",24)}</button></div>`;
 function recentButtons(list,attr,prefix=""){
  return list.map(c=>`<button type="button" class="btn" ${attr}="${esc(c.contact_id)}">${prefix}${displayName(c.name)}</button>`).join("");
 }
 async function loadContacts(){
  const results=[];
  for(let offset=0;;offset+=100){
   const page=await rest('rpc/counter_contacts?limit=100&offset='+offset);
   results.push(...page);
   if(page.length<100)return results;
  }
 }
 async function refreshContacts(){
  const token=++revision;
  if(!contacts.length){try{contacts=JSON.parse(localStorage.getItem(keyFor("Contactos")))||[];}catch{}}
  updateRecents();
  try{
   const list=await loadContacts();
   if(token!==revision||!dialog.open||!panel.querySelector("#counterForm,#qNameForm"))return;
   contacts=list;updateRecents();
   try{localStorage.setItem(keyFor("Contactos"),JSON.stringify(["restaurante","particular"].flatMap(kind=>list.filter(c=>c.kind===kind).slice(0,5))));}catch{}
  }catch{if(token===revision&&!contacts.length)message("Pode escrever o nome deste cliente.");}
 }
 function open(selectedDay=today()){
  if(!sheet){try{sheet=JSON.parse(localStorage.getItem(key()));}catch{}}
  if(!sheet?.requestKey||untouched){
   const firstDay=today();
   const day=selectedDay>=firstDay&&selectedDay<=lastDay()?selectedDay:firstDay;
   sheet={...freshIdentity(),requestKey:mkKey(),kind:"particular",drawing:"",day,time:""};
   untouched=true;
  }
  openDialog("sheet");draw();
  void refreshContacts();
 }
 function updateRecents(){
  panel.querySelectorAll('[data-recents]').forEach(fillRecents);
 }
 function fillRecents(box){
  const kind=box.dataset.recents;
  const list=contacts.filter(c=>c.kind===kind);
  const trigger=box.closest("#counterForm")?.querySelector("[data-pick-name]");
  const picker=trigger?box:box.querySelector('details');
  const search=picker.querySelector('input'),results=picker.querySelector('[data-contact-results]');
  function filterContacts(){
   if(trigger?box.hidden:!picker.open)return;
   const normalize=name=>name.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
   const query=normalize(search.value);
   const matches=query?list.filter(c=>!decodeNameDrawing(c.name)&&normalize(c.name).includes(query)):list;
   results.innerHTML=recentButtons(matches,"data-contact")||'<p role="status">Sem contactos com esse nome.</p>';
  }
  if(trigger){
   // The sheet shows saved contacts only when the name label is opened.
   trigger.disabled=!list.length;
   if(!list.length){box.hidden=true;trigger.setAttribute("aria-expanded","false");}
   trigger.onclick=()=>{
    box.hidden=!box.hidden;
    trigger.setAttribute("aria-expanded",String(!box.hidden));
    filterContacts();
   };
  }else{
   const favourites=kind==="particular"?contacts.filter(c=>c.kind==="restaurante").slice(0,2):[];
   const shortcuts=box.querySelector('[data-contact-shortcuts]');
   shortcuts.innerHTML=recentButtons(favourites,"data-contact",icon("fork"))+recentButtons(list.slice(0,3),"data-contact");
   box.hidden=!shortcuts.childElementCount;
   picker.hidden=list.length<=3;
   if(picker.hidden)picker.open=false;
   picker.ontoggle=filterContacts;
  }
  search.oninput=filterContacts;
  search.onkeydown=e=>{if(e.key==="Enter")e.preventDefault();};
  filterContacts();
 }
 function dayLabel(){
  if(!sheet.day||sheet.day===today())return "Hoje";
  if(sheet.day===shiftDay(today(),1))return "Amanhã";
  return sheet.day.split("-").reverse().slice(0,2).join("/");
 }
 async function previousDrawing(contact){
  const query=new URLSearchParams({
   select:"counter_sheet",counter_contact_id:"eq."+contact,counter_sheet:"not.is.null",
   trashed_at:"is.null",status:"in.(ativa,entregue)",business_date:"lte."+today(),
   order:"business_date.desc,counter_time_unset.asc,scheduled_time.desc,id.desc",limit:"1"
  });
  const rows=await rest("orders?"+query);
  if(!rows.length)return "";
  const png=rows[0].counter_sheet;
  if(!isSheetDrawing(png))throw Error("Folha inválida");
  const image=new Image();
  image.src=png;
  await image.decode();
  return png;
 }
 const contactSearch=`<label class="field">Pesquisar pelo nome<input type="search" autocomplete="off"></label>
      <div class="contact-results" data-contact-results></div>`;
 function nameFields({kind,name,typed},prefix){
  const client=kind==="particular";
  return `<div class="counter-choices">${choice("particular","Cliente",client)}${choice("restaurante","Restaurante",!client)}</div>
    <div class="counter-recents" data-recents="${esc(kind)}" hidden><div class="counter-shortcuts" data-contact-shortcuts></div>
     <details class="contact-picker" hidden><summary>Ver todos</summary>${contactSearch}</details></div>
    ${!client||typed?`<label class="field">Nome ${client?"do cliente":"do restaurante"}<input id="${prefix}Name" maxlength="100" value="${esc(name)}" required></label>
    ${client?'<button type="button" class="text-action" data-draw-name>Desenhar nome</button>':""}`:
    `<div class="counter-label"><span>Nome<span class="name-suffix"> do cliente</span></span>
     <button type="button" class="text-action" data-clear-name disabled>Limpar nome</button>
     <button type="button" class="text-action" data-type-name>Usar teclado</button></div>
     ${pad(prefix+"NamePad","Desenhar nome do cliente",700,95)}`}`;
 }
 function sheetIdentity(){
  const client=sheet.kind==="particular",drawName=client&&!sheet.typed;
  const label=client?"Nome do cliente":"Nome do restaurante";
  const header=`<div class="counter-choices">${choice("particular","Cliente",client)}${choice("restaurante","Restaurante",!client)}
   <button type="button" class="counter-close" data-act="close" aria-label="Fechar">${icon("close",32)}</button></div>`;
  if(sheet.selected)return header+`<div class="counter-selected"><strong id="counterCustomer">${displayName(sheet.name)}</strong>
   <button type="button" class="text-action" data-other>Alterar contacto</button></div>`;
  return header+`<div class="counter-identity">
   <div class="counter-label">
    <button type="button" data-pick-name aria-expanded="false" aria-controls="counterContacts" disabled>${label}${icon("chev",16)}</button>
    ${drawName?`<button type="button" class="text-action" aria-label="Limpar nome" data-clear-name disabled>Limpar<span> nome</span></button>
    <button type="button" class="text-action" data-type-name>Usar teclado</button>`:client?'<button type="button" class="text-action" data-draw-name>Desenhar nome</button>':""}
   </div>
   <div id="counterContacts" data-recents="${esc(sheet.kind)}" hidden>${contactSearch}</div>
   ${drawName?pad("counterNamePad","Desenhar nome do cliente",700,38):`<div class="field"><input id="counterName" aria-label="${label}" maxlength="100" value="${esc(sheet.name)}" required></div>`}
  </div>`;
 }
 function draw(){
  const named=sheet.selected;
  panel.innerHTML=`<span id="dialog-title" hidden>Nova encomenda</span><form id="counterForm" class="counter-form">
   ${sheetIdentity()}
   <div class="counter-paper">${pad("counterOrderPad","Escrever o pedido",900,90)}</div>
   <div class="counter-schedule"><label class="field"><span id="sheetDayLabel">${dayLabel()}</span><input type="date" aria-label="Dia de levantamento" id="sheetDay" required min="${today()}" max="${lastDay()}" value="${esc(sheet.day)}"></label>
   <label class="field"><span id="sheetTimeLabel">${esc(sheet.time)||"+ Hora"}</span><input type="time" id="sheetTime" aria-label="Hora de levantamento" value="${esc(sheet.time)}"></label>
   ${named?'<button class="btn use-last-sheet" type="button" data-use-last hidden>Usar última folha</button>':""}</div>
   <div class="counter-footer"><button type="button" class="text-action" data-remove-copy hidden>Retirar cópia</button><p data-sheet-message role="status"></p>
   <div class="counter-bottom"><button type="button" class="text-action" data-catalog>Usar catálogo</button><button class="btn primary" type="submit">${icon("banknote",22)}Continuar${icon("banknote",22)}</button></div></div></form>`;
  updateRecents();
  const namePad=panel.querySelector('#counterNamePad');
  const nameHeight=()=>matchMedia("(min-width: 1200px) and (min-height: 640px)").matches?104:78;
  const fitName=namePad&&openPad(namePad,decodeNameDrawing(sheet.name),png=>{sheet.name=png?encodeNameDrawing(png):"";persistName();},
   {undo:true,minDisplayHeight:nameHeight(),clearName:panel.querySelector("#counterForm [data-clear-name]")});
  const paper=panel.querySelector('#counterOrderPad');
  const form=panel.querySelector('#counterForm');
  const reuse=form.querySelector("[data-use-last]"),remove=form.querySelector("[data-remove-copy]");
  // Keep strokes only while editing this sheet. Stored drafts still contain just the image.
  if(!drawings.has(sheet))drawings.set(sheet,{copiedBase:sheet.copied?sheet.drawing:""});
  const history=drawings.get(sheet);
  let readVersion=0;
  function updateCopyActions(){
   if(reuse){reuse.hidden=!!sheet.drawing;reuse.disabled=false;reuse.textContent="Usar última folha";}
   remove.hidden=!sheet.copied;
  }
  updateCopyActions();
  if(reuse)reuse.onclick=async()=>{
   if(reuse.disabled||saving||sheet.drawing)return;
   const version=++readVersion;
   const current=()=>version===readVersion&&form.isConnected&&dialog.open&&!sheet.drawing;
   reuse.disabled=true;reuse.textContent="A carregar…";message("");
   try{
    const png=await previousDrawing(sheet.contact);
    if(!current())return;
    if(!png){message("Ainda não há uma folha anterior para este contacto.");return;}
    history.copiedBase=png;sheet.drawing=png;sheet.copied=true;persist();draw();
   }catch{if(current())message("Não foi possível carregar a última folha. Tenta novamente ou escreve o pedido.");}
   finally{if(current())updateCopyActions();}
  };
  remove.onclick=()=>{
   if(!sheet.copied||saving)return;
   history.copiedBase="";sheet.drawing="";sheet.copied=false;persist();draw();
  };
  const saveButton=form.querySelector('button[type="submit"]');
  let writingPointer=null;
  paper.addEventListener("pointerdown",event=>{
   if(!event.isPrimary||event.button!==0||writingPointer!==null||!event.target.matches("canvas")||!event.target.hasPointerCapture(event.pointerId))return;
   writingPointer=event.pointerId;
   saveButton.disabled=remove.disabled=true;
   if(!sheet.drawing){
    readVersion++;
    if(reuse)reuse.hidden=true;
    message("");
   }
  });
  paper.addEventListener("lostpointercapture",event=>{
   if(event.pointerId===writingPointer){writingPointer=null;saveButton.disabled=remove.disabled=false;}
  });
  // Fit the initial paper between the name and schedule. Longer orders can still grow.
  function paperHeight(){
   const style=getComputedStyle(dialog);
   const insets=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth);
   const visibleHeight=Math.min(parseFloat(style.maxHeight),window.visualViewport?.height??window.innerHeight);
   const controlsHeight=form.offsetHeight-paper.querySelector("canvas").getBoundingClientRect().height;
   return Math.max(180,Math.floor(visibleHeight-insets-controlsHeight-3));
  }
  const fitOrder=openPad(paper,sheet.drawing,png=>{
   sheet.drawing=png;sheet.copied=!!history.copiedBase&&png===history.copiedBase;
   updateCopyActions();persist();
  },{undo:true,extend:true,minDisplayHeight:paperHeight(),onLimit:message,history});
  sheetLayouts.set(form,()=>{
   fitName?.(nameHeight());
   fitOrder(paperHeight());
  });
  form.oninput=e=>{
   if(e.target.type==="search")return;
   if(e.target.id==="counterName"){sheet.name=e.target.value;persistName();return;}
   if(e.target.id==="sheetDay"){sheet.day=e.target.value;form.querySelector("#sheetDayLabel").textContent=dayLabel();}
   if(e.target.id==="sheetTime"){sheet.time=e.target.value;form.querySelector("#sheetTimeLabel").textContent=sheet.time||"+ Hora";}
   persist();
  };
  form.onclick=e=>{
   if(saving)return;
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute("data-catalog")){
    // A previous sheet may still be loading. Do not let it replace the catalogue.
    readVersion++;updateCopyActions();
    onCatalog();return;
   }
   if(b.dataset.choice&&sheet.kind!==b.dataset.choice){sheet.kind=b.dataset.choice;Object.assign(sheet,freshIdentity(),{selected:false});}
   else if(b.dataset.contact){const c=contacts.find(c=>c.contact_id===b.dataset.contact);if(!c)return;Object.assign(sheet,{kind:c.kind,contact:c.contact_id,name:c.name,selected:true});}
   else if(b.hasAttribute('data-other'))Object.assign(sheet,freshIdentity(),{selected:false});
   else if(b.hasAttribute('data-type-name')||b.hasAttribute('data-draw-name'))Object.assign(sheet,{typed:b.hasAttribute('data-type-name'),name:""});
   else return;
   persistName();draw();
  };
  form.onsubmit=async e=>{
   e.preventDefault();if(saving||saveButton.disabled)return;
   if(!sheet.name.trim()){message("Indique o nome.");return;}
   if(!sheet.drawing){message("Escreva o pedido na folha.");return;}
   if(sheet.drawing.length>450000){message("A folha está demasiado cheia. Reduza o desenho antes de guardar.");return;}
   const pending=sheet;
   saving=true;panel.inert=true;message("A guardar…");
   try{
    const result=await submit("rpc/create_counter_sheet",{payload:{client_token:sheet.requestKey,kind:sheet.kind,contact_id:sheet.contact,name:sheet.name.trim(),day:sheet.day,time:sheet.time,drawing:sheet.drawing}});
    if(sheet!==pending)return;
    await onSaved(result);
    if(sheet!==pending)return;
    sheet=null;dialog.close();
   }catch(e){if(sheet===pending)message(e.status===404?"A folha aguarda a atualização da base de dados.":e.message);}
   finally{saving=false;panel.inert=false;}
  };
 }
 async function directory(){
  const token=++revision;
  historyOrders.clear();
  openDialog("counter-history");panel.innerHTML=modalHead("Histórico","Clientes e restaurantes")+'<div class="modal-body" data-directory>A carregar…</div>';
  const box=panel.querySelector('[data-directory]');
  try{
   const list=await loadContacts();if(token!==revision||!box.isConnected)return;
   box.innerHTML=["particular","restaurante"].map(kind=>`<h3>${kind==="particular"?"Clientes":"Restaurantes"}</h3><div class="counter-recents">${recentButtons(list.filter(c=>c.kind===kind),"data-history-contact")||"Sem folhas guardadas."}</div>`).join("");
   box.onclick=async e=>{
    const b=e.target.closest('[data-history-contact]');if(!b)return;
    const c=list.find(x=>x.contact_id===b.dataset.historyContact);
    panel.innerHTML=modalHead("Histórico",displayName(c.name))+'<div class="modal-body"><button type="button" class="btn" data-contacts-back>Voltar</button><div data-contact-orders aria-live="polite"></div></div>';
    panel.querySelector('[data-contacts-back]').onclick=directory;
    const target=panel.querySelector('[data-contact-orders]');
    async function more(offset){
     const rows=await rest("orders?select=id,ref,business_date,scheduled_time,counter_time_unset,counter_sheet&counter_contact_id=eq."+encodeURIComponent(c.contact_id)+"&order=business_date.desc,id.desc&limit=20&offset="+offset);
     if(!target.isConnected)return;
     target.insertAdjacentHTML('beforeend',rows.map(o=>{
      const time=o.counter_time_unset?"Hora a combinar":o.scheduled_time.slice(0,5);
      historyOrders.set(o.id,{id:o.id,ref:o.ref,name:c.name,time,day:o.business_date,sheet:o.counter_sheet});
      return `<article class="counter-history-row"><div class="trash-heading"><strong>${esc(o.business_date.split("-").reverse().join("/"))} · ${esc(time)}</strong>${trashButton(o.id)}</div>${sheetImage(o.counter_sheet)}</article>`;
     }).join(""));
     if(rows.length===20){const next=document.createElement('button');next.className="btn";next.textContent="Ver mais";target.append(next);next.onclick=()=>{next.remove();more(offset+20).catch(()=>target.append("Não foi possível carregar as folhas."));};}
    }
    try{await more(0);}catch{target.textContent="Não foi possível carregar as folhas.";}
   };
  }catch{box.textContent="Não foi possível carregar os contactos.";}
 }
 function keepCatalogLink(order){
  // The catalogue can be the first place the user writes a name. Keep the
  // original sheet key when they close the dialog and come back to edit it.
  if(untouched&&sheet&&sheet.requestKey===order.sheetKey)persist();
 }
 function updateSchedule(order,field){
  if(!sheet||sheet.requestKey!==order.sheetKey)return;
  sheet[field]=order[field];
  if(order.sheetInputs)order.sheetInputs[field]=sheet[field];
  const input=panel.querySelector(field==="day"?"#sheetDay":"#sheetTime");
  if(input){
   input.value=sheet[field];
   panel.querySelector("#"+input.id+"Label").textContent=field==="day"?dayLabel():sheet.time||"+ Hora";
  }
  persist();
 }
 function useCatalogName(order){
  const typed=order.name?!decodeNameDrawing(order.name):!!order.typed;
  if(sheet.requestKey!==order.sheetKey||
     (sheet.name===order.name&&sheet.kind===order.type&&(sheet.selected?sheet.contact:null)===(order.contact||null)
      &&(order.name||sheet.typed===typed)))return;
  Object.assign(sheet,{kind:order.type,name:order.name,typed,
   selected:!!order.contact,contact:order.contact||mkKey()});
  persist();draw();
 }
 function finishCatalog(order){
  // Keep a separate handwritten order. A name alone belongs to the completed order.
  if(!sheet||sheet.requestKey!==order.sheetKey||sheet.drawing)return;
  try{localStorage.removeItem(key());}catch{}
  sheet=null;
 }
 return {open,directory,nameFields,updateRecents,refreshContacts,contact:id=>contacts.find(c=>c.contact_id===id),
  current:()=>sheet,keepCatalogLink,updateSchedule,useCatalogName,finishCatalog,
  historyOrder:id=>historyOrders.get(id),isSaving:()=>saving,reset(){revision++;contacts=[];sheet=null;untouched=false;historyOrders.clear();}};
}

function isSheetDrawing(src){
 return typeof src==="string"&&src.length<=450000&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(src);
}
export function sheetImage(src,instructions=false){
 return isSheetDrawing(src)?`<img class="counter-ink" src="${src}" alt="${instructions?"Instruções desenhadas":"Pedido manuscrito"}">`:"";
}
