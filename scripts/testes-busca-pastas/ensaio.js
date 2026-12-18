'use strict';
// Ensaio das páginas reais com preloads reais e IPC isolado. Não abre o motor,
// não usa o clipboard e não lê nem altera dados pessoais do aplicativo.
const {app,BrowserWindow,ipcMain}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {montarListaDoPainel}=require('../../src/shared/painelRapido');
const raiz=path.resolve(__dirname,'../..'),saida=path.join(raiz,'tmp/busca-pastas');
fs.mkdirSync(saida,{recursive:true});
const perfil=path.join(raiz,'tmp/ensaio-pastas/dados-busca-'+process.pid);
app.setPath('userData',perfil);
app.setPath('sessionData',path.join(perfil,'sessao'));
app.on('window-all-closed',()=>{});
const criar=(id,categoria,label='Competência da Justiça Federal')=>({id,trigger:';'+id,label,categoria,pasta:categoria.includes('/')?categoria.slice(0,categoria.lastIndexOf('/')):'',arquivo:categoria+'.yml',origem:'oficial',tipo:'texto',formato:'replace',preview:'Texto de competência para conferência.',previewCompleto:'Texto de competência para conferência.',campos:[],temVariaveis:false});
let snippets=[...Array.from({length:60},(_,i)=>criar('fora'+i,'Aline')),criar('terapia','Tópicos/Terapias/Atalhos'),criar('aba','Tópicos/Terapias/ABA/Atalhos'),criar('medicamento','Tópicos/Medicamentos/Atalhos'),criar('prompt','Prompts/Terapias','Prompt de competência'),criar('ministerio','Tópicos/Processual/Atalhos','Ministério Público'),criar('grafia','Tópicos/Processual/Atalhos','MinistUrio Publica')];
let favoritos=['aba','fora0','grafia'];const acoes=[],erros=[],verificacoes=[];
const dados=()=>({snippets:snippets.map(s=>({...s,favorito:favoritos.includes(s.id)})),favoritos,prefixosTrigger:[';'],ordem:{}});
for(const canal of ['biblioteca:listar','rapido:listar'])ipcMain.handle(canal,()=>canal==='biblioteca:listar'?dados():{...montarListaDoPainel(dados()),favoritosExpandidos:true});
ipcMain.handle('config:ler',()=>({}));ipcMain.handle('oficial:ajustes',()=>({ajustes:[]}));
ipcMain.handle('pastas:listar-removidas',()=>({pastas:[]}));
for(const canal of ['rapido:copiar','rapido:inserir','biblioteca:copiar','biblioteca:inserir'])ipcMain.handle(canal,(_,pedido)=>{acoes.push({canal,...pedido});return {ok:true};});
for(const canal of ['rapido:favoritar','favoritos:alternar'])ipcMain.handle(canal,(_,p)=>{favoritos=favoritos.includes(p.id)?favoritos.filter(id=>id!==p.id):[...favoritos,p.id];return {ok:true,favorito:favoritos.includes(p.id)};});
ipcMain.handle('rapido:favoritos-expandido',()=>({ok:true}));
const avaliar=(w,fn,...args)=>w.webContents.executeJavaScript('('+fn.toString()+')(...'+JSON.stringify(args)+')');
async function esperar(w,fn){for(let i=0;i<100;i++){if(await avaliar(w,fn))return;await new Promise(r=>setTimeout(r,20));}throw Error('Interface não chegou ao estado esperado: '+fn);}
async function mudar(w,id,valor){await avaliar(w,(id,valor)=>{const temporaria=!!document.querySelector('#tela-filtros')&&id.startsWith('filtro-');if(temporaria&&!document.querySelector('#tela-filtros').open)document.querySelector('#abrir-filtros').click();const e=document.getElementById(id);e.value=valor;e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));if(temporaria)document.querySelector('#filtros-aplicar').click();},id,valor);}
app.whenReady().then(async()=>{
 let codigo=0;
 try{
  for(const tipo of ['rapido','principal']){
   const w=new BrowserWindow({show:false,width:tipo==='rapido'?360:1050,height:tipo==='rapido'?470:720,useContentSize:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,preload:path.join(raiz,'src/preload',tipo+'.js')}});
   w.webContents.on('console-message',(_evento,...args)=>{const texto=args.join(' ');if(texto.includes('Uncaught'))erros.push(texto);});
   await w.loadFile(path.join(raiz,'src/renderer',tipo,'index.html'));
   if(tipo==='rapido'){await esperar(w,()=>document.querySelector('#total-favoritos').textContent==='3');await avaliar(w,()=>document.querySelector('#abrir-filtros').click());}
   await esperar(w,()=>document.querySelector('#filtro-pasta').options.length>2);
   if(tipo==='rapido')await avaliar(w,()=>document.querySelector('#filtros-cancelar').click());
   const seletor=tipo==='rapido'?'#resultados [role="option"]':'#lista .item-snippet';
   const ids=()=>avaliar(w,s=>[...document.querySelectorAll(s)].map(e=>e.getAttribute('data-id')||e.dataset.chave.replace(/^snippet:/,'')),seletor);
   await mudar(w,'busca','competência');await mudar(w,'filtro-pasta','Tópicos/Terapias');
   assert.deepEqual((await ids()).sort(),['aba','terapia']);
   assert.equal(await avaliar(w,()=>document.querySelector('#total-resultados').textContent),'2 resultados');
   assert.equal(await avaliar(w,()=>document.querySelector('.item-snippet .marcador-origem.topicos, #resultados .marcador-origem.topicos').textContent),'Tópicos');
   verificacoes.push(tipo+': pasta e descendentes antes do limite, contagem e marcador');
   await mudar(w,'filtro-pasta','Tópicos/Terapias/ABA');assert.deepEqual(await ids(),['aba']);
   const favoritoAnterior=favoritos.includes('aba');
   await avaliar(w,s=>document.querySelector(s+' button.estrela').click(),seletor);
   await esperar(w,()=>document.querySelector('[aria-selected="true"] button.estrela')?.getAttribute('aria-pressed')!==null);
   for(let i=0;i<50&&favoritos.includes('aba')===favoritoAnterior;i++)await new Promise(r=>setTimeout(r,20));
   assert.notEqual(favoritos.includes('aba'),favoritoAnterior);
   await esperar(w,()=>document.querySelector('#filtro-pasta').value==='Tópicos/Terapias/ABA');
   const antes=acoes.length;
   if(tipo==='rapido')await avaliar(w,()=>document.querySelector('#abrir-filtros').click());
   await avaliar(w,()=>document.querySelector('#filtro-pasta').focus());
   await avaliar(w,()=>{const e=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});document.activeElement.dispatchEvent(e);if(e.defaultPrevented)throw Error('O seletor perdeu seu teclado.');});
   assert.equal(acoes.length,antes);
   if(tipo==='rapido')await avaliar(w,()=>document.querySelector('#filtros-cancelar').click());
   await avaliar(w,()=>document.querySelector('#busca').focus());
   w.webContents.sendInputEvent({type:'keyDown',keyCode:'Down'});w.webContents.sendInputEvent({type:'keyUp',keyCode:'Down'});
   w.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});w.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});
   for(let i=0;i<50&&acoes.length===antes;i++)await new Promise(r=>setTimeout(r,20));
   assert.equal(acoes.at(-1).id,'aba');
   verificacoes.push(tipo+': teclado do seletor e ação no resultado filtrado');
   await mudar(w,'busca','inexistente');assert.deepEqual(await ids(),[]);
   await mudar(w,'busca','');assert.deepEqual(await ids(),['aba']);
   if(tipo==='rapido')w.webContents.send('rapido:mostrado',{focar:false});else w.webContents.send('biblioteca:mudou');
   await esperar(w,()=>document.querySelector('#filtro-pasta').value==='Tópicos/Terapias/ABA');
   await mudar(w,'filtro-pasta','Prompts');
   if(tipo==='rapido')await avaliar(w,()=>document.querySelector('#resultados .item-pasta').click());
   assert.deepEqual(await ids(),['prompt']);
   assert.equal(await avaliar(w,()=>document.querySelector('.marcador-origem.prompts').textContent),'Prompts');
   await mudar(w,'filtro-pasta','Tópicos/Terapias');
   await mudar(w,'busca','competência');
   await avaliar(w,()=>document.querySelector('#busca').blur());
   await avaliar(w,()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   fs.writeFileSync(path.join(saida,tipo+'.png'),(await w.webContents.capturePage()).toPNG());
   assert(await avaliar(w,()=>document.querySelector('footer').getBoundingClientRect().bottom<=innerHeight+1),'Rodapé fora da janela');
   if(tipo==='rapido'){
    w.setContentSize(280,360);await mudar(w,'busca','');await mudar(w,'filtro-pasta','');
    await avaliar(w,()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert(await avaliar(w,()=>document.querySelector('footer').getBoundingClientRect().bottom<=innerHeight+1),'Rodapé fora do tamanho mínimo');
    assert(await avaliar(w,()=>document.querySelector('#abrir-filtros').getBoundingClientRect().right<=innerWidth),'Filtro excede a largura mínima');
   }
   verificacoes.push(tipo+': vazio, filtro sem texto, recarga, Prompts e layout');
   if(tipo==='rapido')w.setContentSize(360,470);
   await mudar(w,'filtro-pasta','Tópicos/Processual');await mudar(w,'busca','Ministerio Publico');
   assert.deepEqual(await ids(),['ministerio','grafia'],'Exato antes de favorito aproximado');
   assert.equal(await avaliar(w,s=>document.querySelectorAll(s+' .correspondencia-aproximada').length,seletor),1);
   await mudar(w,'busca','Minsterio Publico');
   assert((await ids()).includes('ministerio'));
   await mudar(w,'busca','MinistUrio Publica');assert.deepEqual(await ids(),['grafia','ministerio']);
   await mudar(w,'busca','minxstxrix publico');assert((await ids()).includes('ministerio'));
   assert.equal(await avaliar(w,()=>document.querySelector('#busca').value),'minxstxrix publico');
   assert(await avaliar(w,s=>[...document.querySelectorAll(s)].filter(e=>e.textContent.includes('Ministério Público')).every(e=>e.querySelector('.correspondencia-aproximada')?.textContent==='Correspondência aproximada'),seletor));
   await avaliar(w,()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   fs.writeFileSync(path.join(saida,tipo+'-aproximada.png'),(await w.webContents.capturePage()).toPNG());
   const antesAproximada=acoes.length;
   await avaliar(w,s=>[...document.querySelectorAll(s)].find(e=>e.textContent.includes('Ministério Público')).click(),seletor);
   await avaliar(w,()=>document.querySelector('#busca').focus());
   w.webContents.sendInputEvent({type:'keyDown',keyCode:'Enter'});w.webContents.sendInputEvent({type:'keyUp',keyCode:'Enter'});
   for(let i=0;i<50&&acoes.length===antesAproximada;i++)await new Promise(r=>setTimeout(r,20));
   assert.equal(acoes.at(-1).id,'ministerio','Ação usa a identidade do original');
   verificacoes.push(tipo+': exemplos, três alterações, exatos antes de favoritos, aviso e ação no original');
   // Remover a última correspondência de uma pasta não deixa o filtro preso.
   await mudar(w,'filtro-pasta','Prompts');
   const anterior=snippets;snippets=snippets.filter(s=>s.id!=='prompt');
   if(tipo==='rapido')w.webContents.send('rapido:mostrado',{focar:false});else w.webContents.send('biblioteca:mudou');
   if(tipo==='rapido')await esperar(w,()=>document.querySelector('#quantidade-filtros').hidden);
   else await esperar(w,()=>document.querySelector('#filtro-pasta').value==='');
   snippets=anterior;verificacoes.push(tipo+': pasta removida volta a Todas as pastas');
   w.destroy();
  }
  assert.deepEqual(erros,[]);
  console.log(verificacoes.join('\n'));
  fs.writeFileSync(path.join(saida,'resultado.json'),JSON.stringify({passou:true,verificacoes,acoes},null,2));
 }catch(e){codigo=1;console.error(e.stack);fs.writeFileSync(path.join(saida,'resultado.json'),JSON.stringify({passou:false,erro:e.stack,verificacoes},null,2));}
 app.exit(codigo);
});
