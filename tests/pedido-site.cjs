const assert=require("node:assert/strict");

module.exports=async function testSiteOrder(browser,preview){
 const context=await browser.newContext({serviceWorkers:"block",viewport:{width:320,height:780},hasTouch:true});
 try{
  const fish=await context.newPage(),boats=await context.newPage();
  const url=new URL(preview);
  url.searchParams.set("site","teste");
  url.hash="encomendas/bancada";
  await fish.goto(url.href);
  const incoming=page=>page.locator(".incoming-card");
  const button=(within,name)=>within.getByRole("button",{name,exact:true});
  const request=incoming(fish);
  await request.waitFor();
  assert.equal(await request.locator(".incoming-meta span").innerText(),"Novo · Site");
  assert.equal(await request.locator("h3").innerText(),"Restaurante da Ria");
  assert.match(await request.innerText(),/18:30/);
  assert.deepEqual(await request.locator(".incoming-item strong").allTextContents(),["Robalo · 4 un.","Gamba da costa · 2 kg","Barca média · 1 un."]);
  assert.equal(await button(fish,"Simular SMS").count(),0);
  const simulate=button(fish,"Simular pedido do site");
  assert.ok(await simulate.isVisible());
  assert.ok(await fish.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"cabe no telemóvel");

  url.hash="encomendas/barcas";
  await boats.goto(url.href);
  const other=incoming(boats);
  await other.waitFor();
  const id=await request.getAttribute("data-incoming-id");
  assert.equal(await other.getAttribute("data-incoming-id"),id);
  await button(request,"Contactar").click();
  await other.getByText("Contacto simulado · Site",{exact:true}).waitFor();
  assert.ok(await button(other,"Contactar").isDisabled());
  // Both screens can see the same incoming ID; repeated acceptance creates a single order.
  await Promise.all([fish,boats].map(page=>page.evaluate(()=>{
   const accept=document.querySelector('[data-decision="accept"]');
   accept?.click();accept?.click();
  })));
  const ticket=page=>page.locator('[data-order="'+id+'"]');
  for(const page of [fish,boats]){
   await ticket(page).waitFor();
   assert.equal(await page.locator("[data-order]").count(),1);
   assert.equal(await incoming(page).count(),0);
   assert.ok(await ticket(page).getByText("Site",{exact:true}).isVisible());
  }
  const fishLines=ticket(fish).locator(".ticket-product");
  assert.deepEqual(await fishLines.locator("h4").allTextContents(),["Robalo","Gamba da costa"]);
  assert.match(await fishLines.nth(0).innerText(),/4\s+un\./);
  assert.match(await fishLines.nth(0).innerText(),/Em filetes/);
  assert.match(await fishLines.nth(1).innerText(),/2\s+kg/);
  assert.equal(await ticket(boats).locator("h4").innerText(),"Barca média");
  assert.match(await ticket(boats).innerText(),/120\s*€/);
  assert.match(await ticket(boats).innerText(),/6 pessoas/);

  await button(ticket(boats),"Pronta").click();
  await ticket(boats).locator(".awaiting").waitFor();
  assert.equal(await button(ticket(boats),"Confirmar levantamento").count(),0);
  await button(ticket(fish),"Pronta").click();
  for(const page of [fish,boats])await button(ticket(page),"Confirmar levantamento").waitFor();
  await button(ticket(fish),"Confirmar levantamento").click();
  await ticket(fish).getByText("Entregue",{exact:true}).waitFor();
  await boats.reload();
  await boats.getByText("Sem encomendas",{exact:true}).first().waitFor();
  assert.equal(await ticket(boats).count(),0);

  await simulate.click();
  await other.waitFor();
  await button(other,"Recusar").click();
  await request.waitFor({state:"hidden"});
  await fish.reload();
  await simulate.waitFor();
  assert.equal(await incoming(fish).count(),0);
  const history=fish.locator('[data-nav="historico"]');
  await history.click();
  await fish.locator('[data-detail="'+id+'"]').click();
  assert.match(await fish.locator("#dialog").innerText(),/TESTE-\d+ · SITE/i);
 }finally{await context.close();}
 console.log("PASS: pedido do site, contacto e recusa simulados, uma aceitação, três artigos e levantamento após os dois postos.");
};
