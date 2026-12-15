from pathlib import Path
from zipfile import ZipFile
from lxml import etree as ET
import json,re

ROOT=Path(__file__).resolve().parents[1]
INPUT=ROOT/'output/documentos/Teses e topicos de todas as pastas do site CDSP.docx'
OUT=ROOT/'output/documentos/Teses e topicos de todas as pastas do site CDSP.json'
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS={'w':W,'r':R};q=lambda t:'{'+W+'}'+t
with ZipFile(INPUT) as z:
    doc=ET.fromstring(z.read('word/document.xml'))
    styles=ET.fromstring(z.read('word/styles.xml'))
    numbering=ET.fromstring(z.read('word/numbering.xml'))
    rels=ET.fromstring(z.read('word/_rels/document.xml.rels'))
    footnotes=ET.fromstring(z.read('word/footnotes.xml'))
style_defs={s.get(q('styleId')):s for s in styles.findall(q('style'))}
numbers={n.get(q('numId')):n.find(q('abstractNumId')).get(q('val')) for n in numbering.findall(q('num')) if n.find(q('abstractNumId')) is not None}
abstract={a.get(q('abstractNumId')):[{'level':int(l.get(q('ilvl'))),'format':l.find(q('numFmt')).get(q('val')) if l.find(q('numFmt')) is not None else 'bullet','text':l.find(q('lvlText')).get(q('val')) if l.find(q('lvlText')) is not None else None} for l in a.findall(q('lvl'))] for a in numbering.findall(q('abstractNum'))}
relationships={x.get('Id'):x.get('Target') for x in rels if x.get('TargetMode')=='External'}
notes={n.get(q('id')):{'id':n.get(q('id')),'text':''.join(n.xpath('.//w:t/text()',namespaces=NS)),'runs':[]} for n in footnotes if int(n.get(q('id'),'0'))>0}
def props(el):
    out={}
    if el is None:return out
    for tag,name in [('b','bold'),('i','italic'),('u','underline'),('strike','strikethrough'),('dstrike','double_strikethrough'),('caps','all_caps'),('smallCaps','small_caps'),('vanish','hidden')]:
        n=el.find(q(tag))
        if n is not None and n.get(q('val'),'1') not in ('0','false','off','none'):out[name]=True
    for tag,name in [('color','color'),('highlight','highlight'),('shd','shading'),('sz','size_half_points'),('vertAlign','vertical_alignment'),('rFonts','font')]:
        n=el.find(q(tag))
        if n is None:continue
        if tag=='rFonts':v={k.split('}')[-1]:val for k,val in n.attrib.items() if k.startswith('{'+W+'}')};v=v or None
        elif tag=='shd':v={'fill':n.get(q('fill')),'pattern':n.get(q('val'))}
        else:v=n.get(q('val'))
        if v is not None:out[name]=v
    return out
def run_style(run):
    rpr=run.find(q('rPr'));out=props(rpr)
    rstyle=rpr.find(q('rStyle')) if rpr is not None else None
    sid=rstyle.get(q('val')) if rstyle is not None else None
    if sid in style_defs:out={'style':sid,**props(style_defs[sid].find(q('rPr'))),**out}
    return out
def para_style(p):
    pp=p.find(q('pPr'));sid=pp.find(q('pStyle')).get(q('val')) if pp is not None and pp.find(q('pStyle')) is not None else 'Normal'
    definition=style_defs.get(sid);based=definition.find(q('basedOn')).get(q('val')) if definition is not None and definition.find(q('basedOn')) is not None else None
    out={'style':sid}
    if based:out['based_on']=based
    ps=definition.find(q('pPr')) if definition is not None else None
    ppr=pp
    for src in [ps,ppr]:
        if src is None:continue
        jc=src.find(q('jc'))
        if jc is not None:out['alignment']=jc.get(q('val'))
        ind=src.find(q('ind'))
        if ind is not None:out['indent']={k.split('}')[-1]:v for k,v in ind.attrib.items()}
        spacing=src.find(q('spacing'))
        if spacing is not None:out['spacing']={k.split('}')[-1]:v for k,v in spacing.attrib.items()}
        outline=src.find(q('outlineLvl'))
        if outline is not None:out['outline_level']=int(outline.get(q('val')))
    num=pp.find(q('numPr')) if pp is not None else None
    if num is not None:
        ni=num.find(q('numId'));li=num.find(q('ilvl'));nid=ni.get(q('val')) if ni is not None else None;level=int(li.get(q('val'),'0')) if li is not None else 0;aid=numbers.get(nid)
        out['list']={'num_id':nid,'level':level,'abstract_id':aid,'definition':next((x for x in abstract.get(aid,[]) if x['level']==level),None)}
    return out
