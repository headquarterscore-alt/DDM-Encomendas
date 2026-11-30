// The review bundle uses a single local write for the decision and its order.
export const smsDemo=new URLSearchParams(location.search).get("sms")==="teste";
export const smsKey="ddm-preview-sms-v1";

export function readSmsState(){
 return JSON.parse(localStorage.getItem(smsKey)||'{"messages":[],"orders":[]}');
}
export function saveSmsState(state){
 localStorage.setItem(smsKey,JSON.stringify(state));
}
export function addPreviewSms(){
 const state=readSmsState(),id=crypto.randomUUID();
 state.messages.unshift({id,message_id:"simulado-"+id,sender_phone:"+447700900123",restaurant_name:"Mar Azul",
  body:"Boa tarde! Para amanhã às 18h, queria 4 robalos de 1 kg cada, amanhados.",
  received_at:new Date().toISOString(),status:"novo",order_id:null,accepted_station:null});
 saveSmsState(state);
}

export function decideSms(state,{p_id,p_action,p_station="bancada",p_day,p_time},reply){
 const message=state.messages.find(row=>row.id===p_id);
 if(!message)return reply({message:"SMS indisponível."},404);
 const next={aceitar:"aceite",contactar:"contactado",recusar:"recusado"}[p_action];
 if(!next)return reply({message:"Escolha aceitar, contactar ou recusar."},400);
 const result=()=>reply({status:message.status,order_id:message.order_id,accepted_station:message.accepted_station});
 if(message.status===next)return result();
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
 }
 message.status=next;
 saveSmsState(state);
 return result();
}
