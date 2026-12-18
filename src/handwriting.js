const pngPrefix = "data:image/png;base64,";
const namePrefix = "ddm-ink:";

export function decodeNameDrawing(value) {
 if(typeof value !== "string" || !value.startsWith(namePrefix) || value.length > 120000) return "";
 const png = value.slice(namePrefix.length);
 return /^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(png) ? pngPrefix + png : "";
}

export function encodeNameDrawing(png) {
 return namePrefix + png.slice(pngPrefix.length);
}

export function openPad(host, drawing, onChange, {undo=false,extend=false,minDisplayHeight=0,onLimit=()=>{},history={},clearName,maxLength=extend?450000:Infinity}={}) {
 const canvas = host.querySelector("canvas");
 const clear = host.querySelector("button");
 const context = canvas.getContext("2d");
 let activePointer = null;
 // A sheet may be redrawn after changing the customer. Keep its original image
 // separate from the strokes that are still undoable in this session.
 if(!history.strokes||history.png!==drawing){
  Object.assign(history,{drawingBase:drawing,png:drawing,strokes:[],height:0,radius:null});
 }
 // Limit magnification on wide sheets. Keep the same line weight when replaying strokes.
 const scale=minDisplayHeight?canvas.getBoundingClientRect().width/canvas.width:1;
 history.radius??=Math.max(1.5,2.5/Math.max(1,scale));
 const brushRadius=history.radius;
 const strokes=history.strokes;
 const maxHeight=3840;
 // Set the bitmap height as well as its displayed height, so names keep their proportions.
 const baseHeight=canvas.height;
 function bitmapHeight(height){
  const width=canvas.getBoundingClientRect().width;
  return width?Math.max(baseHeight,Math.ceil(height*canvas.width/width)):baseHeight;
 }
 if(minDisplayHeight)canvas.height=Math.min(maxHeight,bitmapHeight(minDisplayHeight));
 if(extend&&history.height>canvas.height)canvas.height=history.height;
 const initialHeight=canvas.height;
 let background=null, backgroundHeight=0, inkBottom=0;
 let activeStroke=null;
 let previous;
 let loading = Boolean(history.drawingBase);
 clear.disabled = true;
 if(clearName)clearName.disabled=true;
 function save(png){
  history.png=png;
  history.height=canvas.height;
  if(clearName)clearName.disabled=!png;
  onChange(png);
 }
 function brush(){
  context.fillStyle=context.strokeStyle="#102d3d";
  context.lineWidth=brushRadius*2;
  context.lineCap=context.lineJoin="round";
 }
 function dot(p){
  context.beginPath();context.arc(...p,brushRadius,0,2*Math.PI);context.fill();
 }
 function line(a,b){
  context.beginPath();context.moveTo(...a);context.lineTo(...b);context.stroke();
 }
 function replay(){
  context.clearRect(0,0,canvas.width,canvas.height);
  if(background)context.drawImage(background,0,0,canvas.width,backgroundHeight);
  inkBottom=0;
  for(const stroke of strokes){
   dot(stroke[0]);
   for(let i=1;i<stroke.length;i++)line(stroke[i-1],stroke[i]);
   for(const p of stroke)inkBottom=Math.max(inkBottom,p[1]+brushRadius);
  }
 }
 function picture(){
  if(!strokes.length)return background?history.drawingBase:"";
  if(!extend)return canvas.toDataURL("image/png");
  // Keep empty writing space in the editor, and only the written lines on tickets.
  const paper=document.createElement("canvas");
  paper.width=canvas.width;paper.height=Math.min(canvas.height,Math.max(backgroundHeight,Math.ceil(inkBottom)+1));
  paper.getContext("2d").drawImage(canvas,0,0);
  return paper.toDataURL("image/png");
 }
 function makeRoom(){
  if(!extend||inkBottom<canvas.height-64||canvas.height>=maxHeight)return false;
  canvas.height=Math.min(maxHeight,Math.ceil(inkBottom)+230);
  history.height=canvas.height;
  brush();replay();
  return true;
 }
 brush();

 function finishLoading(){
  loading=false;
  clear.disabled=undo&&!strokes.length;
  if(clearName)clearName.disabled=!history.png;
 }
 if(history.drawingBase) {
  const saved = new Image();
  saved.onload = () => {
   if(!host.isConnected)return;
   background=saved;
   backgroundHeight=Math.min(maxHeight,Math.round(saved.naturalHeight*canvas.width/saved.naturalWidth));
   canvas.height=Math.min(maxHeight,Math.max(initialHeight,backgroundHeight+(extend?80:0)));
   brush();replay();
   finishLoading();
  };
  saved.onerror = finishLoading;
  saved.src = history.drawingBase;
 }else if(strokes.length){
  replay();finishLoading();
 }
 function erase(){
  strokes.length=0;
  history.drawingBase="";
  background=null; backgroundHeight=0;
  replay();
  clear.disabled=true;
  save("");
 }
 if(clearName)clearName.onclick=erase;
 clear.onclick = () => {
  if(undo){
   if(!strokes.pop())return;
   replay();clear.disabled=!strokes.length;
   save(picture());
   return;
  }
  erase();
 };
 function point(event) {
  const box = canvas.getBoundingClientRect();
  return [
   Math.max(0,Math.min(canvas.width,(event.clientX-box.left)*canvas.width/box.width)),
   Math.max(0,Math.min(canvas.height,(event.clientY-box.top)*canvas.height/box.height))
  ];
 }
 canvas.onpointerdown = event => {
  if(loading || activePointer !== null || !event.isPrimary || event.button !== 0) return;
  activePointer = event.pointerId;
  canvas.setPointerCapture(activePointer);
  previous = point(event);
  if(undo)activeStroke=[previous];
  inkBottom=Math.max(inkBottom,previous[1]+brushRadius);
  dot(previous);
  clear.disabled = true;
  if(clearName)clearName.disabled=true;
 };
 canvas.onpointermove = event => {
  if(event.pointerId !== activePointer) return;
  const next = point(event);
  if(activeStroke)activeStroke.push(next);
  inkBottom=Math.max(inkBottom,next[1]+brushRadius);
  line(previous,next);
  previous = next;
 };
 function finish(event) {
  if(event.pointerId !== activePointer) return;
  activePointer = null;
  if(!host.isConnected)return;
  if(activeStroke)strokes.push(activeStroke);
  activeStroke=null;
  clear.disabled=false;
  const png=undo?picture():canvas.toDataURL("image/png");
  if(undo&&png.length>maxLength){
   strokes.pop();replay();clear.disabled=!strokes.length;
   if(clearName)clearName.disabled=!history.png;
   onLimit("O desenho atingiu o limite. O último traço foi desfeito. Pode guardar o pedido.");
   return;
  }
  save(png);
  if(makeRoom()){
   const bounds=canvas.getBoundingClientRect();
   const y=bounds.top+previous[1]*bounds.width/canvas.width;
   const dialog=host.closest("dialog");
   if(dialog&&y>dialog.getBoundingClientRect().bottom-80)dialog.scrollBy(0,100);
  }else if(extend&&inkBottom>maxHeight-64){
   onLimit("Chegou ao fim desta folha. Pode guardar e continuar noutra.");
  }
 }
 canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = finish;
 // Resize the blank space only. The bitmap width and all stroke coordinates stay fixed.
 return function fitPaper(height){
  if(activePointer!==null||loading)return;
  const written=Math.max(backgroundHeight,Math.ceil(inkBottom));
  const next=Math.min(maxHeight,Math.max(bitmapHeight(height),written+(extend&&written?80:0)));
  if(next===canvas.height)return;
  canvas.height=next;
  history.height=next;
  brush();replay();
 };
}
