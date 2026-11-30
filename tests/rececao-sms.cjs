const assert = require('node:assert/strict');
const {prepareSession} = require('./auth.cjs');

const button = (root,name) => root.getByRole('button',{name,exact:true});
const receipts = page => page.locator('[data-receipt-id]');
const receipt = (page,id) => page.locator('[data-receipt-id="'+id+'"]');

async function testPages(browser,url,base) {
 const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 try {
  const page=await context.newPage(), requests=[];
  let rows=[], failPage=false, configured=false;
  await context.route(url+'/api/sms',route=>{
   assert.equal(route.request().method(),'HEAD');
   return route.fulfill({status:configured?204:503,headers:{'X-DDM-SMS-Check':'configuration'}});
  });
  await context.route(base+'/**',route=>{
   const request=route.request(), endpoint=new URL(request.url()), params=endpoint.searchParams;
   if(endpoint.pathname.endsWith('/orders')&&params.get('id')?.startsWith('in.')){
    const accepted=rows.find(row=>row.order_id);
    return route.fulfill({json:accepted?[{id:accepted.order_id,business_date:'2026-07-01',sms_inbox_id:accepted.id}]:[]});
   }
   if(!endpoint.pathname.endsWith('/sms_inbox'))return route.fulfill({json:[]});
   requests.push({params,method:request.method(),auth:request.headers().authorization});
   const cursor=params.get('or');
   if(cursor&&failPage)return route.fulfill({status:503,json:{message:'Indisponível'}});
   let result=rows;
   if(cursor){
    const lastId=cursor.match(/id\.lt\.([a-f0-9-]+)/)?.[1];
    const pos=rows.findIndex(row=>row.id===lastId);
    assert.notEqual(pos,-1,'o cursor identifica o último SMS apresentado');
    assert.ok(cursor.includes(rows[pos].received_at),'o cursor inclui a data do SMS');
    result=rows.slice(pos+1);
   }
   return route.fulfill({json:result.slice(0,Number(params.get('limit')))});
  });
  await page.goto(url+'/#historico');
  await page.getByRole('heading',{name:'Inicia sessão'}).waitFor();
  assert.equal(await button(page,'SMS recebidos').count(),0);
  assert.equal(requests.length,0);
  await prepareSession(context);
  await page.reload();
  await button(page,'SMS recebidos').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('Ainda não há SMS recebidos.',{exact:true}).waitFor();
  await dialog.getByText('Falta configurar a entrada de SMS para este endereço.',{exact:true}).waitFor();
  configured=true;

  // As receções podem partilhar o mesmo instante. O ID desempata a fronteira entre páginas.
  const makeRow=n=>({id:'c0000000-0000-4000-8000-'+String(n).padStart(12,'0'),restaurant_name:'Restaurante da Ria',
   body:'Pedido '+n,received_at:'2026-07-01T22:30:00.000Z',status:'recusado',order_id:null});
  rows=Array.from({length:22},(_,i)=>makeRow(22-i));
  Object.assign(rows[0],{status:'aceite',order_id:'b0000000-0000-4000-8000-000000000005',body:'Peixe <inteiro>\nEmbalar à parte.'});
  await button(dialog,'Atualizar').click();
  await receipt(page,rows[19].id).waitFor();
  await dialog.getByText('A entrada de SMS está configurada para este endereço.',{exact:true}).waitFor();
  assert.equal(await receipts(page).count(),20);
  await receipt(page,rows[0].id).locator('summary').click();
  await receipt(page,rows[0].id).getByText(rows[0].body,{exact:true}).waitFor();
  await button(receipt(page,rows[0].id),'Ver encomenda').click();
  await receipt(page,rows[0].id).getByText('Encomenda indisponível.',{exact:true}).waitFor();
  assert.equal(await button(receipt(page,rows[0].id),'Ver encomenda').count(),0,'uma encomenda retirada depois da consulta não deve abrir outra ficha');
  assert.match(await receipt(page,rows[0].id).locator('summary').innerText(),/23:30/,'receção indicada na hora de Lisboa');
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  failPage=true;
  await button(dialog,'Carregar mais').click();
  await button(dialog,'Tentar novamente').waitFor();
  assert.equal(await receipts(page).count(),20);
  rows.unshift(makeRow(23));
  failPage=false;
  await button(dialog,'Tentar novamente').click();
  await receipt(page,rows.at(-1).id).waitFor();
  const displayed=await receipts(page).evaluateAll(nodes=>nodes.map(el=>el.dataset.receiptId));
  assert.deepEqual(displayed,rows.slice(1).map(row=>row.id));
  assert.equal(await button(dialog,'Carregar mais').count(),0);
  await button(dialog,'Atualizar').click();
  await receipt(page,rows[0].id).waitFor();
  assert.equal(await receipts(page).count(),20);
  for(const {params,method,auth} of requests){
   assert.match(auth,/^Bearer /);
   assert.equal(method,'GET');
   assert.equal(params.get('order'),'received_at.desc,id.desc');
   assert.ok(!params.has('status'));
  }
 } finally { await context.close(); }
}

