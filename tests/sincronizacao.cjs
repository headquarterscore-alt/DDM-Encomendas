// npm run test:sync — Chrome, três sessões independentes e uma única loja fictícia.
const assert = require('node:assert/strict');
const {createServer} = require('node:http');
const {readFileSync, mkdirSync} = require('node:fs');
const {resolve} = require('node:path');
const {setTimeout: wait} = require('node:timers/promises');
const {chromium} = require('playwright');
const {prepareSession} = require('./auth.cjs');
const {loja, id} = require('./loja-simulada.cjs');

const root = resolve(__dirname, '..');
const api = readFileSync(resolve(root, 'src/app.js'), 'utf8').match(/const base="([^"]+)"/)[1];
const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Lisbon'}).format(new Date());
const shop = loja(day);
const errors = [];
const button = (page, name) => page.getByRole('button', {name, exact:true});
const card = (page, n) => page.locator('[data-order="'+id(n)+'"]');
const server = createServer((req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1);
  const mime = {html:'text/html', js:'text/javascript', png:'image/png', webmanifest:'application/manifest+json'};
  if (/^[\w.-]+\.(html|js|png|webmanifest)$/.test(file)) {
    try {
      res.setHeader('Content-Type', mime[file.split('.').at(-1)]);
      return res.end(readFileSync(resolve(root, 'dist', file)));
    } catch { /* 404 */ }
  }
  res.writeHead(404).end();
});

async function openDevice(browser, device, station) {
  const phone = device === 'telemóvel';
  const context = await browser.newContext({
    viewport:phone ? {width:390,height:844} : {width:1440,height:900},
    isMobile:phone, hasTouch:true, timezoneId:'Europe/Lisbon'
  });
  await prepareSession(context);
  const local = 'http://127.0.0.1:'+server.address().port;
  let offline = false;
  async function setOffline(value) {
    // O Playwright consegue responder a pedidos intercetados mesmo sem rede.
    offline = value;
    await context.setOffline(value);
  }
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === local) return route.continue();
    if (offline) return route.abort('internetdisconnected');
    try {
      assert.equal(url.origin, api);
      return await shop.respond(route, device);
    } catch (error) {
      errors.push(error);
      await route.abort().catch(()=>{});
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error));
  await page.goto(local+'/#encomendas/'+station);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.locator('.sync').filter({hasText:'Ligado'}).waitFor();
  return {page, device, station, setOffline};
}

async function checkQueue({page, station}, count) {
  const expected = shop.rows.filter(row => row.status === 'ativa' &&
    row.station_tasks.some(task => task.station === station)).map(row => row.id);
  assert.equal(expected.length, count);
  await page.waitForFunction(n => document.querySelectorAll('[data-order]').length === n, count);
  const shown = await page.locator('[data-order]').evaluateAll(cards => cards.map(c => c.dataset.order));
  assert.deepEqual(shown.sort(), expected.sort(), 'Cartões em falta, trocados ou repetidos em '+station);
}

async function measurePolling(devices) {
  // Três leituras completas sem intervenção, incluindo a página vazia após a 100.ª linha.
  const start = shop.reads.length;
  const reads = device => shop.reads.slice(start).filter(r => r.device === device);
  const cycles = device => reads(device).filter(r => r.cursor === 'gt.'+id(100));
  for (let i=0; i<160 && devices.some(d => cycles(d.device).length < 3); i++) await wait(100);
  for (const {device} of devices) {
    const ends = cycles(device);
    assert.ok(ends.length >= 3, 'Faltou a leitura da segunda página em '+device);
    const sample = reads(device).filter(r => r.at > ends[0].at && r.at <= ends[2].at);
    assert.deepEqual(sample.filter(r => r.path === 'orders').map(r => r.count), [100,0,100,0]);
    assert.equal(sample.filter(r => r.path === 'sms_inbox').length, 2);
    const perCycle = key => sample.reduce((sum,r) => sum+r[key], 0)/2;
    console.log(device, {intervaloMs:(ends[2].at-ends[0].at)/2, leituras:sample.length/2,
      bytesJSON:perCycle('bytes'), bytesGzipEstimados:perCycle('gzip')});
  }
}

async function submitMixed(page, name) {
  const tap = label => button(page, label).tap();
  await tap('Nova encomenda');
  await tap('Usar catálogo');
  await tap('Robalo');
  await page.getByLabel('Número de peixes').fill('4');
  await page.getByLabel('Peso aproximado por peixe (kg)').fill('1');
  await tap('Filetes');
  await tap('Adicionar à encomenda');
  await page.locator('#qItemForm .quick-catalog summary').tap();
  await page.locator('[data-qcategory="0"]').tap();
  await page.locator('[data-qproduct="bm"]').tap();
  await page.getByLabel('Pessoas por barca').fill('6');
  await page.locator('[data-qf="i.budget"]').fill('120');
  await tap('Continuar');
  await page.getByLabel('Nome do cliente ou restaurante').fill(name);
  await page.getByLabel('Dia', {exact:true}).fill(day);
  await page.getByLabel('Hora pretendida').fill('18:30');
  await page.getByLabel('Encomenda prioritária').check();
  await page.locator('#qOrderForm').evaluate(form => {
    form.addEventListener('submit', () => { window.submittedAt = Date.now(); }, {capture:true, once:true});
  });
  await tap('Confirmar encomenda');
  await tap('Concluir');
  return page.evaluate(()=>window.submittedAt);
}

