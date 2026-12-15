from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from lxml import etree as E
from copy import deepcopy
import re,json

ROOT=Path(__file__).resolve().parents[1]
SRC=Path(r'C:\Users\akauanbarros\AppData\Local\Packages\openai.codex_2p2nqsd0c76g0\AC\#!sandbox.{88e65740-23e1-4a83-a830-a723dfedad69}\Temp/browser-use/exports')
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
P='http://schemas.openxmlformats.org/package/2006/relationships'
NS={'w':W,'r':R}
q=lambda n:'{'+W+'}'+n
parse=lambda z,n:E.fromstring(z.read(n))
xml=lambda x:E.tostring(x,xml_declaration=True,encoding='UTF-8',standalone=True)
def key(p):
    m=re.match(r'(\d+)(?:\.(\d+))?',p.name)
    return int(m[1]),int(m[2] or 0)
files=sorted(SRC.glob('*.docx'),key=key)
assert len(files)==28
with ZipFile(files[0]) as z:
    data={n:z.read(n) for n in z.namelist() if not n.startswith('word/media/')}
    document=parse(z,'word/document.xml')
    body=document.find(q('body'))
    for child in list(body):body.remove(child)
    styles=parse(z,'word/styles.xml')
    for s in styles.findall(q('style')):styles.remove(s)
    numbering=E.Element(q('numbering'),nsmap={'w':W})
    rels=parse(z,'word/_rels/document.xml.rels')
    for rel in list(rels):
        if rel.get('Type','').endswith(('/image','/hyperlink','/footnotes','/header','/footer')):rels.remove(rel)
