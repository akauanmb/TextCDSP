"""Verifica a importação sem depender dos documentos internos da CDSP."""
import importlib.util
import io
from pathlib import Path
import sys
import unittest
import zipfile

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('importador', Path(__file__).parents[1]/'scripts/importar-topicos.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

def docx(body, extras=None):
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as z:
        z.writestr('word/document.xml', f'<w:document xmlns:w="{W}"><w:body>{body}</w:body></w:document>')
        for name,data in (extras or {}).items():z.writestr(name,data)
    return out.getvalue()

def p(text, style=None):
    return '<w:p>'+('<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>' if style else '')+'<w:r><w:t>'+text+'</w:t></w:r></w:p>'

class Importacao(unittest.TestCase):
    def test_padroes_herdados_recuos_espacamento_e_fonte_nao_sao_aproximados(self):
        styles=f'<w:styles xmlns:w="{W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="28"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:ind w:firstLine="709" w:left="1418"/><w:spacing w:before="0" w:after="80" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>'
        d=docx('<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:sz w:val="27"/></w:rPr><w:t>Corpo</w:t></w:r></w:p>',{'word/styles.xml':styles})
        x=mod.extract(d,'Documento.docx')
        self.assertIn('margin-left:70.9pt',x['html'])
        self.assertIn('text-indent:35.45pt',x['html'])
        self.assertIn('margin-bottom:0.0pt',x['html'])
        self.assertIn('line-height:1.38',x['html'])
        self.assertIn('font-family:Times New Roman;font-size:13.5pt',x['html'])
        self.assertNotIn('&#9;',x['html'])
    def test_titulo2_direto_e_derivado_ficam_marcados_inclusive_em_tabela(self):
        styles=f'<w:styles xmlns:w="{W}"><w:style w:styleId="MeuTitulo"><w:basedOn w:val="Heading2"/></w:style></w:styles>'
        d=docx(p('Título','Heading2')+p('Corpo')+'<w:tbl><w:tr><w:tc>'+p('Outro título','MeuTitulo')+p('Corpo da célula')+'</w:tc></w:tr></w:tbl>',{'word/styles.xml':styles})
        x=mod.extract(d,'Tópicos Fragmentados/Grupo/Documento.docx')
        self.assertIn('<h2>Título</h2><p>Corpo</p>',x['html'])
        self.assertIn('<td><h2>Outro título</h2><p>Corpo da célula</p></td>',x['html'])

    def test_titulo2_numerado_na_origem_continua_titulo(self):
        d=docx('<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Título</w:t></w:r></w:p>')
        self.assertIn('<h2>Título</h2>',mod.extract(d,'Tópicos Fragmentados/Grupo/Documento.docx')['html'])
    def test_recorta_topico_sem_copiar_documento_inteiro(self):
        d=docx(p('Sumário','Heading1')+p('Outro tópico','Heading2')+p('Texto alheio')+p('Título jurídico de teste','Heading2')+p('Conteúdo correto')+p('Próximo tópico','Heading2')+p('Não incluir'))
        x=mod.extract(d,'Tópicos Fragmentados/Grupo/01 - Título jurídico de teste(1).docx')
        self.assertIn('Conteúdo correto',x['html'])
        self.assertNotIn('Texto alheio',x['html'])
        self.assertNotIn('Não incluir',x['html'])

    def test_modelo_com_varios_subtitulos_permanece_completo(self):
        d=docx(p('Primeiro','Heading1')+p('Corpo A')+p('Segundo','Heading1')+p('Corpo B'))
        x=mod.extract(d,'Tópicos Fragmentados/Modelos/Asma.docx')
        self.assertIn('Corpo A',x['html']);self.assertIn('Corpo B',x['html'])
        self.assertIsNone(x['recorte'])

    def test_preserva_bordas_e_cor_sem_perder_texto_de_tabela(self):
        d=docx('<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:color="112233"/></w:tblBorders></w:tblPr><w:tr><w:tc>'+p('Título')+p('Conteúdo')+'</w:tc></w:tr></w:tbl>')
        x=mod.extract(d,'Tópicos Fragmentados/Grupo/Teste.docx')
        self.assertIn('border-top:1px solid #112233',x['html'])
        self.assertNotIn('border-bottom:',x['html'])
        self.assertIn('<table>',x['html']);self.assertIn('Conteúdo',x['html'])

    def test_fundo_da_celula_e_bordas_distintas_nao_viram_uma_caixa(self):
        d=docx('<w:tbl><w:tr><w:tc><w:tcPr><w:shd w:fill="f2f2f2"/><w:tcBorders><w:top w:val="single" w:color="000080"/><w:bottom w:val="single" w:color="000000"/><w:left w:val="nil"/><w:right w:val="none"/></w:tcBorders></w:tcPr>'+p('Título','Heading2')+'</w:tc></w:tr></w:tbl>')
        h=mod.extract(d,'Documento.docx')['html']
        self.assertIn('background-color:#f2f2f2',h)
        self.assertIn('border-top:1px solid #000080',h)
        self.assertIn('border-bottom:1px solid #000000',h)
        self.assertNotIn('border-left',h);self.assertNotIn('border-right',h)

    def test_notas_referenciadas_acompanham_o_trecho(self):
        d=docx('<w:p><w:r><w:t>Texto</w:t><w:footnoteReference w:id="8"/></w:r></w:p>',{'word/footnotes.xml':f'<w:footnotes xmlns:w="{W}"><w:footnote w:id="8">'+p('Nota jurídica')+'</w:footnote><w:footnote w:id="9">'+p('Nota de outro trecho')+'</w:footnote></w:footnotes>'})
        x=mod.extract(d,'Tópicos Fragmentados/Grupo/Teste.docx')
        self.assertIn('Nota jurídica',x['html']);self.assertNotIn('Nota de outro trecho',x['html'])

    def test_documento_vazio_nao_ganha_conteudo_inventado(self):
        x=mod.extract(docx('<w:p/>'),'Tópicos Fragmentados/Grupo/Vazio.docx')
        self.assertEqual(x['textoFonte'],'')
        self.assertEqual(x['html'],'<p>&nbsp;</p>')

    def test_imagem_com_link_preserva_endereco_consultavel(self):
        d=docx('<w:p xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:hyperlink r:id="link1"><w:r><w:drawing/></w:r></w:hyperlink></w:p>',{'word/_rels/document.xml.rels':'<Relationships><Relationship Id="link1" TargetMode="External" Target="https://example.org/original"/></Relationships>'})
        x=mod.extract(d,'Tópicos Fragmentados/Grupo/Teste.docx')
        self.assertIn('>https://example.org/original</a>',x['html'])
        self.assertEqual(x['avisos']['imagem ou objeto não suportado'],1)

if __name__=='__main__':unittest.main()
