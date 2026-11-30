import {lisbonDay,shiftDay} from "./datas.js";

// Uma combinação explícita como «amanhã às 18h30». Não completar uma data ou hora sozinha.
const slot = /\b(hoje|amanha)\s*,?\s+(?:as\s+|a\s+(?=\d{1,2}\s*[h:]))(\d{1,2})(?::(\d{2})|\s*h(\d{2})?|\s+horas?)?(?![\w:]|[.,]\d)/;
const uncertain = /\b(?:nao|nem|ou|talvez|se|entre|antes|depois|ate|pelas|cerca|aprox\w*|volta|afinal|alter\w*|adiar|adiad\w*|cancel\w*|mud\w*|corrig\w*|telefon\w*|lig(?:a|ue)\w*|contact\w*)\b/;
const otherDate = /\b(?:hoje|amanha|ontem|segunda|terca|quarta|quinta|sexta|sabado|domingo|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|dia\s+(?:\d+|seguinte|anterior))\b|\b\d{1,4}[/-]\d{1,2}\b/;
const otherTime = /\b(?:as?\s+\d+|\d{1,2}\s*(?:h(?:oras?|\d{2})?|:\d{2})|meio[- ]dia|meia[- ]noite)\b/;
const orderStart = /^(?:(?:eu |nos )?(?:queria|queriamos|quero|preciso|precisamos|gostava|pretendo|encomendo|podem preparar|reservem)(?:\s+(?:de|encomendar|reservar|pedir))*\s+)?(?:\d+(?:[.,]\d+)?\s*[a-z]|\b(?:uma? barca|o habitual|a encomenda)\b)/;
const pickupBefore = /(?:^(?:(?:a|o|vou|vamos|podem|passo a)\s+)?|(?:^|\s)para\s+)(?:levantar|levanto|levantamos|levantamento|buscar|recolher|recolha|entregar|entrega)(?:\s+(?:a encomenda|na loja|ao balcao))?(?:\s+para)?$/;
const pickupAfter = /^(?:(?:vou|vamos|passo a|passamos a|podem)\s+)?(?:levantar|levanto|levantamos|buscar|recolher|recolho|entregar)\s+(?:(?:os?|as?|meus?|minhas?)\s+)*(?:encomendas?|pedidos?|barcas?|peixe|marisco|robalos?|gambas?|douradas?|ostras?)\b/;

function describesOrder(before, after) {
 const clause = before.replace(/:\s*$/, "").split(/[.!?;:\n]/).at(-1).trim().replace(/^(?:ola|bom dia|boa tarde|boa noite)\s*,\s*/, "");
 const following = after.replace(/^[\s,;:.!]+/, "");
 const endsClause = /^\s*(?:$|[,.!;\n])/.test(after);
 if (pickupBefore.test(clause) && endsClause) return true;
 if (!clause && (pickupAfter.test(following) || /^para (?:levantamento|entrega|recolha)\s*(?:$|[.,;!])/.test(following))) return true;
 if (!/\bpara$/.test(clause)) return false;
 if (clause === "para") return !following || orderStart.test(following) || pickupAfter.test(following);
 return orderStart.test(clause) && endsClause;
}

export function suggestedSmsSchedule(message, todayISO) {
 if (typeof message?.body !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(todayISO)) return null;
 const text = message.body.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
 if (uncertain.test(text)) return null;
 const match = slot.exec(text);
 if (!match) return null;
 const before = text.slice(0,match.index), after = text.slice(match.index+match[0].length);
 const rest = before + " " + after;
 if (/^\s*(?:\d+\s*(?:min|m\b)|e\s+(?:meia|um quarto)|d[ae]\s+(?:manha|tarde|noite)|[ap]\.?m\.?\b)/.test(after)) return null;
 if (otherDate.test(rest) || otherTime.test(rest) || !describesOrder(before, after)) return null;
 const hour = Number(match[2]), minute = Number(match[3] || match[4] || 0);
 if (hour > 23 || minute > 59) return null;
 if (typeof message.received_at !== "string" || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(message.received_at)) return null;
 const received = new Date(message.received_at);
 if (Number.isNaN(received.getTime())) return null;
 const receivedDay = lisbonDay(received);
 const day = match[1] === "amanha" ? shiftDay(receivedDay,1) : receivedDay;
 return day < todayISO ? null : {day,time:String(hour).padStart(2,"0")+":"+String(minute).padStart(2,"0")};
}
