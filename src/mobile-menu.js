const toggle=document.getElementById("accountToggle");
const actions=document.getElementById("accountActions");
const group=toggle.parentElement;
const isOpen=()=>toggle.getAttribute("aria-expanded")==="true";
function closeMenu(){
 toggle.setAttribute("aria-expanded","false");
}
toggle.addEventListener("click",()=>toggle.setAttribute("aria-expanded",String(!isOpen())));
document.addEventListener("click",event=>{
 if(!group.contains(event.target)||actions.contains(event.target))closeMenu();
});
group.addEventListener("focusout",event=>{
 if(!group.contains(event.relatedTarget))closeMenu();
});
document.addEventListener("keydown",event=>{
 if(event.key==="Escape"&&isOpen()){
  closeMenu();toggle.focus();
 }
});
matchMedia("(max-width:690px)").addEventListener("change",closeMenu);