def paragraph(p):
    runs=[]
    for r in p.findall(q('r')):
        text=''.join((t.text or '') for t in r.findall(q('t')))
        if r.find(q('tab')) is not None:text+='\t'
        if r.find(q('br')) is not None:text+='\n'
        if not text and r.find(q('footnoteReference')) is None:continue
        entry={'text':text,'format':run_style(r)}
        ref=r.find(q('footnoteReference'))
        if ref is not None:entry['footnote_reference']=ref.get(q('id'))
        for h in p.findall(q('hyperlink')):
            if r in list(h):
                rid=h.get('{'+R+'}id');anchor=h.get(q('anchor'))
                if rid in relationships:entry['link']=relationships[rid]
                elif anchor:entry['anchor']=anchor
        runs.append(entry)
    return {'type':'paragraph','format':para_style(p),'runs':runs}
root=doc.find(q('body'));folders=[];current=None;current_item=None;blocks=[]
for el in root:
    if el.tag==q('p'):
        pp=el.find(q('pPr'));sid=pp.find(q('pStyle')).get(q('val')) if pp is not None and pp.find(q('pStyle')) is not None else ''
        text=''.join(el.xpath('.//w:t/text()',namespaces=NS))
        if sid.endswith('Subtitle') and text.startswith(('01.','02.','03.','04.','05.','06.','07.','08.','09.','10.','11.','12.','13.','14.','15.','16.','17.','18.','19.','20.','21.','22.','23.','24.','25.','26.')) and ' - ' not in text[:8]:
            if current_item is not None:current_item['blocks']=blocks;current['items'].append(current_item)
            current_item=None;blocks=[];current={'title':text,'items':[]};folders.append(current)
        elif sid.endswith('Heading1') or sid.endswith('Heading2'):
            if current is None:current={'title':'Conteúdo inicial','items':[]};folders.append(current)
            if current_item is not None:current_item['blocks']=blocks;current['items'].append(current_item)
            current_item={'title':text,'blocks':[]};blocks=[]
            current['items'].append(current_item)
            current_item=None
        else:
            if current is None:current={'title':'Conteúdo inicial','items':[]};folders.append(current)
            if current_item is None:current_item={'title':'Conteúdo','blocks':[]}
            blocks.append(paragraph(el))
    elif el.tag==q('tbl'):
        rows=[]
        for tr in el.findall(q('tr')):
            cells=[]
            for tc in tr.findall(q('tc')):
                cells.append({'blocks':[paragraph(p) for p in tc.findall(q('p'))]})
            rows.append({'cells':cells})
        if current_item is None:current_item={'title':'Conteúdo','blocks':[]}
        blocks.append({'type':'table','rows':rows})
    elif el.tag==q('sectPr'):
        pass
if current_item is not None:current_item['blocks']=blocks;current['items'].append(current_item)
result={'schema':'cdsp-site-textos/v1','source':'https://sitecdsp.pages.dev/teses','format_description':'O conteúdo textual foi exportado dos 28 documentos Google Docs ligados às pastas do site. Formatação representada por trecho; estrutura de parágrafos, listas, tabelas, links e notas de rodapé também registrada. Imagens não integram este JSON de texto.','folders':folders,'footnotes':notes}
OUT.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
check=json.loads(OUT.read_text(encoding='utf8'))
print(json.dumps({'file':str(OUT),'folders':len(check['folders']),'items':sum(len(f['items']) for f in check['folders']),'footnotes':len(notes),'characters':sum(len(r['text']) for f in check['folders'] for i in f['items'] for b in i['blocks'] for r in b.get('runs',[])),'bytes':OUT.stat().st_size},ensure_ascii=True))
