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
  const allDates=[...ordersForDay(today),...ordersForDay(tomorrow)];
  for(const row of allDates.filter(row=>row.business_date===tomorrow))row.station_tasks[0].status='pronta';
  let delayNext=false,manyBoats=false,nextPageRead=false;
  await context.route(base+'/**',async route=>{
   const endpoint=new URL(route.request().url());
   if(!endpoint.pathname.endsWith('/orders'))return route.fulfill({json:[]});
   const query=endpoint.searchParams;
   const day=query.get('business_date')?.slice(3);
   if(!day){
    assert.equal(query.get('status'),'eq.ativa');
    assert.equal(query.get('trashed_at'),'is.null');
    assert.equal(query.get('order'),'id.asc');
    const limit=Number(query.get('limit'));
    assert.ok(limit>0);
    const rows=[...allDates];
    if(manyBoats){
     // Place enough active boats between the two fish IDs to put tomorrow's fish on page two.
     const boat=allDates.find(row=>row.id==='barcas-'+today);
     for(let i=0;i<limit;i++)rows.push({...boat,id:'bancada-'+today+'-extra-'+String(i).padStart(3,'0')});
    }
    const cursor=query.get('id')?.slice(3);
    if(cursor)nextPageRead=true;
    rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    return route.fulfill({json:rows.filter(row=>!cursor||row.id>cursor).slice(0,limit)});
   }
   if(delayNext && day===tomorrow){
    delayNext=false;
    await new Promise(resolve=>{release=resolve;});
   }
   const examples=allDates.filter(row=>row.business_date===day);
   await route.fulfill({json:examples.length?examples:ordersForDay(day)});
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const calendar=page.getByLabel('Dia das encomendas',{exact:true});
  const calendarButton=page.locator('label').filter({has:calendar});
  const deadline=(station,date)=>page.locator('[data-order="'+station+'-'+date+'"] .ticket-deadline');
  async function checkDay(station,day){
   await page.locator('[data-order="'+station+'-'+day+'"]').waitFor();
   assert.equal(await page.locator('[data-order]').count(),1);
   assert.equal(await calendar.inputValue(),day);
   await page.getByRole('button',{name:'Hoje',exact:true,pressed:day===today}).waitFor();
   await page.getByRole('button',{name:'Amanhã',exact:true,pressed:day===tomorrow}).waitFor();
   assert.equal(await button('Todos os dias').getAttribute('aria-pressed'),'false');
   assert.match(await deadline(station,day).innerText(),/^12:00\s*Levantamento$/);
  }
  async function checkAllDays(station){
   await page.getByRole('button',{name:'Todos os dias',exact:true,pressed:true}).waitFor();
   assert.match(await deadline(station,today).innerText(),/^Hoje\b.*12:00/s);
   assert.match(await deadline(station,tomorrow).innerText(),/^Amanhã.*12:00/s);
   assert.equal(await page.locator('[data-order]').count(),2);
   assert.equal(await calendar.inputValue(),'');
   assert.equal(await button('Hoje').getAttribute('aria-pressed'),'false');
   assert.equal(await button('Amanhã').getAttribute('aria-pressed'),'false');
  }

  await page.goto(url+'/#encomendas/bancada');
  await checkDay('bancada',today);
  for(const width of [390,320]){
   await page.setViewportSize({width,height:680});
   for(const control of [button('Hoje'),button('Amanhã'),button('Todos os dias'),calendarButton]){
    const box=await control.boundingBox();
    assert.ok(box && box.height>=56 && box.x>=0 && box.x+box.width<=width+.5,
     'atalho do dia acessível a '+width+' px: '+control+' '+JSON.stringify(box));
   }
   const state=await button('Todas').boundingBox(),lastState=await button('Prontas').boundingBox();
   const days=await button('Todos os dias').boundingBox(),lastDay=await calendarButton.boundingBox();
   assert.ok(days.y>=state.y+state.height,'telemóvel: os dias ficam abaixo dos estados');
   assert.ok(Math.abs(days.x-state.x)<=1 && Math.abs(lastDay.x+lastDay.width-lastState.x-lastState.width)<=1,
    'telemóvel: ambas as linhas ocupam a largura disponível');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await button('Amanhã').tap();await checkDay('bancada',tomorrow);

  const plus=button('Nova encomenda');
  const sheetDay=page.getByLabel('Dia de levantamento',{exact:true});
  manyBoats=true;
  await button('Todos os dias').tap();await checkAllDays('bancada');
  assert.ok(nextPageRead,'a fila mostra encomendas além da primeira página');
  manyBoats=false;
  await button('Prontas').tap();
  assert.deepEqual(await page.locator('[data-order]').evaluateAll(cards=>cards.map(card=>card.dataset.order)),['bancada-'+tomorrow]);
  assert.match(await deadline('bancada',tomorrow).innerText(),/^Amanhã.*12:00/s);
  await page.locator('[data-station="barcas"]').tap();
  assert.equal(await button('Prontas').getAttribute('aria-pressed'),'true');
  assert.equal(await button('Todos os dias').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.locator('[data-order]').evaluateAll(cards=>cards.map(card=>card.dataset.order)),['barcas-'+tomorrow]);
  await page.locator('[data-station="bancada"]').tap();
  assert.equal(await button('Prontas').getAttribute('aria-pressed'),'true');
  await button('Por preparar').tap();
  assert.deepEqual(await page.locator('[data-order]').evaluateAll(cards=>cards.map(card=>card.dataset.order)),['bancada-'+today]);
  assert.match(await deadline('bancada',today).innerText(),/^Hoje\b.*12:00/s);
  await button('Todas').tap();
  await plus.tap();
  assert.equal(await sheetDay.inputValue(),today,'uma folha nova sem filtro de data começa hoje');
  await button('Fechar').tap();
  await page.reload();
  await checkAllDays('bancada');
  await page.locator('[data-station="barcas"]').tap();await checkAllDays('barcas');
  await page.locator('[data-nav="historico"]').tap();
  await page.getByRole('heading',{name:'Histórico',exact:true}).last().waitFor();
  const historyDay=await calendar.inputValue();
  await page.locator('[data-detail="bancada-'+historyDay+'"]').waitFor();
  assert.equal(await button('Todos os dias').count(),0);
  assert.equal(await page.locator('.table-row[data-detail]').count(),2,'histórico mostra apenas a data escolhida');
  await page.locator('[data-nav="encomendas"]').tap();await checkAllDays('barcas');
  for(const width of [1280,1756]){
   await page.setViewportSize({width,height:800});
   const board=await page.locator('.board').boundingBox();
   const heading=await page.locator('.queue-title').boundingBox();
   const states=await button('Todas').boundingBox(),days=await calendarButton.boundingBox();
   assert.ok(Math.abs(states.y-days.y)<=1 && days.y>=heading.y+heading.height,
    'PC: filtros de data e de preparação na mesma linha abaixo do título');
   assert.ok(Math.abs(states.x-board.x)<=1,'PC: estados alinhados à esquerda da fila');
   assert.ok(Math.abs(days.x+days.width-board.x-board.width)<=1,'PC: calendário alinhado à direita da fila');
  }
  await page.setViewportSize({width:320,height:680});
  await page.locator('[data-station="bancada"]').tap();
  await calendar.fill(today);await checkDay('bancada',today);
  await button('Amanhã').tap();await checkDay('bancada',tomorrow);
  await plus.tap();
  assert.equal(await sheetDay.inputValue(),tomorrow);
  await sheetDay.fill(other);
  await button('Fechar').tap();
  await button('Todos os dias').tap();await checkAllDays('bancada');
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

  // The same active orders change labels at Lisbon midnight, even with no new server data.
  allDates.push(...ordersForDay(today),...ordersForDay(tomorrow),...ordersForDay('2025-04-03'));
  await button('Todos os dias').tap();
  assert.match(await deadline('barcas',today).innerText(),/^Hoje\b.*12:00/s);
  assert.match(await deadline('barcas',tomorrow).innerText(),/^Amanhã.*12:00/s);
  assert.match(await deadline('barcas','2025-04-03').innerText(),/^03\/04\/2025.*12:00/s);
  await page.clock.setFixedTime(new Date('2024-04-03T23:01:00Z'));
  await deadline('barcas',tomorrow).filter({hasText:'Hoje'}).waitFor();
  assert.match(await deadline('barcas',today).innerText(),/^03\/04(?!\/).*12:00/s);
  assert.equal(await button('Todos os dias').getAttribute('aria-pressed'),'true');
  assert.deepEqual(pageErrors,[]);
 } finally {
  release?.();
  await context.close();
 }
 console.log('PASS: filtros de estado e dia nos dois postos, alinhamento da fila a 320/390/1280/1756 px, paginação, Histórico, reabertura, folhas, rascunhos, respostas atrasadas e meia-noite em Lisboa');
};
