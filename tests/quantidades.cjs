const assert = require('node:assert/strict');
const {prepareSession} = require('./auth.cjs');

module.exports = async function testQuantities(browser,url,base){
 for(const viewport of [{width:320,height:680},{width:390,height:844},{width:1280,height:720},{width:1366,height:768}]){
  const context=await browser.newContext({viewport,hasTouch:true,serviceWorkers:'block'});
  try{
   await prepareSession(context);
   await context.route(base+'/**',route=>route.fulfill({json:[]}));
   const page=await context.newPage();
   const tap=name=>page.getByRole('button',{name,exact:true}).tap();
   const input=key=>page.locator(`#qItemForm [data-qf="i.${key}"]`);
   const selected=key=>page.locator(`[data-qamount="i.${key}"][aria-pressed="true"]`);
   async function check(key,value){
    assert.equal(await input(key).inputValue(),String(value));
    assert.equal(await selected(key).count(),1);
    assert.equal(await selected(key).getAttribute('value'),String(value));
   }
   async function choose(key,value){
    const option=page.locator(`[data-qamount="i.${key}"][value="${value}"]`);
    const box=await option.boundingBox();
    assert.ok(box.height>=56 && box.x>=0 && box.x+box.width<=viewport.width+1,'Atalho acessível por toque');
    await option.tap();
    assert.equal(await page.locator('input:focus').count(),0,'O atalho não abre o teclado');
    await check(key,value);
   }

   await page.goto(url+'/#encomendas/bancada');
   await tap('Nova encomenda');
   await tap('Usar teclado');
   await page.locator('#counterName').fill('Rita');
   await tap('Usar catálogo');
   await tap('Peixe Fresco');
   await tap('Robalo');
   const add=page.getByRole('button',{name:'Adicionar à encomenda',exact:true});
   const footer=page.locator('#sheetCatalog .counter-footer');
   const box=await add.boundingBox();
   assert.ok(box.y+box.height<=(await footer.boundingBox()).y,'O rodapé não tapa a ação de adicionar');
   assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
   await choose('qty',4);
   await choose('qty',4);
   const band=value=>page.locator('[data-band="'+value+'"]');
   await band('0,5').tap();
   await page.reload();
   await tap('Nova encomenda');
   await tap('Usar catálogo');
   await check('qty',4);
   assert.equal(await band('0,5').getAttribute('aria-pressed'),'true');

   await band('Outro').tap();
   const range=page.getByRole('slider');
   await range.press('ArrowRight');
   assert.equal(await input('weight').inputValue(),'0.6');
   await input('weight').fill('0.85');
   assert.equal(await input('weight').inputValue(),'0.85');
   assert.equal(await band('Outro').getAttribute('aria-pressed'),'true');
   await check('qty',4);
   await input('weight').fill('1');
   await tap('Adicionar à encomenda');
   await tap('Marisco Fresco');
   await tap('Gamba da costa');
   assert.equal(await page.locator('[data-qamount="i.weight"]').count(),0);
   await choose('qty',2);
   await tap('Continuar');

   const lines=page.locator('.quick-summary-lines li');
   assert.equal(await lines.count(),2);
   assert.match(await lines.nth(0).innerText(),/Robalo\s*4 peças · ≈ 1 kg por peça/);
   assert.match(await lines.nth(1).innerText(),/Gamba da costa\s*2 kg/);

   await tap('Editar artigos');
   await page.locator('[data-qedit="0"]').tap();
   await check('qty',4);
   assert.equal(await input('weight').inputValue(),'1');
   await tap('Ao quilo');
   assert.equal(await input('weight').count(),0);
   assert.equal(await range.getAttribute('step'),'0.1');
   await range.press('ArrowUp');
   assert.equal(await input('qty').inputValue(),'1.1');
   const increments=page.locator('[data-weight-step]:visible');
   assert.equal(await increments.count(),viewport.width>690?6:0);
   if(viewport.width>690){
    for(const delta of [0.5,1,2,-0.5,-1,-2]){
     const before=Number(await input('qty').inputValue());
     await page.locator('[data-weight-step="'+delta+'"]').tap();
     assert.equal(await input('qty').inputValue(),String(Math.round((before+delta)*10)/10));
    }
   }
   await range.press('Home');
   for(let i=0;i<4;i++)await range.press('ArrowRight');
   assert.equal(await input('qty').inputValue(),'0.5');
   await tap('Guardar artigo');
   await tap('Marisco Cozido');
   await tap('Sapateira cozida');
   assert.equal(await page.locator('[data-qamount][value="0.5"]').count(),0);
   await input('qty').fill('1.5');
   assert.ok(await input('qty').evaluate(el=>el.validity.stepMismatch),'As unidades exigem números inteiros');
   await choose('qty',3);
   await tap('Continuar');
   assert.match(await lines.nth(0).innerText(),/Robalo\s*0,5 kg/);
   assert.match(await lines.nth(1).innerText(),/Gamba da costa\s*2 kg/);
   assert.match(await lines.nth(2).innerText(),/Sapateira cozida\s*3 un/);
  }finally{await context.close();}
 }
};
