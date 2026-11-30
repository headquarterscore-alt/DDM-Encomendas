const assert=require('node:assert/strict');

const sms=page=>page.locator('[data-sms-id]');
const act=(page,action)=>sms(page).locator('[data-sms-action="'+action+'"]').click();
const simulate=page=>page.locator('.sync + [data-act="simulate-sms"]').click();
const storageKey='ddm-preview-sms-v1';
const readState=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);

module.exports=async function testSmsInbox(browser,url){
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
 try{
  const link=url+'/experimentar.html?sms=teste';
  const fish=await context.newPage(),boats=await context.newPage();
  await fish.goto(link+'#encomendas/bancada');
  await sms(fish).waitFor();
  await boats.goto(link+'#encomendas/barcas');
  await sms(boats).waitFor();
  const message='Boa tarde! Para amanhã às 18h, queria 4 robalos de 1 kg cada, amanhados.';
  const id=await sms(fish).getAttribute('data-sms-id');
  assert.equal(await sms(boats).getAttribute('data-sms-id'),id);
  assert.ok((await sms(fish).innerText()).includes(message));
  assert.equal(await sms(fish).locator('[data-sms-station]').inputValue(),'bancada');
  assert.equal(await sms(boats).locator('[data-sms-station]').inputValue(),'barcas');
  assert.equal(await fish.locator('[data-incoming-id]').count(),0);
  const target=sms(boats).locator('[data-sms-station]');
  await target.selectOption('bancada');

  // Hold both decisions at the shared preview store until both taps have arrived.
  await fish.evaluate(()=>new Promise(started=>{
   navigator.locks.request('ddm-preview-write',()=>new Promise(release=>{
    window.releaseSmsReviewWrite=release;started();
   }));
  }));
  await Promise.all([act(fish,'aceitar'),act(boats,'aceitar')]);
  await fish.waitForFunction(async()=> (await navigator.locks.query()).pending.filter(lock=>lock.name==='ddm-preview-write').length===2);
  await fish.evaluate(()=>window.releaseSmsReviewWrite());
  await sms(fish).waitFor({state:'detached'});
  await sms(boats).waitFor({state:'detached'});
  const first=(await readState(fish)).orders;
  assert.equal(first.length,1);
  assert.equal(first[0].sms_inbox_id,id);
  assert.equal(first[0].counter_time_unset,true);
  assert.deepEqual(first[0].station_tasks.map(t=>t.station),['bancada']);
  const fishTicket=fish.locator('.bancada-ticket[data-order="'+first[0].id+'"]');
  await fishTicket.waitFor();
  assert.ok((await fishTicket.innerText()).includes(message));
  await fish.reload();
  await fishTicket.waitFor();
  assert.ok((await fishTicket.innerText()).includes(message));
  assert.equal(await sms(fish).count(),0);

  await simulate(boats);
  await sms(boats).waitFor();
  await act(boats,'contactar');
  await sms(boats).getByText(/Contactado/).first().waitFor();
  await boats.reload();
  await sms(boats).getByText(/Contactado/).first().waitFor();
  await act(boats,'recusar');
  await sms(boats).waitFor({state:'detached'});
  const rejected=await readState(boats);
  assert.equal(rejected.messages[0].status,'recusado');
  assert.equal(rejected.orders.length,1);

  await simulate(boats);
  await sms(boats).waitFor();
  // A restaurant can use angle brackets, accents and multiple lines in its SMS.
  const literal='Amanhã <inteira> & «sem sal».\nDuas barcas, por favor.';
  await boats.evaluate(({key,literal})=>{
   const state=JSON.parse(localStorage.getItem(key));
   state.messages[0].body=literal;
   localStorage.setItem(key,JSON.stringify(state));
  },{key:storageKey,literal});
  await boats.reload();
  await sms(boats).waitFor();
  assert.ok((await sms(boats).textContent()).includes(literal));
  assert.equal(await sms(boats).locator('inteira').count(),0);
  await act(boats,'aceitar');
  const boatTicket=boats.locator('.barcas-ticket');
  await boatTicket.waitFor();
  assert.ok((await boatTicket.textContent()).includes('<inteira> & «sem sal».'));
  assert.equal(await boatTicket.locator('inteira').count(),0);
  const accepted=await readState(boats);
  assert.equal(accepted.orders[0].notes,literal);
  assert.deepEqual(accepted.orders[0].station_tasks.map(t=>t.station),['barcas']);
  assert.equal(accepted.orders.length,2);

  await simulate(fish);
  await sms(fish).locator('[data-sms-station]').selectOption('ambos');
  await sms(fish).locator('.sms-schedule summary').click();
  const today=await fish.locator('#orderDay').inputValue();
  const date=new Date(today+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+1);
  const tomorrow=date.toISOString().slice(0,10);
  await sms(fish).locator('[data-sms-day]').fill(tomorrow);
  await sms(fish).locator('[data-sms-time]').fill('18:00');
  await act(fish,'aceitar');
  await sms(fish).waitFor({state:'detached'});
  const mixed=(await readState(fish)).orders[0];
  assert.equal(mixed.counter_time_unset,false);
  assert.equal(mixed.business_date,tomorrow);
  assert.equal(mixed.scheduled_time,'18:00');
  for(const page of [fish,boats]){
   assert.equal(await page.locator('[data-order="'+mixed.id+'"]').count(),0);
   await page.locator('#orderDay').fill(tomorrow);
   const ticket=page.locator('[data-order="'+mixed.id+'"]');
   await ticket.waitFor();
   assert.ok((await ticket.innerText()).includes('18:00'));
  }
  assert.deepEqual(mixed.station_tasks.map(t=>t.station).sort(),['bancada','barcas']);
  const other=await context.newPage();
  await other.goto(url+'/experimentar.html?pedido=misto#encomendas/bancada');
  await other.locator('[data-incoming-id]').waitFor();
  assert.equal(await sms(other).count(),0);
  assert.equal(await other.locator('.bancada-ticket').count(),0);
 }finally{await context.close();}
 console.log('PASS: SMS livre, dois toques simultâneos numa só encomenda, contacto, recusa, horário marcado nos dois postos e texto original.');
};