footnotes=E.Element(q('footnotes'),nsmap={'w':W,'r':R})
frel=E.Element('{'+P+'}Relationships',nsmap={None:P})
next_rel=1000;next_num=1;next_abs=1;next_note=1;next_bookmark=1
report=[];expected_text=[]
for ix,file in enumerate(files,1):
    with ZipFile(file) as z:
        srcdoc=parse(z,'word/document.xml');srcbody=srcdoc.find(q('body'))
        srcstyles=parse(z,'word/styles.xml')
        stylemap={s.get(q('styleId')):f'd{ix}_'+s.get(q('styleId')) for s in srcstyles.findall(q('style'))}
        numroot=parse(z,'word/numbering.xml') if 'word/numbering.xml' in z.namelist() else None
        nmap={};amap={}
        if numroot is not None:
            for a in numroot.findall(q('abstractNum')):
                amap[a.get(q('abstractNumId'))]=str(next_abs);next_abs+=1
            for n in numroot.findall(q('num')):
                nmap[n.get(q('numId'))]=str(next_num);next_num+=1
        relmap={}
        srcrels=parse(z,'word/_rels/document.xml.rels')
        for rel in srcrels:
            if rel.get('TargetMode')=='External':
                rid='rId'+str(next_rel);next_rel+=1
                relmap[rel.get('Id')]=rid
                new=deepcopy(rel);new.set('Id',rid);rels.append(new)
        fnmap={}
        bookmark_ids={}
        bookmark_names={}
        for bookmark in srcbody.iter(q('bookmarkStart')):
            old=bookmark.get(q('id'))
            bookmark_ids[old]=str(next_bookmark);next_bookmark+=1
            if bookmark.get(q('name')):bookmark_names[bookmark.get(q('name'))]=f'd{ix}_'+bookmark.get(q('name'))
        if 'word/footnotes.xml' in z.namelist():
            fn=parse(z,'word/footnotes.xml')
            for note in fn:
                old=note.get(q('id'))
                if note.get(q('type')) in ['separator','continuationSeparator'] or int(old)<0:
                    if ix==1:footnotes.append(deepcopy(note))
                    continue
                fnmap[old]=str(next_note);next_note+=1
            if 'word/_rels/footnotes.xml.rels' in z.namelist():
                for rel in parse(z,'word/_rels/footnotes.xml.rels'):
                    if rel.get('TargetMode')=='External':
                        rid='rId'+str(next_rel);next_rel+=1
                        relmap['fn:'+rel.get('Id')]=rid
                        new=deepcopy(rel);new.set('Id',rid);frel.append(new)
        def adapt(root,isnote=False):
            for el in list(root.iter()):
                if el.tag in [q('drawing'),q('pict'),q('object')]:
                    if el.getparent() is not None:el.getparent().remove(el)
                    continue
                if el.tag in [q('pStyle'),q('rStyle'),q('basedOn'),q('next'),q('link')]:
                    val=el.get(q('val'))
                    if val in stylemap:el.set(q('val'),stylemap[val])
                if el.tag==q('numId') and el.get(q('val')) in nmap:el.set(q('val'),nmap[el.get(q('val'))])
                if el.tag==q('abstractNumId') and el.get(q('val')) in amap:el.set(q('val'),amap[el.get(q('val'))])
                if el.tag==q('footnoteReference'):el.set(q('id'),fnmap[el.get(q('id'))])
                if el.tag in [q('bookmarkStart'),q('bookmarkEnd')] and el.get(q('id')) in bookmark_ids:el.set(q('id'),bookmark_ids[el.get(q('id'))])
                if el.tag==q('bookmarkStart') and el.get(q('name')) in bookmark_names:el.set(q('name'),bookmark_names[el.get(q('name'))])
                if el.tag==q('hyperlink') and el.get(q('anchor')) in bookmark_names:el.set(q('anchor'),bookmark_names[el.get(q('anchor'))])
                for attr in list(el.attrib):
                    if attr.startswith('{'+R+'}'):
                        old=el.get(attr);new=relmap.get(('fn:' if isnote else '')+old)
                        if new:el.set(attr,new)
                        else:del el.attrib[attr]
            # Make the source Normal style explicit, preserving each document's defaults.
            default=next((s.get(q('styleId')) for s in srcstyles.findall(q('style')) if s.get(q('default'))=='1' and s.get(q('type'))=='paragraph'),'Normal')
            for p in root.iter(q('p')):
                pp=p.find(q('pPr'))
                if pp is None:pp=E.Element(q('pPr'));p.insert(0,pp)
                if pp.find(q('pStyle')) is None:
                    ps=E.Element(q('pStyle'));ps.set(q('val'),stylemap.get(default,default));pp.insert(0,ps)
        for s in srcstyles.findall(q('style')):
            new=deepcopy(s);old=new.get(q('styleId'));new.set(q('styleId'),stylemap[old]);new.attrib.pop(q('default'),None)
            adapt(new);styles.append(new)
        if numroot is not None:
            for n in numroot:
                if n.tag not in [q('abstractNum'),q('num')]:continue
                new=deepcopy(n)
                attr=q('abstractNumId') if n.tag==q('abstractNum') else q('numId')
                new.set(attr,(amap if n.tag==q('abstractNum') else nmap)[new.get(attr)])
                adapt(new);numbering.append(new)
        if 'word/footnotes.xml' in z.namelist():
            for note in fn:
                old=note.get(q('id'))
                if old not in fnmap:continue
                new=deepcopy(note);new.set(q('id'),fnmap[old]);adapt(new,True);footnotes.append(new)
        text=''.join(srcbody.itertext())
        expected_text.extend(srcbody.xpath('.//w:t/text()',namespaces=NS))
        adapt(srcbody)
        # Remove source headers, footers and non-text objects; retain section geometry.
        for tag in ['headerReference','footerReference','commentRangeStart','commentRangeEnd','commentReference']:
            for el in list(srcbody.iter(q(tag))):el.getparent().remove(el)
        sect=srcbody.find(q('sectPr'))
        if sect is not None:srcbody.remove(sect)
        for child in list(srcbody):body.append(child)
        if ix<len(files):
            p=E.SubElement(body,q('p'));pp=E.SubElement(p,q('pPr'))
            if sect is not None:
                typ=sect.find(q('type'))
                if typ is None:typ=E.SubElement(sect,q('type'))
                typ.set(q('val'),'nextPage');pp.append(sect)
        elif sect is not None:body.append(sect)
        report.append({'arquivo':file.name,'caracteres':len(text),'paragrafos':len(srcbody.findall(q('p')))})
rels.append(E.Element('{'+P+'}Relationship',Id='rIdFootnotesMerged',Type=R+'/footnotes',Target='footnotes.xml'))
data['word/document.xml']=xml(document);data['word/styles.xml']=xml(styles)
data['word/numbering.xml']=xml(numbering);data['word/footnotes.xml']=xml(footnotes)
data['word/_rels/document.xml.rels']=xml(rels);data['word/_rels/footnotes.xml.rels']=xml(frel)
ct=E.fromstring(data['[Content_Types].xml']);CT='http://schemas.openxmlformats.org/package/2006/content-types'
if not any(e.get('PartName')=='/word/footnotes.xml' for e in ct):ct.append(E.Element('{'+CT+'}Override',PartName='/word/footnotes.xml',ContentType='application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml'))
data['[Content_Types].xml']=xml(ct)
actual=document.xpath('.//w:body//w:t/text()',namespaces=NS)
assert actual==expected_text,'Divergência de texto na compilação'
out=ROOT/'output/documentos/Teses e topicos de todas as pastas do site CDSP.docx'
with ZipFile(out,'w',ZIP_DEFLATED) as z:
    for name,content in data.items():z.writestr(name,content)
(ROOT/'tmp/conferencia-site.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'documentos':len(files),'texto_preservado':True,'caracteres':sum(len(t) for t in actual),'notas':next_note-1,'arquivo':str(out),'bytes':out.stat().st_size},ensure_ascii=True))
