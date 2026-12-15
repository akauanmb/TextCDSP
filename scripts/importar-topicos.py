"""Extrai os DOCX de um ZIP para revisão/importação de snippets, sem alterar as fontes.

Uso: python scripts/importar-topicos.py entrada.zip saida.json
O JSON intermediário contém HTML, texto de conferência e perdas de formatação.
"""
import collections
import html
import io
import json
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
def val(e, default=''):
    return e.get(W+'val', default) if e is not None else default
def text(e):
    return ''.join(n.text or '' for n in e.iter(W+'t'))
def norm(s):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower())
def title(s):
    return re.sub(r'\(\d+\)$', '', re.sub(r'^\d+\s*[-–.]\s*', '', s)).strip()
def props(e):
    return {n.tag[len(W):]: n for n in e} if e is not None else {}
def css(s):
    return ';'.join(k+':'+str(v) for k,v in s.items())
def wrap(tag, body, style=None):
    return '<'+tag+(' style="'+html.escape(css(style), quote=True)+'"' if style else '')+'>'+body+'</'+tag+'>'

def extract(data, name, body_override=None, promote_styles=None, recortar=True):
    z = zipfile.ZipFile(io.BytesIO(data))
    doc = ET.fromstring(z.read('word/document.xml'))
    body = list(doc.find(W+'body')) if body_override is None else body_override
    warnings = collections.Counter()
    styles = {}
    defaults = {}
    paragraph_defaults = {}
    default_style = 'Normal'
    if 'word/styles.xml' in z.namelist():
        sx = ET.fromstring(z.read('word/styles.xml'))
        styles = {s.get(W+'styleId'): s for s in sx.findall(W+'style')}
        defaults = props(sx.find(W+'docDefaults/'+W+'rPrDefault/'+W+'rPr'))
        paragraph_defaults = props(sx.find(W+'docDefaults/'+W+'pPrDefault/'+W+'pPr'))
        default_style = next((s.get(W+'styleId') for s in sx.findall(W+'style') if s.get(W+'type')=='paragraph' and s.get(W+'default')=='1'),'Normal')
    def merged(*layers):
        result={}
        for layer in layers:
            for key,value in layer.items():
                if key in ('spacing','ind','rFonts','lang') and key in result:
                    clone=ET.Element(value.tag,{**result[key].attrib,**value.attrib})
                    clone.extend(list(value));result[key]=clone
                else:result[key]=value
        return result
    def style_props(sid, kind, seen=None):
        seen = set() if seen is None else seen
        if not sid or sid in seen or sid not in styles: return {}
        seen.add(sid)
        s = styles[sid]
        return merged(style_props(val(s.find(W+'basedOn')), kind, seen),props(s.find(W+kind)))
    rels = {}
    if 'word/_rels/document.xml.rels' in z.namelist():
        rels = {e.get('Id'):e.get('Target') for e in ET.fromstring(z.read('word/_rels/document.xml.rels')) if e.get('TargetMode') == 'External'}
    nums, abstracts = {}, {}
    if 'word/numbering.xml' in z.namelist():
        nx = ET.fromstring(z.read('word/numbering.xml'))
        nums = {n.get(W+'numId'):val(n.find(W+'abstractNumId')) for n in nx.findall(W+'num')}
        abstracts = {(a.get(W+'abstractNumId'),l.get(W+'ilvl')):val(l.find(W+'numFmt')) for a in nx.findall(W+'abstractNum') for l in a.findall(W+'lvl')}
    def heading_level(p):
        sid = val(p.find(W+'pPr/'+W+'pStyle'))
        if promote_styles and sid in promote_styles: return 2
        seen = set()
        while sid and sid not in seen:
            seen.add(sid)
            m = re.search(r'(?:Heading|T[íi]tulo)(\d)', sid, re.I)
            if m: return int(m[1])
            definition = styles.get(sid)
            sid = val(definition.find(W+'basedOn')) if definition is not None else ''
        return None
    def heading(e):
        candidates = [e] if e.tag == W+'p' else list(e.iter(W+'p')) if e.tag == W+'tbl' else []
        for p in candidates:
            # Mantenha os limites da importação original; herança só altera a marcação de saída.
            sid = val(p.find(W+'pPr/'+W+'pStyle'))
            m = re.search(r'(?:Heading|T[íi]tulo)(\d)', sid, re.I)
            level = int(m[1]) if m else None
            t = text(p).strip()
            if level and t: return level, t
        return None
    headings = [(i, heading(e)) for i,e in enumerate(body) if heading(e)]
    target = norm(title(Path(name).stem))
    matches = [(i,h) for i,h in headings if len(target)>12 and (norm(h[1]).startswith(target) or target.startswith(norm(h[1])))]
    selection = None
    if recortar and len(headings)>1 and matches:
        # O título do arquivo pode estar truncado. Prefira a correspondência mais longa.
        ranked = sorted(matches, key=lambda x:(min(len(norm(x[1][1])),len(target)),x[0]), reverse=True)
        start, h = ranked[0]
        end = next((i for i,k in headings if i>start and k[0]<=h[0]),len(body))
        selection = {'inicio':start,'fim':end,'titulo':h[1], 'candidatos':len(matches)}
        body = body[start:end]
    elif recortar and len(headings)>1 and re.match(r'^\d+\s*[-–.]',Path(name).stem):
        warnings['documento com vários títulos sem correspondência ao nome'] += 1
    refs = []
    def run(r, base):
        rp = props(r.find(W+'rPr'))
        rp = merged(base,style_props(val(rp.get('rStyle')),'rPr'),rp)
        chunks=[]
        for n in r:
            if n.tag == W+'t': chunks.append(html.escape(n.text or ''))
            elif n.tag in (W+'br',W+'cr'): chunks.append('<br>')
            elif n.tag == W+'tab': chunks.append('&#9;')
            elif n.tag in (W+'footnoteReference',W+'endnoteReference'):
                ref=(n.tag[len(W):].replace('Reference',''),n.get(W+'id'))
                if ref not in refs: refs.append(ref)
                chunks.append('<sup>['+str(refs.index(ref)+1)+']</sup>')
            elif n.tag in (W+'drawing',W+'pict',W+'object'):
                warnings['imagem ou objeto não suportado']+=1
        out=''.join(chunks)
        if not out: return ''
        st={}
        font=rp.get('rFonts')
        f=(font.get(W+'ascii') or font.get(W+'hAnsi')) if font is not None else None
        # O padrão sem rFonts foi conferido no conteúdo nativo copiado do Docs.
        if f or defaults:st['font-family']=f or 'Times New Roman'
        size=val(rp.get('sz'))
        if size: st['font-size']=str(float(size)/2)+'pt'
        color=val(rp.get('color'))
        if re.fullmatch('[a-fA-F0-9]{6}',color): st['color']='#'+color
        bg=val(rp.get('highlight'))
        if bg and bg!='none': st['background-color']=bg
        shd=rp.get('shd')
        if shd is not None and re.fullmatch('[a-fA-F0-9]{6}',shd.get(W+'fill','')): st['background-color']='#'+shd.get(W+'fill')
        if st: out=wrap('span',out,st)
        for key,tag in [('b','b'),('i','i'),('u','u'),('strike','s'),('dstrike','s')]:
            if key in rp and val(rp[key],'1') not in ('0','false','off','none'): out=wrap(tag,out)
        if val(rp.get('vertAlign'))=='superscript':out=wrap('sup',out)
        if val(rp.get('vertAlign'))=='subscript':warnings['subscrito não suportado']+=1
        return out
    def inline(e, base):
        out=[]
        for n in e:
            if n.tag==W+'r':out.append(run(n,base))
            elif n.tag==W+'hyperlink':
                content=inline(n,base);url=rels.get(n.get(R+'id'),'')
                # Um link aplicado só a uma imagem mantém ao menos o endereço da fonte.
                out.append('<a href="'+html.escape(url,quote=True)+'">'+(content or html.escape(url))+'</a>' if re.match(r'^https?://',url,re.I) else content)
            elif n.tag in (W+'ins',W+'sdt',W+'sdtContent',W+'smartTag',W+'fldSimple'):out.append(inline(n,base))
            elif n.tag in (W+'del', W+'moveFrom'):warnings['texto excluído por revisão omitido']+=1
        return ''.join(out)
    def border(e):
        if e is not None and val(e) not in ('','none','nil'):
            c=e.get(W+'color','000000');kind={'single':'solid','double':'double','dotted':'dotted','dashed':'dashed'}.get(val(e),'solid')
            size=str(float(e.get(W+'sz'))/8)+'pt' if e.get(W+'sz') is not None else '1px'
            return size+' '+kind+' #'+(c if re.fullmatch('[a-fA-F0-9]{6}',c) else '000000')
        return None
    def para(p):
        pp=props(p.find(W+'pPr'));sid=val(pp.get('pStyle'),default_style)
        pp=merged(paragraph_defaults,style_props(sid,'pPr'),pp); st={}
        align=val(pp.get('jc')); align={'both':'justify','distribute':'justify'}.get(align,align)
        if align in ('left','right','center','justify'):st['text-align']=align
        ind=pp.get('ind')
        st['margin-left']=str(float(ind.get(W+'left',ind.get(W+'start','0')))/20 if ind is not None else 0)+'pt'
        st['margin-right']=str(float(ind.get(W+'right',ind.get(W+'end','0')))/20 if ind is not None else 0)+'pt'
        first=float(ind.get(W+'firstLine','0'))-float(ind.get(W+'hanging','0')) if ind is not None else 0
        st['text-indent']=str(first/20)+'pt'
        spacing=pp.get('spacing')
        st['margin-top']=str(float(spacing.get(W+'before','0'))/20 if spacing is not None else 0)+'pt'
        st['margin-bottom']=str(float(spacing.get(W+'after','0'))/20 if spacing is not None else 0)+'pt'
        if spacing is not None and spacing.get(W+'line'):
            line=float(spacing.get(W+'line'))
            st['line-height']=str(line/240*1.2) if spacing.get(W+'lineRule','auto')=='auto' else str(line/20)+'pt'
        if not paragraph_defaults and ind is None and spacing is None:
            for key in ('margin-left','margin-right','text-indent','margin-top','margin-bottom'):st.pop(key,None)
        b=pp.get('pBdr')
        if b is not None:
            for side in ('top','right','bottom','left'):
                v=border(b.find(W+side))
                if v:st['border-'+side]=v
                edge=b.find(W+side)
                if v and edge.get(W+'space') is not None:st['padding-'+side]=edge.get(W+'space')+'pt'
        shd=pp.get('shd')
        if shd is not None and re.fullmatch('[a-fA-F0-9]{6}',shd.get(W+'fill','')):st['background-color']='#'+shd.get(W+'fill')
        base=merged(defaults,style_props(default_style,'rPr'),style_props(sid,'rPr'))
        content=inline(p,base)
        content=content or '&nbsp;'
        num=pp.get('numPr')
        is_heading=heading_level(p)==2 and bool(text(p).strip())
        if num is not None and not is_heading and val(num.find(W+'numId')) not in ('','0'):
            nid=val(num.find(W+'numId'));level=val(num.find(W+'ilvl'),'0')
            return ('ul' if abstracts.get((nums.get(nid),level))=='bullet' else 'ol',wrap('li',content))
        return (None,wrap('h2' if is_heading else 'p',content,st))
    def blocks(elements, in_table=False):
        output=[];listtag=None
        for e in elements:
            if e.tag==W+'p':
                tag,content=para(e)
                if tag!=listtag:
                    if listtag:output.append('</'+listtag+'>')
                    if tag:output.append('<'+tag+'>')
                    listtag=tag
                output.append(content)
            else:
                if listtag:output.append('</'+listtag+'>');listtag=None
                if e.tag==W+'tbl':
                    rows=e.findall(W+'tr')
                    if in_table or len(rows)>30 or any(len(r.findall(W+'tc'))>10 for r in rows):
                        warnings['tabela grande ou aninhada convertida em parágrafos']+=1
                        output.append(blocks(list(e.iter(W+'p')),True));continue
                    table_sid=val(e.find(W+'tblPr/'+W+'tblStyle'))
                    tp={**style_props(table_sid,'tblPr'),**props(e.find(W+'tblPr'))}
                    bs=tp.get('tblBorders')
                    rr=[]
                    for row_index,row in enumerate(rows):
                        cells=[]
                        source_cells=row.findall(W+'tc')
                        for cell_index,cell in enumerate(source_cells):
                            cp={**style_props(table_sid,'tcPr'),**props(cell.find(W+'tcPr'))}
                            cb=cp.get('tcBorders');cs={}
                            shade=cp.get('shd') if cp.get('shd') is not None else tp.get('shd')
                            if shade is not None and re.fullmatch('[a-fA-F0-9]{6}',shade.get(W+'fill','')):cs['background-color']='#'+shade.get(W+'fill')
                            sides={}
                            for side,table_side in [('top','top' if row_index==0 else 'insideH'),('bottom','bottom' if row_index==len(rows)-1 else 'insideH'),('left','left' if cell_index==0 else 'insideV'),('right','right' if cell_index==len(source_cells)-1 else 'insideV')]:
                                edge=cb.find(W+side) if cb is not None else None
                                if edge is None and bs is not None:edge=bs.find(W+table_side)
                                value=border(edge)
                                if value:sides['border-'+side]=value
                            if len(sides)==4 and len(set(sides.values()))==1:cs['border']=next(iter(sides.values()))
                            else:cs.update(sides)
                            if cell.find(W+'tcPr/'+W+'gridSpan') is not None or cell.find(W+'tcPr/'+W+'vMerge') is not None:warnings['célula mesclada convertida em célula simples']+=1
                            cells.append(wrap('td',blocks(list(cell),True),cs))
                        rr.append(wrap('tr',''.join(cells)))
                    output.append(wrap('table',''.join(rr)))
                elif e.tag==W+'sdt':
                    if e.find('.//'+W+'docPartGallery') is None:output.append(blocks(list(e.find(W+'sdtContent') or []),in_table))
                    else:warnings['sumário automático omitido']+=1
        if listtag:output.append('</'+listtag+'>')
        return ''.join(output)
    out=blocks(body)
    notes={}
    for kind in ('footnote','endnote'):
        filename='word/'+kind+'s.xml'
        if filename in z.namelist():
            notes.update({(kind,e.get(W+'id')):e for e in ET.fromstring(z.read(filename))})
    for i,ref in enumerate(refs):
        if ref in notes:out+=wrap('p','<sup>['+str(i+1)+']</sup>')+blocks(list(notes[ref]))
        else: warnings['nota referenciada ausente']+=1
    return {'origem':name,'html':out,'textoFonte':'\n'.join(text(e) for e in body), 'recorte':selection,'titulos':len(headings),'avisos':dict(warnings)}

def main():
    items=[]
    with zipfile.ZipFile(sys.argv[1]) as z:
        entries=sorted(n for n in z.namelist() if n.lower().endswith('.docx'))
        for i,name in enumerate(entries):
            try:items.append(extract(z.read(name),name))
            except Exception as e:raise RuntimeError(name+': '+str(e)) from e
            if (i+1)%100==0:print(f'{i+1}/{len(entries)} documentos extraídos',flush=True)
    Path(sys.argv[2]).write_text(json.dumps(items,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({'total':len(items),'recortados':sum(bool(i['recorte']) for i in items),'revisar':[i['origem'] for i in items if 'documento com vários títulos sem correspondência ao nome' in i['avisos']]},ensure_ascii=False),flush=True)
if __name__=='__main__':main()
