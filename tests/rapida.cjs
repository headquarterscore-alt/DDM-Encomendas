const assert=require('node:assert/strict');

// Encomenda por catálogo no posto Peixe-Marisco.
module.exports=async function testQuick(browser,url,base){
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1024,height:900}});
 await require('./auth.cjs').prepareSession(context);
 const rows=[],submitted=[];
 await context.route(base+'/**',async route=>{
  const path=new URL(route.request().url());
  if(path.pathname.endsWith('/sms_inbox'))return route.fulfill({json:[]});
  if(path.pathname.endsWith('/rpc/counter_contacts')){
   const list=rows.filter(o=>o.counter_contact_id).map(o=>({name:o.customer_name,contact_id:o.counter_contact_id,kind:o.customer_type}));
   return route.fulfill({json:[...new Map(list.map(c=>[c.contact_id,c])).values()]});
  }
  if(path.pathname.endsWith('/rpc/create_counter_sheet')){
   const {payload:p}=route.request().postDataJSON();
   const id='folha-'+rows.length;
   rows.push({id,ref:id,client_token:p.client_token,counter_sheet:p.drawing,counter_contact_id:p.contact_id,
    counter_time_unset:!p.time,scheduled_time:p.time||'23:59',customer_name:p.name,customer_type:p.kind,fulfilment:'recolha',
    business_date:p.day,status:'ativa',priority:'normal',order_items:[{category:'peixe_fresco',product:'Folha de balcão',unit:'un',quantity:1}],
    station_tasks:[{station:'bancada',status:'por_iniciar',version:0}]});
   return route.fulfill({json:{id}});
  }
  if(path.pathname.endsWith('/rpc/create_order')){
   const {payload}=route.request().postDataJSON();
   submitted.push(payload);
   const id='rapida-'+submitted.length;
   rows.push({...payload,id,ref:'TESTE-'+id,status:'ativa',order_items:payload.items.map((item,position)=>({...item,position})),
    station_tasks:[...new Set(payload.items.map(i=>i.category==='barcas'?'barcas':'bancada'))].map(station=>({station,status:'por_iniciar',version:1}))});
   return route.fulfill({json:{id}});
  }
  const id=path.searchParams.get('id')?.slice(3);
  const contact=path.searchParams.get('counter_contact_id')?.slice(3);
  const day=path.searchParams.get('business_date')?.slice(3);
  return route.fulfill({json:rows.filter(o=>(!id||o.id===id)&&(!contact||o.counter_contact_id===contact)&&(!day||o.business_date===day))});
 });
 const p=await context.newPage(),button=name=>p.getByRole('button',{name,exact:true}),click=name=>button(name).click();
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon'}).format(new Date());
 try{
  await p.goto(url+'/#encomendas/bancada');
  const plus=button('Nova encomenda');
  await plus.waitFor();
  assert.equal((await plus.innerText()).trim(),'');
  assert.equal(await plus.locator('svg').count(),1);
  const box=await plus.boundingBox();
  assert.ok(box.width>=64&&box.height>=64,'o botão tem de ser grande');

  // Sem identificação na folha, o catálogo começa pelo nome.
  const dialog=p.locator('#dialog[open]');
  const families=dialog.getByRole('group',{name:'Famílias',exact:true});
  const family=name=>families.getByRole('button',{name,exact:true});
  const noProduct=async()=>{
   assert.equal(await dialog.locator('[data-qproduct][aria-pressed="true"]').count(),0);
   assert.ok(await dialog.locator('[data-qf="i.qty"]').isHidden());
  };
  await plus.click();await click('Usar catálogo');
  assert.equal(await p.locator('#quizForm').count(),0);
  assert.ok(await families.isHidden());
  assert.ok(await dialog.locator('#sheetCatalog canvas').isVisible());
  assert.ok(await p.locator('#counterOrderPad canvas').isHidden());
  assert.ok(await p.getByLabel('Hora pretendida').isHidden());
  await click('Continuar');
  assert.ok(await dialog.getByText('Indique o nome para continuar.').isVisible());
  await click('Usar teclado');await click('Desenhar nome');
  assert.ok(await p.locator('#catalogNamePad canvas').isVisible());
  await click('Restaurante');
  await p.locator('#catalogName').fill('TESTE RAPIDA');
  await click('Continuar');
  await families.waitFor();
  assert.deepEqual(await families.locator('[data-qcategory]').evaluateAll(buttons=>buttons.map(b=>b.dataset.qcategory)),['1','2','3','0','4']);
  for(const name of ['Peixe Fresco','Marisco Fresco','Marisco Cozido','Barcas','Congelados']){
   assert.ok(await family(name).isVisible(),name);
  }
  assert.ok(await button('Robalo').isHidden());
  await noProduct();
  if(process.argv.includes('--update-images'))await p.locator('#dialog').screenshot({path:require('node:path').resolve(__dirname,'../docs/postos/artigos.png')});
  await family('Peixe Fresco').click();
  await noProduct();
  assert.ok(await button('Gamba da costa').isHidden());
  await click('Robalo');
  assert.equal(await button('À peça').getAttribute('aria-pressed'),'true');
  await p.getByLabel('Número de peixes').fill('4');
  await click('À peça');
  assert.equal(await p.getByLabel('Número de peixes').inputValue(),'4','tocar na unidade ativa mantém os quatro robalos');
  const fillets=button('Filete'),sea=button('Mar'),farm=button('Viveiro');
  const cut=p.locator('[data-qf="i.cut"]'),note=p.locator('[data-qf="i.note"]');
  const cutDetails=p.locator('details').filter({has:cut}).locator('summary');
  assert.equal(await button('Para forno').count(),0);
  assert.equal(await button('Filetes').count(),0);
  assert.equal(await sea.getAttribute('aria-pressed'),'false');
  assert.equal(await farm.getAttribute('aria-pressed'),'false');
  await sea.click();await fillets.click();
  assert.equal(await cut.inputValue(),'Em filetes');
  assert.equal(await sea.getAttribute('aria-pressed'),'true');
  await farm.click();
  assert.equal(await sea.getAttribute('aria-pressed'),'false');
  assert.equal(await farm.getAttribute('aria-pressed'),'true');
  assert.equal(await cut.inputValue(),'Em filetes');
  await cutDetails.click();
  await cut.selectOption('Em postas');
  await note.fill('Embalar em separado');
  assert.equal(await fillets.getAttribute('aria-pressed'),'false');
  assert.equal(await button('Em postas').getAttribute('aria-pressed'),'true');
  assert.equal(await farm.getAttribute('aria-pressed'),'true');
  // Um artigo ainda em edição também tem de sobreviver ao reload.
  await p.reload();await plus.click();await click('Usar catálogo');
  assert.equal(await p.getByLabel('Número de peixes').inputValue(),'4');
  assert.equal(await cut.inputValue(),'Em postas');
  assert.equal(await farm.getAttribute('aria-pressed'),'true');
  assert.equal(await note.inputValue(),'Embalar em separado');
  await click('Adicionar à encomenda');
  await families.waitFor();
  await noProduct();
  await click('Editar');
  await fillets.click();
  await farm.click();
  assert.equal(await farm.getAttribute('aria-pressed'),'false');
  assert.equal(await sea.getAttribute('aria-pressed'),'false');
  assert.equal(await fillets.getAttribute('aria-pressed'),'true');
  await sea.click();await click('Guardar artigo');
  await family('Marisco Fresco').click();
  await noProduct();
  await click('Gamba da costa');
  assert.equal(await fillets.count(),0);
  assert.equal(await sea.count(),0);assert.equal(await farm.count(),0);
  await p.getByLabel('Quantidade (kg)').fill('2');
  await click('Continuar');
  assert.match(await dialog.locator('#sheetCatalog').innerText(),/TESTE RAPIDA/);
  assert.equal(await dialog.locator('#qOrderForm [data-qf="o.name"],#qOrderForm [data-qf="o.type"]').count(),0);
  assert.ok(await button('Alterar nome').isVisible());
  await click('Alterar nome');
  await p.locator('#catalogName').fill('TESTE RAPIDA corrigido');
  await click('Continuar');
  assert.equal(await dialog.locator('.catalog-customer').innerText(),'TESTE RAPIDA corrigido');
  assert.equal(await dialog.locator('.quick-summary-lines li').count(),2);
  await click('Voltar aos Post its');
  assert.equal(await p.locator('#counterName').inputValue(),'TESTE RAPIDA corrigido');
  await p.locator('#counterName').fill('TESTE RAPIDA');
  await click('Usar catálogo');
  await p.getByLabel('Dia',{exact:true}).fill(today);
  await p.getByLabel('Hora pretendida').fill('23:59');
  await p.getByLabel('Encomenda prioritária').check();
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('-Rapida')))));
  await p.reload();await plus.click();await click('Usar catálogo');
  assert.match(await dialog.locator('#sheetCatalog').innerText(),/TESTE RAPIDA/);
  assert.equal(await p.getByLabel('Encomenda prioritária').isChecked(),true);
  assert.equal(saved.quick.items.length,2);
  // O clique na etiqueta do retângulo invoca o seletor, mesmo fora do ícone.
  await p.evaluate(()=>{window.pickers=[];HTMLInputElement.prototype.showPicker=function(){window.pickers.push(this.type)};});
  await p.locator('#qOrderForm .field').filter({has:p.getByLabel('Dia',{exact:true})}).locator('span').click();
  await p.locator('#qOrderForm .field').filter({has:p.getByLabel('Hora pretendida')}).locator('span').click();
  assert.deepEqual(await p.evaluate(()=>window.pickers),['date','time']);
  // Telemóvel é opcional, mas se vier tem de ser válido.
  await p.getByLabel('Telemóvel (opcional)').fill('12');
  await click('Confirmar encomenda');
  assert.match(await p.locator('.error').innerText(),/Telemóvel inválido/);
  await p.getByLabel('Telemóvel (opcional)').fill('');
  await click('Confirmar encomenda');
  await p.locator('.order-number').waitFor();
  assert.equal(submitted.length,1);
  const first=submitted[0];
  assert.equal(first.customer_name,'TESTE RAPIDA');assert.equal(first.customer_type,'restaurante');
  assert.equal(first.source,'equipa');assert.equal(first.priority,'alta');
  assert.equal(first.items.length,2);
  assert.equal(first.items[0].product,'Robalo');assert.equal(first.items[0].quantity,4);
  assert.equal(first.items[0].unit,'kg');assert.match(first.items[0].notes,/4 peças.*1 kg por peça/);
  assert.equal(first.items[0].cut,'em filetes');
  assert.ok(first.items[0].notes.split('\n').includes('Origem: Mar'));
  assert.doesNotMatch(first.items[0].notes,/Para forno|Viveiro/);
  assert.ok(first.items[0].notes.split('\n').includes('Embalar em separado'));
  assert.equal(first.items[1].product,'Gamba da costa');assert.equal(first.items[1].quantity,2);
  assert.equal(first.items[1].cut,null);assert.equal(first.items[1].notes,'');
  assert.equal(first.items[1].unit,'kg');assert.equal(first.client_token,saved.quick.requestKey);
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith('-Rapida'))),false);
  // Formato antigo da RPC: nenhum campo do questionário.
  for(const key of ['party_size','occasion','occasion_other','shellfish_preferred','shellfish_avoid','customer_phone'])
   assert.equal(Object.hasOwn(first,key),false,key+' não devia ser enviado');
  assert.ok(first.client_token);
  await click('Concluir');
  const lines=p.locator('[data-order="rapida-1"] .ticket-product');
  const fishLine=lines.filter({hasText:'Robalo'}),prawnLine=lines.filter({hasText:'Gamba da costa'});
  await fishLine.waitFor();
  const fishText=await fishLine.innerText(),prawnText=await prawnLine.innerText();
  assert.match(fishText,/4 peças/);
  for(const instruction of ['1 kg por peça','filetes','\\bMar\\b','Embalar em separado']){
   assert.equal(fishText.match(new RegExp(instruction,'gi'))?.length,1,instruction);
  }
  assert.match(prawnText,/2\s*kg/);
  assert.doesNotMatch(prawnText,/peças|por peça|filetes|para forno|embalar|\bMar\b|Viveiro/i);

  // Segunda encomenda, de entrega, com telemóvel estrangeiro e uma barca.
  await plus.click();await click('Usar catálogo');
  await click('Usar teclado');
  await p.locator('#catalogName').fill('TESTE ENTREGA');
  await click('Continuar');
  await family('Barcas').click();
  await noProduct();
  await click('Barca pequena');
  await click('Continuar');
  await p.getByLabel('Modalidade').selectOption('Entrega');
  await p.getByLabel('Morada de entrega').fill('Morada de teste');
  await p.getByLabel('Dia',{exact:true}).fill(today);
  await p.getByLabel('Hora pretendida').fill('23:59');
  await p.getByLabel('Telemóvel (opcional)').fill('+44 7700 900123');
  await click('Confirmar encomenda');
  await p.locator('.order-number').waitFor();
  const second=submitted[1];
  assert.equal(second.customer_name,'TESTE ENTREGA');assert.equal(second.customer_type,'particular');
  assert.equal(second.fulfilment,'entrega');assert.equal(second.address,'Morada de teste');
  assert.equal(second.customer_phone,'+447700900123');assert.equal(second.priority,'normal');
  assert.equal(second.items[0].category,'barcas');
  assert.equal(Object.hasOwn(second,'party_size'),false);
  await click('Concluir');

  async function writeOn(selector){
   const rect=await p.locator(selector).boundingBox();
   await p.mouse.move(rect.x+20,rect.y+20);await p.mouse.down();
   await p.mouse.move(rect.x+95,rect.y+38,{steps:8});await p.mouse.up();
  }
  // Um nome desenhado no próprio catálogo chega à encomenda sem transcrição.
  await plus.click();await click('Usar catálogo');
  await writeOn('#sheetCatalog canvas');
  const drawing=await dialog.locator('#sheetCatalog canvas').evaluate(canvas=>canvas.toDataURL());
  await click('Continuar');
  await family('Marisco Cozido').click();await click('Sapateira cozida');
  await click('Adicionar à encomenda');
  await family('Congelados').click();await click('Polvo congelado');
  await click('Continuar');
  await p.getByLabel('Dia',{exact:true}).fill(today);
  await p.getByLabel('Hora pretendida').fill('23:59');
  await click('Confirmar encomenda');
  await p.locator('.order-number').waitFor();
  const third=submitted[2];
  assert.equal(third.customer_name,'ddm-ink:'+drawing.split(',')[1]);
  assert.equal(third.customer_type,'particular');
  assert.deepEqual(third.items.map(i=>i.category),['marisco_cozido','congelados']);
  await click('Concluir');
  assert.equal(await p.locator('[data-order="rapida-3"] img.name-drawing').getAttribute('src'),drawing);

  await plus.click();
  await click('Restaurante');
  await p.getByLabel('Nome do restaurante').fill('Mar Azul');
  await writeOn('#counterOrderPad canvas');
  await p.locator('#counterOrderPad button').click();await click('Continuar');
  assert.match(await p.locator('[data-sheet-message]').innerText(),/Escreva o pedido/);
  await writeOn('#counterOrderPad canvas');
  const paper=p.locator('#counterOrderPad canvas');
  const before=await paper.evaluate(c=>c.height);
  // Write at the lower edge and preserve both lines when the draft reopens.
  await paper.evaluate(el=>el.scrollIntoView({block:'end'}));
  let bounds=await paper.boundingBox();
  await p.mouse.move(bounds.x+20,bounds.y+bounds.height-9);await p.mouse.down();
  await p.mouse.move(bounds.x+75,bounds.y+bounds.height-11,{steps:6});await p.mouse.up();
  assert.ok(await paper.evaluate(c=>c.height)>before,'a folha cresceu');
  await p.reload();await plus.click();
  await p.waitForFunction(h=>document.querySelector('#counterOrderPad canvas')?.height>h,before);
  assert.ok(await paper.evaluate((c,h)=>c.getContext('2d').getImageData(0,h-60,c.width,60).data.some((v,i)=>i%4===3&&v>0),before),'última linha preservada');
  assert.equal(await p.getByLabel('Nome do restaurante').inputValue(),'Mar Azul');
  await click('Continuar');await p.locator('#counterForm').waitFor({state:'hidden'});
  const firstSheet=rows.find(o=>o.counter_sheet);
  const card=p.locator('[data-order="'+firstSheet.id+'"]');
  assert.equal(await card.locator('.ticket-deadline').count(),0);
  assert.equal(await card.locator('.counter-ink').getAttribute('src'),firstSheet.counter_sheet);
  const openSheet=card.getByRole('button',{name:'Ampliar folha'});
  const reader=p.locator('#dialog .sheet-reader');
  await button('Por preparar').click();
  const day=await p.locator('#orderDay').inputValue();
  for(const viewport of [{width:390,height:844},{width:1756,height:700}]){
   await p.setViewportSize(viewport);
   await openSheet.click();
   assert.equal(await reader.locator('h2').innerText(),'Mar Azul');
   assert.equal(await reader.locator('.modal-head p').count(),0);
   const img=reader.locator('img[alt="Pedido manuscrito"]');
   assert.equal(await img.getAttribute('src'),firstSheet.counter_sheet);
   const size=await img.evaluate(async el=>{
    await el.decode();
    const box=el.getBoundingClientRect();
    return {width:box.width,height:box.height,ratio:el.naturalWidth/el.naturalHeight};
   });
   assert.ok(size.width>viewport.width*.9,'o manuscrito ocupa a largura disponível');
   assert.ok(Math.abs(size.width/size.height-size.ratio)<.01,'proporções do manuscrito');
   const close=reader.getByRole('button',{name:'Fechar'});
   assert.ok((await close.boundingBox()).height>=56);
   assert.ok(await close.evaluate(el=>el===document.activeElement));
   if(viewport.width>1000){
    assert.ok(await p.locator('#dialog').evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollTop>0;}),'é possível percorrer a folha comprida');
    const afterScroll=await close.boundingBox();
    assert.ok(afterScroll.y>=0&&afterScroll.y+afterScroll.height<=viewport.height,'Fechar continua acessível');
    await p.keyboard.press('Escape');
   }else await close.click();
   await p.locator('#dialog').waitFor({state:'hidden'});
   assert.ok(await openSheet.evaluate(el=>el===document.activeElement));
   assert.equal(await button('Por preparar').getAttribute('aria-pressed'),'true');
   assert.equal(await p.locator('#orderDay').inputValue(),day);
  }
  await p.setViewportSize({width:1024,height:900});
  await card.locator('.ticket-customer').click();
  await p.locator('#dialog .detail-info').waitFor();
  await click('Fechar');
  await plus.click();await click('Usar catálogo');await click('Restaurante');
  await dialog.locator('#qNameForm [data-contact]').filter({hasText:'Mar Azul'}).click();
  await families.waitFor();
  assert.equal(await dialog.locator('.catalog-customer').innerText(),'Mar Azul');
  await click('Voltar aos Post its');
  assert.equal(await dialog.locator('#counterCustomer').innerText(),'Mar Azul');
  await writeOn('#counterOrderPad canvas');
  await p.getByLabel('Hora de levantamento').fill('18:00');await click('Continuar');
  await p.locator('#counterForm').waitFor({state:'hidden'});
  assert.equal(rows.filter(o=>o.counter_contact_id===firstSheet.counter_contact_id).length,2);
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith('-Rapida'))),false,'a folha guardada consumiu o nome escolhido no catálogo');
  const timed=p.locator('[data-order="'+rows.at(-1).id+'"]');
  const name=timed.locator('.ticket-customer'),subtitle=timed.locator('.ticket-deadline');
  assert.equal(await subtitle.locator('strong').innerText(),'18:00');
  assert.ok((await name.boundingBox()).y<(await subtitle.boundingBox()).y,'nome antes da hora');
  await timed.getByRole('button',{name:'Ampliar folha'}).click();
  assert.equal(await reader.locator('.modal-head p').innerText(),'18:00');
  await click('Fechar');
  await click('Todos os dias');
  assert.equal(await card.locator('.ticket-deadline strong').innerText(),'Hoje');
  assert.equal(await subtitle.locator('strong').innerText(),'Hoje · 18:00');
  await openSheet.click();
  assert.equal(await reader.locator('.modal-head p').innerText(),'Hoje');
  await click('Fechar');
  await click('Hoje');
  assert.equal(await card.locator('.ticket-deadline').count(),0);
  await plus.click();await writeOn('#counterNamePad canvas');await writeOn('#counterOrderPad canvas');await click('Continuar');
  await p.locator('#counterForm').waitFor({state:'hidden'});
  assert.ok(rows.at(-1).customer_name.startsWith('ddm-ink:'));
  await p.goto(url+'/#historico');await click('Clientes e restaurantes');await click('Mar Azul');
  await p.locator('.counter-history-row').first().waitFor();assert.equal(await p.locator('.counter-history-row').count(),2);
  await click('Fechar');
  console.log('PASS: folha manuscrita, rascunho, nome desenhado, restaurante habitual, hora opcional e histórico');

  await testRepeat(p,url,rows,submitted,firstSheet.id);
  await testRepeatOrder(p,url,rows,submitted);
  await testDraftCorrections(p,url,today,submitted);

  // O separador Cliente continua a abrir o questionário de 6 passos.
  await p.goto(url+'/#cliente');
  await p.getByRole('slider').waitFor();
  assert.equal(await p.locator('#quizForm').count(),1);
  console.log('PASS: catálogo com nome primeiro, famílias sem seleção automática, rascunho, entrega e telemóvel estrangeiro');
 }finally{await context.close();}
};

