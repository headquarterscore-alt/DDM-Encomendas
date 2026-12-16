// API local partilhada pelos três contextos de testes. Não usa contas da loja.
const assert = require('node:assert/strict');
const {setTimeout: wait} = require('node:timers/promises');
const {gzipSync} = require('node:zlib');

const id = n => '10000000-0000-4000-8000-' + String(n).padStart(12, '0');
const fish = {category:'peixe_fresco', product:'Robalo', quantity:4, unit:'kg', cut:'em filetes'};
const boat = {category:'barcas', product:'Barca média', quantity:1, unit:'un', budget:120,
  barca_size:'media', meal_type:'refeicao', people:6};

function loja(day, notify) {
  const rows = [], attempts = [], reads = [];
  function create({items, ...fields}) {
    const n = rows.length + 1;
    const stations = new Set(items.map(item => item.category === 'barcas' ? 'barcas' : 'bancada'));
    const row = {
      ...fields, id:id(n), ref:'TESTE-'+n, status:'ativa', history_version:0, trashed_at:null,
      shellfish_preferred:[], shellfish_avoid:[],
      order_items:items.map((item, position) => ({...item, position, order_id:id(n)})),
      station_tasks:[...stations].map((station, i) => ({
        id:id(1000+2*n+i), order_id:id(n), station, status:'por_iniciar', version:0
      }))
    };
    rows.push(row);
    return row;
  }
  for (let n = 1; n <= 100; n++) {
    create({
      customer_name:'Cliente '+n, customer_type:'particular', business_date:day,
      scheduled_time:(10+n%10)+':30', source:'equipa', priority:'normal', fulfilment:'recolha',
      items:n <= 40 ? [fish] : n <= 80 ? [boat] : [fish, boat]
    });
  }

  function orders(query) {
    const cursor = query.get('id');
    if (cursor?.startsWith('eq.')) return rows.filter(o => !o.trashed_at && o.id === cursor.slice(3));
    if (query.has('business_date')) {
      return rows.filter(o => !o.trashed_at && 'eq.'+o.business_date === query.get('business_date'));
    }
    assert.equal(query.get('status'), 'eq.ativa');
    assert.equal(query.get('trashed_at'), 'is.null');
    assert.equal(query.get('order'), 'id.asc');
    if (cursor) assert.match(cursor, /^gt\./);
    // Os identificadores crescem por ordem de inserção, incluindo os pedidos novos.
    return rows.filter(o => o.status === 'ativa' && !o.trashed_at && (!cursor || o.id > cursor.slice(3)))
      .slice(0, Number(query.get('limit')));
  }

  async function respond(route, device) {
    const request = route.request(), url = new URL(request.url());
    const path = url.pathname.replace(/^\/rest\/v1\//, '');
    assert.match(request.headers().authorization, /^Bearer /);
    const at = Date.now();
    if (request.method() === 'GET') {
      assert.ok(['orders','sms_inbox','rpc/counter_contacts'].includes(path), path);
      const data = path === 'orders' ? orders(url.searchParams) : [];
      const body = JSON.stringify(data);
      reads.push({device, at, path, count:data.length, cursor:url.searchParams.get('id'),
        bytes:Buffer.byteLength(body), gzip:gzipSync(body).length});
      await wait(80);
      return route.fulfill({contentType:'application/json', body});
    }
    const data = request.postDataJSON();
    await wait(80);
    if (path === 'rpc/create_order') {
      const payload = data.payload;
      assert.ok(payload.client_token);
      const previous = rows.find(o => o.client_token === payload.client_token);
      const row = previous || create(payload);
      attempts.push({token:payload.client_token, id:row.id});
      if (!previous) notify();
      // O primeiro envio após a quebra fica gravado, mas perde a resposta.
      if (!previous && row.id === id(102)) return route.abort('connectionreset');
      return route.fulfill({json:{id:row.id}});
    }
    if (path === 'rpc/update_task') {
      const row = rows.find(o => o.station_tasks.some(t => t.id === data.p_task_id));
      const task = row.station_tasks.find(t => t.id === data.p_task_id);
      assert.equal(data.p_expected_version, task.version);
      assert.equal(data.p_patch.device_station, task.station);
      assert.equal(data.p_patch.status, 'pronta');
      task.status = 'pronta';
      task.version++;
      row.history_version++;
      notify();
      return route.fulfill({json:task});
    }
    if (path === 'rpc/change_order_status') {
      const row = rows.find(o => o.id === data.p_order_id);
      assert.equal(data.p_action, 'handoff');
      assert.equal(data.p_version, row.history_version);
      assert.ok(row.station_tasks.every(t => t.status === 'pronta'));
      row.status = 'entregue';
      row.history_version++;
      notify();
      return route.fulfill({json:row});
    }
    if (path === 'rpc/trash_order') {
      const row = rows.find(o => o.id === data.p_order_id);
      assert.ok(row && !row.trashed_at);
      row.trashed_at = new Date().toISOString();
      row.history_version++;
      notify();
      return route.fulfill({json:{trashed:true}});
    }
    assert.fail('Pedido inesperado: '+path);
  }
  return {rows, reads, attempts, respond};
}

module.exports = {loja, id};
