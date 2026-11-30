const lisbonCalendar=new Intl.DateTimeFormat("sv-SE",{
 timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit",day:"2-digit"
});

export function lisbonDay(date=new Date()){
 return lisbonCalendar.format(date);
}

export function shiftDay(day,delta){
 const date=new Date(day+"T12:00:00Z");
 date.setUTCDate(date.getUTCDate()+delta);
 return date.toISOString().slice(0,10);
}