async function testDraftCorrections(page,url,today,submitted){
 const button=name=>page.getByRole('button',{name,exact:true});
 const click=name=>button(name).click();
 const catalog=()=>click('Usar catálogo'),back=()=>click('Voltar aos Post its');
 const sheetName=page.locator('#counterName'),catalogName=page.locator('#catalogName');
 const title=page.locator('.catalog-customer');
 const tomorrow=new Date(today+'T12:00:00Z');
 tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
 const nextDay=tomorrow.toISOString().slice(0,10);
 await page.goto(url+'/#encomendas/bancada');
 // A ligação também se mantém se a folha ainda estava vazia quando o catálogo abriu.
 await click('Nova encomenda');await catalog();await click('Usar teclado');
 await catalogName.fill('Maria');await click('Continuar');await click('Fechar');
 await page.reload();await click('Nova encomenda');await click('Usar teclado');
 await sheetName.fill('Ana');
 await page.getByLabel('Dia de levantamento').fill(today);
 await page.getByLabel('Hora de levantamento').fill('17:45');
 await catalog();assert.equal(await title.innerText(),'Ana');await back();

 // Apagar o nome ou mudar de tipo não pode recuperar a identificação anterior.
 await sheetName.fill('');await catalog();
 assert.ok(await page.locator('#qNameForm').isVisible(),'sem nome é preciso identificar o cliente');
 if(await button('Usar teclado').isVisible())await click('Usar teclado');
 assert.equal(await catalogName.inputValue(),'');
 await catalogName.fill('Ana');await click('Continuar');await back();
 await click('Restaurante');await catalog();
 assert.ok(await page.locator('#qNameForm').isVisible());
 assert.equal(await button('Restaurante').getAttribute('aria-pressed'),'true');
 assert.equal(await catalogName.inputValue(),'');
 await catalogName.fill('Cantinho');await click('Continuar');await back();
 await page.getByLabel('Dia de levantamento').fill(nextDay);
 await page.getByLabel('Hora de levantamento').fill('18:30');
 await catalog();
 await click('Peixe Fresco');await click('Robalo');await click('Ao quilo');
 const weight=page.getByLabel('Quantidade (kg)',{exact:true});
 await weight.fill('3.5');await click('Ao quilo');
 assert.equal(await weight.inputValue(),'3.5','tocar na unidade ativa mantém o peso');
 await click('Continuar');
 assert.equal(await page.getByLabel('Dia',{exact:true}).inputValue(),nextDay);
 assert.equal(await page.getByLabel('Hora pretendida').inputValue(),'18:30');
 await page.getByLabel('Hora pretendida').fill('19:15');
 await back();
 assert.equal(await page.getByLabel('Hora de levantamento').inputValue(),'19:15');
 await page.getByLabel('Hora de levantamento').fill('18:30');
 await catalog();
 assert.equal(await page.getByLabel('Hora pretendida').inputValue(),'18:30');

 // Depois de fechar pelo X prevalece a última alteração explícita na folha.
 await click('Alterar nome');await catalogName.fill('Casa do Mar');await click('Continuar');
 await click('Fechar');await click('Nova encomenda');
 await sheetName.fill('Casa da Riaa');await catalog();
 assert.equal(await title.innerText(),'Casa da Riaa');
 const phone=page.getByLabel('Telemóvel (opcional)'),address=page.getByLabel('Morada de entrega');
 const mode=page.getByLabel('Modalidade');
 await mode.selectOption('Entrega');
 await phone.fill('910000001');await address.fill('Rua da Ria');
 await click('Alterar nome');await catalogName.fill('Casa da Ria');await click('Continuar');
 assert.equal(await phone.inputValue(),'910000001','corrigir uma gralha mantém o contacto');
 assert.equal(await address.inputValue(),'Rua da Ria');
 await back();await sheetName.fill('');await sheetName.fill('Outro restaurante');await catalog();
 assert.equal(await phone.inputValue(),'','apagar e escrever outro nome na folha muda a identidade');
 assert.equal(await address.inputValue(),'');
 await phone.fill('910000001');await address.fill('Outra rua');

 // A troca entre dois restaurantes deve limpar os dados pessoais do anterior.
 await click('Alterar nome');
 await page.locator('#qNameForm [data-contact]').filter({hasText:'Mar Azul'}).click();
 assert.equal(await title.innerText(),'Mar Azul');
 assert.equal(await phone.inputValue(),'');
 await mode.selectOption('Entrega');
 assert.equal(await address.inputValue(),'');
 await mode.selectOption('Levantamento');
 await click('Confirmar encomenda');await page.locator('.order-number').waitFor();
 const saved=submitted.at(-1);
 assert.equal(saved.customer_name,'Mar Azul');
 assert.ok(!saved.customer_phone&&!saved.address);
 assert.equal(saved.business_date,nextDay);assert.equal(saved.scheduled_time,'18:30');
 assert.equal(saved.items[0].quantity,3.5);assert.equal(saved.items[0].unit,'kg');
 await click('Concluir');
 console.log('PASS: identificação, horário, contactos e quantidades ao corrigir o catálogo e os Post its');
}

