const assert=require('node:assert/strict');

const sms=page=>page.locator('[data-sms-id]');
const act=(page,action)=>sms(page).locator('[data-sms-action="'+action+'"]').click();
const simulate=page=>page.locator('.sync + [data-act="simulate-sms"]').click();
const storageKey='ddm-preview-sms-v1';
const readState=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);

async function setSchedule(page,day,time){
 const card=sms(page);
 const schedule=card.locator('.sms-schedule');
 if(!await schedule.evaluate(el=>el.open))await schedule.locator('summary').click();
 await card.locator('[data-sms-day]').fill(day);
 await card.locator('[data-sms-time]').fill(time);
}

async function testSuggestedSchedule(context,url){
 const page=await context.newPage();
 await page.goto(url+'/experimentar.html?horario=teste#encomendas/bancada');
 const card=sms(page);
 await card.waitFor();
 const body=await card.locator('.sms-text').innerText();
 assert.match(body,/Para amanhã às 18h, queria 4 robalos/);
 const today=await page.locator('#orderDay').inputValue();
 const nextDay=new Date(today+'T12:00:00Z');
 nextDay.setUTCDate(nextDay.getUTCDate()+1);
 const tomorrow=nextDay.toISOString().slice(0,10);
 const visibleSchedule=await card.locator('summary').innerText();
 assert.ok(visibleSchedule.toLowerCase().includes('amanhã')||visibleSchedule.includes(tomorrow.split('-').reverse().join('/')));
 assert.match(visibleSchedule,/18:00/);
 assert.equal(await card.locator('[data-sms-day]').inputValue(),tomorrow);
 assert.equal(await card.locator('[data-sms-time]').inputValue(),'18:00');
 await act(page,'aceitar');
 await card.waitFor({state:'detached'});
 await page.locator('#orderDay').fill(tomorrow);
 const ticket=page.locator('.bancada-ticket');
 await ticket.waitFor();
 assert.match(await ticket.innerText(),/18:00/);
 assert.equal(await ticket.locator('.sms-text').innerText(),body);

 await page.locator('#orderDay').fill(today);
 await simulate(page);
 await card.waitFor();
 assert.match(await card.locator('.sms-text').innerText(),/Depois combinamos a hora/);
 assert.match(await card.locator('summary').innerText(),/Hora a combinar/);
 assert.equal(await card.locator('[data-sms-time]').inputValue(),'');
 await act(page,'aceitar');
 await card.waitFor({state:'detached'});
 await ticket.waitFor();
 assert.match(await ticket.innerText(),/Hora a combinar/);
 assert.match(await ticket.locator('.sms-text').innerText(),/Depois combinamos a hora/);
}

