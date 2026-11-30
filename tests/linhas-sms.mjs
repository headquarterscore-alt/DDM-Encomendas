import assert from "node:assert/strict";
import test from "node:test";
import {splitSmsPreparation} from "../src/linhas-sms.js";

test("preserva a quantidade, o peso, o corte e os ingredientes nas palavras do restaurante", () => {
 const body = "Boa tarde! Para hoje às 18h, queria 4 robalos de 1 kg cada, amanhados, e uma barca média com gamba e mexilhão.";
 assert.deepEqual(splitSmsPreparation(body), {
  bancada: "4 robalos de 1 kg cada, amanhados",
  barcas: "uma barca média com gamba e mexilhão"
 });
 assert.deepEqual(splitSmsPreparation("Para as 18h, queria 4 ROBALOS para forno e uma BARCA média de 100 € para 5 pessoas. Obrigado!"), {
  bancada: "4 ROBALOS para forno", barcas: "uma BARCA média de 100 € para 5 pessoas"
 });
});

test("aceita as duas ordens e conserva vários artigos e vírgulas decimais", () => {
 assert.deepEqual(splitSmsPreparation("Uma barca grande para 8 pessoas + 2 robalos em filetes e 1,5 kg de gamba da costa."), {
  bancada: "2 robalos em filetes e 1,5 kg de gamba da costa", barcas: "Uma barca grande para 8 pessoas"
 });
 assert.deepEqual(splitSmsPreparation("4 douradas\n1 barca pequena"), {bancada: "4 douradas", barcas: "1 barca pequena"});
 assert.deepEqual(splitSmsPreparation("Uma barca com 2 kg de gamba e, à parte, 4 robalos."), {
  bancada: "à parte, 4 robalos", barcas: "Uma barca com 2 kg de gamba"
 });
});

test("mantém por inteiro instruções de âmbito incerto ou fora das expressões reconhecidas", () => {
 for (const body of [
  "Queria 4 robalos e uma barca média. Há uma alergia ao camarão.",
  "Atenção à alergia! Queria 4 robalos e uma barca média.",
  "Queria 4 robalos e uma barca média, tudo sem sal.",
  "Queria 4 robalos e uma barca média para depois de amanhã.",
  "Uma barca média e 4 robalos. Entregar na cozinha.",
  "Uma barca pequena e 4 robalos, telefonar à chegada.",
  "Queria 4 robalos e uma barca média e 2 chocos.",
  "Queria 4 robalos e uma barca média e 2 kg de gamba.",
  "4 robalos e uma barca média com gamba e 2 douradas.",
  "4 robalos e uma barca média com gamba e 2 kg de mexilhão.",
  "Uma barca média com gamba e mexilhão e 4 robalos.",
  "Queria uma barca grande, 4 robalos para a barca.",
  "Queria 4 robalos ou uma barca média.",
  "Uma barca média com 2 kg de gamba e 1 kg de mexilhão.",
  "Queria 4 robalos para o forno.", "Queria o habitual", "", null, {}
 ]) assert.equal(splitSmsPreparation(body), null, String(body));
});
