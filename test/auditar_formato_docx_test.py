import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('auditor',Path(__file__).parents[1]/'scripts/auditar-formato-docx.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
W=mod.W[1:-1]

class Auditoria(unittest.TestCase):
    def executar(self,html):
        with tempfile.TemporaryDirectory() as directory:
            folder=Path(directory)
            with zipfile.ZipFile(folder/'Exemplo.docx','w') as z:
                z.writestr('word/styles.xml',f'<w:styles xmlns:w="{W}"/>')
                z.writestr('word/document.xml',f'<w:document xmlns:w="{W}"><w:body><w:tbl><w:tr><w:tc><w:tcPr><w:shd w:fill="f2f2f2"/><w:tcBorders><w:top w:val="single" w:color="000000"/><w:bottom w:val="single" w:color="000000"/></w:tcBorders></w:tcPr><w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Título</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>')
            return mod.auditar([{'origem':'Exemplo.docx','itens':[{'inicio':0,'titulo':'Título','html':html}]}],folder)
    def test_detecta_perda_de_fundo_e_duas_bordas_com_texto_e_h2_intactos(self):
        r=self.executar('<table><tr><td><h2>Título</h2></td></tr></table>')
        self.assertEqual(len(r['erros']),3)
    def test_aceita_apenas_quando_fundo_e_linhas_correspondem_ao_xml(self):
        r=self.executar('<table><tr><td style="background-color:#f2f2f2;border-top:1px solid #000000;border-bottom:1px solid #000000"><h2>Título</h2></td></tr></table>')
        self.assertEqual(r['erros'],[])
        self.assertEqual(r['propriedadesConferidas'],3)

if __name__=='__main__':unittest.main()
