import assert from "node:assert/strict";
import test from "node:test";
import {suggestedSmsStation} from "../src/posto-sms.js";

test("o peixe e o marisco avulsos vão para Peixe-Marisco",()=>{
 for(const body of [
  "Boa tarde! Para amanhã às 18h, queria 4 robalos de 1 kg cada, amanhados.",
  "BOA TARDE, 2KG DE GAMBAS DA COSTA.",
  "Queria uma dúzia de ostras e 1,5 kg de amêijoas.",
  "Quero salmão em filetes.", "3 SALMÕES", "Queria meio quilo de mexilhões."
 ])assert.equal(suggestedSmsStation(body),"bancada",body);
});

test("a equipa de Barcas prepara também os ingredientes da barca",()=>{
 for(const body of [
  "Queria uma barca média para amanhã.", "1 BARCA GRANDE",
  "Uma barca com gamba e mexilhão para quatro pessoas.",
  "Queria uma barca grande com 2 kg de gamba e 1 kg de camarão.",
  "Queria uma barca para seis pessoas: 2 kg de gamba, 1 kg de mexilhão.",
  "Queria uma barca média de camarão e 2 kg de gamba.",
  "Queria uma barca média: 2 kg de gamba, 1 kg de mexilhão.",
  "Duas barcas de marisco para seis pessoas.", "Uma barca pequena sem mexilhão.",
  "Queria uma barca com 2 kg de gamba e molho à parte."
 ])assert.equal(suggestedSmsStation(body),"barcas",body);
});

test("só sugere dois postos para artigos pedidos separadamente",()=>{
 for(const body of [
  "Queria 4 robalos de 1 kg cada e uma barca média.",
  "Queria uma barca média para hoje às 18:30 e 4 robalos.",
  "Boa tarde! Para as 18h, queria 4 robalos de 1 kg cada, amanhados, e uma barca média de 100 € para 5 pessoas. Obrigado!",
  "Uma barca média e, à parte, 2 kg de gamba da costa.",
  "Queria 1 barca média + 4 robalos.", "4 douradas\n1 barca grande",
  "Uma barca com ostras. Também queria 2 kg de gamba.",
  "Uma barca com 2 kg de gamba e, à parte, 4 robalos.",
  "Uma barca com marisco e 2 kg de gamba à parte."
 ])assert.equal(suggestedSmsStation(body),"ambos",body);
});

test("pedidos incertos, perguntas e correções ficam à escolha da equipa",()=>{
 for(const body of [
  "", null, {}, "Boa tarde! Queria o habitual.", "2 kg para amanhã.",
  "Têm 4 robalos?", "Quanto custa uma barca média", "Afinal queria 4 robalos.",
  "Não quero uma barca, só queria 4 robalos.", "4 robalos ou uma barca pequena.",
  "Queria dois robalos, afinal só a barca.", "Queria cancelar a barca e pedir robalo.",
  "Disseram-me que chegaram 4 robalos.", "Ontem vi 2 kg de gamba.",
  "2 kg de gamba para a barca.", "Uma barca média e 2 kg de gamba para a barca.",
  "Queria uma barca média e 2 kg de choco.", "2 kg de choco e uma barca.",
  "Uma barca média e 4 chocos.", "Queria uma barca média com gamba e, para o forno, 2 robalos.",
  "Uma barca média e robalos.", "4 robalos, vi ontem a vossa barca média."
 ])assert.equal(suggestedSmsStation(body),null,body);
});