async function testDecisions(browser,url) {
 const context=await browser.newContext({serviceWorkers:'block',hasTouch:true,viewport:{width:390,height:844}});
 try {
  const page=await context.newPage(), queue=await context.newPage();
  const link=url+'/experimentar.html?rececao=teste';
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ddm-preview-rececao-sms-v1')));
  await page.goto(link+'#historico/sms');
  const dialog=page.getByRole('dialog');
  await receipts(page).first().waitFor();
  const seed=await state();
  assert.equal(await receipts(page).count(),4);
  const labels={novo:'Novo',contactado:'Contactado',aceite:'Aceite',recusado:'Recusado'};
  for(const message of seed.messages){
   const card=receipt(page,message.id);
   assert.match(await card.locator('summary').innerText(),new RegExp(labels[message.status]));
   assert.ok(!(await card.getByText(message.body,{exact:true}).isVisible()));
  }
  const refused=seed.messages.find(m=>m.status==='recusado');
  const row=receipt(page,refused.id);
  await row.locator('summary').click();
  await row.getByText(refused.body,{exact:true}).waitFor();
  assert.equal(await button(row,'Ver encomenda').count(),0);

  const received=seed.messages.find(m=>m.status==='aceite');
  const another=seed.messages.find(m=>m.status==='novo');
  assert.equal(received.restaurant_name,another.restaurant_name);
  // Dois pedidos aceites do mesmo restaurante devem abrir encomendas distintas.
  await queue.goto(link+'#encomendas/bancada');
  const pending=queue.locator('[data-sms-id="'+another.id+'"]');
  await button(pending,'Aceitar').click();
  await pending.waitFor({state:'detached'});
  await button(dialog,'Atualizar').click();
  await receipt(page,another.id).locator('summary').getByText('Aceite',{exact:true}).waitFor();
  for(const original of [received,another]){
   const line=receipt(page,original.id);
   await line.locator('summary').click();
   await button(line,'Ver encomenda').click();
   await dialog.locator('.note').getByText(original.body,{exact:true}).waitFor();
   const after=await state(), message=after.messages.find(m=>m.id===original.id);
   const order=after.orders.find(o=>o.id===message.order_id);
   assert.equal(order.sms_inbox_id,original.id);
   assert.ok((await dialog.innerText()).includes(order.ref));
   await button(dialog,'Fechar').click();
   await button(page,'SMS recebidos').click();
   await receipts(page).first().waitFor();
  }
  await button(queue,'Simular SMS').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ddm-preview-rececao-sms-v1')).messages.length===5);
  await button(dialog,'Atualizar').click();
  const newest=(await state()).messages[0];
  await receipt(page,newest.id).waitFor();
  assert.equal(await receipts(page).first().getAttribute('data-receipt-id'),newest.id);
  assert.match(await receipt(page,newest.id).locator('summary').innerText(),/Novo/);
 } finally { await context.close(); }
}

module.exports=async function testSmsReception(browser,url,base,preview) {
 await testPages(browser,url,base);
 if(preview)await testDecisions(browser,url);
 console.log('PASS: receção SMS da equipa, originais e decisões, paginação e associação à encomenda');
};