async function testRepeat(p,url,rows,submitted,sheetId){
 const button=name=>p.getByRole('button',{name,exact:true});
 const detail=id=>p.locator('.table-row[data-detail="'+id+'"]');
 const original=rows.find(o=>o.id==='rapida-1');
 original.status='entregue';
 original.station_tasks.forEach(task=>{task.status='pronta';});
 Object.assign(original,{fulfilment:'entrega',address:'Entrada da cozinha',customer_phone:'+351910000000',notes:'Telefonar ao chegar'});
 const originalSnapshot=structuredClone(original);
 const followingDay=new Date(original.business_date+'T12:00:00Z');
 followingDay.setUTCDate(followingDay.getUTCDate()+1);
 const nextDate=followingDay.toISOString().slice(0,10);
 await p.reload();
 // Campos sem artigos de catálogo próprios não podem repetir a folha ou a barca como «peixe».
 for(const id of [sheetId,'rapida-2']){
  await detail(id).click();
  assert.equal(await p.getByRole('button',{name:/^Repetir /}).count(),0);
  await button('Fechar').click();
 }
 await detail(original.id).click();
 assert.ok(await button('Repetir Gamba da costa').isVisible());
 await button('Repetir Robalo').click();
 const count=p.getByLabel('Número de peixes');
 assert.equal(await count.inputValue(),'4');
 assert.equal(await p.getByLabel('Peso aproximado por peixe (kg)',{exact:true}).inputValue(),'1');
 assert.equal(await button('Filete').getAttribute('aria-pressed'),'true');
 assert.equal(await button('Mar').getAttribute('aria-pressed'),'true');
 await count.fill('5');

 // Uma segunda escolha no histórico deve respeitar o artigo já em edição, mesmo após reabrir.
 await p.reload();
 await detail(original.id).click();
 await button('Repetir Gamba da costa').click();
 await button('Retomar rascunho').click();
 assert.equal(await count.inputValue(),'5');
 await count.fill('6');
 await button('Continuar').click();
 assert.equal(await p.getByLabel('Nome do cliente ou restaurante').inputValue(),original.customer_name);
 assert.equal(await p.locator('[data-qf="o.type"]').inputValue(),'restaurante');
 assert.equal(await p.getByLabel('Telemóvel (opcional)').inputValue(),original.customer_phone);
 assert.equal(await p.getByLabel('Morada de entrega').inputValue(),original.address);
 assert.equal(await p.getByLabel('Encomenda prioritária').isChecked(),false);
 await p.getByLabel('Dia',{exact:true}).fill(nextDate);
 await p.getByLabel('Hora pretendida').fill('12:30');
 await button('Confirmar encomenda').click();
 await p.locator('.order-number').waitFor();
 const repeated=submitted.at(-1);
 assert.notEqual(repeated.client_token,original.client_token);
 assert.equal(repeated.customer_name,original.customer_name);
 assert.equal(repeated.customer_type,'restaurante');
 assert.equal(repeated.business_date,nextDate);
 assert.equal(repeated.scheduled_time,'12:30');
 assert.equal(repeated.notes,'');
 assert.equal(repeated.fulfilment,'entrega');
 assert.equal(repeated.items.length,1);
 const [item]=repeated.items;
 assert.equal(item.product,'Robalo');
 assert.equal(item.unit,'kg');
 assert.equal(item.quantity,6);
 assert.equal(item.cut,'em filetes');
 assert.deepEqual(item.notes.split('\n'),['6 peças · cerca de 1 kg por peça','Origem: Mar','Embalar em separado']);
 assert.deepEqual(original,originalSnapshot);
 await button('Concluir').click();

 // Cada dia mostra a sua encomenda no histórico.
 const newOrder=rows.find(o=>o.client_token===repeated.client_token);
 await p.goto(url+'/#historico');
 await p.getByLabel('Dia das encomendas').fill(nextDate);
 await detail(newOrder.id).waitFor();
 assert.equal(await detail(original.id).count(),0);
 await detail(newOrder.id).click();
 assert.equal(await button('Repetir encomenda').count(),0);
 assert.ok(await button('Repetir Robalo').isVisible());
 await button('Fechar').click();
 await p.getByLabel('Dia das encomendas').fill(original.business_date);
 await detail(original.id).waitFor();
 assert.equal(await detail(newOrder.id).count(),0);
 await detail(original.id).click();
 await button('Repetir Robalo').click();
 await count.fill('7');
 await button('Fechar').click();
 await detail(original.id).click();
 await button('Repetir Gamba da costa').click();
 await button('Substituir e repetir').click();
 assert.equal(await p.getByLabel('Quantidade (kg)').inputValue(),'2');
 assert.equal(await button('Filete').count(),0);
 assert.equal(await button('Mar').count(),0);
 await button('Fechar').click();
 console.log('PASS: repetir um artigo no histórico, retomar ou substituir rascunhos, criar seis robalos para outro dia e manter a encomenda de quatro');
}

