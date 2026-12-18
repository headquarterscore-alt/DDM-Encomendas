const assert = require('node:assert/strict');
const {prepareSession} = require('./auth.cjs');

async function checkSheet(page, minWidth) {
 const {width,height} = page.viewportSize();
 const size = width+'×'+height;
 const dialog = page.locator('#dialog[open]');
 const form = dialog.locator('#counterForm');
 await form.waitFor();
 const [box,name,paper] = await Promise.all([
  dialog, form.locator('#counterNamePad canvas'), form.locator('#counterOrderPad canvas')
 ].map(el=>el.boundingBox()));
 assert.ok(box.width>=width*minWidth, size+' · largura da folha');
 const nameHeight=width>=1200 && height>=640?104:78;
 assert.ok(name.height>=nameHeight && name.height<nameHeight+3, size+' · altura do campo manuscrito do nome');
 assert.ok(paper.width>=box.width*0.9 && paper.height>name.height*1.5, size+' · área útil do pedido');
 assert.ok(box.height>height-40,size+' · aproveitar a altura disponível');
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1), size+' · sem deslocação horizontal');
 const smallOrClipped = await form.locator('button:visible, .counter-schedule .field').evaluateAll((elements,dialogBox)=>
  elements.filter(el=>{
   const box=el.getBoundingClientRect();
   return box.width<56 || box.height<56 || box.left<0 || box.right>innerWidth+1 ||
    box.top<Math.max(0,dialogBox.y)-1 || box.bottom>Math.min(innerHeight,dialogBox.y+dialogBox.height)+1;
  }).map(el=>el.getAttribute('aria-label')||el.innerText),box
 );
 assert.deepEqual(smallOrClipped,[],size+' · controlos de 56 px e rodapé à vista');
}

async function drawPen(context,page,canvas) {
 const cdp = await context.newCDPSession(page);
 const box = await canvas.boundingBox();
 // Chromium envia eventos nativos com captura de ponteiro, tal como a caneta no posto.
 for(const [type,position] of [['mousePressed',0.2],['mouseMoved',0.8],['mouseReleased',0.8]]){
  await cdp.send('Input.dispatchMouseEvent',{
   type,pointerType:'pen',button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1,
   x:box.x+box.width*position,y:box.y+box.width*0.1
  });
 }
 await cdp.detach();
}

async function checkInk(canvas,secondStroke) {
 // A altura do papel pode mudar. As duas coordenadas do desenho seguem a largura.
 const {ink,error} = await canvas.evaluate(el=>{
  const ctx=el.getContext('2d');
  const mark=(x,y)=>ctx.getImageData(x*el.width-5,y*el.width-5,11,11).data.some((v,i)=>i%4===3 && v>0);
  const {width,height}=el.getBoundingClientRect();
  return {ink:[mark(0.2,0.1),mark(0.5,0.1),mark(0.8,0.1),mark(0.3,0.05)],error:Math.abs(height-width*el.height/el.width)};
 });
 assert.ok(error<=1,'Desenho sem deformação');
 assert.deepEqual(ink,[true,true,true,secondStroke],'Traço da caneta e ponto do dedo nas posições esperadas');
}

module.exports = async function testLargeSheet(browser,url,base) {
 const context = await browser.newContext({hasTouch:true,serviceWorkers:'block'});
 try {
  await prepareSession(context);
  await context.route(base+'/**',route=>route.fulfill({json:[]}));
  const page = await context.newPage();
  const button = name=>page.getByRole('button',{name,exact:true});
  await page.goto(url+'/#encomendas/bancada');
  await page.getByText('Ligado',{exact:true}).waitFor();
  async function openSheet(width,height,minWidth=0.8){
   await page.setViewportSize({width,height});
   await button('Nova encomenda').tap();
   await checkSheet(page,minWidth);
  }
  for(const size of [[1920,1080,0.65],[1280,720],[1024,768],[768,1024]]){
   await openSheet(...size);
   await button('Fechar').tap();
  }
  await openSheet(1366,768);
  await page.locator('#counterNamePad canvas').tap();
  const paper=page.locator('#counterOrderPad canvas');
  const undo=page.locator('#counterOrderPad .pad-undo');
  await drawPen(context,page,paper);
  await checkInk(paper,false);
  await page.setViewportSize({width:768,height:1024});
  await page.waitForFunction(()=>document.querySelector('#counterOrderPad canvas').getBoundingClientRect().height>550);
  await checkSheet(page,0.8);
  const {width}=await paper.boundingBox();
  await paper.tap({position:{x:width*0.3,y:width*0.05}});
  await checkInk(paper,true);
  await page.setViewportSize({width:1024,height:768});
  await page.waitForFunction(()=>document.querySelector('#counterOrderPad canvas').getBoundingClientRect().height<400);
  await checkSheet(page,0.8);
  await checkInk(paper,true);
  await button('Usar catálogo').tap();
  await page.getByRole('group',{name:'Famílias',exact:true}).waitFor();
  await button('Voltar aos Post its').tap();
  await undo.waitFor();
  await checkInk(paper,true);
  await undo.tap();
  await checkInk(paper,false);
  await undo.tap();
  assert.ok(await undo.isDisabled(),'Foram desfeitos exatamente dois traços');
 } finally {
  await context.close();
 }
};
