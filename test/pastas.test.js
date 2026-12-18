'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),YAML=require('yaml');
const {criarCaminhos}=require('../src/main/caminhos'),{criarAplicadorDeOficiais,lerFonte}=require('../src/main/aplicacaoOficiais');
const B=require('../src/main/biblioteca'),P=require('../src/main/pastas'),E=require('../src/main/remocoesPastas'),O=require('../src/main/oficiais');
const {montarArvore}=require('../src/shared/arvore');
async function ambiente(t){
 const raiz=await fs.mkdtemp(path.join(os.tmpdir(),'textcdsp-pastas-'));t.after(()=>fs.rm(raiz,{recursive:true,force:true}));
 const c=criarCaminhos({empacotado:false,appPath:raiz,userData:path.join(raiz,'dados')});
 const arquivos={
  'Tópicos/Terapias/Atalhos.yml':[{trigger:';aba',label:'ABA',replace:'texto ABA'},{trigger:';geral',label:'Geral',replace:'texto geral'}],
  'Tópicos/Terapias2/Atalhos.yml':[{trigger:';outra',label:'Outra',replace:'outra'}],
  'Equipe.yml':[{trigger:';equipe',label:'Equipe',replace:'equipe'}],
 };
 for(const [nome,matches]of Object.entries(arquivos)){await fs.mkdir(path.dirname(path.join(c.snippetsEmbutidos,nome)),{recursive:true});await fs.writeFile(path.join(c.snippetsEmbutidos,nome),YAML.stringify({matches}));}
 const pastas=['Tópicos/Terapias','Tópicos/Terapias/ABA','Tópicos/Terapias/Vazia','Tópicos/Terapias2'];
 const itens=Object.entries(arquivos).flatMap(([arquivo,lista])=>lista.filter(s=>s.trigger!==';equipe').map(s=>({arquivo,trigger:s.trigger,guia:'a'.repeat(32),htmlSha256:'b'.repeat(64),inicio:0,fim:10,tituloPosicao:null,pastaBiblioteca:s.trigger===';aba'?'Tópicos/Terapias/ABA':s.trigger===';geral'?'Tópicos/Terapias':'Tópicos/Terapias2'})));
 await fs.mkdir(c.docsNativos,{recursive:true});await fs.writeFile(path.join(c.docsNativos,'indice.json'),JSON.stringify({versao:1,itens,pastasBiblioteca:pastas}));
 await fs.mkdir(path.dirname(c.pessoalYml),{recursive:true});await fs.writeFile(c.pessoalYml,'# Conteúdo pessoal\nmatches:\n  - trigger: ";meu"\n    label: Meu\n    replace: Texto pessoal\n');
 const log={info(){},aviso(){},erro(){}},aplicador=criarAplicadorDeOficiais({caminhos:c,log,obterConfig:()=>({})});
 assert.equal((await aplicador.aplicar()).status,'atualizado');
 const deps={reaplicar:()=>aplicador.reaplicarAjustes(),executar:tarefa=>aplicador.alterarBiblioteca(tarefa)};
 const lista=()=>B.carregarBiblioteca(c, { detalhada: true });
 const remover=async chave=>{const pre=await P.prepararRemocao(c,{chave});assert(pre.ok,pre.mensagem);const r=await P.removerPasta(c,pre,deps);assert(r.ok,r.mensagem);return (await P.listarPastasRemovidas(c)).pastas.at(-1);};
 return {c,aplicador,deps,lista,remover};
}
const triggers=async pasta=>(await lerFonte(pasta)).flatMap(a=>(YAML.parse(a.conteudo).matches||[]).map(m=>m.trigger)).sort();
const restaurar=async(a,id)=>{const r=await P.restaurarPasta(a.c,{id},a.deps);assert(r.ok,r.mensagem);};

