"""Separa exportações DOCX das guias do Drive por títulos, sem alterar as fontes.

python scripts/separar-topicos-drive.py pasta-dos-docx saida.json
Títulos 2 e 3 abrem tópicos e são convertidos em h2; Títulos 1 encerram
a seção anterior. Estilos derivados conservam a formatação original.
"""
import collections
import copy
import hashlib
import importlib.util
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location('importador', Path(__file__).with_name('importar-topicos.py'))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
W = mod.W


def separar(data, nome):
    import io
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        document = ET.fromstring(z.read('word/document.xml'))
        styles = {s.get(W+'styleId'): s for s in ET.fromstring(z.read('word/styles.xml')).findall(W+'style')} if 'word/styles.xml' in z.namelist() else {}
    def level(p):
        sid = mod.val(p.find(W+'pPr/'+W+'pStyle'))
        seen = set()
        while sid and sid not in seen:
            seen.add(sid)
            m = re.fullmatch(r'(?:Heading|T[íi]tulo)\s*([1-6])', sid, re.I)
            if m: return int(m[1])
            s = styles.get(sid)
            sid = mod.val(s.find(W+'basedOn')) if s is not None else ''
        return None
    body = []
    for e in document.find(W+'body'):
        if e.tag == W+'sdt' and e.find('.//'+W+'docPartGallery') is not None: continue
        body.append(e)
    paragraphs = [p for e in body for p in ([e] if e.tag == W+'p' else e.iter(W+'p'))]
    positions = {id(p):i for i,p in enumerate(paragraphs)}
    titles = []
    boundaries = []
    promoted = set()
    for i,p in enumerate(paragraphs):
        t = mod.text(p).strip()
        if not t: continue
        sid = mod.val(p.find(W+'pPr/'+W+'pStyle'))
        lv = level(p)
        if lv in (2,3):
            promoted.add(sid)
            titles.append((i,t,lv));boundaries.append(i)
        elif lv == 1: boundaries.append(i)
    def prune(e, start, end):
        if e.tag == W+'p': return copy.deepcopy(e) if start <= positions[id(e)] < end else None
        if e.tag in (W+'tbl',W+'tr',W+'tc',W+'sdt',W+'sdtContent'):
            out = ET.Element(e.tag, e.attrib)
            any_content = False
            for child in e:
                if child.tag.endswith('Pr') or child.tag == W+'tblGrid': out.append(copy.deepcopy(child));continue
                kept = prune(child,start,end)
                if kept is not None: out.append(kept);any_content = True
            return out if any_content else None
        return None
    covered = set()
    items = []
    for start,title,source_level in titles:
        end = next((n for n in boundaries if n>start),len(paragraphs))
        section = [out for e in body if (out := prune(e,start,end)) is not None]
        result = mod.extract(data,nome,body_override=section,promote_styles=promoted,recortar=False)
        result.update(titulo=title,inicio=start,fim=end,nivelOrigem=source_level)
        items.append(result);covered.update(range(start,end))
    loose = [{'paragrafo':i,'texto':mod.text(p)} for i,p in enumerate(paragraphs) if i not in covered and mod.text(p).strip() and level(p)!=1]
    return {'origem':nome,'itens':items,'semTopico':loose,'titulos':len(titles),'estilosConvertidos':sorted(promoted)}


def main():
    docs=[]
    for f in sorted(Path(sys.argv[1]).glob('*.docx')):
        data=f.read_bytes()
        result=separar(data,f.name)
        result['documento']=re.sub(r'-[0-9a-f-]{36}$','',f.stem)
        result['sha256']=hashlib.sha256(data).hexdigest()
        docs.append(result)
    output = Path(sys.argv[2]);output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(docs,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({'guias':len(docs),'titulos':sum(d['titulos'] for d in docs),'porDocumento':dict(collections.Counter({n:sum(d['titulos'] for d in docs if d['documento']==n) for n in sorted(set(d['documento'] for d in docs))}))},ensure_ascii=True))

if __name__=='__main__':main()