async function testRepeatOrder(page,url,rows,submitted){
 const button=name=>page.getByRole('button',{name,exact:true});
 const detail=id=>page.locator('.table-row[data-detail="'+id+'"]');
 const source=rows.find(row=>row.id==='rapida-1');
 const yesterday=new Date(source.business_date+'T12:00:00Z');
 yesterday.setUTCDate(yesterday.getUTCDate()-1);
 source.business_date=yesterday.toISOString().slice(0,10);
 source.order_items[0].quantity=3;
 source.order_items[0].notes='4 peças · cerca de 0,75 kg por peça\nPara forno\nEmbalar em separado';
 source.order_items[1].notes='Com casca';
 const snapshot=structuredClone(source),count=submitted.length;
 const boat=rows.find(row=>row.id==='rapida-2').order_items[0];
 const mixed={...structuredClone(source),id:'misto',order_items:[...source.order_items,{...boat,position:2}],
  station_tasks:[...source.station_tasks,{station:'barcas',status:'pronta',version:1}]};
 const withPreferences={...structuredClone(source),id:'com-preferencias',shellfish_avoid:['Camarão']};
 rows.push(mixed,withPreferences);
 await page.reload();
 await page.getByLabel('Dia das encomendas').fill(source.business_date);
 for(const id of [mixed.id,withPreferences.id]){
  await detail(id).click();
  assert.equal(await button('Repetir encomenda').count(),0,'uma cópia incompleta não pode ser apresentada como encomenda inteira');
  assert.ok(await button('Repetir Robalo').isVisible());
  await button('Fechar').click();
 }

 // O teste anterior terminou com dois quilos de gamba ainda em edição.
 await detail(source.id).click();
 await button('Repetir encomenda').click();
 await button('Retomar rascunho').click();
 assert.equal(await page.getByLabel('Quantidade (kg)').inputValue(),'2');
 await button('Fechar').click();
 await detail(source.id).click();
 await button('Repetir encomenda').click();
 await button('Substituir e repetir').click();
 const summary=page.locator('#qOrderForm .summary');
 const summaryText=await summary.innerText();
 for(const part of ['Robalo','4 peças','0,75 kg','Para forno','Gamba da costa','2 kg'])assert.ok(summaryText.includes(part),part);
 assert.equal(await page.getByLabel('Notas de preparação (opcional)').inputValue(),source.notes);
 await button('Editar artigos').click();
 const items=page.locator('.cart-row');
 assert.deepEqual((await items.locator('strong').allTextContents()).map(name=>name.trim()),['Robalo','Gamba da costa']);
 assert.match(await items.nth(0).innerText(),/4 peças/);
 assert.match(await items.nth(1).innerText(),/2 kg/);
 await items.nth(1).getByRole('button',{name:'Editar'}).click();
 await page.getByLabel('Quantidade (kg)').fill('3.5');
 await button('Guardar artigo').click();
 await button('Continuar').click();
 assert.equal(await page.getByLabel('Nome do cliente ou restaurante').inputValue(),source.customer_name);
 assert.equal(await page.getByLabel('Telemóvel (opcional)').inputValue(),source.customer_phone);
 assert.equal(await page.getByLabel('Morada de entrega').inputValue(),source.address);
 assert.notEqual(await page.getByLabel('Dia',{exact:true}).inputValue(),source.business_date);
 assert.equal(await page.getByLabel('Encomenda prioritária').isChecked(),false);
 assert.equal(await page.getByLabel('Notas de preparação (opcional)').inputValue(),source.notes);
 await page.getByLabel('Notas de preparação (opcional)').fill('Deixar na cozinha');
 const oldDay=source.business_date;
 const date=new Date(oldDay+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+2);
 const newDay=date.toISOString().slice(0,10);
 await page.getByLabel('Dia',{exact:true}).fill(newDay);
 await page.getByLabel('Hora pretendida').fill('14:45');
 assert.equal(submitted.length,count,'repetir e editar só preparam um rascunho');
 await button('Confirmar encomenda').click();
 await page.locator('.order-number').waitFor();
 const copy=submitted.at(-1);
 assert.equal(submitted.length,count+1);
 assert.notEqual(copy.client_token,source.client_token);
 assert.equal(copy.customer_type,source.customer_type);
 assert.equal(copy.business_date,newDay);
 assert.equal(copy.scheduled_time,'14:45');
 assert.equal(copy.notes,'Deixar na cozinha');
 const expected=source.order_items.map(({position,...item})=>item);
 expected[1].quantity=3.5;
 assert.deepEqual(copy.items,expected);
 assert.deepEqual(source,snapshot);
 await button('Concluir').click();
 await page.goto(url+'/#historico');
 await page.getByLabel('Dia das encomendas').fill(newDay);
 const saved=rows.find(row=>row.client_token===copy.client_token);
 await detail(saved.id).waitFor();
 assert.equal(await detail(source.id).count(),0);
 console.log('PASS: repetir a encomenda de peixe e marisco, editar a gamba, proteger o rascunho e manter o original');
}
