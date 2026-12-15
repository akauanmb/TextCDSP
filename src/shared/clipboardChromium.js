'use strict';
// Formato CustomData do Chromium: base::Pickle com UInt32(count), pares String16
// e alinhamento de 4 bytes. Referências verificadas em ui/base/clipboard/custom_data_helper.cc
// e base/pickle.cc. No Windows: Chromium Web Custom MIME Data Format.
const FORMATO_WINDOWS='electron application/osclipboard;format="Chromium Web Custom MIME Data Format"';
const alinhar=n=>Math.ceil(n/4)*4;
function codificar(formatos){
 const entradas=Object.entries(formatos);let tamanho=8;
 for(const par of entradas)for(const s of par){if(typeof s!=='string')throw Error('Formato Chromium inválido.');tamanho+=4+alinhar(s.length*2);}
 if(tamanho>64*1024*1024)throw Error('Conteúdo nativo acima do limite.');
 const bytes=new Uint8Array(tamanho),view=new DataView(bytes.buffer);view.setUint32(0,tamanho-4,true);view.setUint32(4,entradas.length,true);let offset=8;
 for(const par of entradas)for(const s of par){view.setUint32(offset,s.length,true);offset+=4;for(let i=0;i<s.length;i++)view.setUint16(offset+i*2,s.charCodeAt(i),true);offset+=alinhar(s.length*2);}
 return bytes;
}
function decodificar(bytes){
 const a=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);if(a.byteLength<8)throw Error('Pacote Chromium incompleto.');const v=new DataView(a.buffer,a.byteOffset,a.byteLength);
 if(v.getUint32(0,true)!==a.byteLength-4)throw Error('Tamanho Chromium inválido.');const total=v.getUint32(4,true);if(total>100)throw Error('Formatos Chromium em excesso.');let offset=8;
 const ler=()=>{if(offset+4>a.length)throw Error('Pacote incompleto.');const n=v.getUint32(offset,true);offset+=4;if(n>(a.length-offset)/2)throw Error('String Chromium incompleta.');let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(v.getUint16(offset+i*2,true));offset+=alinhar(n*2);return s;};
 const formatos={};for(let i=0;i<total;i++){const tipo=ler(),texto=ler();formatos[tipo]=texto;}if(offset!==a.length)throw Error('Pacote Chromium com dados excedentes.');return formatos;
}
module.exports={FORMATO_WINDOWS,codificar,decodificar};
