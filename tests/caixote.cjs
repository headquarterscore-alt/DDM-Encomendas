const assert=require('node:assert/strict');

const link=(url,station)=>url+'/experimentar.html?caixote=teste#encomendas/'+station;
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const tickets=page=>page.locator('.ticket');
const confirm=page=>page.locator('[data-trash-confirm]');

async function checkPhone(page,width){
 await page.setViewportSize({width,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const box=await page.locator('[data-trash-order]').first().boundingBox();
 assert.ok(box&&box.width>=44&&box.height>=44,'Caixote acessível por toque');
}
async function testTwins(context,url){
 const fish=await context.newPage(),boat=await context.newPage();
 await Promise.all([fish.goto(link(url,'bancada')),boat.goto(link(url,'barcas'))]);
 await tickets(fish).nth(1).waitFor();await tickets(boat).nth(1).waitFor();
 const target=await tickets(fish).first().getAttribute('data-order');
 const twin=await tickets(fish).nth(1).getAttribute('data-order');
 assert.notEqual(target,twin);
 await checkPhone(fish,320);await checkPhone(fish,390);
 const trash=fish.locator(`[data-trash-order="${target}"]`);
 await trash.tap();
 assert.match(await fish.locator('#dialog').innerText(),/Mar Azul/);
 assert.match(await fish.locator('#dialog').innerText(),/18:00/);
 assert.equal(await tickets(boat).count(),2,'O primeiro toque só abre a confirmação');
 await fish.keyboard.press('Escape');
 await fish.locator('#dialog').waitFor({state:'hidden'});
 assert.equal(await tickets(fish).count(),2);
 await trash.tap();await confirm(fish).tap();
 for(const page of [fish,boat]){
  await page.locator(`[data-order="${target}"]`).waitFor({state:'hidden'});
  assert.equal(await tickets(page).getAttribute('data-order'),twin);
 }
 await fish.reload();await tickets(fish).waitFor();
 assert.equal(await tickets(fish).getAttribute('data-order'),twin);
 await fish.locator('[data-nav="historico"]').tap();
 await fish.locator(`[data-trash-order="${twin}"]`).waitFor();
 assert.equal(await fish.locator(`[data-trash-order="${target}"]`).count(),0);
 await Promise.all([fish.close(),boat.close()]);
}
async function testHistory(context,url){
 const page=await context.newPage();
 await page.goto(link(url,'bancada'));await tickets(page).nth(1).waitFor();
 const delivered=await tickets(page).first().getAttribute('data-order');
 const canceled=await tickets(page).nth(1).getAttribute('data-order');
 const ticket=id=>page.locator(`[data-order="${id}"]`);
 await ticket(delivered).locator('[data-advance]').click();
 await ticket(delivered).locator('.awaiting').waitFor();
 await page.locator('[data-station="barcas"]').click();
 await ticket(delivered).locator('[data-advance]').click();
 await ticket(delivered).locator('[data-handoff]').click();
 await ticket(delivered).getByText('Entregue',{exact:true}).waitFor();
 await ticket(canceled).locator('.ticket-customer').click();
 await page.locator('[data-confirm="cancel"]').click();
 await page.locator('#cancelReason').selectOption({label:'Encomenda duplicada'});
 await button(page,'Confirmar cancelamento').click();
 await page.locator('[data-task="reopen"]').waitFor();
 await button(page,'Fechar').click();
 await page.locator('[data-nav="historico"]').click();
 for(const [state,id] of [['entregue',delivered],['cancelada',canceled]]){
  await page.locator(`[data-list="${state}"]`).click();
  const trash=page.locator(`[data-trash-order="${id}"]`);
  await trash.click();await confirm(page).click();
  await trash.waitFor({state:'hidden'});
 }
 await page.locator('[data-list="all"]').click();
 assert.equal(await page.locator('[data-trash-order]').count(),0);
 await page.close();
}
async function sheet(page,name){
 await button(page,'Nova encomenda').tap();await button(page,'Restaurante').tap();
 await page.getByLabel('Nome do restaurante').fill(name);
 const canvas=page.locator('#counterOrderPad canvas');await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+14,box.y+20);await page.mouse.down();
 await page.mouse.move(box.x+70,box.y+32,{steps:5});await page.mouse.up();
 await button(page,'Continuar').tap();await page.locator('#counterForm').waitFor({state:'hidden'});
 return page.locator('#pendingOrders article').filter({hasText:name});
}
async function testLocal(context,url){
 const page=await context.newPage(),remote=await context.newPage();
 await page.goto(link(url,'bancada'));await remote.goto(link(url,'bancada'));
 await button(remote,'Simular perda de ligação').tap();
 await page.locator('.sync').filter({hasText:'Sem ligação'}).waitFor();
 const duplicates=await sheet(page,'Duplicada local');
 const lost=await duplicates.locator('[data-trash-pending]').getAttribute('data-trash-pending');
 await sheet(page,'Duplicada local');
 const buttons=duplicates.locator('[data-trash-pending]');
 await buttons.nth(1).waitFor();
 const keep=(await buttons.evaluateAll(nodes=>nodes.map(node=>node.dataset.trashPending))).find(token=>token!==lost);
 assert.ok(keep);
 const target=page.locator(`[data-trash-pending="${lost}"]`);
 await target.tap();await confirm(page).tap();
 await target.waitFor({state:'hidden'});
 await page.reload();await button(page,'Nova encomenda').waitFor();
 await page.locator(`[data-trash-pending="${keep}"]`).waitFor();
 assert.equal(await page.locator('[data-trash-pending]').count(),1);

 const racing=await sheet(page,'Ligação entre toques');
 await racing.locator('[data-trash-pending]').tap();
 await button(remote,'Restabelecer ligação').tap();
 const sent=tickets(remote).filter({hasText:'Ligação entre toques'});
 await sent.waitFor();
 await confirm(page).tap();
 await sent.waitFor({state:'hidden'});
 await remote.reload();await tickets(remote).nth(2).waitFor();
 assert.equal(await tickets(remote).count(),3,'O outro duplicado offline chegou uma única vez');
 const sentTokens=await remote.evaluate(()=>JSON.parse(localStorage.getItem('ddm-preview-folhas-v1'))
  .filter(o=>o.customer_name==='Duplicada local').map(o=>o.client_token));
 assert.deepEqual(sentTokens,[keep],'O duplicado retirado sem rede nunca chegou à loja');
 const shared=tickets(remote).filter({hasText:'Duplicada local'});
 const sharedId=await shared.getAttribute('data-order');
 await button(remote,'Simular perda de ligação').tap();
 await remote.locator('.sync').filter({hasText:'Sem ligação'}).waitFor();
 await shared.locator('[data-trash-order]').tap();await confirm(remote).tap();
 await shared.waitFor({state:'hidden'});
 await button(remote,'Restabelecer ligação').tap();
 await remote.waitForFunction(id=>JSON.parse(localStorage.getItem('ddm-preview-folhas-v1')).some(o=>o.id===id&&o.trashed_at),sharedId);
 await remote.reload();await tickets(remote).nth(1).waitFor();
 assert.equal(await tickets(remote).count(),2);
 await Promise.all([page.close(),remote.close()]);
}
async function testOfflineLink(context,url){
 const page=await context.newPage(),isolated=link(url,'bancada').replace('caixote=teste','caixote=offline');
 await page.goto(isolated);
 const buttons=page.locator('[data-trash-pending]');
 await buttons.nth(1).waitFor();
 const keep=await buttons.nth(1).getAttribute('data-trash-pending');
 await buttons.first().tap();await confirm(page).tap();
 await page.locator('#pendingOrders summary').filter({hasText:'1 por enviar'}).waitFor();
 const other=await context.newPage();await other.goto(link(url,'bancada'));
 await tickets(other).nth(1).waitFor();
 await button(other,'Simular perda de ligação').waitFor();
 assert.equal(await other.locator('[data-trash-pending]').count(),0);
 await page.reload();await button(page,'Restabelecer ligação').waitFor();
 assert.equal(await buttons.getAttribute('data-trash-pending'),keep);
 await button(page,'Restabelecer ligação').tap();
 await tickets(page).waitFor();
 await page.reload();await tickets(page).waitFor();
 assert.equal(await buttons.count(),0);
 assert.equal(await tickets(other).count(),2);
}
module.exports=async function testTrash(browser,url){
 for(const test of [testTwins,testHistory,testLocal,testOfflineLink]){
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true});
  try{await test(context,url);}finally{await context.close();}
 }
 console.log('PASS: remoção em dois toques, pedidos iguais, entregues, cancelados e reconexão entre toques');
};
