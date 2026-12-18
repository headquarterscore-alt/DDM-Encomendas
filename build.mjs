import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('.', import.meta.url));
const src = resolve(project, 'src');
const dist = resolve(project, 'dist');
const read = name => readFileSync(resolve(src, name), 'utf8');
const files = readdirSync(src, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => relative(src, resolve(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort();

rmSync(dist, { recursive: true, force: true });
cpSync(src, dist, { recursive: true });
const template = readFileSync(resolve(project, 'service-worker.template.js'), 'utf8');
// Both pages embed all their scripts and styles. Only the images and manifest
// need separate offline entries. Keep the source URLs available in dist.
const assets = files.filter(file => !/\.(?:html|css|js)$/.test(file));
const assetHash = createHash('sha256');
for (const file of assets) {
  assetHash.update(file).update('\0').update(readFileSync(resolve(src, file)));
}
const assetVersion = 'ddm-postos-assets-' + assetHash.digest('hex').slice(0, 14);
const hash = createHash('sha256').update(template).update(assetVersion);

// Fail the build instead of publishing a broken page when a marker is missing.
const must = (text, needle) => {
  if (!text.includes(needle)) throw new Error('Build interrompido: não encontrei ' + needle);
  return text;
};
const styles=['estilo.css','telemovel.css','mobile-forms.css','rececao-sms.css','fila-compacta.css'];
function inlineStyles(html){
 for(const file of styles){
  const tag='<link rel="stylesheet" href="./'+file+'">';
  html=must(html,tag).replace(tag,()=>'<style>'+read(file)+'</style>');
 }
 return html;
}
const layout = inlineStyles(must(read('index.html'),'./marca.png'));
let page = layout;
for (const file of ['app.js', 'install.js']) {
  const tag = '<script type="module" src="./' + file + '"></script>';
  must(page, tag);
  const script = file === 'app.js'
    ? (await build({entryPoints:[resolve(src,file)],bundle:true,platform:'browser',format:'esm',minify:true,write:false,define:{simulatedOrders:'undefined'}})).outputFiles[0].text
    : read(file);
  if(file==='app.js') writeFileSync(resolve(dist,file),script);
  page = page.replace(tag, () => '<script type="module">' + script.replace(/<\/script/gi, '<\\/script') + '</script>');
}
hash.update(page);
// A separate review build uses a local store so trial orders never reach the shop.
let branch=process.env.WORKERS_CI_BRANCH||process.env.CF_PAGES_BRANCH;
if(!branch){try{branch=execFileSync('git',['branch','--show-current'],{cwd:project,encoding:'utf8'}).trim();}catch{}}
const hasReview=['codex/catalogo-tatil','codex/ecra-tatil','codex/folha-compacta','codex/corrigir-catalogo','codex/catalogo-familias','codex/voltar-desenho','codex/filtros-telemovel','codex/tempo-real','feat/folha-balcao','feat/telemovel','feat/pedido-misto','feat/pedidos-offline','feat/caixote','feat/entrada-sms','feat/preparacao-artigos','feat/repetir-artigo','feat/mais-pedidos','feat/horario-sms','feat/posto-sms','feat/sms-por-posto','feat/repetir-encomenda','feat/rececao-sms','feat/ultima-folha','feat/filas-amanha'].includes(branch)||branch?.startsWith('feat/ensaio-')||process.argv.includes('--preview-folha');
if(hasReview){
 const reviewImports='import {fetch} from "../preview/folha-store.js";\nimport {simulatedOrders} from "../preview/folha-session.js";\n';
 const demo=await build({stdin:{contents:reviewImports+read('app.js'),resolveDir:src,sourcefile:'app.js'},
  bundle:true,platform:'browser',format:'esm',minify:true,write:false,
  plugins:[{name:'isolated-session',setup(builder){
   builder.onResolve({filter:/team-auth\.js$/},()=>({path:resolve(project,'preview/folha-session.js')}));
  }}]});
 const inboxCss=readFileSync(resolve(project,'preview/recebidos.css'),'utf8');
 let review=layout.replace('</head>',()=>'<style>'+inboxCss+'</style></head>')
  .replace('<script type="module" src="./install.js"></script>','')
  .replace('<script type="module" src="./app.js"></script>',()=>'<script type="module">'+demo.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>');
 review=review.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'">');
 writeFileSync(resolve(dist,'experimentar.html'),review);
 cpSync(resolve(project,'preview/dois-postos.html'),resolve(dist,'dois-postos.html'));
 hash.update(review);
}
const version = 'ddm-postos-' + hash.digest('hex').slice(0, 14);
must(template, '__DDM_CACHE__');
must(template, '__DDM_ASSET_CACHE__');
must(template, '"__DDM_ASSETS__"');
const worker = template.replace('__DDM_CACHE__', version)
  .replace('__DDM_ASSET_CACHE__', assetVersion)
  .replace('"__DDM_REVIEW__"', String(hasReview))
  .replace('"__DDM_ASSETS__"', () => JSON.stringify(assets));
writeFileSync(resolve(dist, 'sw.js'), worker);
writeFileSync(resolve(dist, 'index.html'), page);
console.log('App preparada em dist/ (' + version + ').');
