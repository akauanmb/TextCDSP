'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),YAML=require('yaml');
const {emFila}=require('./filaBiblioteca'),E=require('./remocoesPastas'),R=require('../shared/remocoesPastas');
const {carregarBiblioteca}=require('./biblioteca'),{montarArvore,chaveDe}=require('../shared/arvore');
const {lerFonte,substituirPasta}=require('./aplicacaoOficiais'),{validarBiblioteca}=require('../shared/validador');
const D=require('./docsNativos');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const buscar=(nos,chave)=>{for(const n of nos){if(chaveDe(n)===chave)return n;const achado=buscar(n.filhos,chave);if(achado)return achado;}return null;};
const contarSubpastas=no=>no.filhos.reduce((s,n)=>s+(n.tipo==='pasta'?1:0)+contarSubpastas(n),0);
function retrato(no){return [chaveDe(no),no.filhos.map(retrato)];}
async function prepararRemocao(c,pedido){
 try{
  E.lerOuFalhar(c);
  const b=await carregarBiblioteca(c),arvore=montarArvore(b.snippets,b.favoritos,b.ordem,b.pastasOficiais||[]);
  const no=buscar(arvore,pedido?.chave);
  if(!no||no.tipo==='snippet'||no.favoritos)return {ok:false,mensagem:'Esta pasta não está disponível para remoção. Atualize a lista.'};
  return {ok:true,chave:chaveDe(no),nome:no.nome,caminho:no.pessoal?'Pessoal':no.caminho,quantidade:no.total,subpastas:contarSubpastas(no),token:hash(JSON.stringify(retrato(no))),pessoal:!!no.pessoal,tipo:no.tipo};
 }catch(e){return {ok:false,mensagem:e.message};}
}
const chavesDeArquivos=['remocoesPastas','pessoalYml','ajustesOficiais','estado'];
async function instantaneo(c){
 const arquivos={};for(const chave of chavesDeArquivos)if(c[chave])arquivos[chave]=await E.lerTexto(c[chave]);
 const motor={};for(const chave of ['oficial','oficialEmUso'])if(c[chave])motor[chave]=await lerFonte(c[chave]).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
 return {versao:1,arquivos,motor};
}
async function recuperarTransacao(c){
 if(!c.transacaoPastas)return false;
 const texto=await E.lerTexto(c.transacaoPastas);if(texto===null)return false;
 const j=JSON.parse(texto);
 if(j.versao!==1||!j.arquivos||!j.motor||Object.entries(j.arquivos).some(([k,v])=>!chavesDeArquivos.includes(k)||(v!==null&&typeof v!=='string')))throw Error('Registro de recuperação de pastas inválido.');
 for(const [chave,arquivos] of Object.entries(j.motor)){
  if(!['oficial','oficialEmUso'].includes(chave)||!Array.isArray(arquivos)||arquivos.some(a=>typeof a.nome!=='string'||!/\.yml$/i.test(a.nome)||a.nome.split('/').some(p=>!p||p==='.'||p==='..'||/[\\:]/.test(p))||typeof a.conteudo!=='string'))throw Error('Cópia do motor inválida.');
 }
 // As fontes são recuperadas antes do motor; o diário só sai após tudo voltar.
 for(const [chave,conteudo] of Object.entries(j.arquivos)){
  if(!c[chave])throw Error('Caminho de recuperação indisponível.');
  if(conteudo===null)await fs.rm(c[chave],{force:true});else await E.gravarAtomico(c[chave],conteudo);
 }
 for(const [chave,arquivos] of Object.entries(j.motor))await substituirPasta({destino:c[chave],staging:path.join(c.cache,'pastas-recuperacao-'+chave+'.novo'),antigo:path.join(c.cache,'pastas-recuperacao-'+chave+'.anterior'),arquivos});
 await fs.rm(c.transacaoPastas,{force:true});return true;
}
async function transacionar(c,regras,{pessoal,ajustes}={},reaplicar){
 if(!c.remocoesPastas||!c.transacaoPastas)throw Error('Caminhos de recuperação indisponíveis.');
 if(await E.lerTexto(c.transacaoPastas)!==null)throw Error('Há uma operação interrompida. Reinicie o TextCDSP para recuperar a biblioteca.');
 if(regras.some(r=>!R.regraValida(r)))throw Error('Remoção inválida.');
 const antes=await instantaneo(c);
 await E.gravarAtomico(c.transacaoPastas,JSON.stringify(antes));
 try{
  if(antes.arquivos.remocoesPastas!==null)await E.gravarAtomico(c.remocoesPastas+'.bak',antes.arquivos.remocoesPastas);
  await E.gravarAtomico(c.remocoesPastas,E.serializar(regras));
  if(pessoal!==undefined){if(antes.arquivos.pessoalYml!==null)await E.gravarAtomico(c.pessoalBak,antes.arquivos.pessoalYml);await E.gravarAtomico(c.pessoalYml,pessoal);}
  if(ajustes!==undefined){if(antes.arquivos.ajustesOficiais!==null)await E.gravarAtomico(c.ajustesOficiaisBak,antes.arquivos.ajustesOficiais);await E.gravarAtomico(c.ajustesOficiais,ajustes);}
  const resultado=await reaplicar();if(resultado?.status!=='atualizado')throw Error('Não foi possível aplicar a mudança ao motor.');
  await fs.rm(c.transacaoPastas,{force:true});
 }catch(e){try{await recuperarTransacao(c);}catch(recuperacao){throw Error(e.message+' A recuperação automática ficou pendente; reinicie o aplicativo. '+recuperacao.message);}throw Error(e.message+' A biblioteca anterior foi recuperada.');}
}
const comAplicador=(deps,tarefa)=>deps.executar?deps.executar(tarefa):tarefa(deps.reaplicar);
function removerPasta(c,pedido,deps={}){return emFila(async()=>{
 try{return await comAplicador(deps,async reaplicar=>{
  const preview=await prepararRemocao(c,pedido);if(!preview.ok)return preview;
  if(preview.token!==pedido.token)return {ok:false,mensagem:'O conteúdo da pasta mudou. Confira a pasta e confirme novamente.'};
  const regras=E.lerOuFalhar(c),tipo=preview.pessoal?'pessoal':preview.tipo;
  const registro={id:hash(preview.chave+(preview.pessoal?crypto.randomUUID():'')).slice(0,24),tipo,caminho:preview.pessoal?':pessoal':preview.caminho,nome:preview.nome,quantidade:preview.quantidade,subpastas:preview.subpastas,criadoEm:new Date().toISOString()};
  let pessoal;
  if(preview.pessoal){registro.conteudo=await E.lerTexto(c.pessoalYml)||'matches: []\n';if(validarBiblioteca([{nome:'pessoal.yml',conteudo:registro.conteudo}]).erros.length)throw Error('Os atalhos pessoais contêm erros. Corrija o arquivo antes de remover a pasta.');pessoal='matches: []\n';}
  if(regras.some(r=>r.id===registro.id))throw Error('Esta pasta já está removida.');
  await transacionar(c,[...regras,registro],{pessoal},reaplicar);return {ok:true,nome:registro.nome,quantidade:registro.quantidade};
 });}catch(e){return {ok:false,mensagem:e.message};}
});}
async function fontePura(c){for(const pasta of [c.ultimaValida,c.snippetsEmbutidos])if(pasta){const a=await lerFonte(pasta).catch(()=>[]);if(a.length)return a;}return [];}
async function listarPastasRemovidas(c){
 const l=E.lerRemocoes(c);if(l.invalido)return {...l,pastas:[]};
 if(!l.regras.length)return {invalido:false,mensagem:'',pastas:[]};
 const puros=await fontePura(c),v=validarBiblioteca(puros),pastas=D.pastasDaBiblioteca(c);
 return {invalido:false,mensagem:'',pastas:l.regras.map(r=>{
  const superior=l.regras.find(p=>p.id!==r.id&&p.tipo==='pasta'&&R.dentro(r.caminho,p.caminho));
  const existe=r.tipo==='pessoal'||pastas.some(p=>p===r.caminho)||v.snippets.some(s=>R.abrangido(r,R.informacao(s.arquivo,D.pastaBiblioteca(c,s))));
  return {id:r.id,nome:r.nome,caminho:r.tipo==='pessoal'?'Pessoal':r.caminho,quantidade:r.quantidade,subpastas:r.subpastas,pessoal:r.tipo==='pessoal',bloqueadaPor:superior?.nome||null,disponivel:existe};
 })};
}
function mesclarPessoais(atual,copias){
 let texto=atual||'matches: []\n';
 for(const copia of copias){
  const d=YAML.parseDocument(texto),origem=YAML.parseDocument(copia.conteudo);
  if(d.errors.length||origem.errors.length||!YAML.isMap(d.contents)||!YAML.isMap(origem.contents))throw Error('Não foi possível ler os atalhos pessoais para restaurar.');
  let matches=d.get('matches',true);const antigos=origem.get('matches',true);
  if(!YAML.isSeq(matches)||!YAML.isSeq(antigos))throw Error('Lista de atalhos pessoais inválida.');
  if(!matches.items.length&&d.contents.items.length===1){texto=copia.conteudo;continue;}
  for(const par of origem.contents.items){const nome=String(par.key.value);if(nome==='matches')continue;const existente=d.get(nome,true);if(existente&&JSON.stringify(existente.toJSON())!==JSON.stringify(par.value.toJSON()))throw Error('Há conflito nas definições pessoais: '+nome+'. A cópia removida continua guardada.');if(!existente)d.contents.items.push(par);}
  matches.items.push(...antigos.items);texto=d.toString({lineWidth:0});
 }
 return texto;
}
function restaurar(c,pedido,deps,todos){return emFila(async()=>{
 try{return await comAplicador(deps,async reaplicar=>{
  const regras=E.lerOuFalhar(c),alvos=todos?regras:regras.filter(r=>r.id===pedido?.id);
  if(!alvos.length)return {ok:false,mensagem:todos?'Não há pastas para restaurar.':'Esta remoção não existe mais.'};
  const restantes=todos?[]:regras.filter(r=>r.id!==pedido?.id);
  if(todos&&(await listarPastasRemovidas(c)).pastas.some(p=>!p.disponivel))return {ok:false,mensagem:'Há pastas indisponíveis na biblioteca oficial atual. Nada foi restaurado. Você pode restaurar individualmente as pastas disponíveis.'};
  if(!todos&&!(await listarPastasRemovidas(c)).pastas.find(p=>p.id===pedido.id)?.disponivel)return {ok:false,mensagem:'Esta pasta não está disponível na biblioteca oficial atual. A remoção continua guardada.'};
  const bloqueio=alvos.find(r=>r.tipo!=='pessoal'&&restantes.some(p=>p.tipo==='pasta'&&R.dentro(r.caminho,p.caminho)));
  if(bloqueio)return {ok:false,mensagem:'Restaure primeiro a pasta superior que ainda contém esta pasta.'};
  let pessoal;
  const copias=alvos.filter(r=>r.tipo==='pessoal');if(copias.length)pessoal=mesclarPessoais(await E.lerTexto(c.pessoalYml),copias);
  const {lerAjustes}=require('./ajustes'),lido=lerAjustes(c.ajustesOficiais);
  if(lido.invalido)throw Error(lido.mensagem);
  const {aplicarAjustes}=require('../shared/oficiais'),puros=await fontePura(c);
  const aplicados=aplicarAjustes(puros,lido.ajustes,a=>validarBiblioteca(a));
  const oficiais=E.aplicarRemocoes(c,aplicados.arquivos,restantes,aplicados.situacao);
  const conteudo=pessoal??await E.lerTexto(c.pessoalYml);
  const validacao=validarBiblioteca([...oficiais,...(conteudo?[{nome:'pessoal.yml',conteudo}]:[])]);
  const problemas=[...validacao.erros,...(copias.length?validacao.avisos.filter(p=>p.regra==='conflito-pessoal'):[])];
  if(problemas.length)return {ok:false,mensagem:'Há conflitos ou erros nos atalhos. Nada foi restaurado; as cópias continuam guardadas.',conflitos:problemas.map(p=>p.mensagem)};
  await transacionar(c,restantes,{pessoal},reaplicar);
  return {ok:true,restaurados:alvos.length};
 });}catch(e){return {ok:false,mensagem:e.message};}
});}
const restaurarPasta=(c,pedido,deps={})=>restaurar(c,pedido,deps,false);
const restaurarTodasPastas=(c,deps={})=>restaurar(c,null,deps,true);
module.exports={prepararRemocao,removerPasta,listarPastasRemovidas,restaurarPasta,restaurarTodasPastas,recuperarTransacao};