test('pasta real, descendentes e vazias saem da árvore, motor, busca e favoritos; restauração conserva vínculos',async t=>{
 const a=await ambiente(t),antes=await a.lista(),aba=antes.snippets.find(s=>s.trigger===';aba');
 await B.alternarFavorito(a.c,{id:aba.id});const fonte=await lerFonte(a.c.snippetsEmbutidos),favs=await fs.readFile(a.c.favoritos,'utf8');
 const pre=await P.prepararRemocao(a.c,{chave:'pasta:Tópicos/Terapias'});assert.equal(pre.quantidade,2);assert.equal(pre.subpastas,2);
 const registro=await a.remover('pasta:Tópicos/Terapias'),depois=await a.lista();
 assert.deepEqual(await triggers(a.c.oficial),[';equipe',';outra']);assert(!depois.pastasOficiais.some(p=>p==='Tópicos/Terapias'||p.startsWith('Tópicos/Terapias/')));
 assert.equal(depois.favoritos.length,0);assert.equal((await B.prepararInsercao(a.c,{id:aba.id})).ok,false);
 assert.equal(await fs.readFile(a.c.favoritos,'utf8'),favs);assert.deepEqual(await lerFonte(a.c.snippetsEmbutidos),fonte);
 await restaurar(a,registro.id);assert((await a.lista()).favoritos.includes(aba.id));assert.equal((await B.prepararInsercao(a.c,{id:aba.id})).texto,'texto ABA');
});

test('restaurar pasta conserva edições e remoções individuais anteriores',async t=>{
 const a=await ambiente(t);let lista=(await a.lista()).snippets;
 assert((await O.salvarOficial(a.c,{id:lista.find(s=>s.trigger===';aba').id,trigger:';abamod',label:'Modificado',texto:'Editado'},a.deps)).ok);
 assert((await O.removerOficial(a.c,{id:lista.find(s=>s.trigger===';geral').id},a.deps)).ok);
 const pasta=await a.remover('pasta:Tópicos/Terapias');assert(!(await a.lista()).snippets.some(s=>s.trigger===';abamod'));
 await restaurar(a,pasta.id);lista=(await a.lista()).snippets;
 assert.equal(lista.find(s=>s.trigger===';abamod').previewCompleto,'Editado');assert(!lista.some(s=>s.trigger===';geral'));
});

test('remoção de subpasta usa o atalho original após renomear um snippet nativo',async t=>{
 const a=await ambiente(t),aba=(await a.lista()).snippets.find(s=>s.trigger===';aba');
 assert((await O.salvarOficial(a.c,{id:aba.id,trigger:';abamod',label:'Modificado',texto:'Editado'},a.deps)).ok);
 const r=await a.remover('pasta:Tópicos/Terapias/ABA');assert(!(await triggers(a.c.oficial)).includes(';abamod'));
 await restaurar(a,r.id);assert((await triggers(a.c.oficial)).includes(';abamod'));
});

test('todas as pastas oficiais podem ficar removidas e continuam assim após reaplicar',async t=>{
 const a=await ambiente(t);await a.remover('pasta:Tópicos');await a.remover('arquivo:Equipe');
 assert.deepEqual(await triggers(a.c.oficial),[]);assert.equal((await a.aplicador.aplicar()).status,'atualizado');
 assert.deepEqual(await triggers(a.c.oficial),[]);assert.deepEqual((await a.lista()).pastasOficiais,undefined);
 assert((await P.restaurarTodasPastas(a.c,a.deps)).ok);assert.equal((await triggers(a.c.oficial)).length,4);
});

test('subpasta removida separadamente continua removida após restaurar o pai',async t=>{
 const a=await ambiente(t),filha=await a.remover('pasta:Tópicos/Terapias/ABA'),pai=await a.remover('pasta:Tópicos/Terapias');
 assert.equal((await P.listarPastasRemovidas(a.c)).pastas.find(p=>p.id===filha.id).bloqueadaPor,'Terapias');
 assert.equal((await P.restaurarPasta(a.c,{id:filha.id},a.deps)).ok,false);
 await restaurar(a,pai.id);assert(!(await a.lista()).snippets.some(s=>s.trigger===';aba'));
 await restaurar(a,filha.id);assert((await a.lista()).snippets.some(s=>s.trigger===';aba'));
});

