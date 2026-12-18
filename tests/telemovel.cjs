const assert = require('node:assert/strict');
const {prepareSession} = require('./auth.cjs');

async function checkLayout(page, surface) {
 const layout = await page.evaluate(() => {
  const viewport = document.documentElement.clientWidth;
  const dialog = document.querySelector('dialog[open]');
  const content = dialog || document.body;
  const outside = [...content.querySelectorAll('button,a,input,canvas,select,textarea')]
   .filter(node => node.checkVisibility() && node.getClientRects().length)
   .filter(node => {
    const box = node.getBoundingClientRect();
    return box.left < -1 || box.right > viewport + 1;
   })
   .map(node => node.id || node.getAttribute('aria-label') || node.textContent.trim());
  return {
   pageWidth: document.documentElement.scrollWidth,
   dialogOverflow: dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
   outside
  };
 });
 assert.ok(layout.pageWidth <= page.viewportSize().width + 1, surface + ': página mais larga do que o ecrã');
 assert.ok(layout.dialogOverflow <= 1, surface + ': formulário com deslocação horizontal');
 assert.deepEqual(layout.outside, [], surface + ': controlos fora do ecrã');
}

async function checkCounterSheet(page) {
 const form = page.locator('#counterForm');
 const button = name => form.getByRole('button',{name,exact:true});
 await checkLayout(page,'Post its '+page.viewportSize().width);
 assert.doesNotMatch(await page.locator('#dialog').innerText(),/Peixe-Marisco|Folha de balcão|Mar Azul/i);
 assert.equal(await button('Cliente').getAttribute('aria-pressed'),'true');
 assert.equal(await button('Restaurante').getAttribute('aria-pressed'),'false');
 const [client,restaurant,close,label,keyboard,name,order] = await Promise.all([
  button('Cliente'),button('Restaurante'),button('Fechar'),form.locator('.counter-label'),button('Usar teclado'),
  form.locator('#counterNamePad'),form.locator('#counterOrderPad')
 ].map(control=>control.boundingBox()));
 const sameRow = (a,b) => Math.abs(a.y+a.height/2-b.y-b.height/2)<=2 && a.x+a.width<=b.x+1;
 assert.ok(sameRow(client,restaurant) && sameRow(restaurant,close),'Cliente, Restaurante e X na mesma linha');
 assert.ok(client.height>=56 && client.height===restaurant.height && Math.abs(client.width-restaurant.width)<=1);
 assert.ok(close.width>=44 && close.height>=44,'Área de toque do X');
 assert.match(await form.locator('.counter-label').innerText(),/Nome do cliente/);
 assert.ok(Math.abs(label.y+label.height/2-keyboard.y-keyboard.height/2)<=2,'Nome e teclado na mesma linha');
 assert.ok(Math.abs(keyboard.x+keyboard.width-name.x-name.width)<=3,'Teclado alinhado à direita');
 assert.ok(order.height>name.height,'O pedido tem mais espaço de escrita do que o nome');
 const rows = [client,label,name,order];
 for(let i=1;i<rows.length;i++)assert.ok(rows[i-1].y+rows[i-1].height<=rows[i].y+1,'Ordem vertical sem sobreposição, linha '+(i+1));

 const x = await button('Fechar').evaluate(el=>{
  const style=getComputedStyle(el);
  const icon=getComputedStyle(el.querySelector('svg'));
  return {color:icon.stroke==='none'?icon.color:icon.stroke,background:style.backgroundColor,border:style.borderTopWidth};
 });
 const [r,g,b] = x.color.match(/\d+/g).map(Number);
 assert.ok(r>g && r>b && x.background==='rgba(0, 0, 0, 0)' && x.border==='0px','X vermelho sem fundo ou contorno');
 // On short screens the lower controls can be reached by scrolling.
 const dialog = page.locator('#dialog');
 await dialog.evaluate(el=>el.scrollTop=el.scrollHeight);
 const primary = button('Continuar');
 const [paper,day,time,catalog,submit] = await Promise.all([
  form.locator('#counterOrderPad'),form.locator('#sheetDay'),form.locator('#sheetTime'),button('Usar catálogo'),primary
 ].map(control=>control.boundingBox()));
 assert.ok(sameRow(day,time) && Math.abs(day.x-paper.x)<=3,'Dia e hora à esquerda');
 assert.ok(day.y>=paper.y+paper.height-1 && day.y+day.height<=submit.y+1,'Horário entre a folha e o rodapé');
 assert.ok(sameRow(catalog,submit) && submit.height>=56,'Rodapé com duas ações acessíveis');
 assert.ok(day.y>=0 && submit.y+submit.height<=page.viewportSize().height+1,'Horário e rodapé acessíveis');
 const [red,green,blue] = await primary.evaluate(el=>getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number));
 assert.ok(green>red && green>blue,'Continuar a verde');
 assert.ok(await primary.evaluate(el=>getComputedStyle(el).color==='rgb(255, 255, 255)' && Number(getComputedStyle(el).fontWeight)>=700));
 assert.equal(await primary.locator('svg').count(),2,'Dois ícones vetoriais no botão Continuar');
 await dialog.evaluate(el=>el.scrollTop=0);
}

