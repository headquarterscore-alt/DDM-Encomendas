// Structured example for the isolated preview. The future website supplies each item separately.
export const siteSample={
 source:"site",name:"Restaurante da Ria",kind:"restaurante",time:"18:30",
 lines:[
  {item:{category:"peixe_fresco",product:"Robalo",quantity:4,unit:"un",cut:"em filetes"}},
  {item:{category:"marisco_fresco",product:"Gamba da costa",quantity:2,unit:"kg"}},
  {item:{category:"barcas",product:"Barca média",quantity:1,unit:"un",barca_size:"media",budget:120,people:6,meal_type:"refeicao"}}
 ]
};

const number=new Intl.NumberFormat("pt-PT",{maximumFractionDigits:2});
export function siteLine({item}){
 const amount=number.format(item.quantity)+" "+(item.unit==="un"?"un.":item.unit);
 const summary=item.product+" · "+amount;
 const details=item.category==="barcas"
  ?number.format(item.budget)+" € · "+item.people+" pessoas"
  :item.cut?item.cut[0].toUpperCase()+item.cut.slice(1):"";
 return {summary,details};
}
