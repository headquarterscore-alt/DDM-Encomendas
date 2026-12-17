const assert=require('node:assert/strict');
const {prepareSession}=require('./auth.cjs');

module.exports=async function testLastSheet(browser,url,base){
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true});
 try{
  await prepareSession(context);
  const page=await context.newPage();
  const drawings=await page.evaluate(()=>[1,2,3].map(mark=>{
   const canvas=document.createElement('canvas');canvas.width=900;canvas.height=100;
   const ctx=canvas.getContext('2d');ctx.fillRect(20*mark,20,8,8);
   return canvas.toDataURL('image/png');
  }));
  const restaurants=['Mar Azul','Mar Azul','Cais da Vila','Pérola da Ria'];
  const clients=['Ana','Marta','Rui','ddm-ink:'+drawings[2].split(',')[1]];
  const contacts=[...restaurants,...clients].map((name,i)=>({
   contact_id:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),
   kind:i<restaurants.length?'restaurante':'particular',name
  }));
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon'}).format(new Date());
  const nextDay=new Date(today+'T12:00:00Z');nextDay.setUTCDate(nextDay.getUTCDate()+1);
  const tomorrow=nextDay.toISOString().slice(0,10);
  const row=(n,contact,drawing,time,extra={})=>({
   id:'30000000-0000-4000-8000-'+String(n).padStart(12,'0'),ref:'F-'+n,client_token:'original-'+n,
   customer_type:'restaurante',customer_name:contact.name,counter_contact_id:contact.contact_id,
   counter_sheet:drawing,business_date:today,scheduled_time:time,counter_time_unset:false,
   status:'entregue',priority:'normal',fulfilment:'recolha',trashed_at:null,order_items:[],
   station_tasks:[{station:'bancada',status:'pronta',version:1}],...extra
  });
  const source=row(2,contacts[0],drawings[0],'14:00');
  const rows=[
   row(1,contacts[0],drawings[2],'11:00'),source,
   row(3,contacts[0],drawings[2],'16:00',{status:'cancelada'}),
   row(4,contacts[0],drawings[2],'17:00',{trashed_at:today+'T12:00:00Z'}),
   row(5,contacts[1],drawings[1],'18:00'),
   row(6,contacts[0],drawings[2],'19:00',{business_date:tomorrow})
  ];
  const sourceSnapshot=structuredClone(source),sent=[];
  let release,delay=false,fail=false;
  await context.route(base+'/**',async route=>{
   const endpoint=new URL(route.request().url()),q=endpoint.searchParams;
   if(endpoint.pathname.endsWith('/rpc/counter_contacts'))return route.fulfill({json:contacts});
   if(endpoint.pathname.endsWith('/rpc/create_counter_sheet')){
    const {payload}=route.request().postDataJSON();sent.push(payload);
    const created=row(7,contacts.find(c=>c.contact_id===payload.contact_id),payload.drawing,payload.time,
     {status:'ativa',business_date:payload.day,client_token:payload.client_token});
    rows.push(created);
    return route.fulfill({json:{id:created.id}});
   }
   if(!endpoint.pathname.endsWith('/orders'))return route.fulfill({json:[]});
   if(q.has('counter_contact_id')){
    if(delay){delay=false;await new Promise(r=>{release=r;});}
    if(fail){fail=false;return route.fulfill({status:503,json:{message:'Sem ligação de teste'}});}
    assert.equal(q.get('status'),'in.(ativa,entregue)');
    assert.equal(q.get('trashed_at'),'is.null');
    assert.equal(q.get('counter_sheet'),'not.is.null');
    assert.equal(q.get('business_date'),'lte.'+today);
    assert.equal(q.get('order'),'business_date.desc,counter_time_unset.asc,scheduled_time.desc,id.desc');
    assert.equal(q.get('limit'),'1');
    const matched=rows.filter(o=>'eq.'+o.counter_contact_id===q.get('counter_contact_id')&&
     !o.trashed_at&&o.status!=='cancelada'&&o.counter_sheet&&o.business_date<=today)
     .sort((a,b)=>b.business_date.localeCompare(a.business_date)||Number(a.counter_time_unset)-Number(b.counter_time_unset)||
      b.scheduled_time.localeCompare(a.scheduled_time)||b.id.localeCompare(a.id));
    return route.fulfill({json:matched.slice(0,1).map(o=>({counter_sheet:o.counter_sheet}))});
   }
   const result=rows.filter(o=>!o.trashed_at&&(!q.has('id')||'eq.'+o.id===q.get('id'))&&
    (!q.has('business_date')||'eq.'+o.business_date===q.get('business_date')));
   return route.fulfill({json:result});
  });

  const button=name=>page.getByRole('button',{name,exact:true});
  const copy=button('Usar última folha'),paper=page.locator('#counterOrderPad canvas');
  const currentDraft=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('-Folha')))));
  const waitDrawing=drawing=>page.waitForFunction(expected=>{
   const k=Object.keys(localStorage).find(k=>k.endsWith('-Folha'));
   return k&&JSON.parse(localStorage.getItem(k)).drawing===expected;
  },drawing);
  const startStroke=async()=>{
   await paper.scrollIntoViewIfNeeded();const b=await paper.boundingBox();
   await page.mouse.move(b.x+35,b.y+60);await page.mouse.down();
   await page.mouse.move(b.x+100,b.y+72,{steps:5});
  };
  const write=async()=>{await startStroke();await page.mouse.up();};
  const requestFor=i=>req=>new URL(req.url()).searchParams.get('counter_contact_id')==='eq.'+contacts[i].contact_id;
  await page.goto(url+'/#encomendas/bancada');await button('Nova encomenda').click();
  const form=page.locator('#counterForm');
  const all=form.locator('[data-pick-name]'),search=form.getByRole('searchbox',{name:'Pesquisar pelo nome'});
  const results=form.locator('[data-contact-results]');
  const contact=i=>results.locator('[data-contact="'+contacts[i].contact_id+'"]');
  const changeTo=async i=>{
   await button('Alterar contacto').click();await all.click();await contact(i).click();
  };
  await form.locator('[data-pick-name]:enabled').waitFor();
  assert.ok(await search.isHidden(),'a lista de contactos começa recolhida');
  assert.equal(await form.locator('[data-contact]:visible').count(),0,'o modo Cliente abre sem atalhos de contactos');
  await all.click();await results.getByRole('button',{name:'Nome manuscrito'}).waitFor();
  await search.fill('ddm');await results.getByText('Sem contactos com esse nome.').waitFor();
  assert.equal(await currentDraft(),null,'a pesquisa por si só não cria um rascunho');
  await search.fill('');await results.getByRole('button',{name:'Nome manuscrito'}).waitFor();
  await button('Restaurante').click();
  await all.click();await search.fill('PEROLA');
  assert.equal(await results.locator('button').count(),1);
  await results.getByRole('button',{name:'Pérola da Ria'}).click();
  assert.equal((await currentDraft()).contact,contacts[3].contact_id);
  await button('Alterar contacto').click();await all.click();await search.fill('mar azul');
  assert.equal(await results.getByRole('button',{name:'Mar Azul',exact:true}).count(),2);
  await contact(0).click();
  await page.getByLabel('Dia de levantamento').fill(tomorrow);
  await page.getByLabel('Hora de levantamento').fill('09:45');
  // An old drawing arriving late must not replace the open catalogue.
  delay=true;
  const copying=page.waitForRequest(requestFor(0));await copy.click();await copying;
  await button('Usar catálogo').click();
  const lateCopy=page.waitForResponse(res=>requestFor(0)(res.request()));release();await (await lateCopy).finished();
  await button('Voltar aos Post its').click();
  assert.equal((await currentDraft()).drawing,'');
  assert.equal(await page.getByLabel('Dia de levantamento').inputValue(),tomorrow);
  assert.ok(await copy.isEnabled());
  delay=true;
  const pending=page.waitForRequest(requestFor(0));await copy.click();await pending;
  await changeTo(1);
  const stale=page.waitForResponse(res=>requestFor(0)(res.request()));release();await stale;
  fail=true;
  const failed=page.waitForResponse(res=>res.status()===503&&requestFor(1)(res.request()));
  await copy.click();await failed;
  assert.equal((await currentDraft()).drawing,'');
  await copy.click();await waitDrawing(drawings[1]);
  await button('Retirar cópia').click();await waitDrawing('');
  await changeTo(0);

  delay=true;
  const writing=page.waitForRequest(requestFor(0));await copy.click();await writing;
  await startStroke();
  const late=page.waitForResponse(res=>requestFor(0)(res.request()));release();await (await late).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.mouse.up();
  const underway=(await currentDraft()).drawing;
  assert.ok(underway);assert.notEqual(underway,source.counter_sheet);
  assert.ok(!await copy.isVisible()||!await copy.isEnabled());
  await page.locator('#counterOrderPad button').click();await waitDrawing('');
  await copy.click();await waitDrawing(drawings[0]);
  await page.reload();await button('Nova encomenda').click();await waitDrawing(drawings[0]);
  await page.waitForFunction(()=>document.querySelector('#counterOrderPad canvas')?.getContext('2d').getImageData(22,22,1,1).data[3]===255);
  await write();assert.notEqual((await currentDraft()).drawing,drawings[0]);
  await page.locator('#counterOrderPad button').click();await waitDrawing(drawings[0]);
  await write();const copied=await currentDraft();
  assert.notEqual(copied.drawing,source.counter_sheet);
  assert.equal(await paper.evaluate(c=>c.getContext('2d').getImageData(22,22,1,1).data[3]),255);
  assert.equal(await page.getByLabel('Dia de levantamento').inputValue(),tomorrow);
  assert.equal(await page.getByLabel('Hora de levantamento').inputValue(),'09:45');
  assert.equal(sent.length,0);
  await button('Continuar').click();await form.waitFor({state:'hidden'});
  assert.equal(sent.length,1);assert.equal(sent[0].contact_id,contacts[0].contact_id);
  assert.equal(sent[0].client_token,copied.requestKey);assert.notEqual(sent[0].client_token,source.client_token);
  assert.equal(sent[0].day,tomorrow);assert.equal(sent[0].time,'09:45');
  assert.equal(sent[0].drawing,copied.drawing);assert.deepEqual(source,sourceSnapshot);
 }finally{await context.close();}
 console.log('PASS: reutilizar a última folha do contacto, proteger o desenho e guardar a cópia só no novo horário');
};
