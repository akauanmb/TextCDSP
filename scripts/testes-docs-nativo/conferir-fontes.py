import json, re, unicodedata, zipfile, xml.etree.ElementTree as E
from pathlib import Path
raiz=Path(__file__).resolve().parents[2]
def normalizar(s):
    return ''.join(c for c in unicodedata.normalize('NFD',s).lower() if c.isalnum())
itens=json.loads((raiz/'tmp/fontes-nativas-auditoria.json').read_text(encoding='utf8'))
resultados=[]
for i in itens:
    with zipfile.ZipFile(raiz/i['docx']) as z:
        xml=E.fromstring(z.read('word/document.xml'))
        texto=''.join(e.text or '' for e in xml.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t'))
    a,b=normalizar(i['texto']),normalizar(texto)
    primeiro=next((p for p,(x,y) in enumerate(zip(a,b)) if x!=y),min(len(a),len(b)))
    resultados.append({'nome':i['nome'],'igual':a==b,'caracteresNativos':len(a),'caracteresDocx':len(b),'diferenca':None if a==b else {'posicao':primeiro,'nativo':a[max(0,primeiro-50):primeiro+100],'docx':b[max(0,primeiro-50):primeiro+100]}})
saida={'guias':len(itens),'iguais':sum(i['igual'] for i in resultados),'resultados':resultados}
(raiz/'output/reorganizacao-nativa/fontes-conferencia.json').write_text(json.dumps(saida,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({**{k:v for k,v in saida.items() if k!='resultados'},'diferentes':[i for i in resultados if not i['igual']]},ensure_ascii=False,indent=2))
