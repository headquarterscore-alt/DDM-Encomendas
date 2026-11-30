// Only used by the browser-local preview of the Histórico.
export function reportExamples(day, preparation, restaurant){
 const sheet=document.createElement("canvas");
 sheet.width=540;sheet.height=95;
 const pen=sheet.getContext("2d");
 pen.fillStyle="#19364a";pen.font="italic 32px cursive";pen.fillText("2 kg de choco limpo",16,56);
 const item=(product,category,quantity,unit="kg")=>({product,category,quantity,unit});
 const fish=qty=>item("Robalo","peixe_fresco",qty);
 const monthStart=day.slice(0,8)+"01";
 const previousDate=new Date(monthStart+"T12:00:00Z");
 previousDate.setUTCDate(0);
 const previous=previousDate.toISOString().slice(0,10);
 const samples=[
  {items:[fish(4),item("Gamba da costa","marisco_fresco",2)],business_date:monthStart},
  {items:[fish(6)]},
  {items:[item("Folha de balcão","peixe_fresco",1,"un")],counter_contact_id:restaurant.contact_id,counter_sheet:sheet.toDataURL("image/png")},
  {items:[item("Pedido por SMS","peixe_fresco",1,"un")],sms_inbox_id:"86e02373-5886-4351-806d-4562d88b6ded",notes:"Podem preparar o habitual para hoje?"},
  {items:[item("Ostras","marisco_fresco",3,"dz")],customer_name:"Casa da Ria"},
  {items:[item("Polvo congelado","congelados",1.5)],customer_type:"particular",customer_name:"Ana Lopes"},
  {items:[item("Dourada","peixe_fresco",5)],business_date:previous},
  {items:[fish(20)],status:"cancelada",cancel_reason:"Pedido do cliente"},
  {items:[fish(40)],trashed_at:day+"T10:00:00Z"}
 ];
 return samples.map(({items,...overrides},index)=>{
  const parts=preparation(items);
  for(const task of parts.station_tasks){task.status="pronta";task.version=1;}
  return {
   id:"20260000-0000-4000-8000-"+String(index+1).padStart(12,"0"),ref:"TESTE-"+(index+1),
   customer_name:restaurant.name,customer_type:"restaurante",business_date:day,scheduled_time:"12:30",
   fulfilment:"recolha",source:"equipa",priority:"normal",status:"entregue",history_version:2,
   ...overrides,...parts
  };
 });
}

// Mirror the report's two projections. The shop totals include messages and
// handwritten customers, while only typed restaurant names become filter options.
export function readReportPage(rows,params){
 const [from,to]=params.getAll("business_date").map(value=>value.slice(4));
 const after=params.get("id")?.slice(3)||"";
 const withNames=params.has("customer_name");
 const found=rows.filter(row=>{
  const named=row.customer_type==="restaurante"&&!row.customer_name.startsWith("ddm-ink:");
  return !row.trashed_at&&row.status!=="cancelada"&&named===withNames&&row.id>after&&row.business_date>=from&&row.business_date<=to;
 });
 found.sort((a,b)=>a.id.localeCompare(b.id));
 return found.slice(0,Number(params.get("limit"))).map(row=>({
  id:row.id,counter_contact_id:row.counter_contact_id||null,sms_inbox_id:row.sms_inbox_id||null,
  ...(withNames?{customer_name:row.customer_name}:{}),
  order_items:row.order_items.map(({product,quantity,unit})=>({product,quantity,unit}))
 }));
}
