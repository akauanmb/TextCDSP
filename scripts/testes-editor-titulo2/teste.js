window.ensaiar = () => {
  const editor = window.CDSPEditor.criarEditor(document.getElementById('ensaio'));
  const area = document.querySelector('.editor-area');
  const escolha = document.querySelector('[aria-label="Estilo do parágrafo"]');
  const resultados=[];
  const verificar=(nome,condicao)=>{resultados.push({nome,passou:Boolean(condicao)});if(!condicao)throw Error(nome);};
  function cursor(no,d=0,fim=d) {
    area.focus();
    const r=document.createRange();r.setStart(no,d);r.setEnd(no,fim);
    const s=document.getSelection();s.removeAllRanges();s.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
  }
  function escolher(valor) { escolha.value=valor;escolha.dispatchEvent(new Event('change',{bubbles:true})); }
  function antes(tipo) {area.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType:tipo}));}
  editor.definirHtml('<h2>Título inicial</h2><p>Corpo externo</p><table><tr><td><h2>Título na célula</h2><p>Corpo da célula</p></td></tr></table>');
  verificar('abrir e salvar conserva dois títulos',(editor.obterHtml().match(/<h2/g)||[]).length===2);
  verificar('texto tem separação entre título e corpo da célula',editor.obterTexto().includes('Título na célula\nCorpo da célula'));
  cursor(area.querySelector('td p').firstChild,3);
  verificar('barra reconhece Texto normal dentro da célula',escolha.value==='');
  escolher('Título 2');
  verificar('selector muda só o corpo da célula para título',editor.obterHtml().includes('<h2>Corpo da célula</h2>'));
  verificar('cursor após redesenho fica no mesmo caractere',document.getSelection().anchorNode.textContent==='Corpo da célula'&&document.getSelection().anchorOffset===3);
  antes('historyUndo');
  verificar('desfazer restaura o parágrafo comum',editor.obterHtml().includes('<p>Corpo da célula</p>'));
  antes('historyRedo');
  verificar('refazer restaura Título 2',editor.obterHtml().includes('<h2>Corpo da célula</h2>'));
  escolher('');
  verificar('voltar a Texto normal mantém o título vizinho',editor.obterHtml().includes('<h2>Título na célula</h2><p>Corpo da célula</p>'));
  cursor(area.querySelector('td h2').firstChild,2,5);
  document.querySelector('[aria-label="Negrito (Ctrl+B)"]').click();
  verificar('formatar trecho em título na célula não desloca o texto',editor.obterHtml().includes('<h2>Tí<b>tul</b>o na célula</h2>'));
  editor.definirHtml('<h2>ABC</h2><p>Corpo</p>');
  cursor(area.querySelector('h2').firstChild,3);
  antes('insertParagraph');
  verificar('Enter ao fim do título desenha parágrafo normal',area.children[1].tagName==='P'&&escolha.value==='');
  editor.definirHtml('<table><tr><td><h2>A<br>B</h2><p>Corpo</p></td></tr></table>');
  verificar('br dentro do título não vira dois títulos',editor.obterHtml().includes('<h2>A<br>B</h2><p>Corpo</p>'));
  const original = '<table><tr><td style="background-color:#f2f2f2;border-top:1px solid #000080;border-bottom:1px solid #000000"><h2 style="background-color:#ffff00;border-top:1px solid #000000;border-bottom:1px solid #000000">Título original</h2><p>Corpo normal</p></td></tr></table>';
  editor.definirHtml(original);
  verificar('HTML de abertura conserva fundo e lados das bordas',editor.obterHtml()===original);
  const td = area.querySelector('td'), h2 = area.querySelector('h2');
  verificar('fundo cinza da célula está desenhado',getComputedStyle(td).backgroundColor==='rgb(242, 242, 242)');
  verificar('grifo amarelo do título está desenhado',getComputedStyle(h2).backgroundColor==='rgb(255, 255, 0)');
  verificar('célula não ganha linhas laterais que não existem na fonte',getComputedStyle(td).borderLeftStyle==='none'&&getComputedStyle(td).borderRightStyle==='none');
  verificar('linhas acima e abaixo estão desenhadas',getComputedStyle(h2).borderTopStyle==='solid'&&getComputedStyle(h2).borderBottomStyle==='solid');
  cursor(h2.firstChild,0,6);
  document.querySelector('[aria-label="Negrito (Ctrl+B)"]').click();
  verificar('editar mantém fundo e bordas da célula e do título',editor.obterHtml().includes('background-color:#f2f2f2;border-top:1px solid #000080;border-bottom:1px solid #000000')&&editor.obterHtml().includes('background-color:#ffff00;border-top:1px solid #000000;border-bottom:1px solid #000000'));
  antes('historyUndo');
  verificar('desfazer restaura toda a formatação original',editor.obterHtml()===original);
  editor.definirHtml('<h2>Título sem negrito explícito</h2>');
  verificar('o editor não inventa negrito no título',getComputedStyle(area.querySelector('h2')).fontWeight===getComputedStyle(area).fontWeight);
  editor.definirHtml(original);
  return resultados;
};
