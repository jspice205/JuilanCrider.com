"""Free, local lip-sync for the cartoon host (no fal, no Kling, $0).
Wav2Lip GAN (open source, ONNX export from huggingface.co/bluefoxcreation/Wav2lip-Onnx), CPU only.
Only the mouth moves (plus a slow breathing zoom); the rest of the pose stays still.

  python3 social/lipsync_free.py <pose.png> <voice.wav> <out.mp4>

W2L_MODEL = path to wav2lip_gan.onnx (default ~/.cache/w2l/wav2lip_gan.onnx).
W2L_BOX = face box "x1,y1,x2,y2" in the pose image (default fits social/toon/poses/host.png).
"""
import os, sys, subprocess, tempfile, math
import numpy as np
from PIL import Image, ImageFilter
import onnxruntime as ort

FPS = 25
MODEL = os.environ.get('W2L_MODEL', os.path.expanduser('~/.cache/w2l/wav2lip_gan.onnx'))
BOX = [int(v) for v in os.environ.get('W2L_BOX', '465,150,805,530').split(',')]


def load_wav(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', '16000', '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0


def mel_filters(sr=16000, n_fft=800, n_mels=80, fmin=55, fmax=7600):
    # librosa-style Slaney mel filterbank (htk=False, norm='slaney')
    def hz2mel(f):
        f = np.asanyarray(f, dtype=float); m = f / (200.0 / 3)
        lin = f >= 1000.0; m = np.where(lin, 15.0 + np.log(np.maximum(f, 1e-10) / 1000.0) / (np.log(6.4) / 27.0), m)
        return m
    def mel2hz(m):
        m = np.asanyarray(m, dtype=float); f = m * (200.0 / 3)
        return np.where(m >= 15.0, 1000.0 * np.exp((np.log(6.4) / 27.0) * (m - 15.0)), f)
    fft_f = np.linspace(0, sr / 2, 1 + n_fft // 2)
    mel_f = mel2hz(np.linspace(hz2mel(fmin), hz2mel(fmax), n_mels + 2))
    fdiff = np.diff(mel_f); ramps = mel_f[:, None] - fft_f[None, :]
    w = np.zeros((n_mels, len(fft_f)))
    for i in range(n_mels):
        w[i] = np.maximum(0, np.minimum(-ramps[i] / fdiff[i], ramps[i + 2] / fdiff[i + 1]))
    return w * (2.0 / (mel_f[2:n_mels + 2] - mel_f[:n_mels]))[:, None]


def melspec(wav):
    # Wav2Lip hparams: preemphasis .97, n_fft 800, hop 200, win 800, ref 20 dB, min -100 dB, symmetric to +-4
    y = np.append(wav[0], wav[1:] - 0.97 * wav[:-1])
    n_fft, hop = 800, 200
    y = np.pad(y, n_fft // 2, mode='reflect')
    win = np.hanning(n_fft + 1)[:-1]
    frames = np.lib.stride_tricks.sliding_window_view(y, n_fft)[::hop] * win
    S = np.abs(np.fft.rfft(frames, axis=1)).T
    D = 20 * np.log10(np.maximum(1e-5, mel_filters() @ S)) - 20
    return np.clip((2 * 4) * ((D + 100) / 100) - 4, -4, 4)


def main(img_path, wav_path, out):
    sess = ort.InferenceSession(MODEL, providers=['CPUExecutionProvider'])
    wav = load_wav(wav_path)
    mel = melspec(wav)
    n = int(len(wav) / 16000 * FPS) + 1
    mult = 80.0 / FPS
    chunks = []
    for i in range(n):
        s = int(i * mult)
        c = mel[:, s:s + 16]
        if c.shape[1] < 16: c = mel[:, -16:]
        chunks.append(c)
    base = Image.open(img_path).convert('RGB')
    x1, y1, x2, y2 = BOX
    face = base.crop(BOX)
    fw, fh = face.size
    f96 = np.asarray(face.resize((96, 96), Image.LANCZOS))[:, :, ::-1].astype(np.float32)  # BGR like the original
    masked = f96.copy(); masked[48:] = 0
    vid = (np.concatenate([masked, f96], axis=2) / 255.0).transpose(2, 0, 1)[None]
    # blend only the lower face back in (mouth + jaw), feathered, so the eyes/hair keep full resolution
    m = Image.new('L', (fw, fh), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(m).rounded_rectangle((int(fw * .14), int(fh * .52), int(fw * .86), int(fh * .97)), radius=int(fw * .12), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(fw * .04))
    W, H = base.size
    tmp = tempfile.mkdtemp()
    silent = os.path.join(tmp, 'v.mp4')
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
                          '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', silent], stdin=subprocess.PIPE)
    B = 64
    for b0 in range(0, n, B):
        mb = np.stack(chunks[b0:b0 + B])[:, None].astype(np.float32)
        vb = np.repeat(vid, len(mb), axis=0).astype(np.float32)
        gen = sess.run(None, {'mel': mb, 'vid': vb})[0]
        for k, g in enumerate(gen):
            i = b0 + k
            g = (g.transpose(1, 2, 0) * 255).clip(0, 255).astype(np.uint8)[:, :, ::-1]
            gi = Image.fromarray(g).resize((fw, fh), Image.LANCZOS)
            fr = base.copy()
            fr.paste(Image.composite(gi, face, m), (x1, y1))
            # slow breathing zoom so the frame isn't frozen
            z = 1 + 0.012 * (1 + math.sin(i / FPS * 2 * math.pi / 4.0)) / 2
            if z > 1.0005:
                zw, zh = int(W / z) // 2 * 2, int(H / z) // 2 * 2
                fr = fr.crop(((W - zw) // 2, (H - zh) // 2, (W - zw) // 2 + zw, (H - zh) // 2 + zh)).resize((W, H), Image.BILINEAR)
            p.stdin.write(fr.tobytes())
        print(f'  {min(b0 + B, n)}/{n} frames', flush=True)
    p.stdin.close(); p.wait()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', wav_path, '-c:v', 'copy', '-c:a', 'aac', '-shortest', out], check=True)
    print('free lip-sync done:', out)


if __name__ == '__main__':
    main(*sys.argv[1:4])
