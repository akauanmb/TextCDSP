"""Limites de tópicos: as amostras não contêm textos internos."""
import importlib.util
import io
from pathlib import Path
import sys
import unittest
import zipfile

sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('separador',Path(__file__).parents[1]/'scripts/separar-topicos-drive.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
W=mod.W[1:-1]
def p(t,style=''):
    return '<w:p>'+('<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>' if style else '')+'<w:r><w:t>'+t+'</w:t></w:r></w:p>'
def docx(body,styles=''):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w') as z:
        z.writestr('word/document.xml',f'<w:document xmlns:w="{W}"><w:body>{body}</w:body></w:document>')
        if styles:z.writestr('word/styles.xml',f'<w:styles xmlns:w="{W}">{styles}</w:styles>')
    return b.getvalue()
class Separacao(unittest.TestCase):
    def test_titulo_um_encerra_topico_sem_vazar_para_anterior(self):
        x=mod.separar(docx(p('Prefácio')+p('A','Heading2')+p('Corpo A')+p('Grupo','Heading1')+p('Introdução')+p('B','Heading2')+p('Corpo B')),'Teste.docx')
        self.assertEqual([i['titulo'] for i in x['itens']],['A','B'])
        self.assertNotIn('Introdução',x['itens'][0]['html'])
        self.assertEqual([i['texto'] for i in x['semTopico']],['Prefácio','Introdução'])
    def test_separa_titulos_na_mesma_celula_preservando_tabela(self):
        x=mod.separar(docx('<w:tbl><w:tr><w:tc>'+p('A','Heading2')+p('Corpo A')+p('B','Heading2')+p('Corpo B')+'</w:tc></w:tr></w:tbl>'),'Teste.docx')
        self.assertIn('<td><h2>A</h2><p>Corpo A</p></td>',x['itens'][0]['html'])
        self.assertNotIn('Corpo B',x['itens'][0]['html'])
        self.assertIn('<td><h2>B</h2><p>Corpo B</p></td>',x['itens'][1]['html'])
    def test_titulo_tres_formatado_ou_comum_abre_topico_e_vira_h2(self):
        styles='<w:style w:styleId="Heading3"><w:pPr><w:pBdr><w:top/><w:bottom/></w:pBdr><w:shd w:fill="f2f2f2"/></w:pPr></w:style>'
        x=mod.separar(docx(p('Legado','Heading3')+p('Corpo'),styles),'Teste.docx')
        self.assertEqual(len(x['itens']),1);self.assertIn('<h2',x['itens'][0]['html'])
        x=mod.separar(docx(p('A','Heading2')+p('Sub','Heading3')+p('Corpo')),'Teste.docx')
        self.assertEqual(len(x['itens']),2)
        self.assertNotIn('Sub',x['itens'][0]['html'])
        self.assertIn('<h2>Sub</h2><p>Corpo</p>',x['itens'][1]['html'])
        self.assertEqual(x['itens'][1]['nivelOrigem'],3)
    def test_titulo_tres_derivado_mantem_cor_e_separa_da_secao_seguinte(self):
        styles='<w:style w:styleId="MeuTitulo"><w:basedOn w:val="Heading3"/><w:rPr><w:color w:val="000080"/></w:rPr></w:style>'
        x=mod.separar(docx(p('A','MeuTitulo')+p('Corpo A')+p('B','Heading2')+p('Corpo B'),styles),'Teste.docx')
        self.assertEqual(len(x['itens']),2)
        self.assertIn('<h2><span style="color:#000080">A</span></h2>',x['itens'][0]['html'])
        self.assertNotIn('Corpo B',x['itens'][0]['html'])
    def test_documento_sem_titulo_fica_pendente(self):
        x=mod.separar(docx(p('Texto sem título')),'Teste.docx')
        self.assertEqual(x['itens'],[]);self.assertEqual(len(x['semTopico']),1)
    def test_linha_vazia_com_estilo_de_titulo_nao_vira_segundo_h2(self):
        x=mod.separar(docx(p('A','Heading3')+p('','Heading3')+p('Corpo')),'Teste.docx')
        self.assertEqual(len(x['itens']),1)
        self.assertEqual(x['itens'][0]['html'],'<h2>A</h2><p>&nbsp;</p><p>Corpo</p>')
    def test_sumario_automatico_nao_cria_atalhos(self):
        toc='<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj></w:sdtPr><w:sdtContent>'+p('A','Heading2')+'</w:sdtContent></w:sdt>'
        x=mod.separar(docx(toc+p('A','Heading2')+p('Corpo')),'Teste.docx')
        self.assertEqual(len(x['itens']),1)
if __name__=='__main__':unittest.main()
