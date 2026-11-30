// Formas de pedir os artigos do catálogo, incluindo os plurais usados por SMS.
const product = String.raw`(?:robalos?|douradas?|salm(?:ao|oes)|linguados?|sardinhas?|ameijoas?|ostras?|lagostas?|mexilh(?:ao|oes)|gambas?|camar(?:ao|oes)|sapateiras?|lavagantes?|polvos?|lulas?|peixes?|mariscos?)`;
const quantity = String.raw`(?:\d+(?:[.,]\d+)?|um|uma|dois|duas|tres|quatro|meio|meia)`;
const unit = String.raw`(?:kg|g|quilos?|kilos?|gramas?|duzias?|unidades?|pecas?)`;
const request = String.raw`(?:queria(?:mos)?|quero|queremos|preciso|precisamos|encomendar|encomendo|reservar|reservem|preparar|preparem)`;
const portion = String.raw`${quantity}\s*(?:${unit}\s*)?(?:de\s+)?`;
const counterItem = String.raw`(?:${portion}|${request}\s+(?:de\s+)?)(?:filetes?\s+de\s+)?${product}\b`;
const hasCounterItem = new RegExp(String.raw`(?:^|[,.;:\n+]\s*|\b(?:e|mais|tambem|${request})\s+)${counterItem}`);
const hasProduct = new RegExp(String.raw`\b${product}\b`);
const boat = /\bbarcas?\b/;
const boatOrder = new RegExp(String.raw`\b(?:${quantity}|${request})\s+barcas?\b|\bbarcas?\s+(?:pequenas?|medias?|grandes?)\b`);
const separateBoat = new RegExp(String.raw`(?:\b(?:e|mais|tambem)\s+|[;,+.\n]\s*)(?:${request}\s+)?(?:${quantity}\s+)?$`);
const separator = String.raw`(?:\b(?:e|mais)\s+|[;,+.\n]\s*)(?:tambem\s+)?(?:${request}\s+)?`;
const nextCounter = new RegExp(separator + counterItem);
// Uma quantidade também pode referir-se a um artigo fora do catálogo.
const possibleItem = String.raw`${quantity}(?:\s*${unit}\b|\s+(?!(?:pessoas?|euros?|horas?|barcas?)\b)[a-z]+)`;
const hasQuantity = new RegExp(String.raw`\b${possibleItem}`);
const nextQuantity = new RegExp(separator + possibleItem);
const apart = String.raw`(?:a parte|em separado)`;
const explicitCounter = new RegExp(String.raw`\b${apart}[ ,:]*${counterItem}|\b${counterItem}(?:\s+da costa)?\s+${apart}\b|\btambem\s+${request}\s+${counterItem}`);
const ingredients = /\b(?:com|leva|inclui|incluir|ingredientes|composta|recheada|sem)\b/;
const madeOfProduct = new RegExp(String.raw`^\s*(?:pequenas?|medias?|grandes?)?\s*de\s+${product}\b`);
const ingredientOfBoat = /\b(?:para|n[ao]|d[ae])\s+(?:a |uma |minha |nossa )?barca\b/;
const uncertain = /\?|\b(?:nao|nem|ou|se|talvez|afinal|habitual|costume|cancel\w*|alter\w*|corrig\w*|enganei|trocar|substituir|quanto|preco|disponiveis|disponivel|tem|vendem)\b/;

function describesIngredients(text) {
 // «Barca para seis pessoas: …» introduz uma lista. «Às 18:30» indica uma hora.
 const hasListColon = text.replace(/\b\d{1,2}:\d{2}\b/g, "").includes(":");
 return hasListColon || ingredients.test(text) || madeOfProduct.test(text);
}

export function suggestedSmsStation(body) {
 if (typeof body !== "string") return null;
 const text = body.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
 if (uncertain.test(text)) return null;
 const mention = boat.exec(text);
 if (!mention) return hasCounterItem.test(text) ? "bancada" : null;
 if (!boatOrder.test(text) || ingredientOfBoat.test(text)) return null;

 const before = text.slice(0,mention.index);
 const after = text.slice(mention.index+mention[0].length);
 const join = separateBoat.exec(before);
 if (hasCounterItem.test(before)) return join ? "ambos" : null;
 if (join && hasQuantity.test(before.slice(0,join.index))) return null;
 if (explicitCounter.test(after)) return "ambos";
 const secondItem = nextCounter.exec(after);
 if (secondItem && !describesIngredients(after.slice(0,secondItem.index))) return "ambos";
 const extra = nextQuantity.exec(after);
 if (extra && (!describesIngredients(after.slice(0,extra.index)) || /\be\s*,|\ba parte\b|\bem separado\b/.test(after))) return null;
 // O marisco descrito como recheio da barca fica no próprio posto Barcas.
 if (hasProduct.test(after) && !describesIngredients(after)) return null;
 return "barcas";
}
