const assert = require('node:assert/strict');
const {prepareSession} = require('./auth.cjs');

function savedOrder(payload, sheet, id) {
 const items = sheet ? [{category:'peixe_fresco',product:'Folha de balcão',quantity:1,unit:'un'}] : payload.items;
 const stations = new Set(items.map(item=>item.category==='barcas'?'barcas':'bancada'));
 return {...payload,id,ref:'TESTE-'+id,status:'ativa',fulfilment:'recolha',priority:'normal',
  customer_name:sheet?payload.name:payload.customer_name,scheduled_time:sheet?(payload.time||'23:59'):payload.scheduled_time,
  business_date:sheet?payload.day:payload.business_date,counter_sheet:payload.drawing,counter_time_unset:sheet&&!payload.time,
  order_items:items.map((item,position)=>({...item,position})),
  station_tasks:[...stations].map(station=>({station,status:'por_iniciar',version:0}))};
}

async function writeOn(page,selector) {
 const canvas=page.locator(selector);
 await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+12,box.y+19);
 await page.mouse.down();
 await page.mouse.move(box.x+65,box.y+26,{steps:6});
 await page.mouse.up();
}

module.exports = async function testOffline(browser,url,base) {
 const context=await browser.newContext({serviceWorkers:'allow',viewport:{width:1024,height:900}});
 const saved=new Map(), attempts=[];
 let online=true, droppedToken, owner, expiredToken;
 await prepareSession(context);
 await context.route(base+'/**',async route=>{
  if(!online)return route.abort('internetdisconnected');
  const request=route.request(), endpoint=new URL(request.url());
  const path=endpoint.pathname;
  if(path.endsWith('/auth/v1/logout'))return route.fulfill({status:204});
  if(path.endsWith('/auth/v1/token'))return route.fulfill({json:owner});
  if(path.endsWith('/counter_contacts')||path.endsWith('/sms_inbox'))return route.fulfill({json:[]});
  if(request.method()==='POST'){
   assert.ok(path.endsWith('/rpc/create_order')||path.endsWith('/rpc/create_counter_sheet'),path);
   assert.equal(request.headers().authorization,'Bearer '+owner.access_token);
   const {payload}=request.postDataJSON(), token=payload.client_token;
   assert.ok(token);
   attempts.push(token);
   if(payload.name==='Sessão expirada'&&!expiredToken){
    expiredToken=token;return route.fulfill({status:401,json:{message:'JWT expired'}});
   }
   if(!saved.has(token))saved.set(token,savedOrder(payload,path.endsWith('/create_counter_sheet'),String(saved.size+1)));
   // The shop recorded this order, then the connection dropped before its reply.
   if(!droppedToken){droppedToken=token;return route.abort('connectionreset');}
   return route.fulfill({json:{id:saved.get(token).id}});
  }
  assert.ok(path.endsWith('/orders'),path);
  const queryId=endpoint.searchParams.get('id');
  const rows=[...saved.values()].filter(row=>!queryId||queryId==='eq.'+row.id);
  return route.fulfill({json:rows});
 });
 let page=await context.newPage();
 const button=name=>page.getByRole('button',{name,exact:true});
 const click=name=>button(name).click();
 const count=n=>page.locator('#pendingOrders summary').filter({hasText:n+' por enviar'}).waitFor();
 async function confirmForm(selector){
  await click('Confirmar encomenda');
  await page.locator(selector).waitFor({state:'hidden'});
  if(await page.locator('#dialog').isVisible())await click('Concluir');
 }
 try{
  await page.goto(url+'/#encomendas/bancada');
  await page.locator('.sync').filter({hasText:'Ligado'}).waitFor();
  owner=await page.evaluate(()=>JSON.parse(localStorage.getItem('ddm-equipa-auth')));
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  const cachedFiles=await page.evaluate(async()=>{
   const keys=(await caches.keys()).filter(key=>key.startsWith('ddm-postos-'));
   const requests=await Promise.all(keys.map(async key=>(await caches.open(key)).keys()));
   return requests.flat().map(request=>new URL(request.url).pathname);
  });
  assert.equal(cachedFiles.filter(path=>path==='/marca.png').length,1);
  assert.deepEqual(cachedFiles.filter(path=>/\.(css|js)$/.test(path)),[],'scripts e estilos já incluídos no HTML');
  online=false;await context.setOffline(true);
  await page.locator('.sync').filter({hasText:'Sem ligação'}).waitFor();

  await click('Nova encomenda');await click('Restaurante');
  await page.getByLabel('Nome do restaurante').fill('Mar Azul');
  await writeOn(page,'#counterOrderPad canvas');
  await click('Continuar');
  await page.locator('#counterForm').waitFor({state:'hidden'});
  await count(1);

  await click('Nova encomenda');await click('Usar catálogo');
  await click('Usar teclado');
  await page.locator('#catalogName').fill('Robalos do balcão');
  await click('Continuar');
  await click('Peixe Fresco');await click('Robalo');
  await page.getByLabel('Número de peixes').fill('4');
  await click('Em postas');
  await click('Viveiro');
  await click('Continuar');
  await page.locator('#dialog').getByText('Robalos do balcão',{exact:true}).waitFor();
  await page.getByLabel('Hora pretendida').fill('18:00');
  await confirmForm('#qOrderForm');
  await count(2);

  await page.locator('[data-station="barcas"]').click();await click('Encomendar barca');
  await page.getByRole('slider').fill('5');await click('Continuar');await click('Refeição');
  await click('Continuar');
  const photos=page.locator('.boat-options img');
  assert.equal(await photos.count(),3);
  await photos.evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  await click('Continuar');
  await writeOn(page,'[data-ink] canvas');
  await page.getByLabel('Hora',{exact:true}).fill('18:30');
  await click('Continuar');await confirmForm('#quizForm');
  await count(3);
  assert.equal(attempts.length,0,'Nenhum envio enquanto a rede está desligada');

  await page.close();
  page=await context.newPage();
  await page.goto(url+'/#encomendas/barcas');
  await count(3);
  await page.locator('.brand img').evaluate(image=>image.decode());
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  if(!await page.locator('#pendingOrders').evaluate(box=>box.open))await page.locator('#pendingOrders summary').click();
  assert.equal(await page.locator('#pendingOrders article').count(),3);
  assert.ok(await page.locator('#pendingOrders').getByText('Mar Azul',{exact:true}).isVisible());
  assert.ok(await page.locator('#pendingOrders').getByText('Robalos do balcão',{exact:true}).isVisible());

  // A different cached team session on this device must not reveal or transmit the first user's orders.
  const otherUser={...owner.user,id:'a0000000-0000-4000-a000-000000000002',email:'segundo@example.invalid'};
  const jwt=owner.access_token.split('.');
  jwt[1]=Buffer.from(JSON.stringify({sub:otherUser.id,role:'authenticated',exp:owner.expires_at})).toString('base64url');
  const switchSession=async session=>{
   await page.evaluate(value=>localStorage.setItem('ddm-equipa-auth',JSON.stringify(value)),session);
   await page.reload();
  };
  await switchSession({...owner,user:otherUser,access_token:jwt.join('.')});
  online=true;await context.setOffline(false);
  await page.locator('.sync').filter({hasText:'Ligado'}).waitFor();
  assert.ok(await page.locator('#pendingOrders').isHidden());
  assert.equal(attempts.length,0);
  online=false;await context.setOffline(true);
  await switchSession(owner);
  await count(3);

  online=true;await context.setOffline(false);
  await page.locator('.barcas-ticket').waitFor({timeout:30000});
  assert.match(await page.locator('.boat-line').innerText(),/100 €[\s\S]*Barca média/);
  await page.locator('[data-station="bancada"]').click();
  const counter=page.locator('.counter-ticket').filter({hasText:'Mar Azul'});
  await counter.locator('.counter-ink').waitFor();
  const sheet=[...saved.values()].find(row=>row.customer_name==='Mar Azul');
  assert.equal(await counter.locator('.counter-ink').getAttribute('src'),sheet.counter_sheet);
  const fish=page.locator('.bancada-ticket').filter({hasText:'Robalos do balcão'});
  assert.match(await fish.locator('.ticket-products').innerText(),/Robalo[\s\S]*4 peças[\s\S]*1 kg por peça/);
  assert.match(await fish.locator('.ticket-products').innerText(),/Em postas/);
  assert.ok(await fish.getByText('Viveiro',{exact:true}).isVisible());
  assert.equal([...saved.values()].find(row=>row.customer_name==='Robalos do balcão').customer_type,'particular');
  await page.locator('#pendingOrders').waitFor({state:'hidden',timeout:30000});
  assert.equal(saved.size,3);
  assert.equal(new Set(attempts).size,3);
  assert.ok(attempts.filter(token=>token===droppedToken).length>=2,'O reenvio da resposta perdida conserva o identificador');
  console.log('PASS: três pedidos offline, reabertura sem rede, reenvio sem duplicar e artigos nos dois postos');

  await click('Nova encomenda');await click('Restaurante');
  await page.getByLabel('Nome do restaurante').fill('Sessão expirada');
  await writeOn(page,'#counterOrderPad canvas');
  const draftKey='ddm-questionario-2-'+owner.user.id+'-Folha';
  const savedDraft=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftKey);
  assert.ok(savedDraft.drawing&&savedDraft.requestKey);
  await click('Continuar');
  await page.getByRole('heading',{name:'Inicia sessão'}).waitFor();
  await page.waitForFunction(()=>!localStorage.getItem('ddm-equipa-auth'));
  assert.equal(expiredToken,savedDraft.requestKey);
  assert.equal(saved.size,3);
  await page.getByLabel('E-mail da equipa').fill(owner.user.email);
  await page.getByLabel('Palavra-passe').fill('apenas-simulacao-local');
  await click('Iniciar sessão');
  const resumedSheet=page.locator('.counter-ticket').filter({hasText:'Sessão expirada'});
  await resumedSheet.waitFor();
  assert.equal(await resumedSheet.locator('.counter-ink').getAttribute('src'),savedDraft.drawing);
  assert.equal(attempts.filter(token=>token===expiredToken).length,2);
  assert.equal(saved.size,4);
  await click('Nova encomenda');await click('Restaurante');
  assert.equal(await page.getByLabel('Nome do restaurante').inputValue(),'');
  const freshDraft=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftKey);
  assert.ok(freshDraft.requestKey&&freshDraft.requestKey!==expiredToken);
  assert.equal(freshDraft.drawing,'');
  console.log('PASS: sessão expirada durante o registo, reenvio único após login e nova folha sem rascunho anterior');
 }finally{await context.close();}
};