test('pasta vazia e grupo de arquivo também podem ser removidos e restaurados',async t=>{
 const a=await ambiente(t),vazia=await a.remover('pasta:Tópicos/Terapias/Vazia');assert.equal(vazia.quantidade,0);
 assert(!(await a.lista()).pastasOficiais.includes('Tópicos/Terapias/Vazia'));await restaurar(a,vazia.id);
 const equipe=await a.remover('arquivo:Equipe');assert(!(await a.lista()).snippets.some(s=>s.trigger===';equipe'));await restaurar(a,equipe.id);
});

test('atualização da fonte não reativa snippets novos de uma pasta removida',async t=>{
 const a=await ambiente(t),pasta=await a.remover('pasta:Tópicos/Terapias');
 const arquivo=path.join(a.c.snippetsEmbutidos,'Tópicos/Terapias/Atalhos.yml'),obj=YAML.parse(await fs.readFile(arquivo,'utf8'));obj.matches.push({trigger:';novo',label:'Novo',replace:'novo'});await fs.writeFile(arquivo,YAML.stringify(obj));
 assert.equal((await a.aplicador.aplicar()).status,'atualizado');assert(!(await a.lista()).snippets.some(s=>s.trigger===';novo'));
 await restaurar(a,pasta.id);assert((await a.lista()).snippets.some(s=>s.trigger===';novo'));
});

test('confirmação expirada e tentativas de remover Favoritos ou caminhos externos são recusadas',async t=>{
 const a=await ambiente(t),pre=await P.prepararRemocao(a.c,{chave:'pasta:Tópicos/Terapias'});
 await a.remover('pasta:Tópicos/Terapias/ABA');assert.equal((await P.removerPasta(a.c,pre,a.deps)).ok,false);
 for(const chave of ['pasta::favoritos','pasta:../outro','arquivo:C:\\Windows','snippet:qualquer'])assert.equal((await P.prepararRemocao(a.c,{chave})).ok,false);
});

test('Pessoal conserva cópia exata e restaura também os favoritos',async t=>{
 const a=await ambiente(t),antes=await fs.readFile(a.c.pessoalYml,'utf8'),meu=(await a.lista()).snippets.find(s=>s.origem==='pessoal');
 await B.alternarFavorito(a.c,{id:meu.id});const pasta=await a.remover('pasta::pessoal');
 assert.equal((YAML.parse(await fs.readFile(a.c.pessoalYml,'utf8')).matches).length,0);assert(!(await a.lista()).snippets.some(s=>s.origem==='pessoal'));
 await restaurar(a,pasta.id);assert.equal(await fs.readFile(a.c.pessoalYml,'utf8'),antes);assert((await a.lista()).favoritos.includes(meu.id));
});

test('restaurar Pessoal mescla novos atalhos e recusa duplicações sem perder a cópia',async t=>{
 const a=await ambiente(t),pasta=await a.remover('pasta::pessoal');
 assert((await B.salvarPessoal(a.c,{operacao:'criar',trigger:';novo',label:'Novo',texto:'Novo texto'})).ok);
 await restaurar(a,pasta.id);assert.equal((await a.lista()).snippets.filter(s=>s.origem==='pessoal').length,2);
 const outra=await a.remover('pasta::pessoal');assert((await B.salvarPessoal(a.c,{operacao:'criar',trigger:';meu',label:'Outro',texto:'Outro texto'})).ok);
 const antes=await fs.readFile(a.c.pessoalYml,'utf8'),r=await P.restaurarPasta(a.c,{id:outra.id},a.deps);
 assert.equal(r.ok,false);assert(r.conflitos.length);assert.equal(await fs.readFile(a.c.pessoalYml,'utf8'),antes);assert.equal((await P.listarPastasRemovidas(a.c)).pastas.length,1);
});

