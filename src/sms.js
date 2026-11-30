import {shiftDay} from "./datas.js";
import {suggestedSmsSchedule} from "./hora-sms.js";
import {suggestedSmsStation} from "./posto-sms.js";

const fields = "id,sender_phone,restaurant_name,body,received_at,status,decision_round";
const receivedDate = new Intl.DateTimeFormat("pt-PT", {
 timeZone: "Europe/Lisbon", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
});

export function smsPreparationPending(tasks) {
 return tasks.length > 0 && tasks.every(task =>
  task.status === "por_iniciar" && !task.shellfish_collected && !task.assembly_done &&
  (task.cooking ?? "por_cozer") === "por_cozer"
 );
}

export async function readPendingSms(rest) {
 const messages = [];
 const pageSize = 100;
 for (let offset = 0; ; offset += pageSize) {
  const rows = await rest("sms_inbox?select=" + fields + "&status=in.(novo,contactado)&order=received_at.asc,id.asc&limit=" + pageSize + "&offset=" + offset);
  messages.push(...rows);
  if (rows.length < pageSize) return messages;
 }
}

export function smsScheduleLabel(day,time,today) {
 let label="Hoje";
 if(day&&day!==today)label=day===shiftDay(today,1)?"Amanhã":day.split("-").reverse().join("/");
 return label+" · "+(time||"Hora a combinar");
}

export function smsCard(message, choice, station, today, esc) {
 const contacted = message.status === "contactado";
 const options = [["bancada", "Peixe-Marisco"], ["barcas", "Barcas"], ["ambos", "Dois postos"]];
 const suggestedStation=choice?.station?null:suggestedSmsStation(message.body);
 const destination=choice?.station||suggestedStation||station;
 const manual=choice?.day!==undefined;
 const suggested=manual?null:suggestedSmsSchedule(message,today);
 const day=(manual?choice.day:suggested?.day)||today;
 const time=(manual?choice.time:suggested?.time)||"";
 const phone = /^\+[1-9][0-9]{7,14}$/.test(message.sender_phone) ? message.sender_phone : "";
 return `<article class="ticket sms-order" tabindex="-1" data-sms-id="${esc(message.id)}" data-decision-round="${esc(message.decision_round ?? 0)}">
  <header><h4>${esc(message.restaurant_name)}</h4><span>${contacted ? "Contactado" : "SMS novo"}</span></header>
  <small>Recebido a ${esc(receivedDate.format(new Date(message.received_at)))}</small>
  <p class="sms-text">${esc(message.body)}</p>
  ${contacted && phone ? `<p class="sms-phone">${esc(phone)}</p>` : ""}
  <label><span data-sms-station-label>${suggestedStation?"Posto sugerido":"Preparar em"}</span> <select data-sms-station>${options.map(([key, title]) => `<option value="${key}"${key === destination ? " selected" : ""}>${title}</option>`).join("")}</select></label>
  <details class="sms-schedule"${choice?.open ? " open" : ""}><summary><span>${esc(smsScheduleLabel(day,time,today))}</span>${suggested?' <small>Do SMS</small>':""}</summary>
   <div><label>Dia<input type="date" data-sms-day value="${esc(day)}" min="${today}"></label>
   <label>Hora<input type="time" data-sms-time value="${esc(time)}"></label></div>
  </details>
  <div class="sms-actions">
   <button type="button" class="btn sms-accept" data-sms-action="aceitar">Aceitar</button>
   ${contacted && phone ? `<a class="btn" href="tel:${esc(phone)}">Ligar</a>` : `<button type="button" class="btn" data-sms-action="contactar">Contactar</button>`}
   <button type="button" class="btn sms-refuse" data-sms-action="recusar">Recusar</button>
  </div>
  <small role="status" data-sms-saving></small>
 </article>`;
}
