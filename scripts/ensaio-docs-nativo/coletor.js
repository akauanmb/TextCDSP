'use strict';
// Coletor de ensaio: recebe uma colagem feita pelo usuário/navegador, sem acessar contas,
// cookies ou APIs internas do Docs. Os dados ficam apenas em tmp, fora da biblioteca ativa.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const projeto = path.resolve(__dirname, '../..');
const raiz = path.resolve(projeto, process.env.TEXTCDSP_COLETA_PASTA || 'tmp/docs-nativo');
if (!path.relative(projeto, raiz) || path.relative(projeto, raiz).startsWith('..')) throw Error('Coleta fora do projeto.');
const tipo = 'application/x-vnd.google-docs-document-slice-clip+wrapped';
const token = crypto.randomBytes(24).toString('hex');
const lotes=new Map();let imagensCache=null;
const escapar=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const pagina = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>TextCDSP — ensaio nativo</title>
<h1>Captura nativa para ensaio</h1><p>Os dados são salvos em tmp/docs-nativo; a biblioteca oficial não é alterada.</p>
<label>Documento e guia <input id="nome" aria-label="Documento e guia"></label><br>
<label>Endereço da origem <input id="origem" aria-label="Endereço da origem" size="100"></label><br>
<label>Cole o conteúdo copiado no Docs <textarea id="captura" aria-label="Captura nativa"></textarea></label>
<details open><summary>Captura em lote sem perdas</summary><textarea id="lote" aria-label="Captura codificada" spellcheck="false" wrap="off"></textarea><button id="salvar">Salvar captura codificada</button></details>
<pre id="estado" role="status">Aguardando colagem.</pre><script>
document.getElementById('lote').addEventListener('paste',async e=>{e.preventDefault();const status=document.getElementById('estado');status.textContent='Salvando...';try{const resposta=await fetch('/captura',{method:'POST',headers:{'Content-Type':'application/json','X-TextCDSP-Ensaio':${JSON.stringify(token)}},body:e.clipboardData.getData('text/plain')});status.textContent=await resposta.text();}catch(erro){status.textContent=erro.message;}});
document.getElementById('salvar').addEventListener('click',async()=>{const status=document.getElementById('estado');status.textContent='Salvando...';try{const resposta=await fetch('/captura',{method:'POST',headers:{'Content-Type':'application/json','X-TextCDSP-Ensaio':${JSON.stringify(token)}},body:document.getElementById('lote').value});status.textContent=await resposta.text();}catch(e){status.textContent=e.message;}});
document.getElementById('captura').addEventListener('paste',async e=>{
 e.preventDefault();const status=document.getElementById('estado');
 try {const nativo=e.clipboardData.getData(${JSON.stringify(tipo)});
 if(!nativo)throw Error('Formato nativo ausente. Não foi capturada uma cópia fiel. Tipos: '+Array.from(e.clipboardData.types).join(', '));
 const resposta=await fetch('/captura',{method:'POST',headers:{'Content-Type':'application/json','X-TextCDSP-Ensaio':${JSON.stringify(token)}},body:JSON.stringify({nome:document.getElementById('nome').value,origem:document.getElementById('origem').value,nativo,html:e.clipboardData.getData('text/html'),texto:e.clipboardData.getData('text/plain')})});
 status.textContent=await resposta.text();}catch(erro){status.textContent=erro.message;}
});</script></html>`;
const servidor = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') {res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(pagina);}
    if(req.method==='GET'&&['/inventario','/plano'].includes(req.url)){
      let salvo=await fs.readFile(path.join(raiz,req.url==='/plano'?'plano.json':'inventario.json'),'utf8');
      if(req.url==='/plano'){const ids=await fs.readFile(path.join(raiz,'concluidos.txt'),'utf8').catch(()=> ''),p=JSON.parse(salvo);salvo=JSON.stringify({faltantes:p.faltantes,capturados:[...new Set(ids.trim().split(/\r?\n/).filter(Boolean))]});}
      res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><textarea aria-label="Inventário salvo" wrap="off" style="width:600px;height:100px">'+escapar(salvo)+'</textarea>');
    }
    if(req.method==='GET'&&req.url==='/ensaio-formato'){
      const pacote=await fs.readFile(path.resolve(__dirname,'../../tmp/amostra-formatos-nativos.json'),'utf8');
      res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><h1>Ensaio do transporte nativo</h1><textarea aria-label="Formatos preparados" spellcheck="false" wrap="off" style="width:500px;height:100px">'+escapar(pacote)+'</textarea>');
    }
    if(req.method==='GET'&&req.url.startsWith('/imagens?')){
      if(!imagensCache){const urls=new Map();for(const f of await fs.readdir(raiz)){if(!/^[a-f0-9]{20}\.json$/.test(f))continue;const c=JSON.parse(await fs.readFile(path.join(raiz,f),'utf8'));for(const e of c.formatosExtras||[]){const data=JSON.parse(JSON.parse(e.text).data);for(const [id,url]of Object.entries(data.image_urls||{}))if(/^https:\/\/(docs\.google\.com|[^/]*googleusercontent\.com)\//.test(url))urls.set(url,{id,url,nome:c.nome});}}imagensCache=[...urls.values()];}
      const n=Number(new URL(req.url,'http://localhost').searchParams.get('pagina'));if(!Number.isInteger(n)||n<0)throw Error('Página inválida.');const imagens=imagensCache.slice(n*100,(n+1)*100);
      res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><h1>Imagens originais — lote '+n+'</h1><p>'+imagens.length+' de '+imagensCache.length+' imagens.</p>'+imagens.map(i=>'<figure><img src="'+escapar(i.url)+'" alt="'+escapar(i.id)+'" loading="eager" style="max-width:300px"><figcaption>'+escapar(i.nome)+'</figcaption></figure>').join(''));
    }
    if(req.method==='GET'&&req.url.startsWith('/amostra?')){
      const trigger=new URL(req.url,'http://localhost').searchParams.get('trigger');const pasta=path.resolve(__dirname,'../../tmp/docs-nativos-preparados');const idx=JSON.parse(await fs.readFile(path.join(pasta,'indice.json'),'utf8')).itens;const i=idx.find(i=>i.trigger===trigger);if(!i)throw Error('Atalho inexistente.');
      const fontes=await require('../../src/main/aplicacaoOficiais').lerFonte(path.resolve(__dirname,'../../output/reorganizacao-topicos/staging-1797342240587-fefd4f'));const s=require('../../src/shared/validador').validarBiblioteca(fontes).snippets.find(s=>s.trigger===i.trigger&&s.arquivo===i.arquivo);const nativo=await require('../../src/main/docsNativos').preparar({docsNativos:pasta},s);
      const pacote=JSON.stringify({html:s.saida,texto:require('../../src/shared/formatacao').htmlParaTexto(s.saida),nativo});
      res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><h1>Ensaio de '+escapar(trigger)+'</h1><textarea aria-label="Formatos preparados" spellcheck="false" wrap="off" style="width:500px;height:100px">'+escapar(pacote)+'</textarea>');
    }
    if(req.method !== 'POST' || req.url !== '/captura' || req.headers['x-textcdsp-ensaio'] !== token){res.writeHead(403);return res.end('Requisição recusada.');}
    let tamanho=0;const partes=[];
    for await (const p of req){tamanho+=p.length;if(tamanho>30*1024*1024)throw Error('Captura acima de 30 MiB.');partes.push(p);}
    let entrada=JSON.parse(Buffer.concat(partes));
    if(entrada.parte){const p=entrada.parte;if(!/^[a-f0-9]{32}$/.test(p.id)||!Number.isInteger(p.indice)||!Number.isInteger(p.total)||p.total<1||p.total>100||p.indice<0||p.indice>=p.total||typeof p.conteudo!=='string')throw Error('Parte inválida.');if(!lotes.has(p.id))lotes.set(p.id,Array(p.total).fill(null));const lote=lotes.get(p.id);lote[p.indice]=p.conteudo;if(lote.some(x=>x===null))return res.end('Parte salva: '+(p.indice+1)+'/'+p.total);const tudo=lote.join('');lotes.delete(p.id);if(tudo.length>60*1024*1024)throw Error('Lote excessivo.');entrada=JSON.parse(tudo);}
    if(entrada.inventario){
      if(!Array.isArray(entrada.inventario.pastas)||!Array.isArray(entrada.inventario.fila))throw Error('Inventário inválido.');
      await fs.mkdir(raiz,{recursive:true});await fs.writeFile(path.join(raiz,'inventario.json'),JSON.stringify(entrada.inventario,null,2));
      return res.end('Inventário salvo: '+entrada.inventario.pastas.length+' pastas.');
    }
    if(entrada.compacto){
      const {dados,dicionario}=entrada.compacto;
      for(const campo of ['dsl_styleslices','dsl_metastyleslices'])for(const s of dados.resolved[campo]){
        const c=s.stsl_styles;if(!c||!Number.isSafeInteger(c.n)||c.n<0||c.n>10000000||!Array.isArray(c.itens))throw Error('Fatia compacta inválida.');
        const a=Array(c.n).fill(null);for(const [i,v] of c.itens){if(!Number.isInteger(i)||i<0||i>=c.n||!Number.isInteger(v)||v<0||v>=dicionario.length)throw Error('Índice inválido.');a[i]=dicionario[v];}s.stsl_styles=a;
      }
      entrada.nativo=JSON.stringify({data:JSON.stringify(dados),si:entrada.guiaNativa||''});delete entrada.compacto;
    }
    if(typeof entrada.nome!=='string'||!entrada.nome.trim()||typeof entrada.origem!=='string'||!/^https:\/\/docs\.google\.com\/document\/d\/[\w-]+\//.test(entrada.origem))throw Error('Informe documento e endereço do Docs.');
    const envelope=JSON.parse(entrada.nativo);const dados=JSON.parse(envelope.data);
    entrada.guiaNativa=envelope.si||entrada.guiaNativa||'';
    if(typeof dados.resolved?.dsl_spacers!=='string'||!Array.isArray(dados.resolved?.dsl_styleslices))throw Error('Estrutura nativa não reconhecida.');
    // Os campos edi/edrk e o identificador da cópia não são necessários no ensaio.
    entrada.nativo=JSON.stringify({data:envelope.data,dct:'kix',ds:false,cses:false,sm:'other',si:''});
    const id=crypto.createHash('sha256').update(entrada.origem+'\n'+entrada.nome).digest('hex').slice(0,20);
    if(entrada.docxExportado){
      const fonte=path.resolve(entrada.docxExportado);
      if(!/^C:\\Users\\akauanbarros\\AppData\\Local\\Packages\\openai\.codex_[^\\]+\\AC\\#!sandbox\.\{[a-f0-9-]+\}\\Temp\\browser-use\\exports\\[^\\]+\.docx$/i.test(fonte))throw Error('Exportação fora do diretório do navegador.');
      await fs.mkdir(path.join(raiz,'docx'),{recursive:true});await fs.copyFile(fonte,path.join(raiz,'docx',id+'.docx'));entrada.docxLocal='docx/'+id+'.docx';delete entrada.docxExportado;
    }
    await fs.mkdir(raiz,{recursive:true});await fs.writeFile(path.join(raiz,id+'.json'),JSON.stringify(entrada));
    if(typeof entrada.fonteId==='string'&&/^[\w-]{20,256}$/.test(entrada.fonteId))await fs.appendFile(path.join(raiz,'concluidos.txt'),entrada.fonteId+'\n');
    res.setHeader('Content-Type','text/plain; charset=utf-8');res.end('Captura salva: '+id+'; '+dados.resolved.dsl_spacers.length+' caracteres nativos.');
  } catch(e){res.writeHead(400);res.end(e.message);}
});
servidor.listen(8787,'127.0.0.1',()=>console.log('Coletor de ensaio: http://127.0.0.1:8787/'));