test('Restaurar todas as pastas recupera pessoais e conserva os ajustes individuais',async t=>{
 const a=await ambiente(t),aba=(await a.lista()).snippets.find(s=>s.trigger===';aba');await O.removerOficial(a.c,{id:aba.id},a.deps);
 const geral=(await a.lista()).snippets.find(s=>s.trigger===';geral');assert((await O.salvarOficial(a.c,{id:geral.id,trigger:';geral',label:'Editado',texto:'Texto editado'},a.deps)).ok);
 await a.remover('pasta:Tópicos/Terapias');await a.remover('pasta::pessoal');
 const ajustes=await fs.readFile(a.c.ajustesOficiais,'utf8');
 const r=await P.restaurarTodasPastas(a.c,a.deps);assert(r.ok,r.mensagem);
 assert.equal((await P.listarPastasRemovidas(a.c)).pastas.length,0);assert(!(await a.lista()).snippets.some(s=>s.trigger===';aba'));assert((await a.lista()).snippets.some(s=>s.trigger===';meu'));
 assert.equal((await a.lista()).snippets.find(s=>s.trigger===';geral').previewCompleto,'Texto editado');assert.equal(await fs.readFile(a.c.ajustesOficiais,'utf8'),ajustes);
});

test('falha após aplicar ao motor recupera estado, arquivos e pessoal anteriores',async t=>{
 const a=await ambiente(t),antes=await lerFonte(a.c.oficial),estado=await fs.readFile(a.c.estado,'utf8'),pessoal=await fs.readFile(a.c.pessoalYml,'utf8');
 const pre=await P.prepararRemocao(a.c,{chave:'pasta::pessoal'});
 const r=await P.removerPasta(a.c,pre,{executar:tarefa=>a.aplicador.alterarBiblioteca(reaplicar=>tarefa(async()=>{await reaplicar();return {status:'erro-na-fonte'};}))});
 assert.equal(r.ok,false);assert.deepEqual(await lerFonte(a.c.oficial),antes);assert.equal(await fs.readFile(a.c.estado,'utf8'),estado);assert.equal(await fs.readFile(a.c.pessoalYml,'utf8'),pessoal);assert.equal(E.lerRemocoes(a.c).regras.length,0);
 assert.equal(await E.lerTexto(a.c.transacaoPastas),null);
});

test('diário interrompido recupera a biblioteca antes de uma nova inicialização',async t=>{
 const a=await ambiente(t);await fs.writeFile(path.join(a.c.oficial,'Outro.YML'),'matches: []\n');
 const antes=await lerFonte(a.c.oficial),emUso=await lerFonte(a.c.oficialEmUso),pessoal=await E.lerTexto(a.c.pessoalYml),estado=await E.lerTexto(a.c.estado);
 await E.gravarAtomico(a.c.transacaoPastas,JSON.stringify({versao:1,arquivos:{pessoalYml:pessoal,remocoesPastas:null,estado},motor:{oficial:antes,oficialEmUso:emUso}}));
 await fs.writeFile(a.c.pessoalYml,'matches: []');await fs.writeFile(a.c.remocoesPastas,'{}');
 assert(await P.recuperarTransacao(a.c));assert.equal(await E.lerTexto(a.c.pessoalYml),pessoal);assert.deepEqual(await lerFonte(a.c.oficial),antes);assert.equal(await E.lerTexto(a.c.remocoesPastas),null);
});

test('registro corrompido não reativa pastas removidas nem é sobrescrito',async t=>{
 const a=await ambiente(t);await a.remover('pasta:Tópicos/Terapias');const antes=await lerFonte(a.c.oficial);
 await fs.writeFile(a.c.remocoesPastas,'{ inválido');assert.equal((await a.aplicador.aplicar()).status,'erro-na-fonte');
 assert.deepEqual(await lerFonte(a.c.oficial),antes);assert.equal((await P.listarPastasRemovidas(a.c)).invalido,true);
 assert.equal((await O.restaurarOficial(a.c,{todos:true},a.deps)).ok,false);assert.equal(await fs.readFile(a.c.remocoesPastas,'utf8'),'{ inválido');
});

