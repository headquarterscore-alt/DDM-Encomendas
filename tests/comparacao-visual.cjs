const assert = require("node:assert/strict");

module.exports = async function testLayoutComparison(browser, baseUrl) {
 const context = await browser.newContext({viewport:{width:320,height:740}, serviceWorkers:"allow"});
 try {
  const page = await context.newPage();
  const example = baseUrl + "/experimentar.html?dias=teste";
  await page.goto(example + "&visual=teste#encomendas/bancada");
  const choices = page.getByRole("group",{name:"Disposição da fila"});
  const current = choices.getByRole("button",{name:"Atual",exact:true});
  const compact = choices.getByRole("button",{name:"Compacta",exact:true});
  await choices.getByRole("button",{name:"Compacta",pressed:true}).waitFor();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
  await page.getByRole("button",{name:"Amanhã",exact:true}).click();
  const firstOrder = page.locator("[data-order]").first();
  await firstOrder.waitFor();
  const id = await firstOrder.getAttribute("data-order");
  const documentBefore = await page.evaluateHandle(()=>document);

  await current.click();
  assert.equal(await current.getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator("html").evaluate(el=>el.classList.contains("fila-compacta")),false);
  assert.equal(await firstOrder.getAttribute("data-order"),id);
  assert.equal(await page.getByRole("button",{name:"Amanhã",exact:true}).getAttribute("aria-pressed"),"true");
  assert.equal(await documentBefore.evaluate(original=>original===document),true);
  assert.equal(new URL(page.url()).searchParams.get("vista"),"atual");
  await context.setOffline(true);
  await page.reload();
  await choices.getByRole("button",{name:"Atual",pressed:true}).waitFor();
  await compact.click();
  assert.equal(await page.locator("html").evaluate(el=>el.classList.contains("fila-compacta")),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);

  await context.setOffline(false);
  await page.setViewportSize({width:1150,height:800});
  await page.locator('[data-nav="cliente"]').focus();
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("data-station"),"bancada");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").getAttribute("data-station"),"barcas");
  await page.goto(example+"#encomendas/barcas");
  await page.locator("[data-order]").first().waitFor();
  assert.equal(await choices.count(),0);

  const enter=page.getByRole("button",{name:"Modo posto em ecrã inteiro",exact:true});
  const banner=page.locator(".review-banner");
  const simulate=page.getByRole("button",{name:"Simular SMS",exact:true});
  await page.getByRole("button",{name:"Amanhã",exact:true}).click();
  const todayLabel=await page.locator("[data-today]").innerText();
  await enter.press("Enter");
  await page.waitForFunction(()=>Boolean(document.fullscreenElement));
  assert.ok(await simulate.isHidden());
  assert.ok(await banner.isHidden());
  assert.equal(await page.locator(".queuehead [data-today]").innerText(),todayLabel);
  assert.ok(await page.getByRole("button",{name:"Amanhã",pressed:true}).isVisible());
  assert.ok(await page.locator("[data-order]").first().isVisible());
  // Browser chrome leaves fullscreen through this same fullscreenchange event.
  await page.evaluate(()=>document.exitFullscreen());
  await enter.waitFor();
  assert.ok(await banner.isVisible());
  assert.ok(await simulate.isVisible());
  assert.ok(await page.locator('[data-station="barcas"][aria-pressed="true"]').isVisible());
 } finally {
  await context.close();
 }
};
