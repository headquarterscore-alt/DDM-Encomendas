const assert = require('node:assert/strict');
const {prepareSession,fixtureSession} = require('./auth.cjs');

module.exports = async function testReport(browser, url, base) {
 const context = await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 try {
  // Use the last 18th so the current month and the last seven days have distinct fixtures.
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon'}).format(new Date());
  const anchor = new Date(today.slice(0,8)+'18T12:00:00Z');
  if (anchor.toISOString().slice(0,10) >= today) anchor.setUTCMonth(anchor.getUTCMonth()-1);
  // Keep the mock session's one-hour expiry on the same clock as the report.
  await prepareSession(context,fixtureSession(anchor.getTime()/1000+3600));
  const page = await context.newPage();
  await page.clock.setFixedTime(anchor);
  const date = anchor.toISOString().slice(0,10), firstDay = date.slice(0,8)+'01';
  const previous = new Date(firstDay+'T12:00:00Z');
  previous.setUTCDate(0);
  const lastMonth = previous.toISOString().slice(0,10);

  const rows = [], requests = [];
  const item = (product,quantity,unit='kg') => ({product,quantity,unit});
  function add(name,items,overrides={}) {
   const id = '00000000-0000-4000-8000-'+String(rows.length+1).padStart(12,'0');
   rows.push({id,customer_type:'restaurante',customer_name:name,business_date:date,order_items:items,
    status:'entregue',trashed_at:null,counter_contact_id:null,sms_inbox_id:null,...overrides});
  }
  add('Mar Azul',[item('Robalo','1.15'),item('Robalo','2.85'),item('Gamba da costa',2)],{business_date:firstDay});
  for (let i=0;i<100;i++) add('Casa da Ria',[item('Ostras',1,'dz')]);
  add(' mar  AZUL ',[item('Robalo',6),item('Robalo',3,'un')],{status:'ativa'});
  add('Mar Azul',[item('Folha de balcão',1,'un')],{counter_contact_id:'contacto'});
  add('Mar Azul',[item('Pedido por SMS',1,'un')],{sms_inbox_id:'sms'});
  add('Mar Azul',[item('Cancelado',100)],{status:'cancelada'});
  add('Mar Azul',[item('Retirado',100)],{trashed_at:date});
  add('Mar Azul',[item('Polvo',5)],{business_date:lastMonth});
  add('Particular de teste',[item('Cavala',1)],{customer_type:'particular'});
  add('ddm-ink:iVBORw0KGgoAAA',[item('Folha de balcão',1,'un')],{counter_contact_id:'nome-manuscrito'});

  let failNextPage=true;
  await context.route(base+'/**', route => {
   const request=route.request(), params=new URL(request.url()).searchParams;
   const dates=params.getAll('business_date');
   if (!dates.some(value=>value.startsWith('gte.'))) return route.fulfill({json:[]});
   const from=dates.find(value=>value.startsWith('gte.')).slice(4);
   const to=dates.find(value=>value.startsWith('lte.')).slice(4);
   const select=params.get('select'), withName=select.split(',').includes('customer_name');
   requests.push({params,withName,method:request.method(),auth:request.headers().authorization});
   if (params.has('id') && failNextPage) {
    failNextPage=false;
    return route.fulfill({status:503,json:{message:'Falha simulada na segunda página'}});
   }
   const result=rows.filter(row=>{
    const written=row.customer_type==='restaurante'&&!row.customer_name.startsWith('ddm-ink:');
    return row.business_date>=from&&row.business_date<=to
     &&(!params.has('customer_type')||row.customer_type==='restaurante')
     &&(!params.has('customer_name')||!row.customer_name.startsWith('ddm-ink:'))
     &&(!params.has('or')||!written)
     &&(!params.has('status')||row.status!=='cancelada')
     &&(!params.has('trashed_at')||!row.trashed_at)
     &&(!params.has('id')||row.id>params.get('id').slice(3));
   }).slice(0,Number(params.get('limit')||1000));
   return route.fulfill({json:result.map(row=>({
    id:row.id,counter_contact_id:row.counter_contact_id,sms_inbox_id:row.sms_inbox_id,order_items:row.order_items,
    ...(withName?{customer_name:row.customer_name}:{})
   }))});
  });

  await page.goto(url+'/#historico');
  await page.getByRole('button',{name:'Mais pedidos',exact:true}).tap();
  const dialog=page.getByRole('dialog',{name:'Produtos mais pedidos'});
  const restaurant=dialog.getByRole('combobox',{name:'Restaurante'});
  const period=dialog.getByRole('combobox',{name:'Período'});
  const row=name=>dialog.getByRole('row').filter({has:page.getByRole('rowheader',{name,exact:true})});
  const retry=dialog.getByRole('button',{name:'Tentar novamente'});
  await retry.waitFor();
  assert.equal(await dialog.getByRole('table').count(),0,'um período incompleto não pode mostrar totais parciais');
  await retry.tap();
  await row('Cavala').waitFor();
  assert.equal(await restaurant.locator('option:checked').innerText(),'Toda a loja');
  assert.equal(await period.locator('option:checked').innerText(),'Este mês');
  assert.equal(await dialog.getByRole('rowheader').first().innerText(),'Ostras');
  assert.match(await row('Ostras').getByRole('cell').last().innerText(),/100\s*dúz/);
  assert.ok(await dialog.getByText('2 folhas manuscritas sem artigos identificados.').isVisible());
  assert.equal(await restaurant.locator('option').count(),3);
  await restaurant.selectOption({label:'Mar Azul'});
  await row('Ostras').waitFor({state:'detached'});
  assert.equal(await dialog.getByRole('row').count(),3);
  const fish=row('Robalo').getByRole('cell');
  assert.match(await fish.first().innerText(),/^2\b/);
  assert.match(await fish.last().innerText(),/10\s*kg\b/);
  assert.match(await fish.last().innerText(),/3\s*un/);
  assert.match(await row('Gamba da costa').innerText(),/2\s*kg/);
  assert.ok(await dialog.getByText('1 folha manuscrita sem artigos identificados.').isVisible());
  assert.ok(await dialog.getByText('1 SMS sem artigos identificados.').isVisible());
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await period.selectOption({label:'Mês passado'});
  await row('Polvo').waitFor();
  assert.equal(await restaurant.locator('option:checked').innerText(),'Mar Azul');
  assert.equal(await row('Robalo').count(),0);
  await period.selectOption({label:'Últimos 7 dias'});
  await row('Robalo').waitFor();
  assert.match(await fish.first().innerText(),/^1\b/);
  assert.match(await fish.last().innerText(),/6\s*kg\b/);
  assert.equal(await row('Gamba da costa').count(),0);
  assert.ok(requests.some(({params})=>params.has('id')),'o relatório tem de ler a segunda página');
  for(const {params,withName,method,auth} of requests) {
   assert.equal(method,'GET');assert.match(auth,/^Bearer /);
   assert.doesNotMatch(params.get('select'),/\*|counter_sheet|notes|phone|address/);
   if(withName) assert.equal(params.get('customer_name'),'not.like.ddm-ink:*');
  }
  console.log('PASS: mais pedidos por loja, restaurante e período; encomendas distintas, unidades separadas e leitura paginada no telemóvel');
 } finally { await context.close(); }
};
