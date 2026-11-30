import {loadReport,summarize} from "./mais-pedidos.js";

function dateRange(period,today){
 const end=new Date(today+"T12:00:00Z");
 const start=new Date(end);
 if(period==="week"){
  start.setUTCDate(start.getUTCDate()-6);
 }else{
  start.setUTCDate(1);
  if(period==="previous")start.setUTCMonth(start.getUTCMonth()-1);
  end.setUTCFullYear(start.getUTCFullYear(),start.getUTCMonth()+1,0);
 }
 return [start,end].map(date=>date.toISOString().slice(0,10));
}

const quantityFormat=new Intl.NumberFormat("pt-PT",{maximumFractionDigits:6});
const unitNames={kg:"kg",un:"un.",dz:"dúz."};
const shortDate=iso=>iso.split("-").reverse().join("/");

export function showProductReport({panel,dialog,rest,today,esc}){
 const body=panel.querySelector(".report");
 body.innerHTML=`<div class="report-filters">
  <label>Período<select name="period"><option value="month">Este mês</option><option value="previous">Mês passado</option><option value="week">Últimos 7 dias</option></select></label>
  <label>Restaurante<select name="restaurant" disabled><option value="">Toda a loja</option></select></label>
 </div><p class="report-dates"></p><div class="report-results" role="region" aria-label="Resultados" aria-live="polite"></div>`;
 const period=body.querySelector("[name=period]");
 const restaurant=body.querySelector("[name=restaurant]");
 const results=body.querySelector(".report-results");
 let rows=[],requestNumber=0;

 function render(){
  const key=restaurant.value;
  const selectedName=restaurant.selectedOptions[0].textContent;
  const {restaurants,products,sheets,sms}=summarize(rows,key);
  // Manter o restaurante escolhido mesmo num período em que não encomendou.
  if(key&&!restaurants.some(r=>r.key===key))restaurants.push({key,name:selectedName});
  restaurant.replaceChildren(new Option("Toda a loja",""),...restaurants.map(r=>new Option(r.name,r.key)));
  restaurant.value=key;
  restaurant.disabled=!restaurants.length;
  const lines=products.map(product=>{
   const amounts=product.quantities.map(({quantity,unit})=>
    `<span>${quantityFormat.format(quantity)} ${unitNames[unit]}</span>`
   ).join("");
   return `<tr><th scope="row">${esc(product.name)}</th><td>${product.orders}</td><td>${amounts}</td></tr>`;
  });
  const table=lines.length?`<table><thead><tr><th scope="col">Produto</th>
   <th scope="col" aria-sort="descending">Encomendas</th><th scope="col">Quantidade</th>
   </tr></thead><tbody>${lines.join("")}</tbody></table>`:
   "<p>Sem produtos identificados neste período.</p>";
  const coverage=[
   sheets?(sheets===1?"1 folha manuscrita sem artigos identificados.":sheets+" folhas manuscritas sem artigos identificados."):"",
   sms?sms+" SMS sem artigos identificados.":""
  ].filter(Boolean);
  results.innerHTML=table+(coverage.length?`<div class="report-coverage">${coverage.map(text=>`<p>${text}</p>`).join("")}</div>`:"");
 }
 async function read(){
  const number=++requestNumber;
  const current=()=>number===requestNumber&&body.isConnected&&dialog.open;
  const [from,to]=dateRange(period.value,today());
  body.querySelector(".report-dates").textContent="Por data prevista · "+shortDate(from)+" – "+shortDate(to);
  restaurant.disabled=true;
  results.textContent="A carregar encomendas…";
  try{
   const fetched=await loadReport(rest,from,to,current);
   if(!current())return;
   rows=fetched;
   render();
  }catch{
   if(!current())return;
   results.innerHTML='<p>Não foi possível carregar as encomendas deste período.</p><button type="button" class="btn report-retry">Tentar novamente</button>';
   results.querySelector("button").onclick=read;
  }
 }
 period.onchange=read;
 restaurant.onchange=render;
 void read();
}
