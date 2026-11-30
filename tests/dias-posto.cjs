const assert = require('node:assert/strict');
const {fixtureSession,prepareSession} = require('./auth.cjs');

function ordersForDay(day) {
 return ['bancada','barcas'].map(station => ({
  id: station+'-'+day, ref: 'TESTE-'+station, business_date: day, scheduled_time: '12:00',
  customer_name: station==='barcas'?'Maria Santos':'Mar Azul', customer_type: station==='barcas'?'particular':'restaurante',
  source: 'equipa', fulfilment: 'recolha', priority: 'normal', status: 'ativa', history_version: 0,
  station_tasks: [{id:station, station, status:'por_iniciar', version:0}],
  order_items: [station==='barcas'
   ? {position:0, category:'barcas', product:'Barca média', quantity:1, unit:'un', budget:100, people:5}
   : {position:0, category:'peixe_fresco', product:'Robalo', quantity:4, unit:'kg'}]
 }));
}

module.exports = async function testQueueDays(browser,url,base) {
 const context=await browser.newContext({viewport:{width:320,height:680},isMobile:true,hasTouch:true,
  timezoneId:'America/Los_Angeles',serviceWorkers:'block'});
 let release;
 try {
  await prepareSession(context,fixtureSession(Date.parse('2024-04-04T12:00:00Z')/1000));
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  // Already Sunday in Lisbon and still Saturday in the device timezone, just before the change of month.
  await page.clock.setFixedTime(new Date('2024-03-31T00:30:00Z'));
  let today='2024-03-31',tomorrow='2024-04-01';
  const other='2024-04-03';
  let delayNext=false;
  await context.route(base+'/**',async route=>{
   const endpoint=new URL(route.request().url());
   if(!endpoint.pathname.endsWith('/orders'))return route.fulfill({json:[]});
   const day=endpoint.searchParams.get('business_date')?.slice(3);
   if(delayNext && day===tomorrow){
    delayNext=false;
    await new Promise(resolve=>{release=resolve;});
   }
   await route.fulfill({json:ordersForDay(day)});
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const calendar=page.getByLabel('Dia das encomendas',{exact:true});
  async function checkDay(station,day){
   await page.locator('[data-order="'+station+'-'+day+'"]').waitFor();
   assert.equal(await page.locator('[data-order]').count(),1);
   assert.equal(await calendar.inputValue(),day);
   await page.getByRole('button',{name:'Hoje',exact:true,pressed:day===today}).waitFor();
   await page.getByRole('button',{name:'Amanhã',exact:true,pressed:day===tomorrow}).waitFor();
  }

  await page.goto(url+'/#encomendas/bancada');
  await checkDay('bancada',today);
  for(const control of [button('Hoje'),button('Amanhã')]){
   const box=await control.boundingBox();
   assert.ok(box && box.height>=56 && box.x>=0 && box.x+box.width<=320.5,'atalho do dia acessível a 320 px');
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=320));
  await button('Amanhã').tap();await checkDay('bancada',tomorrow);

  const plus=button('Nova encomenda');
  const sheetDay=page.getByLabel('Dia de levantamento',{exact:true});
  await plus.tap();
  assert.equal(await sheetDay.inputValue(),tomorrow);
  await sheetDay.fill(other);
  await button('Fechar').tap();
  await button('Hoje').tap();
  await checkDay('bancada',today);
  await plus.tap();
  assert.equal(await sheetDay.inputValue(),other,'o rascunho conserva a sua data de levantamento');
  await button('Fechar').tap();
  await button('Amanhã').tap();
  await page.locator('[data-station="barcas"]').tap();await checkDay('barcas',tomorrow);
  await button('Hoje').tap();await checkDay('barcas',today);
  await calendar.fill(other);await checkDay('barcas',other);
  await button('Amanhã').tap();await checkDay('barcas',tomorrow);
  await calendar.fill(other);await checkDay('barcas',other);

  // A slower response for tomorrow must not overwrite "Hoje" after a second tap.
  delayNext=true;
  const isTomorrow=request=>new URL(request.url()).searchParams.get('business_date')==='eq.'+tomorrow;
  const pending=page.waitForRequest(isTomorrow);
  await button('Amanhã').tap();
  const heldRequest=await pending;
  await button('Hoje').tap();
  await checkDay('barcas',today);
  const returned=page.waitForResponse(response=>response.request()===heldRequest);
  release();
  await (await returned).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await checkDay('barcas',today);

  // At midnight Lisbon time, a future appointment stays on its original date.
  await button('Amanhã').tap();
  await checkDay('barcas',tomorrow);
  await page.clock.setFixedTime(new Date('2024-03-31T23:01:00Z'));
  today='2024-04-01';tomorrow='2024-04-02';
  await checkDay('barcas',today);
  await calendar.fill(other);
  await checkDay('barcas',other);
  await page.clock.setFixedTime(new Date('2024-04-01T23:01:00Z'));
  today='2024-04-02';tomorrow='2024-04-03';
  await checkDay('barcas',other);

  // An operator working in "Hoje" follows the shop's new working day.
  await button('Hoje').tap();
  await checkDay('barcas',today);
  await page.clock.setFixedTime(new Date('2024-04-02T23:01:00Z'));
  today='2024-04-03';tomorrow='2024-04-04';
  await checkDay('barcas',today);
  assert.deepEqual(pageErrors,[]);
 } finally {
  release?.();
  await context.close();
 }
 console.log('PASS: Hoje/Amanhã nos dois postos, calendário, 320 px, nova folha, rascunho, resposta atrasada e passagem da meia-noite em Lisboa');
};