async function testSuggestedStation(context,url){
 const boats=await context.newPage(),fish=await context.newPage();
 const link=url+'/experimentar.html?posto=teste#encomendas/';
 await boats.goto(link+'barcas');
 await sms(boats).waitFor();
 await fish.goto(link+'bancada');
 const target=page=>sms(page).locator('[data-sms-station]');
 const action=(ticket,name)=>ticket.getByRole('button',{name,exact:true});
 const original=await sms(fish).locator('.sms-text').innerText();
 assert.match(original,/4 robalos.*barca média/);
 for(const page of [boats,fish]){
  assert.equal(await target(page).inputValue(),'ambos');
  assert.ok(await sms(page).getByText('Posto sugerido',{exact:true}).isVisible());
 }

 await act(boats,'aceitar');
 const boatTicket=boats.locator('.barcas-ticket'),fishTicket=fish.locator('.bancada-ticket');
 const fishLine='4 robalos de 1 kg cada, amanhados',boatLine='uma barca média com gamba e mexilhão';
 for(const [ticket,ownLine,otherLine] of [[boatTicket,boatLine,fishLine],[fishTicket,fishLine,boatLine]]){
  await ticket.waitFor();
  const visible=(await ticket.innerText()).toLowerCase();
  assert.ok(visible.includes(ownLine));
  assert.ok(!visible.includes(otherLine));
  await ticket.getByText('Ver SMS original',{exact:true}).click();
  await ticket.getByText(original,{exact:true}).waitFor();
  await ticket.getByText('Ocultar SMS original',{exact:true}).click();
  assert.ok(!(await ticket.innerText()).toLowerCase().includes(otherLine));
 }
 assert.equal(await boatTicket.getAttribute('data-order'),await fishTicket.getAttribute('data-order'));
 await fishTicket.getByText('Ver SMS original',{exact:true}).click();
 await action(boatTicket,'Pronta').click();
 await boatTicket.getByText('A aguardar Peixe-Marisco',{exact:true}).waitFor();
 await fishTicket.getByText('Barcas: Prontas',{exact:true}).waitFor();
 assert.ok(await fishTicket.getByText(original,{exact:true}).isVisible(),'a atualização do outro posto preserva a leitura do original');
 await fishTicket.getByText('Ocultar SMS original',{exact:true}).click();
 assert.ok(await action(fishTicket,'Pronta').isEnabled());
 for(const ticket of [boatTicket,fishTicket])assert.equal(await action(ticket,'Confirmar entrega').count(),0);
 await action(fishTicket,'Pronta').click();
 for(const ticket of [boatTicket,fishTicket])await action(ticket,'Confirmar entrega').waitFor();

 await simulate(fish);
 await sms(fish).getByText(/barca média com gamba e mexilhão/).waitFor();
 const shellfishBody=await sms(fish).locator('.sms-text').innerText();
 assert.equal(await target(fish).inputValue(),'barcas');
 await act(fish,'aceitar');
 const shellfish=boatTicket.filter({has:boats.getByText(shellfishBody,{exact:true})});
 await shellfish.waitFor();
 assert.equal(await fishTicket.filter({has:fish.getByText(shellfishBody,{exact:true})}).count(),0);
 assert.equal(await shellfish.getByText('Ver SMS original',{exact:true}).count(),0);

 await simulate(boats);
 await sms(boats).getByText(/4 robalos para hoje/).waitFor();
 assert.equal(await target(boats).inputValue(),'bancada');
 await target(boats).selectOption('barcas');
 const today=await boats.locator('#orderDay').inputValue();
 await setSchedule(boats,today,'17:45');
 await boats.getByRole('button',{name:'Todas',exact:true}).click();
 assert.equal(await target(boats).inputValue(),'barcas');
 assert.ok(await sms(boats).getByText('Preparar em',{exact:true}).isVisible());
 await act(boats,'aceitar');
 const rerouted=boatTicket.filter({hasText:'4 robalos para hoje'});
 await rerouted.waitFor();
 assert.match(await rerouted.innerText(),/17:45/);
 await rerouted.getByRole('button',{name:/Anular/}).click();
 await sms(boats).waitFor();
 assert.equal(await target(boats).inputValue(),'barcas');
 assert.equal(await sms(boats).locator('[data-sms-time]').inputValue(),'17:45');
 await act(boats,'recusar');
 await sms(boats).waitFor({state:'detached'});

 await simulate(boats);
 for(const page of [boats,fish])await sms(page).getByText(/o habitual/).waitFor();
 assert.equal(await target(boats).inputValue(),'barcas');
 assert.equal(await target(fish).inputValue(),'bancada');
 assert.ok(await sms(fish).getByText('Preparar em',{exact:true}).isVisible());
 await setSchedule(boats,today,'17:00');
 await boats.locator('[data-station="bancada"]').click();
 assert.equal(await target(boats).inputValue(),'bancada','editar a hora preserva o destino por defeito do posto');
 assert.equal(await sms(boats).locator('[data-sms-time]').inputValue(),'17:00');

 const ambiguous=await sms(fish).locator('.sms-text').innerText();
 await boats.locator('[data-station="barcas"]').click();
 await target(fish).selectOption('ambos');
 await act(fish,'aceitar');
 for(const ticket of [boatTicket,fishTicket]){
  const card=ticket.filter({hasText:ambiguous});
  await card.getByText(ambiguous,{exact:true}).waitFor();
  assert.equal(await card.getByText('Ver SMS original',{exact:true}).count(),0);
 }
}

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
  assert.equal(await sms(boats).locator('[data-sms-station]').inputValue(),'bancada');
  assert.equal(await fish.locator('[data-incoming-id]').count(),0);
  const today=await fish.locator('#orderDay').inputValue();
  for(const page of [fish,boats]){
   await setSchedule(page,today,'');
   await page.getByRole('button',{name:'Todas',exact:true}).click();
   assert.match(await sms(page).locator('summary').innerText(),/Hora a combinar/);
   assert.equal(await sms(page).locator('[data-sms-day]').inputValue(),today);
  }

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
  assert.equal(first[0].business_date,today);
  assert.equal(first[0].notes,message);
  assert.deepEqual(first[0].station_tasks.map(t=>t.station),['bancada']);
  const fishTicket=fish.locator('.bancada-ticket[data-order="'+first[0].id+'"]');
  await fishTicket.waitFor();
  assert.ok((await fishTicket.innerText()).includes(message));
  await fish.reload();
  await fishTicket.waitFor();
  assert.ok((await fishTicket.innerText()).includes(message));
  assert.equal(await sms(fish).count(),0);
  await fishTicket.getByRole('button',{name:/Anular/}).waitFor();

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
  await act(fish,'contactar');
  await sms(fish).getByText('Contactado',{exact:true}).waitFor();
  await sms(fish).locator('[data-sms-station]').selectOption('ambos');
  const date=new Date(today+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+1);
  const tomorrow=date.toISOString().slice(0,10);
  await setSchedule(fish,tomorrow,'17:45');
  await act(fish,'aceitar');
  await sms(fish).waitFor({state:'detached'});
  const mixed=(await readState(fish)).orders[0];
  assert.equal(mixed.counter_time_unset,false);
  assert.equal(mixed.business_date,tomorrow);
  assert.equal(mixed.scheduled_time,'17:45');
  assert.equal(mixed.notes,message);
  await fish.locator('[data-undo-sms="'+mixed.id+'"]').waitFor();
  for(const page of [fish,boats]){
   assert.equal(await page.locator('[data-order="'+mixed.id+'"]').count(),0);
   await page.locator('#orderDay').fill(tomorrow);
   const ticket=page.locator('[data-order="'+mixed.id+'"]');
   await ticket.waitFor();
   assert.ok((await ticket.innerText()).includes('17:45'));
  }
  assert.deepEqual(mixed.station_tasks.map(t=>t.station).sort(),['bancada','barcas']);

  // Undo from tomorrow's queue. The original message must be immediately actionable.
  const mixedTicket=page=>page.locator('[data-order="'+mixed.id+'"]');
  await mixedTicket(fish).getByRole('button',{name:/Anular/}).click();
  const restored=sms(fish);
  await restored.getByRole('button',{name:'Recusar',exact:true}).waitFor();
  assert.equal(await fish.locator('#orderDay').inputValue(),today);
  assert.equal(await restored.getAttribute('data-sms-id'),mixed.sms_inbox_id);
  assert.equal(await restored.locator('.sms-text').innerText(),message);
  await restored.getByText('Contactado',{exact:true}).waitFor();
  await mixedTicket(boats).waitFor({state:'detached'});
  await boats.locator('#orderDay').fill(today);
  await sms(boats).waitFor();
  await fish.reload();
  await restored.getByText('Contactado',{exact:true}).waitFor();

  // Route to the other station and undo from the receipt at the sending station.
  await restored.locator('[data-sms-station]').selectOption('barcas');
  await setSchedule(fish,today,'');
  await act(fish,'aceitar');
  await restored.waitFor({state:'detached'});
  const rerouted=(await readState(fish)).orders[0];
  assert.notEqual(rerouted.id,mixed.id);
  assert.equal(rerouted.sms_inbox_id,mixed.sms_inbox_id);
  const remoteTicket=boats.locator('[data-order="'+rerouted.id+'"]');
  await remoteTicket.waitFor();
  const receiptUndo=fish.locator('[data-undo-sms="'+rerouted.id+'"]');
  await receiptUndo.waitFor();
  assert.equal(await receiptUndo.locator('xpath=ancestor::*[@data-order]').count(),0);
  await receiptUndo.click();
  await restored.getByRole('button',{name:'Recusar',exact:true}).waitFor();
  await remoteTicket.waitFor({state:'detached'});
  await act(fish,'recusar');
  await restored.waitFor({state:'detached'});
  await boats.reload();
  await boats.locator('[data-order="'+accepted.orders[0].id+'"]').waitFor();
  assert.equal(await sms(boats).count(),0);
  const finalState=await readState(fish);
  const refused=finalState.messages.find(row=>row.id===mixed.sms_inbox_id);
  assert.equal(refused.status,'recusado');
  assert.equal(refused.decision_round,2);
  assert.equal(refused.order_id,null);
  assert.deepEqual(finalState.orders.filter(row=>!row.trashed_at).map(row=>row.id),[accepted.orders[0].id,first[0].id]);

  // A ready task at Peixe-Marisco protects the order on the other station.
  await simulate(boats);
  await sms(boats).locator('[data-sms-station]').selectOption('ambos');
  await setSchedule(boats,today,'');
  await act(boats,'aceitar');
  await sms(boats).waitFor({state:'detached'});
  const workingID=(await readState(boats)).orders[0].id;
  const working=page=>page.locator('[data-order="'+workingID+'"]');
  await working(boats).getByRole('button',{name:/Anular/}).waitFor();
  await working(fish).getByRole('button',{name:'Pronta',exact:true}).click();
  await working(boats).getByText('Peixe-Marisco: Prontas',{exact:true}).waitFor();
  const undoOther=working(boats).getByRole('button',{name:/Anular/});
  assert.ok(!await undoOther.count()||!await undoOther.isEnabled());
  assert.equal((await readState(boats)).messages[0].status,'aceite');

  // Once the mistaken tap is undone, the original acceptance can be reversed again.
  await working(fish).getByRole('button',{name:'Desfazer',exact:true}).click();
  await working(fish).getByRole('button',{name:'Pronta',exact:true}).waitFor();
  const reopened=(await readState(fish)).orders.find(row=>row.id===workingID);
  assert.ok(reopened.history_version>0);
  assert.ok(reopened.station_tasks.every(task=>task.status==='por_iniciar'));
  await undoOther.waitFor();

  // Older cards can retain an assembly mark even with "por_iniciar" on both tasks.
  for(const assembled of [true,false]){
   await fish.evaluate(({key,id,assembled})=>{
    const state=JSON.parse(localStorage.getItem(key));
    const order=state.orders.find(row=>row.id===id);
    order.station_tasks.find(task=>task.station==='barcas').assembly_done=assembled;
    localStorage.setItem(key,JSON.stringify(state));
   },{key:storageKey,id:workingID,assembled});
   await fish.reload();
   await working(fish).waitFor();
   assert.equal(await working(fish).getByRole('button',{name:/Anular/}).count(),assembled?0:1);
  }
  await working(fish).getByRole('button',{name:/Anular/}).click();
  await sms(fish).getByRole('button',{name:'Recusar',exact:true}).waitFor();
  assert.equal(await sms(fish).getAttribute('data-sms-id'),reopened.sms_inbox_id);
  await working(boats).waitFor({state:'detached'});
  await act(fish,'recusar');
  await sms(fish).waitFor({state:'detached'});
  assert.equal((await readState(boats)).messages[0].status,'recusado');

  const other=await context.newPage();
  await other.goto(url+'/experimentar.html?pedido=misto#encomendas/bancada');
  await other.locator('[data-incoming-id]').waitFor();
  assert.equal(await sms(other).count(),0);
  assert.equal(await other.locator('.bancada-ticket').count(),0);
  await testSuggestedSchedule(context,url);
  await testSuggestedStation(context,url);
 }finally{await context.close();}
 console.log('PASS: SMS com horário e posto sugeridos, excertos por posto, consulta do original, escolha manual, preparação independente e anulação.');
};
