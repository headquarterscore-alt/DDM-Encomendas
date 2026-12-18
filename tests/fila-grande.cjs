const assert = require('node:assert/strict');
const {fixtureSession,prepareSession} = require('./auth.cjs');

const today='2026-03-16',tomorrow='2026-03-17';
function orders(station,day){
 return Array.from({length:13},(_,index)=>{
  const id=station+'-'+day+'-'+index;
  const ready=day===tomorrow ? index<12 : index===12;
  return {
   id,ref:'TESTE-'+index,business_date:day,scheduled_time:'15:00',
   customer_name:index%2?'Casa da Ria':'Restaurante da Praia dos Pescadores',customer_type:'restaurante',
   source:'equipa',fulfilment:'recolha',priority:'normal',status:'ativa',history_version:0,
   station_tasks:[{id,station,status:ready?'pronta':'por_iniciar',version:0}],
   order_items:station==='barcas'
    ? [{position:0,category:'barcas',product:'Barca média',quantity:1,unit:'un',budget:120,people:6}]
    : [{position:0,category:'peixe_fresco',product:'Robalo',quantity:4,unit:'un'},
       {position:1,category:'marisco_fresco',product:'Gamba da costa',quantity:2,unit:'kg'}]
  };
 });
}

module.exports = async function testWideQueue(browser,url,base){
 const context=await browser.newContext({hasTouch:true,serviceWorkers:'block',timezoneId:'Europe/Lisbon'});
 try{
  await prepareSession(context,fixtureSession(Date.parse('2026-03-18T12:00:00Z')/1000));
  await context.route(base+'/**',route=>{
   const endpoint=new URL(route.request().url());
   const day=endpoint.searchParams.get('business_date')?.slice(3);
   return route.fulfill({json:endpoint.pathname.endsWith('/orders') && [today,tomorrow].includes(day)
    ? [...orders('bancada',day),...orders('barcas',day)] : []});
  });
  const page=await context.newPage();
  await page.clock.setFixedTime(new Date(today+'T10:00:00Z'));
  const button=name=>page.getByRole('button',{name,exact:true});
  const cards=page.locator('[data-order]');
  async function checkLayout(station,day,action){
   await page.locator('[data-order="'+station+'-'+day+'-0"]').waitFor();
   assert.equal(await cards.count(),12);
   const actions=cards.getByRole('button',{name:action,exact:true});
   assert.equal(await actions.count(),12);
   for(const [width,expected] of [[1024,3],[1280,4],[1366,4],[1440,4],[1920,5],[2560,7]]){
    await page.setViewportSize({width,height:width===1024?768:Math.round(width*9/16)});
    const label=station+' '+action+' a '+width+' px';
    const boxes=await cards.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().toJSON()));
    const columns=boxes.filter(box=>Math.abs(box.top-boxes[0].top)<1).length;
    assert.equal(columns,expected,label);
    if(width===1024){
     const stations=await page.locator('.stations').boundingBox();
     const plus=await page.locator('.new-order').boundingBox();
     assert.ok(Math.abs(stations.y+stations.height/2-plus.y-plus.height/2)<2,'Postos e + na mesma linha');
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label);
    for(const [index,box] of boxes.entries()){
     assert.ok(box.left>=0 && box.right<=width && box.width>0,label);
     assert.ok(boxes.slice(0,index).every(other=>other.right<=box.left || other.left>=box.right ||
      other.bottom<=box.top || other.top>=box.bottom),'Cartões sobrepostos em '+label);
    }
    assert.ok(await actions.evaluateAll(nodes=>nodes.every(node=>node.getBoundingClientRect().height>=56)),label);
   }
  }
  await page.goto(url+'/#encomendas/bancada');
  await button('Por preparar').tap();
  await checkLayout('bancada',today,'Pronta');
  await page.locator('[data-station="barcas"]').tap();
  await checkLayout('barcas',today,'Pronta');
  await button('Amanhã').tap();
  await button('Prontas').tap();
  await checkLayout('barcas',tomorrow,'Confirmar levantamento');
  await page.locator('[data-station="bancada"]').tap();
  await checkLayout('bancada',tomorrow,'Confirmar levantamento');
 }finally{await context.close();}
};
