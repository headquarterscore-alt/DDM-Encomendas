const ovenLine = line => line.trim().toLowerCase() === "para forno";
export const fishBands = ["0,6–0,8","0,8–1","1–1,2"];
export const counted = item => item.measure === "pieces" || item.measure === "boxes";
export const pieceName = item => item.measure === "boxes" ? "caixa" : "peça";
export const weightLabel = item => (item.weightRange || "≈ " + Number(item.weight).toLocaleString("pt-PT")) + " kg por " + pieceName(item);

// Um intervalo indica o calibre, não um peso exato. Guardar a contagem em unidades.
export function fishQuantity(item) {
 const name = pieceName(item);
 const band = item.weightRange;
 const weight = band || "cerca de " + Number(item.weight).toLocaleString("pt-PT");
 return {
  unit:band ? "un" : "kg",
  quantity:band ? Number(item.qty) : Number((item.qty*item.weight).toFixed(2)),
  description:Number(item.qty).toLocaleString("pt-PT")+" "+name+(Number(item.qty)===1?"":"s")+" · "+weight+" kg por "+name
 };
}

export function preparationText(item) {
 const otherNotes = item.oven ? (item.note || "").split(/\r?\n/).filter(line => !ovenLine(line)).join("\n") : item.note;
 return [item.origin && "Origem: "+item.origin, item.scales && "Com escama", item.oven && "Para forno", otherNotes].filter(Boolean).join("\n");
}

// Encomendas antigas também guardam a contagem e o peso por peça na primeira linha.
export function readFishNotes(row) {
 const lines = (row.notes || "").split(/\r?\n/);
 const pieces = /^(\d[\d\u00a0\u202f ]*) (peça|caixa)s? · (?:cerca de (\d+(?:,\d+)?)|([\d,–]+)) kg por \2$/.exec(lines[0]);
 const details = {};
 if (pieces) {
  const qty = Number(pieces[1].replace(/\s/g, ""));
  const weight = Number(pieces[3]?.replace(",", "."));
  const band = pieces[4];
  const valid = band ? fishBands.includes(band) && row.unit==="un" && Number(row.quantity)===qty
   : row.unit==="kg" && weight>0 && Number((qty * weight).toFixed(2))===Number(row.quantity);
  if (qty > 0 && valid) {
   Object.assign(details, {measure:pieces[2]==="caixa"?"boxes":"pieces", qty, weight:band?1:weight, weightRange:band});
   lines.shift();
  }
 }
 if (/^Origem: (Mar|Viveiro)$/.test(lines[0])) details.origin=lines.shift().slice(8);
 if (lines[0]==="Com escama") {details.scales=true;lines.shift();}
 details.oven = lines.some(ovenLine);
 details.note = lines.filter(line => !ovenLine(line)).join("\n");
 return details;
}