module.exports = async function testPhone(browser, url, base, fixture) {
 const context = await browser.newContext({
  viewport: {width:320,height:568}, isMobile:true, hasTouch:true, serviceWorkers:'block'
 });
 try {
  let inboxReads=0;
  await context.route(base+'/**', route => {
   assert.equal(route.request().method(), 'GET');
   const endpoint = new URL(route.request().url()).pathname;
   // The phone still opens the preparation queue before migration 007 is enabled.
   if(endpoint.endsWith('/sms_inbox')){
    inboxReads++;
    return route.fulfill({status:404,json:{code:'PGRST205',message:'Tabela indisponível.'}});
   }
   return route.fulfill({json: endpoint.endsWith('/orders') ? [fixture] : []});
  });
  const p = await context.newPage();
  const button = name => p.getByRole('button',{name,exact:true});
  const nav = name => p.getByRole('link',{name,exact:true});
  const dialog = p.locator('#dialog[open]');
  const close = () => dialog.getByRole('button',{name:'Fechar',exact:true}).tap();

  await p.goto(url+'/');
  await p.getByRole('heading',{name:'Inicia sessão'}).waitFor();
  await checkLayout(p,'Login');
  // This phone uses the same authenticated entry point and queue fixture as the tablets.
  await prepareSession(context);
  await p.reload();
  await p.getByText('Ligado',{exact:true}).waitFor();
  assert.ok(inboxReads>0);
  assert.equal(await p.getByText(/Não foi possível atualizar os SMS/).count(),0);
  await p.locator('[data-order="'+fixture.id+'"]').waitFor();
  for (const size of [{width:390,height:844},{width:320,height:568}]) {
   await p.setViewportSize(size);
   await checkLayout(p,'Encomendas '+size.width);
   const options = button('Mais opções');
   await options.tap();
   assert.equal(await options.getAttribute('aria-expanded'),'true');
   assert.ok(await button('Terminar sessão').isVisible());
   await options.tap();
   assert.equal(await options.getAttribute('aria-expanded'),'false');
   for (const name of ['Encomendas','Histórico','Cliente']) assert.ok(await nav(name).isVisible());
  }

  await p.locator('[data-station="barcas"]').tap();
  const ticket = p.locator('[data-order="'+fixture.id+'"]');
  await ticket.getByText('Barca média',{exact:true}).waitFor();
  await p.locator('[data-station="bancada"]').tap();
  assert.ok(await ticket.getByText('Robalo',{exact:true}).isVisible());
  for(const action of [ticket.getByRole('button',{name:'Pronta',exact:true}),button('Nova encomenda')]) {
   assert.ok((await action.boundingBox()).height >= 56,'Ação principal demasiado pequena no telemóvel');
  }
  const filters = p.locator('.queuehead').getByRole('button',{name:/^Filtros/});
  const bar = p.locator('.queue-filterbar');
  const checkFilters = async open => {
   assert.equal(await filters.getAttribute('aria-expanded'),String(open));
   assert.equal(await bar.isVisible(),open);
  };
  await button('Modo posto em ecrã inteiro').tap();
  assert.ok(await nav('Histórico').isHidden());
  for (const size of [{width:390,height:844},{width:844,height:390},{width:568,height:320},{width:320,height:568}]) {
   await p.setViewportSize(size);
   await checkFilters(false);
   assert.ok((await filters.boundingBox()).height >= 56);
   await checkLayout(p,'Filtros fechados '+size.width);
   const queueTop = (await p.locator('.board').boundingBox()).y;
   await filters.tap();
   await checkFilters(true);
   const menu = await bar.boundingBox();
   assert.ok(menu.y + menu.height <= size.height,'O menu tem de caber no ecrã');
   assert.equal((await p.locator('.board').boundingBox()).y,queueTop,'O menu não deve deslocar os cartões');
   for (const label of ['Todas','Por preparar','Prontas','Todos os dias','Hoje','Amanhã']) {
    assert.ok((await button(label).boundingBox()).height >= 56,label);
   }
   assert.ok(await p.getByLabel('Dia das encomendas').isVisible());
   await checkLayout(p,'Filtros abertos '+size.width);
   await p.keyboard.press('Escape');
   await checkFilters(false);
   assert.ok(await filters.evaluate(el=>document.activeElement===el));
  }
  await filters.tap();
  await p.locator('.queue-title').tap();
  await checkFilters(false);
  await filters.tap();
  await button('Prontas').tap();
  await checkFilters(false);
  assert.equal(await p.locator('#queueSelection').textContent(),'Prontas · Hoje');
  assert.ok(await ticket.isHidden());
  await filters.tap();
  await p.getByLabel('Dia das encomendas').fill('2037-01-21');
  await checkFilters(false);
  assert.equal(await p.locator('#queueSelection').textContent(),'Prontas · 21/01');
  await p.getByText('Ligado',{exact:true}).waitFor();
  await filters.tap();
  await button('Todos os dias').tap();
  await checkFilters(false);
  await p.getByText('Ligado',{exact:true}).waitFor();
  await filters.tap();
  for (const label of ['Prontas','Todos os dias']) assert.equal(await button(label).getAttribute('aria-pressed'),'true');
  await button('Todas').tap();
  await checkFilters(false);
  await ticket.locator('.ticket-deadline time').filter({hasText:'Hoje'}).waitFor();
  await filters.tap();
  await button('Sair do modo posto').tap();
  assert.ok(await filters.isHidden());
  assert.ok(await bar.isVisible());
  assert.equal(await button('Todos os dias').getAttribute('aria-pressed'),'true');
  await button('Hoje').tap();
  await ticket.waitFor();
  await p.setViewportSize({width:390,height:844});
  await button('Nova encomenda').tap();
  await checkCounterSheet(p);
  await close();
  await dialog.waitFor({state:'hidden'});
  await p.setViewportSize({width:320,height:568});
  await button('Nova encomenda').tap();
  await checkCounterSheet(p);
  const namePad = p.locator('#counterNamePad canvas');
  assert.ok((await namePad.boundingBox()).height >= 56,'Área de escrita do nome no telemóvel');
  await namePad.tap({position:{x:22,y:22}});
  assert.ok(await p.locator('#counterNamePad button').isEnabled());
  const writtenName = await namePad.evaluate(canvas=>canvas.toDataURL());
  const sheetTime = p.getByLabel('Hora de levantamento');
  await sheetTime.fill('17:45');
  const orderPad = p.locator('#counterOrderPad canvas');
  const orderUndo = p.locator('#counterOrderPad .pad-undo');
  const savedDrawing = () => p.evaluate(() => {
   const key = Object.keys(localStorage).find(name=>name.endsWith('-Folha'));
   return JSON.parse(localStorage.getItem(key)).drawing;
  });
  await orderPad.tap({position:{x:38,y:35}});
  const firstStroke = await savedDrawing();
  const initialHeight = await orderPad.evaluate(c=>c.height);
  await dialog.evaluate(el=>el.scrollTop=el.scrollHeight);
  await orderPad.tap({position:{x:56,y:Math.floor((await orderPad.boundingBox()).height)-10}});
  const expandedHeight = await orderPad.evaluate(c=>c.height);
  assert.ok(expandedHeight>initialHeight,'A folha cresce ao escrever perto do limite');
  const backToDrawing = button('Voltar aos Post its');
  const catalog = button('Usar catálogo');
  const actionStyle = action => action.evaluate(el=>{
   const style = getComputedStyle(el);
   return [style.color,style.textDecorationLine,style.backgroundColor];
  });
  const catalogStyle = await actionStyle(catalog);
  const catalogLeft = (await catalog.boundingBox()).x;
  const switchBackAndResume = async () => {
   await dialog.evaluate(el=>el.scrollTop=el.scrollHeight);
   assert.equal(await dialog.locator('.modal-head').getByText('Voltar aos Post its',{exact:true}).count(),0);
   assert.deepEqual(await actionStyle(backToDrawing),catalogStyle);
   const backBox = await backToDrawing.boundingBox();
   const bottomGap = p.viewportSize().height-backBox.y-backBox.height;
   assert.ok(Math.abs(backBox.x-catalogLeft)<=4,'O regresso deve alinhar à esquerda com Usar catálogo');
   assert.ok(backBox.height>=56 && bottomGap>=-1 && bottomGap<=48,'O regresso deve ficar no fundo do ecrã');
   await backToDrawing.tap();
   assert.equal(await sheetTime.inputValue(),'17:45');
   for (const id of ['counterNamePad','counterOrderPad']) assert.ok(await p.locator('#'+id+' button').isEnabled());
   await p.waitForFunction(()=>['counterNamePad','counterOrderPad'].every(id=>{
    const c=document.querySelector('#'+id+' canvas');
    return c?.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3 && v>0);
   }));
   await catalog.tap();
  };
  await checkLayout(p,'Folha de balcão');
  await catalog.tap();
  // Com o nome já escrito nos Post its não deve ser necessário introduzi-lo outra vez.
  const families = dialog.getByRole('group',{name:'Famílias',exact:true});
  await families.waitFor();
  for (const name of ['Peixe Fresco','Marisco Fresco','Marisco Cozido','Barcas','Congelados']) {
   const family = families.getByRole('button',{name,exact:true});
   assert.ok((await family.boundingBox()).height>=56,name);
  }
  await checkLayout(p,'Famílias no catálogo');
  await families.getByRole('button',{name:'Peixe Fresco',exact:true}).tap();
  await checkLayout(p,'Peixe Fresco no catálogo');
  await button('Robalo').tap();
  const quantity = p.getByLabel('Número de peixes');
  await quantity.fill('4');
  assert.ok(await quantity.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16),'Tamanho do campo numérico no telemóvel');
  for(const label of ['Filetes','Para forno']){
   const chip=button(label);
   const rect=await chip.boundingBox();
   assert.ok(rect && rect.height>=56 && rect.x>=0 && rect.x+rect.width<=p.viewportSize().width,label);
   await chip.tap();
   assert.equal(await chip.getAttribute('aria-pressed'),'true');
  }
  await checkLayout(p,'Atalhos de preparação do peixe');
  await switchBackAndResume();
  assert.equal(await quantity.inputValue(),'4');
  for(const label of ['Filetes','Para forno'])assert.equal(await button(label).getAttribute('aria-pressed'),'true');
  await button('Continuar').tap();
  const namePreview = dialog.locator('#sheetCatalog img.name-drawing:visible').first();
  assert.equal(await namePreview.getAttribute('src'),writtenName);
  await checkLayout(p,'Catálogo');
  await switchBackAndResume();
  assert.equal(await namePreview.getAttribute('src'),writtenName);
  assert.equal(await dialog.locator('.quick-summary-lines li').count(),1);

  // Corrigir o nome carregado como imagem sem perder os traços do pedido.
  await button('Alterar nome').tap();
  const newNamePad = dialog.locator('#catalogNamePad canvas');
  await button('Limpar nome').tap();
  assert.equal(await newNamePad.evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(Boolean)),false);
  await newNamePad.tap({position:{x:72,y:25}});
  const corrected = await newNamePad.evaluate(c=>c.toDataURL());
  assert.notEqual(corrected,writtenName);
  await button('Continuar').tap();
  assert.equal(await namePreview.getAttribute('src'),corrected);
  await backToDrawing.tap();
  assert.ok(await orderPad.evaluate(c=>c.height)>=expandedHeight);
  await orderUndo.tap();
  assert.equal(await savedDrawing(),firstStroke,'Desfazer só retira o segundo traço');
  await orderUndo.tap();
  assert.equal(await savedDrawing(),'');
  assert.ok(await orderUndo.isDisabled());
  await catalog.tap();
  assert.equal(await namePreview.getAttribute('src'),corrected);
  assert.equal(await dialog.locator('.quick-summary-lines li').count(),1);
  await close();

  await nav('Histórico').tap();
  const row = p.locator('.table-row[data-detail]').first();
  await row.waitFor();
  const history = await row.innerText();
  for (const text of [fixture.customer_name,'19:30','Por preparar','Peixe-Marisco','Barcas']) {
   assert.ok(history.includes(text),'Histórico em telemóvel sem '+text);
  }
  await checkLayout(p,'Histórico');
  await button('Nova encomenda').tap();
  await dialog.locator('#qOrderForm').waitFor();
  assert.ok(await backToDrawing.isHidden());
  await close();
  await row.tap();
  await dialog.getByText('Estado da encomenda completa').waitFor();
  await checkLayout(p,'Detalhe da encomenda');
  await close();

  await nav('Cliente').tap();
  const next = () => dialog.getByRole('button',{name:'Continuar',exact:true}).tap();
  await next();
  await button('Refeição').tap();
  await next();
  await button('Barca grande').tap();
  assert.equal(await p.getByRole('slider',{name:'Ajustar valor da barca'}).inputValue(),'200');
  await checkLayout(p,'Escolha da barca');
  await next();
  const phone = p.getByLabel('Telemóvel (opcional)');
  await phone.fill('912345678');
  // A smaller visible height checks scrolling to actions while editing the last fields.
  await p.setViewportSize({width:320,height:380});
  await checkLayout(p,'Contacto e horário');
  await close();
  console.log('PASS: login, navegação, filtros de ecrã inteiro, folha manuscrita, catálogo, histórico e questionário em telemóvel tátil');
 } finally {
  await context.close();
 }
};
