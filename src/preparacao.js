const ovenLine = line => line.trim().toLowerCase() === "para forno";

export function preparationText(item) {
 if (!item.oven) return item.note || "";
 const otherNotes = (item.note || "").split(/\r?\n/).filter(line => !ovenLine(line)).join("\n");
 return ["Para forno", otherNotes].filter(Boolean).join("\n");
}

// Encomendas antigas também guardam a contagem e o peso por peça na primeira linha.
export function readFishNotes(row) {
 const lines = (row.notes || "").split(/\r?\n/);
 const pieces = /^(\d[\d\u00a0\u202f ]*) peças · cerca de (\d+(?:,\d+)?) kg por peça$/.exec(lines[0]);
 const details = {};
 if (pieces && row.unit === "kg") {
  const qty = Number(pieces[1].replace(/\s/g, ""));
  const weight = Number(pieces[2].replace(",", "."));
  if (qty > 0 && weight > 0 && Number((qty * weight).toFixed(2)) === Number(row.quantity)) {
   Object.assign(details, {measure:"pieces", qty, weight});
   lines.shift();
  }
 }
 details.oven = lines.some(ovenLine);
 details.note = lines.filter(line => !ovenLine(line)).join("\n");
 return details;
}
