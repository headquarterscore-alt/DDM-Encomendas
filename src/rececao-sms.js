const pageSize = 20;
const receivedTime = new Intl.DateTimeFormat("pt-PT", {
 timeZone: "Europe/Lisbon", dateStyle: "short", timeStyle: "short"
});
const statuses = {
 novo: "Novo", contactado: "Contactado", aceite: "Aceite", recusado: "Recusado"
};

function receiptsPath(after) {
 const query = new URLSearchParams({
  select: "id,restaurant_name,body,received_at,status,order_id",
  order: "received_at.desc,id.desc",
  limit: String(pageSize + 1)
 });
 if (after) {
  const timestamp = '"' + after.received_at + '"';
  query.set("or", `(received_at.lt.${timestamp},and(received_at.eq.${timestamp},id.lt.${after.id}))`);
 }
 return "sms_inbox?" + query;
}

export function showSmsReceipts({body, dialog, rest, esc, openOrder, checkService}) {
 body.classList.add("sms-receipts");
 body.innerHTML = `<div class="receipts-toolbar"><p class="receipt-service" role="status"></p>
 <button class="btn" type="button" data-receipts-refresh>Atualizar</button></div>
 <p role="status" class="receipts-status"></p>
 <button class="btn" type="button" data-receipts-retry hidden>Tentar novamente</button>
 <div class="receipts-list"></div>
 <button class="btn" type="button" data-receipts-more hidden>Carregar mais</button>`;
 const list = body.querySelector(".receipts-list");
 const status = body.querySelector(".receipts-status");
 const more = body.querySelector("[data-receipts-more]");
 const refresh = body.querySelector("[data-receipts-refresh]");
 const retry = body.querySelector("[data-receipts-retry]");
 const service = body.querySelector(".receipt-service");
 const current = () => dialog.open && body.isConnected;
 const messages = new Map();
 let nextPage = null;
 let busy = false;
 let serviceRead = 0;

 async function checkReception() {
  if (!checkService) return;
  const read = ++serviceRead;
  try {
   const result = await checkService();
   if (current() && read === serviceRead) service.textContent = result;
  } catch {
   if (current() && read === serviceRead) service.textContent = "Não foi possível verificar a ligação à entrada de SMS.";
  }
 }

 function setBusy(value) {
  busy = value;
  refresh.disabled = more.disabled = retry.disabled = value;
  list.setAttribute("aria-busy", String(value));
  for (const button of list.querySelectorAll("[data-receipt-order]")) button.disabled = value;
 }
 function feedback(text, onRetry) {
  status.textContent = text;
  retry.hidden = !onRetry;
  retry.onclick = onRetry || null;
 }
 function draw() {
  const expanded = new Set(Array.from(list.querySelectorAll("details[open]"), node => node.dataset.receiptId));
  list.innerHTML = Array.from(messages.values(), message => {
   const state = Object.hasOwn(statuses, message.status) ? message.status : "";
   const date = new Date(message.received_at);
   const time = Number.isFinite(date.getTime()) ? receivedTime.format(date) : "Hora indisponível";
   let orderAction = "";
   if (state === "aceite" && message.order) {
    orderAction = `<button class="btn" type="button" data-receipt-order>Ver encomenda</button>`;
   } else if (state === "aceite") {
    orderAction = `<p class="receipt-order-status">${message.order === null ? "Encomenda indisponível." : "Por verificar a ligação à encomenda."}</p>`;
   }
   return `<details class="receipt-message" data-receipt-id="${esc(message.id)}"${expanded.has(message.id) ? " open" : ""}>
    <summary><span class="receipt-sender"><strong>${esc(message.restaurant_name)}</strong>
    <time datetime="${esc(message.received_at)}">${esc(time)}</time></span>
    <span class="receipt-state" data-state="${state}">${statuses[state] || "Desconhecido"}</span></summary>
    <div class="receipt-content"><p class="sms-text">${esc(message.body)}</p>${orderAction}</div></details>`;
  }).join("");
  more.hidden = !nextPage;
 }
 async function linkOrders() {
  const pending = [...messages.values()].filter(message => message.status === "aceite" && message.order === undefined);
  for (let offset = 0; offset < pending.length; offset += pageSize) {
   const page = pending.slice(offset, offset + pageSize);
   const query = new URLSearchParams({
    select: "id,business_date,sms_inbox_id",
    trashed_at: "is.null",
    id: "in.(" + page.map(message => message.order_id).join(",") + ")"
   });
   const rows = await rest("orders?" + query);
   if (!current()) return;
   const byId = new Map(rows.map(row => [row.id, row]));
   for (const message of page) {
    const row = byId.get(message.order_id);
    message.order = row && row.sms_inbox_id === message.id
     ? {id: row.id, day: row.business_date, sms_inbox_id: message.id} : null;
   }
  }
 }
 async function load(after = null, linksOnly = false) {
  if (busy || !current()) return;
  setBusy(true);
  if (!after && !linksOnly) void checkReception();
  feedback(linksOnly ? "A verificar encomendas…" : "A carregar SMS…");
  let readingLinks = linksOnly;
  try {
   if (!linksOnly) {
    const rows = await rest(receiptsPath(after));
    if (!current()) return;
    const page = rows.slice(0, pageSize);
    if (!after) messages.clear();
    for (const row of page) messages.set(row.id, {...row, order: row.order_id ? undefined : null});
    nextPage = rows.length > pageSize ? page[page.length - 1] : null;
   }
   readingLinks = true;
   await linkOrders();
   if (current()) feedback(messages.size ? "" : "Ainda não há SMS recebidos.");
  } catch {
   if (!current()) return;
   feedback(readingLinks ? "Não foi possível verificar as encomendas associadas." : "Não foi possível carregar os SMS.",
    () => load(after, readingLinks));
  } finally {
   if (current()) {
    draw();
    setBusy(false);
   }
  }
 }

 refresh.onclick = () => load();
 more.onclick = () => load(nextPage);
 list.onclick = async event => {
  const button = event.target.closest("[data-receipt-order]");
  if (!button || busy) return;
  const message = messages.get(button.closest("details").dataset.receiptId);
  if (!message?.order) return;
  setBusy(true);
  feedback("A abrir encomenda…");
  try {
   const opened = await openOrder(message.order, current);
   if (current()) {
    if (opened === false) {
     message.order = null;
     draw();
    }
    feedback("");
   }
  } catch {
   if (current()) feedback("Não foi possível abrir a encomenda. Tenta novamente.");
  } finally {
   if (current()) setBusy(false);
  }
 };
 void load();
}
