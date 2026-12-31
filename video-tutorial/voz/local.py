"""Narración local (Supertonic 3, sin cuenta) con tiempos por palabra (Whisper small).

Lee por stdin {"voz","velocidad","lineas":[{"id","palabras":[...],"wav","json"}]} y escribe un WAV recortado y un
JSON con el inicio y el fin de cada palabra. Hace varias tomas y se queda con la que mejor se entiende.
"""
import difflib, json, re, sys, unicodedata
import numpy as np, soundfile as sf, soxr

ent = json.load(sys.stdin)
TOMAS = ent.get("tomas", 3)

def limpia(p):
    p = "".join(c for c in unicodedata.normalize("NFD", p.lower()) if not unicodedata.combining(c) or c == "\u0303")
    return re.sub(r"[^a-z0-9ñ]", "", unicodedata.normalize("NFC", p))

from faster_whisper import WhisperModel
oido = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4)

def escucha(y, sr, pista):
    s, _ = oido.transcribe(soxr.resample(y, sr, 16000).astype(np.float32), language="es", word_timestamps=True, initial_prompt=pista, beam_size=3)
    return [(limpia(w.word), w.start, w.end) for x in s for w in x.words if limpia(w.word)]

def alinea(palabras, oidas, dur):
    """Casa las palabras del guion con las oídas letra a letra, así no importa si Whisper junta o parte alguna."""
    a = [limpia(p) for p in palabras]
    ta = "".join(a); tb = "".join(o[0] for o in oidas)
    tiempo = []
    for t, i, f in oidas: tiempo += [(i + (f - i) * k / len(t), i + (f - i) * (k + 1) / len(t)) for k in range(len(t))]
    letra = [None] * len(ta)
    m = difflib.SequenceMatcher(None, ta, tb, autojunk=False)
    for b in m.get_matching_blocks():
        for k in range(b.size): letra[b.a + k] = tiempo[b.b + k]
    xs = [i for i, v in enumerate(letra) if v]
    if not xs: return None, 0.0
    ini = np.interp(range(len(ta)), xs, [letra[i][0] for i in xs]); fin = np.interp(range(len(ta)), xs, [letra[i][1] for i in xs])
    out, k = [], 0
    for p in a:
        n = max(1, len(p)); j = min(k + n - 1, len(ta) - 1); out.append([round(float(ini[min(k, len(ta) - 1)]), 3), round(float(min(fin[j], dur)), 3)]); k += len(p)
    return out, m.ratio()

def recorta(y, sr):
    v = np.convolve(np.abs(y), np.ones(int(sr * 0.02)) / int(sr * 0.02), "same"); on = np.where(v > 0.006)[0]
    a, b = max(0, on[0] - int(sr * 0.04)), min(len(y), on[-1] + int(sr * 0.12))
    y = y[a:b].copy(); n = int(sr * 0.012); y[:n] *= np.linspace(0, 1, n); y[-n * 3 :] *= np.linspace(1, 0, n * 3)
    return y

from supertonic import TTS
tts = TTS(auto_download=True, intra_op_num_threads=4)
estilo = tts.get_voice_style(voice_name=ent["voz"])
sr = tts.sample_rate
for l in ent["lineas"]:
    texto = " ".join(l["palabras"]); mejor = None
    for t in range(TOMAS):
        w, _ = tts.synthesize(texto, voice_style=estilo, lang="es", total_steps=16, speed=ent["velocidad"], silence_duration=0.22)
        y = recorta(np.asarray(w).squeeze().astype(np.float32), sr); dur = len(y) / sr
        pal, nota = alinea(l["palabras"], escucha(y, sr, "Alfa y Omega. Lucía, Marta, Marcos, Nerea."), dur)
        if pal and (mejor is None or nota > mejor[0]): mejor = (nota, y, pal, dur)
        if nota > 0.995 and t >= 1: break
    nota, y, pal, dur = mejor
    sf.write(l["wav"], y, sr, subtype="PCM_16")
    json.dump({"dur": round(dur, 3), "palabras": pal, "nota": round(nota, 3)}, open(l["json"], "w"))
    print(f"{l['id']}: {dur:.1f} s · se entiende {nota:.1%}", flush=True)
