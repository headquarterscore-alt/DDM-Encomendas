import {suggestedSmsStation} from "./posto-sms.js";

const quantity = String.raw`(?:\d+(?:[.,]\d+)?|(?:uma?|dois|duas|tres|quatro|mei[oa])\b)`;
const unit = String.raw`(?:kg|g|quilos?|kilos?|gramas?|duzias?|unidades?|pecas?)`;
const product = new RegExp(String.raw`^(?:(${quantity})\s*(?:${unit}\b\s*)?(?:de\s+)?)?(?:filetes?\s+de\s+)?([a-z]+)\b(.*)$`);
const shellfish = /^(?:mariscos?|ameijoas?|ostras?|lagostas?|mexilh(?:ao|oes)|gambas?|camar(?:ao|oes)|sapateiras?|lavagantes?)$/;
const weight = String.raw`(?:de\s+)?${quantity}\s*${unit}(?:\s+cada)?`;
const cut = String.raw`(?:amanhad[oa]s?|escamad[oa]s?|limp[oa]s?|inteir[oa]s?|em (?:filetes?|postas?|tranches?)|para (?:o )?(?:forno|grelha))`;
const description = String.raw`(?:da costa|tigre|viv[oa]s?|congelad[oa]s?|${weight})`;
const productDetails = allowCuts => new RegExp(String.raw`^(?:\s*,?\s+(?:${allowCuts ? `${description}|${cut}` : description}))*$`);
const fishDetails = productDetails(true);
const ingredientDetails = productDetails(false);
const boat = new RegExp(String.raw`^(?:${quantity}\s+)?barcas?\b(?:\s+(?:pequenas?|medias?|grandes?))?(.*)$`);
const boatDetails = new RegExp(String.raw`\s+(?:(?:de\s+)?\d+(?:[.,]\d+)?\s*(?:€|euros?)|para\s+${quantity}\s+pessoas?)(?=\s|$)`, "g");

function plain(text) {
 return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function products(text, forBoat) {
 return text.split(/\s+e\s+|\s*[+;\n]\s*|,\s+(?=\d)/).every((item, index) => {
  const match = product.exec(item.trim());
  if (!match) return false;
  const [, amount, name, details] = match;
  // Outra quantidade após «com gamba» pode iniciar um pedido avulso.
  if (forBoat) return !(index > 0 && amount) && shellfish.test(name) && ingredientDetails.test(details);
  return suggestedSmsStation("1 " + name) === "bancada" && fishDetails.test(details);
 });
}

function stationForExcerpt(excerpt) {
 const text = plain(excerpt).replace(/^(?:tambem\s+)?(?:queria(?:mos)?|quero|queremos|preciso de)\s+/, "")
  .replace(/^a parte\s*,?\s+|\s+a parte$/g, "");
 const heading = boat.exec(text);
 if (!heading) return products(text, false) ? "bancada" : null;
 // Um artigo pedido à parte depois da barca não é um ingrediente.
 if (suggestedSmsStation(text) !== "barcas") return null;
 const rest = heading[1].replace(boatDetails, "").trim();
 if (!rest) return "barcas";
 const ingredients = /^(?:com|de)\s+(.+)$/.exec(rest);
 return ingredients && products(ingredients[1], true) ? "barcas" : null;
}

const salutation = /^(?:(?:boa (?:tarde|noite)|bom dia|olá)[\s,.!]+)+/iu;
const clock = String.raw`(?:[àa]s?\s+)?\d{1,2}(?:h\d{0,2}|:\d{2})`;
const openingTime = new RegExp(String.raw`^(?:para\s+)?(?:(?:hoje|amanhã)(?:\s+${clock})?|${clock})\s*,\s*`, "iu");
const request = /^(?:queria(?:mos)?|quero|queremos|preciso de)\s+/iu;
const closing = /[.!\s]+(?:muito\s+)?obrigad[oa][.!\s]*$/iu;
const join = /(?:,\s*)?\be\s*,?\s+|[;+\n]|,(?!\d)|\.\s+/giu;

/** Excertos literais para o cartão misto. Uma indicação sem âmbito claro mantém o SMS por inteiro. */
export function splitSmsPreparation(body) {
 if (typeof body !== "string" || body.length > 1600 || suggestedSmsStation(body) !== "ambos") return null;
 const text = body.trim().replace(salutation, "").replace(openingTime, "").replace(request, "")
  .replace(closing, "").replace(/[.!]+$/, "").trim();
 let result = null;
 for (const boundary of text.matchAll(join)) {
  const left = text.slice(0, boundary.index).trim();
  const right = text.slice(boundary.index + boundary[0].length).trim();
  const first = stationForExcerpt(left);
  if (!first) continue;
  const second = stationForExcerpt(right);
  if (!second || first === second) continue;
  if (result) return null;
  result = {[first]: left, [second]: right};
 }
 return result;
}
