import json,re,html as escape
from pathlib import Path
from lxml import html
from docx import Document
from docx.shared import Pt,Cm,RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT=Path(__file__).resolve().parents[1]
folders=json.loads((ROOT/'tmp/pastas-extraidas.json').read_text(encoding='utf8'))
original=json.loads((ROOT/'Text Blaze Export.json').read_text(encoding='utf-8-sig'))
order={f['name'].replace('/','-'):i for i,f in enumerate(original['folders'])}
folders.sort(key=lambda f:order.get(f['name'],1000))
doc=Document()
sec=doc.sections[0]
sec.page_width=Cm(21);sec.page_height=Cm(29.7)
sec.top_margin=sec.bottom_margin=Cm(2)
sec.left_margin=sec.right_margin=Cm(2.2)
normal=doc.styles['Normal'];normal.font.name='Arial';normal.font.size=Pt(11)
normal.paragraph_format.space_after=Pt(0)
normal.paragraph_format.line_spacing=1
for name in ['Title','Heading 1','Heading 2']:
    doc.styles[name].font.color.rgb=RGBColor(0,0,0)
doc.add_paragraph('Textos das pastas do TextCDSP','Title')
parts=['<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Textos das pastas do TextCDSP</title><style>body{font:11pt Arial;margin:2cm;line-height:normal}h1,h2{color:black}h1{break-before:page}p{margin:0;white-space:pre-wrap}article{margin-bottom:24pt}a{overflow-wrap:anywhere}</style></head><body><h1 style="break-before:auto">Textos das pastas do TextCDSP</h1>']
expected=[]

def source(s):
    rich='html' in s
    body=s.get('html') if rich else escape.escape(s.get('replace',''))
    for v in s.get('vars',[]):
        name=v['name'];typ=v['type'];params=v.get('params',{})
        if typ=='choice':
            values=[]
            for val in params.get('values',[]):
                text=val.get('id','') if isinstance(val,dict) else val
                if text and text not in values:values.append(text)
            replacement='<br/>'.join(values)
            body=body.replace('{{'+name+'}}',replacement)
        elif typ=='date':body=body.replace('{{'+name+'}}','[Data atual]')
        elif typ=='clipboard':body=body.replace('{{'+name+'}}','[Área de transferência]')
        elif typ=='form':
            body=re.sub(r'\{\{'+re.escape(name)+r'\.([^}]+)\}\}',lambda m:'['+m[1].replace('_',' ')+']',body)
    if not rich:
        body=''.join('<p>'+line+'</p>' for line in body.split('\n'))
    return body

def style_for(el,inherited):
    st=dict(inherited)
    for entry in el.get('style','').split(';'):
        if ':' in entry:
            k,v=entry.split(':',1);st[k.strip()]=v.strip()
    for tag,key in [('b','bold'),('strong','bold'),('i','italic'),('em','italic'),('u','underline'),('s','strike'),('strike','strike')]:
        if el.tag==tag:st[key]=True
    if el.tag=='a':st['href']=el.get('href','')
    return st

def text_run(p,text,st):
    if not text:return
    r=p.add_run(text)
    for key in ['bold','italic','underline']:
        if key in st:setattr(r,key,st[key])
    if st.get('strike'):r.font.strike=True
    if 'font-family' in st:r.font.name=st['font-family'].strip("'\"")
    if 'font-size' in st:r.font.size=Pt(float(re.sub('[^0-9.]','',st['font-size'])))
    if re.fullmatch('#[0-9a-fA-F]{6}',st.get('color','')):r.font.color.rgb=RGBColor.from_string(st['color'][1:])
    if 'background-color' in st:
        sh=OxmlElement('w:shd');sh.set(qn('w:fill'),st['background-color'].lstrip('#'));r._element.get_or_add_rPr().append(sh)
    if st.get('href'):
        link=OxmlElement('w:hyperlink')
        rel=doc.part.relate_to(st['href'],'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink',is_external=True)
        link.set(qn('r:id'),rel);p._p.remove(r._r);link.append(r._r);p._p.append(link)

def inline(el,p,st):
    st=style_for(el,st)
    text_run(p,el.text,st)
    for child in el:
        if child.tag=='br':p.add_run().add_break()
        elif child.tag not in ['ul','ol']:inline(child,p,st)
        text_run(p,child.tail,st)

def blocks(el,st=None,depth=0,list_type=None,index=0):
    st=style_for(el,st or {})
    if el.tag in ['p','li']:
        p=doc.add_paragraph()
        alignment=st.get('text-align')
        if alignment:p.alignment={'justify':WD_ALIGN_PARAGRAPH.JUSTIFY,'center':WD_ALIGN_PARAGRAPH.CENTER,'right':WD_ALIGN_PARAGRAPH.RIGHT,'left':WD_ALIGN_PARAGRAPH.LEFT}.get(alignment)
        if el.tag=='li':
            p.paragraph_format.left_indent=Cm(.65*max(1,depth))
            p.paragraph_format.first_line_indent=Cm(-.4)
            text_run(p,(str(index)+'. ' if list_type=='ol' else '• '),{})
        inline(el,p,st)
        if not p.text and not len(p._p.findall(qn('w:hyperlink'))):p.add_run('\u00a0')
        for child in el:
            if child.tag in ['ul','ol']:blocks(child,st,depth)
    elif el.tag in ['ul','ol']:
        start=int(el.get('start','1'))
        for i,child in enumerate(el):blocks(child,st,depth+1,el.tag,i+start)
    else:
        if el.text and el.text.strip():
            p=doc.add_paragraph();text_run(p,el.text,st)
        for child in el:
            blocks(child,st,depth,list_type,index)
            if child.tail and child.tail.strip():
                p=doc.add_paragraph();text_run(p,child.tail,st)

for folder in folders:
    h=doc.add_paragraph(folder['name'],'Heading 1');h.paragraph_format.page_break_before=True
    parts.append('<h1>'+escape.escape(folder['name'])+'</h1>')
    for s in folder['snippets']:
        doc.add_paragraph(s['label'],'Heading 2')
        body=source(s)
        tree=html.fragment_fromstring(body,create_parent='div')
        expected.append({'folder':folder['name'],'label':s['label'],'text':tree.text_content()})
        blocks(tree)
        doc.add_paragraph()
        parts.append('<article><h2>'+escape.escape(s['label'])+'</h2>'+body+'</article>')
parts.append('</body></html>')
out=ROOT/'output/documentos';out.mkdir(exist_ok=True)
doc.save(out/'Textos de todas as pastas.docx')
(out/'Textos de todas as pastas.html').write_text(''.join(parts),encoding='utf8')
(ROOT/'tmp/conferencia-extracao.json').write_text(json.dumps(expected,ensure_ascii=False),encoding='utf8')
print(json.dumps({'pastas':len(folders),'itens':len(expected),'caracteres':sum(len(e['text']) for e in expected),'docx':str(out/'Textos de todas as pastas.docx')},ensure_ascii=True))
