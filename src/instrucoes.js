import {openPad} from "./handwriting.js";

// Keep undo local to this article. Only the PNG belongs in the order or draft.
const drawings=new WeakMap();

export function drawingButton(icon){
 return `<button type="button" class="btn" data-draw-item aria-label="Desenhar instruções" aria-expanded="false" aria-controls="itemDrawing">
  ${icon("pencil",18)} Desenhar</button>`;
}

export function drawingEditor(icon){
 return `<div id="itemDrawing" hidden>
  <div class="counter-pad">
   <canvas width="720" height="288" aria-label="Instruções desenhadas"></canvas>
   <button type="button" class="btn pad-undo" aria-label="Desfazer traço das instruções">${icon("undo",24)}</button>
  </div>
  <div class="ink-tools"><span role="status"></span>
   <button type="button" class="text-action" data-clear-ink>Limpar desenho</button>
  </div>
 </div>`;
}

export function bindDrawing(form,item,save){
 const toggle=form.querySelector("[data-draw-item]");
 const editor=form.querySelector("#itemDrawing");
 const pad=editor.querySelector(".counter-pad");
 const warning=editor.querySelector('[role="status"]');
 let mounted=false;
 function show(visible){
  editor.hidden=!visible;
  toggle.setAttribute("aria-expanded",visible);
  if(mounted||!visible)return;
  mounted=true;
  if(!drawings.has(item))drawings.set(item,{});
  openPad(pad,item.drawing||"",png=>{
   item.drawing=png;
   warning.textContent="";
   save();
  },{undo:true,history:drawings.get(item),maxLength:120000,
   clearName:editor.querySelector("[data-clear-ink]"),
   onLimit:message=>{warning.textContent=message;}});
 }
 toggle.onclick=()=>{
  show(editor.hidden);
  if(!editor.hidden)form.querySelector(".item-actions").scrollIntoView({block:"nearest"});
 };
 if(item.drawing)show(true);
}
