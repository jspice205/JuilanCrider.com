"""Narration for a weekly Vegas-question video: Kokoro voice + per-word timings for the captions ($0, local).
Usage: KOKORO_DIR=<model dir> python3 social/seo/voice.py social/seo/<ep>.json <outdir> [voice am_onyx] [speed 1.2]
Writes outdir/voice.wav, timing.json {starts, durs, total} and words.json [[start, end, word], ...].
Words are timed per line (each line transcribed on its own), so a caption never shows a word from the next line.
"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
from faster_whisper import WhisperModel

ep, out = sys.argv[1], sys.argv[2]
voice = sys.argv[3] if len(sys.argv) > 3 else 'am_onyx'
speed = sys.argv[4] if len(sys.argv) > 4 else '1.2'
LEAD, GAP, TAIL = 0.35, 0.22, 0.6
lines = json.load(open(ep))['lines']
os.makedirs(out, exist_ok=True)
json.dump(lines, open(os.path.join(out, 'lines.json'), 'w'))
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), '..', 'tts.py'), os.path.join(out, 'lines.json'), out, voice, speed], check=True)
sr = json.load(open(os.path.join(out, 'durations.json')))['sr']
m = WhisperModel('small', device='cpu', compute_type='int8')
starts, durs, words, t = [], [], [], LEAD
for i in range(len(lines)):
    a, _ = sf.read(os.path.join(out, '%03d.wav' % i), dtype='float32')
    starts.append(t); durs.append(len(a) / sr)
    a16 = np.interp(np.arange(0, len(a), sr / 16000), np.arange(len(a)), a).astype(np.float32)
    for s in m.transcribe(a16, word_timestamps=True, language='en')[0]:
        for w in s.words:
            words.append([round(t + w.start, 3), round(t + w.end, 3), w.word.strip()])
    t += len(a) / sr + GAP
total = t - GAP + TAIL
mix = np.zeros(int(total * sr) + 1, dtype=np.float32)
for i, s in enumerate(starts):
    a, _ = sf.read(os.path.join(out, '%03d.wav' % i), dtype='float32')
    k = int(s * sr); mix[k:k + len(a)] += a[:len(mix) - k]
sf.write(os.path.join(out, 'voice.wav'), mix, sr)
json.dump({'starts': starts, 'durs': durs, 'total': total}, open(os.path.join(out, 'timing.json'), 'w'))
json.dump(words, open(os.path.join(out, 'words.json'), 'w'))
print(len(lines), 'lines,', round(total, 1), 's,', len(words), 'words')
