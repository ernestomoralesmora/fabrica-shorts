#!/usr/bin/env python3
"""Mezcla las voces de cada escena con música y efectos procedurales (sin derechos de autor)
y calcula los tiempos de escena y subtítulos. Uso: mix.py <carpeta_del_trabajo> [semilla]"""
import json, sys, wave, re, os
import numpy as np

job = sys.argv[1]; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
SR = 44100
g = json.load(open(os.path.join(job, "guion.json"), encoding="utf-8"))

def load(path):
    w = wave.open(path); sr, ch, sw = w.getframerate(), w.getnchannels(), w.getsampwidth()
    raw = w.readframes(w.getnframes())
    a = (np.frombuffer(raw, np.int16).astype(np.float32) / 32768) if sw == 2 else (np.frombuffer(raw, np.float32))
    if ch > 1: a = a.reshape(-1, ch).mean(1)
    if sr != SR: a = np.interp(np.linspace(0, len(a) - 1, int(len(a) * SR / sr)), np.arange(len(a)), a)
    nz = np.where(np.abs(a) > 0.01)[0]
    if len(nz): a = a[max(0, nz[0] - 400): nz[-1] + 1600]
    peak = np.max(np.abs(a)) or 1
    return a * (0.85 / peak)

def chunks(text, maxw=4):
    out, cur = [], []
    for w in text.split():
        cur.append(w)
        if len(cur) >= maxw or re.search(r"[.…:?!]$", w): out.append(" ".join(cur)); cur = []
    if cur: out.append(" ".join(cur))
    return out

GAP, t = 0.35, 0.4
voice = [np.zeros(int(t * SR))]; scenes = []
for s in g["escenas"]:
    a = load(os.path.join(job, "voz", f"{s['id']}.wav")); dur = len(a) / SR
    cs = chunks(s.get("sub") or s["texto"]); tot = sum(len(c) for c in cs); ct = t; subs = []
    for c in cs:
        d = dur * len(c) / tot; subs.append({"t0": round(ct, 3), "t1": round(ct + d, 3), "text": c}); ct += d
    scenes.append({"id": s["id"], "t0": round(t, 3), "t1": round(t + dur, 3), "badge": s.get("badge", ""), "stamp": s.get("stamp", ""), "visual": s.get("visual", ""), "subs": subs})
    voice += [a, np.zeros(int(GAP * SR))]; t += dur + GAP
voice = np.concatenate(voice); total = len(voice) / SR + 0.8
N = int(total * SR); tt = np.arange(N) / SR
rng = np.random.default_rng(seed)

# Música: dron + latido + campana, con tonalidad y tempo variables por vídeo
root = rng.choice([49.0, 55.0, 58.27, 61.74, 65.41]); bpm = rng.integers(76, 96)
def env(x, a, r): return np.minimum(1, x / a) * np.exp(-x / r)
mus = np.zeros(N)
for mult, amp in [(1, .30), (1.498, .18), (2, .10), (2.378, .06)]:
    mus += amp * np.sin(2 * np.pi * root * mult * tt + 0.3 * np.sin(2 * np.pi * 0.07 * tt))
beat = 60 / bpm
for k in np.arange(0, total, beat):
    i = int(k * SR); x = np.arange(min(int(.35 * SR), N - i)) / SR
    mus[i:i + len(x)] += 0.35 * np.sin(2 * np.pi * root * .9 * x) * env(x, .005, .08)
bell = root * 8 * rng.choice([1, 1.189, 1.335])
for k in np.arange(0, total, beat * 8):
    i = int(k * SR); x = np.arange(min(3 * SR, N - i)) / SR
    for h, ha in [(1, 1), (2.76, .4), (5.4, .2)]:
        mus[i:i + len(x)] += 0.08 * ha * np.sin(2 * np.pi * bell * h * x) * env(x, .002, .9)
mus *= 0.16 / np.max(np.abs(mus))
for s in scenes[1:]:  # whoosh en cada cambio de escena
    i = int((s["t0"] - 0.25) * SR); n = int(0.5 * SR); x = np.arange(n) / SR
    nz = np.convolve(rng.standard_normal(n), np.ones(8) / 8, "same")
    if i >= 0 and i + n <= N: mus[i:i + n] += 0.12 * nz * np.sin(np.pi * x / 0.5) ** 2
mix = mus.copy(); mix[:len(voice)] += voice * 0.95
mix = np.tanh(mix * 1.1) * 0.9
w = wave.open(os.path.join(job, "audio_final.wav"), "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix * 32767).astype(np.int16).tobytes()); w.close()
json.dump({"total": round(total, 3), "scenes": scenes}, open(os.path.join(job, "timings.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps({"total": round(total, 2), "escenas": len(scenes)}))
