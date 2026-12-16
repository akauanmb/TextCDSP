import sys, os, json
from pathlib import Path
base = Path(__file__).resolve().parent
sys.path.insert(0, str(base / 'deps'))
os.environ['HF_HOME'] = str(base / 'cache')
os.environ['HF_HUB_DISABLE_SYMLINKS_WARNING'] = '1'
os.environ['HF_HUB_DISABLE_XET'] = '1'
from faster_whisper import WhisperModel
import av, numpy as np
modelo = WhisperModel('base', device='cpu', compute_type='int8', cpu_threads=6, download_root=str(base / 'modelos'))
partes = []
resampler = av.AudioResampler(format='s16', layout='mono', rate=16000)
with av.open('C:/Users/akauanbarros/Downloads/WhatsApp Ptt 2026-12-16 at 09.30.46.ogg') as container:
    for frame in container.decode(audio=0):
        for convertido in resampler.resample(frame):
            partes.append(convertido.to_ndarray().flatten())
    for convertido in resampler.resample(None):
        partes.append(convertido.to_ndarray().flatten())
amostras = np.concatenate(partes).astype(np.float32) / 32768.0
segmentos, info = modelo.transcribe(amostras, language='pt', beam_size=5, vad_filter=True)
resultado = {'idioma': info.language, 'duracao': info.duration, 'segmentos': []}
print(json.dumps({'idioma': info.language, 'duracao': info.duration}), flush=True)
for s in segmentos:
    item = {'inicio': s.start, 'fim': s.end, 'texto': s.text}
    resultado['segmentos'].append(item)
    print(json.dumps(item, ensure_ascii=True), flush=True)
    (base / 'transcricao.json').write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding='utf-8')
