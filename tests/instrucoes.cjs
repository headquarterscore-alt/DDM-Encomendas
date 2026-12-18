const assert=require("node:assert/strict");
const {prepareSession}=require("./auth.cjs");

module.exports=async function testItemDrawings(browser,url,base){
 const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844},serviceWorkers:"block"});
 try{
  await prepareSession(context);
  const rows=[],calls=[];
  await context.route(base+"/**",route=>{
   const request=route.request(),path=new URL(request.url()).pathname;
   if(path.endsWith("/orders"))return route.fulfill({json:rows});
   if(!path.includes("/rpc/create_order"))return route.fulfill({json:[]});
   const {payload}=request.postDataJSON();
   calls.push({path,payload});
   if(calls.length===1)return route.fulfill({status:404,json:{code:"PGRST202"}});
   rows.push({...payload,id:"teste",ref:"TESTE",status:"ativa",
    order_items:payload.items.map((item,position)=>({...item,position})),
    station_tasks:[{station:"bancada",status:"por_iniciar",version:0}]});
   return route.fulfill({json:{id:"teste"}});
  });
  const page=await context.newPage();
  const tap=name=>page.getByRole("button",{name,exact:true}).tap();
  const canvas=page.locator("#itemDrawing canvas");
  const png=()=>canvas.evaluate(el=>el.toDataURL());
  await page.goto(url+"/#encomendas/bancada");
  await tap("Nova encomenda");await tap("Usar teclado");
  await page.locator("#counterName").fill("Rita");
  await tap("Usar catálogo");await tap("Peixe Fresco");await tap("Robalo");
  await tap("Cx");await tap("2");await tap("0,8–1");
  await tap("Com escama");await tap("Mar");await tap("Desenhar instruções");
  await canvas.tap({position:{x:50,y:45}});
  const image=await png();
  await canvas.tap({position:{x:150,y:50}});
  await tap("Desfazer traço das instruções");
  assert.equal(await png(),image);
  await page.reload();await tap("Nova encomenda");await tap("Usar catálogo");
  await page.waitForFunction(src=>document.querySelector("#itemDrawing canvas")?.toDataURL()===src,image);
  await tap("Adicionar à encomenda");
  await tap("Marisco Fresco");await tap("Gamba da costa");await tap("3");
  await tap("Continuar");
  const lines=page.locator(".quick-summary-lines li");
  assert.equal(await lines.first().locator("img").getAttribute("src"),image);
  assert.equal(await lines.last().locator("img").count(),0);
  await page.locator('[data-qf="o.time"]').fill("23:59");
  await tap("Confirmar encomenda");
  await page.getByText(/ainda não está preparada para receber desenhos/).waitFor();
  assert.equal(await lines.first().locator("img").getAttribute("src"),image);
  await tap("Confirmar encomenda");
  await tap("Concluir");
  assert.equal(calls.length,2);
  assert.ok(calls.every(call=>call.path.endsWith("/rpc/create_order_with_drawings")));
  assert.equal(calls[0].payload.client_token,calls[1].payload.client_token);
  const [fish,prawn]=calls[1].payload.items;
  assert.equal(fish.instruction_drawing,image);
  assert.equal(fish.quantity,2);
  assert.equal(fish.unit,"un");
  assert.equal(prawn.instruction_drawing,undefined);
  const products=page.locator('[data-order="teste"] .ticket-product');
  assert.match(await products.first().innerText(),/2 caixas[\s\S]*0,8–1 kg por caixa[\s\S]*Com escama[\s\S]*Mar/);
  assert.equal(await products.last().locator("img").count(),0);
  await tap("Ampliar instruções de Robalo");
  assert.equal(await page.locator(".sheet-reader img").getAttribute("src"),image);
 }finally{await context.close();}
};
