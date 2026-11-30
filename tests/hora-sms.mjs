import assert from "node:assert/strict";
import test from "node:test";
import {suggestedSmsSchedule} from "../src/hora-sms.js";

const received = "2026-11-29T13:15:00Z";
const today = "2026-11-29";
const read = (body, received_at=received, viewedOn=today) => suggestedSmsSchedule({body,received_at},viewedOn);

test("horários escritos para uma encomenda ou levantamento", () => {
 for (const [body,day,time] of [
  ["Boa tarde! Para amanhã às 18h, queria 4 robalos de 1 kg cada, amanhados.","2026-11-30","18:00"],
  ["Para hoje às 12:30, 2 kg de gamba, por favor.",today,"12:30"],
  ["4 robalos para levantar amanhã às 9h05.","2026-11-30","09:05"],
  ["Queria uma barca para hoje às 16 horas.",today,"16:00"],
  ["Boa tarde, queria 4 robalos para amanhã às 18h.","2026-11-30","18:00"],
  ["Amanhã às 18h passo a buscar os robalos.","2026-11-30","18:00"],
  ["Entrega: PARA HOJE AS 15H, preciso de 3 kg de gamba.",today,"15:00"],
  ["Levantamento: amanhã às 18h.","2026-11-30","18:00"],
  ["Amanhã às 18h para recolha, 4 robalos.","2026-11-30","18:00"],
  ["Levantamento hoje à 1h.",today,"01:00"]
 ]) assert.deepEqual(read(body),{day,time},body);
});

test("não propõe hora a partir de uma indicação incerta ou de outro compromisso", () => {
 for (const body of [
  "Para hoje queria 4 robalos.", "Preciso de 4 robalos às 12h.", "Podem ligar amanhã às 18h?",
  "Quero reservar os robalos. Amanhã às 18h fecha a loja.", "Queria que me telefonassem. Para amanhã às 18h.",
  "Quero marcar uma consulta para amanhã às 18h.", "O motorista vai falar sobre a entrega amanhã às 18h.",
  "Amanhã às 18h vou buscar os meus filhos. Queria 4 robalos.", "Amanhã às 18h vou levantar dinheiro.",
  "Para amanhã às 18h ou 19h, queria 4 robalos.", "Hoje ou amanhã às 18h, queria 4 robalos.",
  "Para amanhã às 18h, queria 4 robalos. Afinal só chego às 19h.",
  "Quero 2 robalos para entregar amanhã às 18h. Não é para essa hora.",
  "Para amanhã por volta das 18h, queria 4 robalos.", "Para amanhã às 16h, talvez 10 minutos depois.",
  "Para amanhã às 12:30 queria 4 robalos, e sábado às 19:00 mais 2.", "Para hoje às 12h, 2 kg para 22/11.",
  "Para hoje às 12h, queria 4 robalos e para dia 12 mais 2.", "Para depois de amanhã às 18h, queria 4 robalos.",
  "Para amanhã às 24h, queria 4 robalos.", "Para amanhã às 18:74, queria 4 robalos.",
  "Para amanhã às 18.30, queria 4 robalos.", "Levantamento amanhã às 6 da tarde.", "Para hoje às 12h30m, queria 4 robalos.",
  "Para amanhã às 18h 30 minutos, queria 4 robalos.", "Levantamento amanhã às 6,30.", "Para amanhã a 3, queria 4 robalos."
 ]) assert.equal(read(body),null,body);
});

test("dia relativo usa a data da receção em Lisboa, mesmo ao ler mais tarde", () => {
 const body="4 robalos para levantar amanhã às 10h.";
 assert.deepEqual(read(body,"2026-06-30T23:10:00Z","2026-07-02"),{day:"2026-07-02",time:"10:00"});
 assert.deepEqual(read(body,"2026-12-31T23:10:00Z","2027-01-01"),{day:"2027-01-01",time:"10:00"});
 assert.deepEqual(read(body,"2026-03-29T00:45:00Z","2026-03-30"),{day:"2026-03-30",time:"10:00"});
 assert.equal(read(body,received,"2026-12-01"),null);
 assert.deepEqual(read("Levantamento hoje às 8h."),{day:today,time:"08:00"});
 assert.equal(read(body,"sem-data"),null);
 assert.equal(read(body,"2026-06-30T23:10:00"),null);
});
