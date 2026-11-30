const reportFields = "id,counter_contact_id,sms_inbox_id,order_items(product,quantity,unit)";
const pageSize = 100;
const units = ["kg", "un", "dz"];
const byName = new Intl.Collator("pt-PT", {sensitivity:"base", numeric:true});

export async function loadReport(rest, from, to, isCurrent = () => true) {
  // O nome também pode conter um desenho. Só o pedimos para restaurantes com nome escrito.
  async function readGroup(namedRestaurants) {
    const query = new URLSearchParams({
      select: namedRestaurants ? reportFields + ",customer_name" : reportFields,
      status: "neq.cancelada", trashed_at: "is.null", order: "id.asc", limit: pageSize
    });
    query.append("business_date", "gte." + from);
    query.append("business_date", "lte." + to);
    if (namedRestaurants) {
      query.set("customer_type", "eq.restaurante");
      query.set("customer_name", "not.like.ddm-ink:*");
    } else {
      query.set("or", "(customer_type.neq.restaurante,customer_name.like.ddm-ink:*)");
    }
    const rows = [];
    while (isCurrent()) {
      const page = await rest("orders?" + query, undefined, false);
      if (!isCurrent()) return [];
      rows.push(...page);
      if (page.length < pageSize) break;
      const cursor = "gt." + page.at(-1).id;
      if (cursor === query.get("id")) throw Error("Não foi possível ler todas as encomendas.");
      query.set("id", cursor);
    }
    return rows;
  }
  const [restaurants, others] = await Promise.all([readGroup(true), readGroup(false)]);
  return isCurrent() ? restaurants.concat(others) : [];
}

function cleanName(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").normalize("NFC") : "";
}

export function summarize(rows, restaurant = "") {
  const restaurants = new Map(), totals = new Map(), seenOrders = new Set();
  let sheets = 0, sms = 0;
  for (const row of rows) {
    if (row.trashed_at || row.status === "cancelada" || seenOrders.has(row.id)) continue;
    seenOrders.add(row.id);
    const name = cleanName(row.customer_name);
    const writtenRestaurant = name && !name.startsWith("ddm-ink:") && (!row.customer_type || row.customer_type === "restaurante");
    const key = writtenRestaurant ? name.toLocaleLowerCase("pt-PT") : "";
    if (key && !restaurants.has(key)) restaurants.set(key, name);
    if (restaurant && restaurant !== key) continue;
    if (row.counter_contact_id) { sheets++; continue; }
    if (row.sms_inbox_id) { sms++; continue; }

    const seenProducts = new Set();
    let sheetPlaceholder = false, smsPlaceholder = false;
    for (const item of row.order_items || []) {
      const product = cleanName(item.product), productKey = product.toLocaleLowerCase("pt-PT");
      if (productKey === "folha de balcão") { sheetPlaceholder = true; continue; }
      if (productKey === "pedido por sms") { smsPlaceholder = true; continue; }
      const quantity = Number(item.quantity);
      if (!product || !units.includes(item.unit) || !Number.isFinite(quantity) || quantity <= 0) continue;
      if (!totals.has(productKey)) totals.set(productKey, {name:product, orders:0, quantities:new Map()});
      const total = totals.get(productKey);
      if (!seenProducts.has(productKey)) {
        seenProducts.add(productKey);
        total.orders++;
      }
      total.quantities.set(item.unit, (total.quantities.get(item.unit) || 0) + quantity);
    }
    if (!seenProducts.size && sheetPlaceholder) sheets++;
    if (!seenProducts.size && smsPlaceholder) sms++;
  }
  const products = Array.from(totals.values(), total => ({
    name: total.name,
    orders: total.orders,
    quantities: units.filter(unit => total.quantities.has(unit)).map(unit => ({
      unit, quantity: Number(total.quantities.get(unit).toFixed(6))
    }))
  })).sort((a,b) => b.orders - a.orders || byName.compare(a.name, b.name));
  return {
    restaurants: Array.from(restaurants, ([key,name]) => ({key,name})).sort((a,b) => byName.compare(a.name, b.name)),
    products, sheets, sms
  };
}