test('remoção e criação pessoal simultâneas não sobrescrevem a cópia nem os novos snippets',async t=>{
 const a=await ambiente(t),pre=await P.prepararRemocao(a.c,{chave:'pasta::pessoal'});
 const [r,novo]=await Promise.all([P.removerPasta(a.c,pre,a.deps),B.salvarPessoal(a.c,{operacao:'criar',trigger:';depois',label:'Depois',texto:'Depois'})]);assert(r.ok,r.mensagem);assert(novo.ok);
 const pasta=(await P.listarPastasRemovidas(a.c)).pastas[0];await restaurar(a,pasta.id);assert.equal((await a.lista()).snippets.filter(s=>s.origem==='pessoal').length,2);
});

test('limpar Favoritos conserva os snippets e não cria remoção de pastas',async t=>{
 const a=await ambiente(t),s=(await a.lista()).snippets[0],antes=await triggers(a.c.oficial);
 await B.alternarFavorito(a.c,{id:s.id});assert((await B.limparFavoritos(a.c)).ok);
 assert.equal((await a.lista()).favoritos.length,0);assert.deepEqual(await triggers(a.c.oficial),antes);assert.equal((await P.listarPastasRemovidas(a.c)).pastas.length,0);
});

test('reinicializar mantém a remoção; fonte sem a pasta não permite restauração individual enganosa',async t=>{
 const a=await ambiente(t),p=await a.remover('arquivo:Equipe');
 const novo=criarAplicadorDeOficiais({caminhos:a.c,obterConfig:()=>({}),log:{info(){},aviso(){},erro(){}}});
 assert.equal((await novo.aplicar()).status,'atualizado');assert(!(await triggers(a.c.oficial)).includes(';equipe'));
 await fs.unlink(path.join(a.c.snippetsEmbutidos,'Equipe.yml'));assert.equal((await novo.aplicar()).status,'atualizado');
 assert.equal((await P.listarPastasRemovidas(a.c)).pastas[0].disponivel,false);
 assert.equal((await P.restaurarPasta(a.c,{id:p.id},{reaplicar:()=>novo.reaplicarAjustes()})).ok,false);assert.equal(E.lerRemocoes(a.c).regras.length,1);
 assert.equal((await P.restaurarTodasPastas(a.c,{reaplicar:()=>novo.reaplicarAjustes()})).ok,false);assert.equal(E.lerRemocoes(a.c).regras.length,1);
});

test('recuperar um motor vazio pelo cache respeita pastas removidas e ajustes individuais',async t=>{
 const a=await ambiente(t),aba=(await a.lista()).snippets.find(s=>s.trigger===';aba');
 assert((await O.salvarOficial(a.c,{id:aba.id,trigger:';abamod',label:'Editado',texto:'Modificado'},a.deps)).ok);
 await a.remover('pasta:Tópicos/Terapias/ABA');await a.remover('arquivo:Equipe');
 await fs.rm(a.c.oficial,{recursive:true});await fs.rm(a.c.oficialEmUso,{recursive:true});
 assert(await a.aplicador.restaurarDoCache());assert.deepEqual(await triggers(a.c.oficial),[';geral',';outra']);
 assert(!(await a.lista()).snippets.some(s=>s.trigger===';abamod'));
});

test('diário inválido é preservado e recusado antes de gravar arquivos de recuperação',async t=>{
 const a=await ambiente(t),antes=await E.lerTexto(a.c.pessoalYml);
 await E.gravarAtomico(a.c.transacaoPastas,JSON.stringify({versao:1,arquivos:{pessoalYml:'alteração'},motor:{oficial:[{nome:'../fora.yml',conteudo:'matches: []'}]}}));
 await assert.rejects(()=>P.recuperarTransacao(a.c),/Cópia do motor inválida/);assert.equal(await E.lerTexto(a.c.pessoalYml),antes);assert.notEqual(await E.lerTexto(a.c.transacaoPastas),null);
});