async function received(page, number) {
  const ticket = card(page, number);
  // Medir no primeiro fotograma com o cartão, sem a espera progressiva do Playwright.
  const arrival = await page.waitForFunction(key => {
    const node = document.querySelector('[data-order="'+key+'"]');
    return node?.getClientRects().length && Date.now();
  }, id(number));
  const at = await arrival.jsonValue();
  assert.equal(await ticket.count(), 1);
  const text = await ticket.locator('.ticket-products').innerText();
  if (await ticket.evaluate(el => el.classList.contains('barcas-ticket'))) {
    assert.match(text, /120 €[\s\S]*Barca média[\s\S]*6 pessoas/);
    assert.doesNotMatch(text, /Robalo/);
  } else {
    assert.match(text, /Robalo[\s\S]*4 peças[\s\S]*1 kg por peça[\s\S]*Em filetes/);
    assert.doesNotMatch(text, /Barca média/);
  }
  return at;
}

async function run(browser) {
  const devices = await Promise.all([
    openDevice(browser,'telemóvel','bancada'), openDevice(browser,'Peixe-Marisco','bancada'),
    openDevice(browser,'Barcas','barcas')
  ]);
  const [phone, fish, boats] = devices.map(d => d.page);
  const queues = count => Promise.all(devices.map(d => checkQueue(d, count)));
  await queues(60);
  await Promise.all(devices.map(({page}) => button(page, 'Todos os dias').tap()));
  await Promise.all(devices.map(({page}) => page.locator('.ticket-deadline time').first().waitFor()));
  await queues(60);
  await measurePolling(devices);

  // Variar o momento da confirmação dentro do intervalo de atualização.
  await wait(Number(process.env.DDM_PAUSE_MS || 0));
  const [confirmed, ...arrivals] = await Promise.all([
    submitMixed(phone, 'Mar Azul'), received(fish,101), received(boats,101)
  ]);
  const online = arrivals.map(t => t-confirmed);
  assert.ok(online.every(t => t >= 0));
  console.log('Confirmação → cartão na fila (ms)', {peixe:online[0], barcas:online[1]});
  await queues(61);
  assert.equal(shop.attempts.length, 1);
  if (process.argv.includes('--capturas')) {
    const dir = resolve(root, 'docs/sincronizacao');
    mkdirSync(dir, {recursive:true});
    for (const [index, page] of [phone, fish, boats].entries()) {
      await page.screenshot({path:resolve(dir, ['telemovel','peixe','barcas'][index]+'.png')});
    }
  }

  await card(boats,101).locator('[data-advance]').tap();
  await card(boats,101).locator('.awaiting').waitFor();
  await card(fish,101).locator('.other-station').filter({hasText:'Pronta'}).waitFor();
  assert.ok(await card(fish,101).locator('[data-advance]').isEnabled());
  for (const {page} of devices) assert.equal(await card(page,101).locator('[data-handoff]').count(), 0);
  // Barcas fica sem ligação enquanto Peixe-Marisco termina.
  await devices[2].setOffline(true);
  await boats.locator('.sync').filter({hasText:'Sem ligação'}).waitFor();
  await card(fish,101).locator('[data-advance]').tap();
  await Promise.all([phone,fish].map(page => card(page,101).locator('[data-handoff]').waitFor()));
  assert.equal(await card(boats,101).locator('[data-handoff]').count(), 0);
  await devices[2].setOffline(false);
  await card(boats,101).locator('[data-handoff]').waitFor();
  await boats.locator('.sync').filter({hasText:'Ligado'}).waitFor();
  await card(phone,101).locator('[data-handoff]').tap();
  await Promise.all([fish,boats].map(page => card(page,101).waitFor({state:'detached'})));
  assert.equal(shop.rows[100].status, 'entregue');
  console.log('PASS: levantamento disponível só depois de ambos os postos terminarem.');

  await devices[0].setOffline(true);
  await phone.locator('.sync').filter({hasText:'Sem ligação'}).waitFor();
  await submitMixed(phone, 'Casa da Ria');
  const pending = phone.locator('#pendingOrders summary').filter({hasText:'1 por enviar'});
  await pending.waitFor();
  await phone.reload();
  await pending.waitFor();
  assert.equal(shop.attempts.length, 1, 'Nenhum envio adicional sem rede');
  const start = Date.now();
  const [peixe, barcas, ack] = await Promise.all([
    received(fish,102), received(boats,102),
    phone.waitForFunction(()=>document.querySelector('#pendingOrders').hidden && Date.now(), null,
      {timeout:25000}).then(handle=>handle.jsonValue()),
    devices[0].setOffline(false)
  ]);
  console.log('Reconexão → cartão na fila (ms)', {peixe:peixe-start, barcas:barcas-start, confirmado:ack-start});
  await queues(61);
  assert.equal(shop.rows.length,102);
  assert.deepEqual(shop.attempts.map(a=>a.id), [id(101),id(102),id(102)]);
  assert.equal(shop.attempts[1].token, shop.attempts[2].token);
  assert.deepEqual(errors, []);
  console.log('PASS: 100 iniciais, 1 mista entregue, 1 mista recuperada após resposta perdida, sem duplicados.');
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.DDM_BROWSER, headless:true,
      args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    await run(browser);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error, errors); process.exitCode = 1; });
