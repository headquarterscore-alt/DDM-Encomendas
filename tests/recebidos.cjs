const assert=require('node:assert/strict');

const inboxCard=page=>page.locator('.lane.wait .incoming-card');
const simulate=page=>page.locator('.head-actions .sync + [data-act="simulate-sms"]').click();
const action=(card,name)=>card.getByRole('button',{name,exact:true});

async function testMixed(browser,url){
 const context=await browser.newContext({serviceWorkers:'block'});
 try{
  const fish=await context.newPage(),boat=await context.newPage();
  const link=url+'/experimentar.html?pedido=misto';
  await fish.goto(link+'#encomendas/bancada');
  await inboxCard(fish).waitFor();
  await boat.goto(link+'#encomendas/barcas');
  const pending=inboxCard(fish),otherPending=inboxCard(boat);
  await otherPending.waitFor();
  assert.equal(await fish.locator('.queue-title h2').innerText(),'Encomendas');
  assert.equal(await fish.locator('.queue-title .total').innerText(),'1');
  assert.equal(await boat.locator('.lane.wait .lane-count').innerText(),'1');
  assert.match(await pending.innerText(),/robalos/i);
  assert.match(await pending.innerText(),/Barca média/i);
  const id=await pending.getAttribute('data-incoming-id');
  assert.ok(id);
  assert.equal(await otherPending.getAttribute('data-incoming-id'),id);

  await action(pending,'Aceitar').click();
  const fishTicket=fish.locator('.bancada-ticket'),boatTicket=boat.locator('.barcas-ticket');
  for(const [page,ticket] of [[fish,fishTicket],[boat,boatTicket]]){
   await ticket.waitFor();
   assert.equal(await ticket.getAttribute('data-order'),id);
   assert.equal(await inboxCard(page).count(),0);
   assert.equal(await ticket.locator('.ticket-customer').innerText(),'Mar Azul');
   assert.equal(await page.locator('.queue-title .total').innerText(),'1');
  }
  await boat.reload();
  await boatTicket.waitFor();
  assert.equal(await boatTicket.getAttribute('data-order'),id);
  assert.equal(await inboxCard(boat).count(),0);
  const fishProducts=fishTicket.locator('.ticket-products'),boatProducts=boatTicket.locator('.ticket-products');
  assert.match(await fishProducts.locator('h4').innerText(),/robalos?/i);
  assert.match(await fishProducts.innerText(),/\b4\b/);
  assert.match(await fishProducts.innerText(),/1\s*kg/i);
  assert.equal(await boatProducts.locator('h4').innerText(),'Barca média');
  assert.match(await boatProducts.innerText(),/100\s*€/);
  await action(boatTicket,'Pronta').click();
  await boatTicket.locator('.awaiting').waitFor();
  assert.ok(await action(fishTicket,'Pronta').isEnabled());
  assert.equal(await action(boatTicket,'Confirmar levantamento').count(),0);
  assert.equal(await action(fishTicket,'Confirmar levantamento').count(),0);
  await action(fishTicket,'Pronta').click();
  for(const ticket of [fishTicket,boatTicket])await action(ticket,'Confirmar levantamento').waitFor();
 }finally{await context.close();}
}

async function testSingles(browser,url){
 const p=await browser.newPage({serviceWorkers:'block'});
 try{
  await p.goto(url+'/experimentar.html#encomendas/bancada');
  await simulate(p);
  assert.match(await inboxCard(p).innerText(),/robalos/i);
  assert.match(await inboxCard(p).innerText(),/Barca média/i);
  await action(inboxCard(p),'Recusar').click();
  await inboxCard(p).waitFor({state:'hidden'});
  assert.equal(await p.locator('.queue-title .total').innerText(),'0');

  await simulate(p);
  await simulate(p);
  await inboxCard(p).nth(1).waitFor();
  const fish=inboxCard(p).filter({hasText:'Mar Azul'});
  assert.equal(await p.locator('.lane.wait .lane-count').innerText(),String(await inboxCard(p).count()));
  assert.equal(await p.locator('.lane.wait .empty').count(),0);
  await p.locator('[data-filter="pronta"]').click();
  assert.equal(await inboxCard(p).count(),0);
  await p.locator('[data-filter="all"]').click();
  for(const width of [360,768,1024,1673]){
   await p.setViewportSize({width,height:840});
   const buttons=await fish.locator('[data-decision]').evaluateAll(nodes=>nodes.map(node=>{
    const box=node.getBoundingClientRect();return {y:box.y,w:box.width,h:box.height,fit:node.scrollWidth<=node.clientWidth+1};
   }));
   assert.equal(buttons.length,3);
   assert.ok(buttons.every(b=>b.y===buttons[0].y&&Math.abs(b.w-buttons[0].w)<1&&b.h>=56&&b.fit));
  }
  await action(fish,'Aceitar').click();
  const acceptedFish=p.locator('.bancada-ticket');
  await acceptedFish.waitFor();
  assert.equal(await acceptedFish.locator('.ticket-customer').innerText(),'Mar Azul');
  assert.equal(await acceptedFish.locator('.mixed').count(),0);

  await p.locator('[data-station="barcas"]').click();
  const boat=inboxCard(p).filter({hasText:'Maria Santos'});
  await action(boat,'Contactar').click();
  await boat.locator('[data-decision="contact"]:disabled').waitFor();
  await p.reload();
  assert.ok(await action(boat,'Contactar').isDisabled());
  await action(boat,'Aceitar').click();
  const acceptedBoat=p.locator('.barcas-ticket');
  await acceptedBoat.waitFor();
  assert.equal(await acceptedBoat.locator('.ticket-customer').innerText(),'Maria Santos');
  assert.equal(await acceptedBoat.locator('.mixed').count(),0);
  assert.equal(await inboxCard(p).count(),0);
  assert.equal(await p.locator('.lane.wait .lane-count').innerText(),'1');
 }finally{await p.close();}
}

module.exports=async function testInbox(browser,url){
 await testMixed(browser,url);
 await testSingles(browser,url);
 await require('./pedido-site.cjs')(browser,url+'/experimentar.html');
 console.log('PASS: SMS misto aceite uma vez entre dois postos, artigos por posto, levantamento após ambas as preparações e SMS simples');
};
