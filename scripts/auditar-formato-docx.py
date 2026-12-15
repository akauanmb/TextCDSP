"""Confere fundo e linhas do título/célula diretamente nos XML originais.

python scripts/auditar-formato-docx.py extracao.json pasta-docx relatorio.json
Não usa as funções de conversão do importador para calcular os valores esperados.
"""
import collections
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'

class TituloHTML(HTMLParser):
    def __init__(self,html):
        super().__init__();self.pilha=[];self.titulo=None;self.feed(html)
    def handle_starttag(self,tag,attrs):
        estilo={k.strip():v.strip().lower() for item in dict(attrs).get('style','').split(';') if ':' in item for k,v in [item.split(':',1)]}
        if tag=='h2' and self.titulo is None:
            celula=next((e for t,e in reversed(self.pilha) if t in ('td','th')),None)
            self.titulo={'paragrafo':estilo,'celula':celula}
        if tag not in ('br','img','hr'):self.pilha.append((tag,estilo))
    def handle_endtag(self,tag):
        for i in range(len(self.pilha)-1,-1,-1):
            if self.pilha[i][0]==tag:del self.pilha[i:];break

def auditar(guias,pasta):
    erros=[];verificacoes=collections.Counter();titulos=[]
    for guia in guias:
        with zipfile.ZipFile(pasta/guia['origem']) as z:
            doc=ET.fromstring(z.read('word/document.xml'))
            styles={s.get(W+'styleId'):s for s in ET.fromstring(z.read('word/styles.xml')).findall(W+'style')}
        def herdado(sid,kind,seen=None):
            seen=set() if seen is None else seen
            if not sid or sid in seen or sid not in styles:return {}
            seen.add(sid);s=styles[sid];base=s.find(W+'basedOn');pr=s.find(W+kind)
            return {**herdado(base.get(W+'val') if base is not None else '',kind,seen),**({e.tag:e for e in pr} if pr is not None else {})}
        parent={c:p for p in doc.iter() for c in p}
        body=[e for e in doc.find(W+'body') if not(e.tag==W+'sdt' and e.find('.//'+W+'docPartGallery') is not None)]
        paragraphs=[p for e in body for p in ([e] if e.tag==W+'p' else e.iter(W+'p'))]
        for item in guia['itens']:
            p=paragraphs[item['inicio']];pp=p.find(W+'pPr');sid=p.find(W+'pPr/'+W+'pStyle').get(W+'val')
            props={**herdado(sid,'pPr'),**({e.tag:e for e in pp} if pp is not None else {})}
            html=TituloHTML(item['html']).titulo
            esperado={}
            def conferir(prop,valor,onde):
                verificacoes[onde+':'+prop]+=1
                esperado.setdefault(onde,{})[prop]=valor
                atual=(html or {}).get(onde) or {}
                encontrado=atual.get(prop,atual.get('border') if prop.startswith('border-') else None)
                if prop.startswith('border-') and isinstance(encontrado,str):
                    encontrado=re.sub(r'([0-9]+(?:\.[0-9]+)?)(pt|px)',lambda m:format(float(m[1]),'.10g')+m[2],encontrado)
                if encontrado!=valor:erros.append({'origem':guia['origem'],'titulo':item['titulo'],'onde':onde,'propriedade':prop,'esperado':valor,'obtido':encontrado})
            def conferir_props(pr,onde):
                shade=pr.get(W+'shd')
                fill=shade.get(W+'fill','') if shade is not None else ''
                if re.fullmatch('[a-fA-F0-9]{6}',fill):conferir('background-color','#'+fill.lower(),onde)
                borders=pr.get(W+('pBdr' if onde=='paragrafo' else 'tcBorders'))
                if borders is not None:
                    for side in ('top','right','bottom','left'):
                        edge=borders.find(W+side)
                        if edge is None or edge.get(W+'val','') in ('','nil','none'):continue
                        color=edge.get(W+'color','000000')
                        if not re.fullmatch('[a-fA-F0-9]{6}',color):color='000000'
                        largura=(format(float(edge.get(W+'sz'))/8,'.10g')+'pt') if edge.get(W+'sz') else '1px'
                        linha={'double':'double','dotted':'dotted','dashed':'dashed'}.get(edge.get(W+'val'),'solid')
                        conferir('border-'+side,largura+' '+linha+' #'+color.lower(),onde)
            conferir_props(props,'paragrafo')
            q=parent.get(p)
            while q is not None and q.tag not in (W+'tc',W+'body'):q=parent.get(q)
            if q is not None and q.tag==W+'tc':
                cp=q.find(W+'tcPr');conferir_props({e.tag:e for e in cp} if cp is not None else {},'celula')
            titulos.append({'origem':guia['origem'],'titulo':item['titulo'],'esperadoNoXML':esperado})
    return {'titulos':len(titulos),'propriedadesConferidas':sum(verificacoes.values()),'porPropriedade':dict(verificacoes),'erros':erros,'itens':titulos}

if __name__=='__main__':
    resultado=auditar(json.loads(Path(sys.argv[1]).read_text(encoding='utf-8')),Path(sys.argv[2]))
    out=Path(sys.argv[3]);out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(resultado,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({k:v for k,v in resultado.items() if k!='itens'},ensure_ascii=True))
    sys.exit(1 if resultado['erros'] else 0)
