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
  // Some mobile browsers can only offer the app's focused layout.
  await p.evaluate(()=>{document.documentElement.requestFullscreen=undefined;});
  await button('Modo posto em ecrã inteiro').tap();
  assert.ok(await nav('Histórico').isHidden());
  const exitFocus=button('Sair do modo posto');
  assert.ok((await exitFocus.boundingBox()).height>=56);
  assert.ok(await p.locator('.queuehead [data-today]').isVisible());
  assert.ok(await p.locator('.queuehead [data-clock]').isVisible());
  const calendar=p.getByLabel('Dia das encomendas');
  await calendar.fill('2028-09-24');
  assert.equal(await calendar.inputValue(),'2028-09-24');
  await button('Hoje').tap();
  assert.equal(await button('Hoje').getAttribute('aria-pressed'),'true');
  assert.ok(await button('Nova encomenda').isHidden());
  await checkLayout(p,'Fila em ecrã inteiro a 320 px');
  await context.setOffline(true);
  await p.locator('.queuehead .sync.off svg').waitFor();
  await context.setOffline(false);
  await p.locator('.queuehead .sync:not(.off) svg').waitFor();
  await button('Sair do modo posto').tap();
  await button('Nova encomenda').tap();
  const namePad = p.locator('#counterNamePad canvas');
  assert.ok((await namePad.boundingBox()).height >= 56,'Área de escrita do nome no telemóvel');
  await namePad.tap({position:{x:22,y:22}});
  assert.ok(await p.locator('#counterNamePad button').isEnabled());
  await checkLayout(p,'Folha de balcão');
  await button('Usar catálogo').tap();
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
  await button('Continuar').tap();
  await p.getByLabel('Nome do cliente ou restaurante').fill('Balcão');
  await checkLayout(p,'Catálogo');
  await close();

  await nav('Histórico').tap();
  const row = p.locator('.table-row[data-detail]').first();
  await row.waitFor();
  const history = await row.innerText();
  for (const text of [fixture.customer_name,'19:30','Por preparar','Peixe-Marisco','Barcas']) {
   assert.ok(history.includes(text),'Histórico em telemóvel sem '+text);
  }
  await checkLayout(p,'Histórico');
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
  console.log('PASS: login, navegação, folha manuscrita, catálogo, histórico e questionário em telemóvel tátil');
 } finally {
  await context.close();
 }
};
