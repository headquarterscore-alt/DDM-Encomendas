// The review bundle uses a single local write for the decision and its order.
import {smsPreparationPending} from "../src/sms.js";

const query=new URLSearchParams(location.search);
const scenario=["posto","horario","sms"].find(key=>query.get(key)==="teste");
export const smsDemo=Boolean(scenario);
export const smsKey=scenario==="posto"?"ddm-preview-posto-sms-v1":scenario==="horario"?"ddm-preview-horario-v1":"ddm-preview-sms-v1";
export const smsUserId=scenario==="sms"||!scenario?"local-sms-preview":`local-preview-${scenario}`;

const marAzul={sender_phone:"+447700900123",restaurant_name:"Mar Azul"};
const casaDaRia={sender_phone:"+447700900124",restaurant_name:"Casa da Ria"};
const defaultSample={...marAzul,body:"Boa tarde! Para amanhã às 18h, queria 4 robalos de 1 kg cada, amanhados."};
const samples={
 sms:[defaultSample],
 horario:[defaultSample,{...casaDaRia,body:"Boa tarde, queria 2 kg de gamba da costa. Depois combinamos a hora de levantamento."}],
 posto:[
  {...marAzul,body:"Boa tarde! Para hoje às 18h, queria 4 robalos de 1 kg cada, amanhados, e uma barca média com gamba e mexilhão."},
  {...casaDaRia,body:"Queria uma barca média com gamba e mexilhão."},
  {...marAzul,body:"Queria 4 robalos para hoje às 18h."},
  {...casaDaRia,body:"Queria o habitual, por favor."}
 ]
};

export function readSmsState(){
 const state=JSON.parse(localStorage.getItem(smsKey)||'{"messages":[],"orders":[]}');
 for(const message of state.messages)message.decision_round??=0;
 return state;
}
export function saveSmsState(state){
 localStorage.setItem(smsKey,JSON.stringify(state));
}
export function addPreviewSms(){
 const state=readSmsState(),id=crypto.randomUUID();
 const examples=samples[scenario||"sms"];
 const sample=examples[state.messages.length%examples.length];
 state.messages.unshift({id,message_id:"simulado-"+id,...sample,
  received_at:new Date().toISOString(),status:"novo",order_id:null,accepted_station:null,decision_round:0});
 saveSmsState(state);
}

function smsReceipt(message){
 return {status:message.status,order_id:message.order_id,accepted_station:message.accepted_station,decision_round:message.decision_round};
}

export function decideSms(state,{p_id,p_action,p_station="bancada",p_day,p_time,p_expected_round=0},reply){
 const message=state.messages.find(row=>row.id===p_id);
 if(!message)return reply({message:"SMS indisponível."},404);
 const next={aceitar:"aceite",contactar:"contactado",recusar:"recusado"}[p_action];
 if(!next)return reply({message:"Escolha aceitar, contactar ou recusar."},400);
 if(message.decision_round!==p_expected_round)return reply({code:"P0001",message:"Este SMS já mudou. Atualiza a fila."},400);
 if(message.status===next)return reply(smsReceipt(message));
 if(message.status==="aceite"||message.status==="recusado")return reply({message:"O pedido já foi tratado."},409);
 if(next==="aceite"){
  if(!["bancada","barcas","ambos"].includes(p_station))return reply({message:"Escolha Peixe-Marisco, Barcas ou ambos os postos."},400);
  const id=crypto.randomUUID(),stations=p_station==="ambos"?["bancada","barcas"]:[p_station];
  const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon"}).format(new Date());
  state.orders.unshift({id,sms_inbox_id:message.id,ref:"TESTE-"+(state.orders.length+1),
   customer_name:message.restaurant_name,customer_type:"restaurante",customer_phone:message.sender_phone,
   notes:message.body,source:"cliente",priority:"normal",status:"ativa",history_version:0,fulfilment:"recolha",
   business_date:p_day||day,scheduled_time:p_time||"23:59",counter_time_unset:!p_time,
   order_items:stations.map((station,position)=>({product:"Pedido por SMS",category:station==="bancada"?"peixe_fresco":"barcas",quantity:1,unit:"un",position})),
   station_tasks:stations.map(station=>({id:crypto.randomUUID(),station,status:"por_iniciar",version:0}))});
  message.order_id=id;
  message.accepted_station=p_station;
  message.accepted_from=message.status;
 }
 message.status=next;
 saveSmsState(state);
 return reply(smsReceipt(message));
}

export function undoSms(state,{p_id,p_order_id,p_expected_revision=0},reply){
 const message=state.messages.find(row=>row.id===p_id);
 if(!message)return reply({code:"P0001",message:"SMS não encontrado."},400);
 if(p_order_id&&message.last_undone_order_id===p_order_id&&["novo","contactado"].includes(message.status))return reply(smsReceipt(message));
 if(message.status!=="aceite"||message.order_id!==p_order_id)return reply({code:"P0001",message:"Esta aceitação já mudou. Atualiza a fila."},400);
 const order=state.orders.find(row=>row.id===p_order_id);
 if(!order||order.sms_inbox_id!==p_id||order.trashed_at||order.status!=="ativa"||!smsPreparationPending(order.station_tasks)){
  return reply({code:"P0001",message:"A preparação já mudou. A aceitação não pode ser anulada."},400);
 }
 if(order.history_version!==p_expected_revision)return reply({code:"P0001",message:"A encomenda mudou. Atualiza a fila e tenta novamente."},400);
 order.sms_inbox_id=null;
 order.trashed_at=new Date().toISOString();
 order.history_version++;
 message.status=message.accepted_from||"novo";
 message.accepted_from=null;
 message.last_undone_order_id=order.id;
 message.order_id=null;
 message.accepted_station=null;
 message.decision_round++;
 saveSmsState(state);
 return reply(smsReceipt(message));
}
