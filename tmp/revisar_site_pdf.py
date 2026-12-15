from pathlib import Path
import pypdfium2 as pdfium,json
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
pdf=pdfium.PdfDocument(ROOT/'tmp/revisao-documento/site-cdsp.pdf')
out=ROOT/'tmp/revisao-site';out.mkdir(exist_ok=True)
issues=[]
for i in range(len(pdf)):
    page=pdf[i];text=page.get_textpage()
    if not text.count_chars():issues.append({'page':i+1,'issue':'empty'})
    text.close();page.close()
sample=[0,1,2,3,39,79,119,159,199,239,279,319,359,399,439,479,519,559,599,639,679,719,759,799,839,879,919,959,999,1039,1079,1130]
for start in range(0,len(sample),8):
    sheet=Image.new('RGB',(1200,1700),'#dddddd');draw=ImageDraw.Draw(sheet)
    for j,pnum in enumerate(sample[start:start+8]):
        page=pdf[pnum];im=page.render(scale=.7).to_pil()
        im.thumbnail((570,380))
        x=(j%2)*600;y=(j//2)*425
        sheet.paste(im,(x,y+25));draw.text((x+10,y+5),str(pnum+1),fill='black')
    sheet.save(out/f'contact-{start//8+1}.jpg')
for n in [0,1,519,1130]:pdf[n].render(scale=1.2).to_pil().save(out/f'page-{n+1}.png')
(out/'verification.json').write_text(json.dumps({'pages':len(pdf),'issues':issues}),encoding='utf8')
print(json.dumps({'pages':len(pdf),'issues':issues[:20],'total_issues':len(issues)}))