test('Restaurar todas as pastas solicitado durante uma remoção espera a fila e inclui a pasta recém-removida',async t=>{
 const a=await ambiente(t),pre=await P.prepararRemocao(a.c,{chave:'pasta:Tópicos/Terapias'});
 const [remover,restaurar]=await Promise.all([P.removerPasta(a.c,pre,a.deps),P.restaurarTodasPastas(a.c,a.deps)]);
 assert(remover.ok,remover.mensagem);assert(restaurar.ok,restaurar.mensagem);assert.equal(E.lerRemocoes(a.c).regras.length,0);assert((await a.lista()).snippets.some(s=>s.trigger===';aba'));
});

test('restaurar todos os ajustes de snippets conserva as pastas removidas',async t=>{
 const a=await ambiente(t),aba=(await a.lista()).snippets.find(s=>s.trigger===';aba');assert((await O.removerOficial(a.c,{id:aba.id},a.deps)).ok);
 await a.remover('pasta:Tópicos/Terapias');await a.remover('pasta::pessoal');const regras=await fs.readFile(a.c.remocoesPastas,'utf8');
 assert((await O.restaurarOficial(a.c,{todos:true},a.deps)).ok);assert.equal(O.listarAjustes(a.c).ajustes.length,0);assert.equal(await fs.readFile(a.c.remocoesPastas,'utf8'),regras);
 assert(!(await a.lista()).snippets.some(s=>s.trigger===';aba'||s.trigger===';meu'));
});

test('conflito pessoal cancela a restauração de todas as pastas sem recuperar apenas parte delas',async t=>{
 const a=await ambiente(t);await a.remover('pasta:Tópicos/Terapias');await a.remover('pasta::pessoal');
 assert((await B.salvarPessoal(a.c,{operacao:'criar',trigger:';meu',label:'Novo',texto:'Novo texto'})).ok);
 const regras=await fs.readFile(a.c.remocoesPastas,'utf8'),pessoal=await fs.readFile(a.c.pessoalYml,'utf8'),r=await P.restaurarTodasPastas(a.c,a.deps);
 assert.equal(r.ok,false);assert(r.conflitos.length);assert.equal(await fs.readFile(a.c.remocoesPastas,'utf8'),regras);assert.equal(await fs.readFile(a.c.pessoalYml,'utf8'),pessoal);
 assert(!(await a.lista()).snippets.some(s=>s.trigger===';aba'));
});

test('recuperação pessoal mantém também snippets com variáveis escritos manualmente',async t=>{
 const a=await ambiente(t),texto='# Formulário escrito à mão\n'+YAML.stringify({matches:[{trigger:';form',label:'Formulário',replace:'Olá {{nome}}',vars:[{name:'nome',type:'choice',params:{values:['Ana','Bia']}}]}]});
 await fs.writeFile(a.c.pessoalYml,texto);const p=await a.remover('pasta::pessoal');await restaurar(a,p.id);assert.equal(await fs.readFile(a.c.pessoalYml,'utf8'),texto);
});

test('remoção de pasta desativa também o gancho de formulário e o recupera ao restaurar',async t=>{
 const a=await ambiente(t),arquivo=path.join(a.c.snippetsEmbutidos,'Tópicos/Terapias/Atalhos.yml'),obj=YAML.parse(await fs.readFile(arquivo,'utf8'));
 obj.matches.push({trigger:';campo',label:'Formulário',replace:'Olá {{nome}}',vars:[{name:'nome',type:'choice',params:{values:['Ana','Bia']}}]});await fs.writeFile(arquivo,YAML.stringify(obj));await a.aplicador.aplicar();
 assert.equal(YAML.parse(await fs.readFile(path.join(a.c.oficial,'Tópicos/Terapias/Atalhos.yml'),'utf8')).matches.find(s=>s.trigger===';campo').vars[0].type,'shell');
 const p=await a.remover('pasta:Tópicos/Terapias');assert(!(await triggers(a.c.oficial)).includes(';campo'));await restaurar(a,p.id);
 assert.equal(YAML.parse(await fs.readFile(path.join(a.c.oficialEmUso,'Tópicos/Terapias/Atalhos.yml'),'utf8')).matches.find(s=>s.trigger===';campo').vars[0].type,'choice');
});
