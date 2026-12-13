"""Narrator voice for social videos (Kokoro, Apache-2.0, runs locally, free).
Usage: python3 social/tts.py <phrases.json> <outdir> [voice] [speed]
phrases.json = ["line 1", "line 2", ...]  ->  outdir/NNN.wav + outdir/durations.json
Model files (kokoro-v1.0.onnx, voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx releases) live in $KOKORO_DIR.
"""
import json, os, sys
import soundfile as sf
from kokoro_onnx import Kokoro

src, out = sys.argv[1], sys.argv[2]
voice = sys.argv[3] if len(sys.argv) > 3 else 'am_michael'
speed = float(sys.argv[4]) if len(sys.argv) > 4 else 1.05
d = os.environ.get('KOKORO_DIR', '.')
k = Kokoro(os.path.join(d, 'kokoro-v1.0.onnx'), os.path.join(d, 'voices-v1.0.bin'))
os.makedirs(out, exist_ok=True)
durs = []
for i, line in enumerate(json.load(open(src))):
    a, sr = k.create(line, voice=voice, speed=speed, lang='en-us')
    sf.write(os.path.join(out, '%03d.wav' % i), a, sr)
    durs.append(len(a) / sr)
json.dump({'sr': sr, 'durations': durs}, open(os.path.join(out, 'durations.json'), 'w'))
print(len(durs), 'lines', round(sum(durs), 1), 's')
