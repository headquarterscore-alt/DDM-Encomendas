import {counted,fishBands} from "./preparacao.js";

const kg=value=>Number(value).toLocaleString("pt-PT")+" kg";
const cuts=[["Inteiro","Inteiro"],["Em filetes","Filete"],["Em postas","Em postas"]];
const sliderMax=(value,piece)=>Math.max(piece?3:10,Math.ceil(Number(value)||0));

function slider(item,piece,hidden=false){
 const key=piece?"weight":"qty",value=item[key];
 const label=piece?(item.measure==="boxes"?"Peso aproximado por caixa (kg)":"Peso aproximado por peixe (kg)"):"Quantidade (kg)";
 const max=sliderMax(value,piece);
 return `<div class="fish-weight" ${hidden?"hidden":""}>
  <div class="weight-row">
   <input type="range" min="0.1" max="${max}" step="0.1" value="${Number(value)}" aria-label="Deslizar peso em kg">
   <label><input type="number" inputmode="decimal" min="0.01" max="${piece?100:9999}" step="0.01"
    aria-label="${label}" data-qf="i.${key}" value="${value===""?"":Number(value)}" ${hidden?"disabled":""} required> kg</label>
  </div>
  ${piece?"":`<div class="weight-steps" role="group" aria-label="Ajustar peso">
   ${[-2,-1,-0.5,0.5,1,2].map(n=>`<button type="button" data-weight-step="${n}">${n>0?"+":"−"}${kg(Math.abs(n))}</button>`).join("")}
  </div>`}
 </div>`;
}

function calibre(item){
 const selected=item.weightRange||(Number(item.weight)===0.5?"0,5":"Outro");
 return `<fieldset class="q-amount fish-bands"><legend>Peso por ${item.measure==="boxes"?"caixa":"peixe"} (kg) <strong></strong></legend>
  <div>${["0,5",...fishBands,"Outro"].map(value=>
   `<button type="button" data-band="${value}" aria-pressed="${selected===value}">${value}</button>`).join("")}</div>
 </fieldset>${slider(item,true,true)}`;
}

export function fishEditor(item,amount,icon){
 return `<div class="quiz-options fish-measures" role="group" aria-label="Forma de encomendar">
  ${[["weight","Ao quilo"],["pieces","À peça"],["boxes","Cx"]].map(([key,title])=>
   `<button type="button" data-qmeasure="${key}" aria-pressed="${item.measure===key}">${title}</button>`).join("")}
 </div>
 ${counted(item)?`<div class="fish-counted">${amount(item.measure==="boxes"?"Número de caixas":"Número de peixes","qty",[1,2,3,4],true)}${calibre(item)}</div>`:slider(item,false)}
 <div class="fish-cuts" role="group" aria-label="Preparação do artigo">
  ${cuts.map(([key,title])=>`<button type="button" data-cut="${key}" aria-pressed="${item.cut===key}">${title}</button>`).join("")}
  <button type="button" data-scales aria-pressed="${!!item.scales}">Com escama</button>
 </div>
 <div class="fish-origin" role="group" aria-label="Origem do peixe">
  ${["Mar","Viveiro"].map(origin=>`<button type="button" data-origin="${origin}" aria-pressed="${item.origin===origin}">${icon(origin==="Mar"?"waves":"fish",20)}${origin}</button>`).join("")}
 </div>`;
}

export function bindFish(form,item,save){
 const weight=form.querySelector(".fish-weight");
 const range=weight.querySelector('[type="range"]'),field=weight.querySelector('[type="number"]');
 const piece=counted(item);
 const other=form.querySelector('[data-band="Outro"]');
 const cut=form.querySelector('[data-qf="i.cut"]');
 function syncWeight(){
  const value=field.valueAsNumber;
  if(!Number.isFinite(value))return;
  // Keep the track stable under the finger. Larger typed weights can extend it.
  if(value>Number(range.max))range.max=sliderMax(value,piece);
  range.value=field.value;
  range.setAttribute("aria-valuetext",kg(range.value));
  range.style.setProperty("--fill",100*(range.valueAsNumber-0.1)/(Number(range.max)-0.1)+"%");
  if(other)form.querySelector(".fish-bands strong").textContent=weight.hidden&&other.getAttribute("aria-pressed")==="true"?kg(value):"";
 }
 function changeWeight(value){
  field.value=String(value);
  field.dispatchEvent(new Event("input",{bubbles:true}));
 }
 field.oninput=syncWeight;
 range.oninput=()=>changeWeight(range.value);
 syncWeight();
 for(const button of weight.querySelectorAll("[data-weight-step]")){
  button.onclick=()=>{
   const next=Math.round(((field.valueAsNumber||0)+Number(button.dataset.weightStep))*100)/100;
   changeWeight(Math.min(9999,Math.max(0.1,next)));
  };
 }
 for(const button of form.querySelectorAll("[data-band]")){
  button.onclick=()=>{
   const band=button.dataset.band;
   for(const option of form.querySelectorAll("[data-band]"))option.setAttribute("aria-pressed",option===button);
   item.weightRange=fishBands.includes(band)?band:"";
   field.disabled=weight.hidden=button!==other;
   if(band==="0,5")changeWeight(0.5);
   else if(button===other&&!field.value)changeWeight(1);
   syncWeight(); save();
  };
 }
 const selectCut=()=>{
  item.cut=cut.value;
  for(const button of form.querySelectorAll("[data-cut]"))button.setAttribute("aria-pressed",button.dataset.cut===item.cut);
  form.querySelector(".item-notes summary").textContent=cuts.some(([key])=>key===item.cut)?"Mais cortes e notas":(item.cut||"Corte por indicar")+" · Notas";
 };
 selectCut();
 cut.onchange=()=>{selectCut();save();};
 for(const button of form.querySelectorAll("[data-cut]")){
  button.onclick=()=>{cut.value=button.dataset.cut;selectCut();save();};
 }
 const scales=form.querySelector("[data-scales]");
 scales.onclick=()=>{item.scales=!item.scales;scales.setAttribute("aria-pressed",item.scales);save();};
 const origins=form.querySelectorAll("[data-origin]");
 for(const button of origins){
  button.onclick=()=>{
   item.origin=item.origin===button.dataset.origin?"":button.dataset.origin;
   for(const option of origins)option.setAttribute("aria-pressed",option.dataset.origin===item.origin);
   save();
  };
 }
}
