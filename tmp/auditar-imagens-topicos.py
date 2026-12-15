import hashlib, io, json, posixpath, zipfile, xml.etree.ElementTree as ET
from pathlib import Path

root=Path(__file__).resolve().parents[1]
report=json.loads((root/'output/auditoria-duplicados/auditoria.json').read_text(encoding='utf-8'))
names={i['origem'] for g in report['grupos'] if g['comImagens'] for i in g['itens'] if i['origem']}
R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
A='{http://schemas.openxmlformats.org/drawingml/2006/main}'
images={}
with zipfile.ZipFile(r'C:\Users\akauanbarros\Downloads\Tópicos Fragmentados-20261214T141326Z-1-001.zip') as source:
    for name in names:
        with zipfile.ZipFile(io.BytesIO(source.read(name))) as doc:
            xml=ET.fromstring(doc.read('word/document.xml'))
            rels={r.get('Id'):r.get('Target') for r in ET.fromstring(doc.read('word/_rels/document.xml.rels'))}
            targets={posixpath.normpath(posixpath.join('word',rels[n.get(R+'embed')])) for n in xml.iter(A+'blip') if n.get(R+'embed') in rels}
            hashes=sorted({hashlib.sha256(doc.read(t)).hexdigest() for t in targets if t in doc.namelist()})
            images[name]={'imagensNoCorpo':len(targets),'hashes':hashes,'assinatura':hashlib.sha256(json.dumps(hashes).encode()).hexdigest()}
for g in report['grupos']:
    docs=[images[i['origem']] for i in g['itens'] if i['origem'] in images]
    if docs:
        g['documentosComImagensLidos']=len(docs)
        g['variantesDeImagensNoCorpo']=len({i['assinatura'] for i in docs})
        g['imagensDistintasNoCorpo']=len({h for i in docs for h in i['hashes']})
report['imagensOrigensConferidas']=len(images)
(root/'output/auditoria-duplicados/auditoria.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
(root/'output/auditoria-duplicados/imagens-origens.json').write_text(json.dumps(images,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps([{'id':g['id'],'ocorrencias':g['ocorrencias'],'documentos':g.get('documentosComImagensLidos'),'variantesImagens':g.get('variantesDeImagensNoCorpo'),'imagensDistintas':g.get('imagensDistintasNoCorpo'),'titulo':g['itens'][0]['label']} for g in report['grupos'] if g['comImagens']],ensure_ascii=False,indent=2))
