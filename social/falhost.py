#!/usr/bin/env python3
"""Cartoon host from Julián's character sheet, made on fal.ai (his ask, Dec 16).

  python3 social/falhost.py pose <name> "<what he's doing>"   -> social/toon/poses/<name>.png  (Seedream edit, ~$0.03)
  python3 social/falhost.py avatar <pose.png> <voice.wav> <out.mp4>  (Kling AI Avatar: lip-synced talking clip, priced per second)

Reference: social/toon/julian-sheet.jpg (his character sheet). Same face, fade, beard, black bomber every time.
Key: the fal key is saved as a network secret for queue.fal.run (the proxy adds it); FAL_KEY in the env also works.
Models can be swapped with FAL_POSE_MODEL / FAL_AVATAR_MODEL. Results are cached in ~/.cache/falhost (same inputs = no new charge).
Videos made this way are AI: turn on the AI label when posting (Instagram AI info, YouTube altered content, TikTok AIGC).
"""
import base64, hashlib, json, os, shutil, subprocess, sys, tempfile, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, 'toon', 'julian-sheet.jpg')
POSES = os.path.join(HERE, 'toon', 'poses')
CACHE = os.path.expanduser('~/.cache/falhost')
POSE_MODEL = os.environ.get('FAL_POSE_MODEL', 'fal-ai/bytedance/seedream/v4/edit')
AVATAR_MODEL = os.environ.get('FAL_AVATAR_MODEL', 'fal-ai/kling-video/v1/standard/ai-avatar')
LOOK = ('Same character as the reference sheet: same face, short curly top with a skin fade, trimmed beard, diamond stud earrings, '
        'black bomber jacket over a black tee. Same flat cel-shaded illustration style and colors. Waist-up, centered, facing the camera, '
        'plain solid near-black background (#0b0b0c), soft rim light, no text, no logos, no extra people. Hands relaxed and natural, '
        'never a single raised finger.')


def uri(path, mime):
    return 'data:%s;base64,%s' % (mime, base64.b64encode(open(path, 'rb').read()).decode())


def call(model, args, timeout=3600, jobfile=None):
    # jobfile: the fal job is saved there, so a stopped run picks the same job back up (no second charge).
    key = os.environ.get('FAL_KEY', 'proxy-adds-it')
    hdr = {'Authorization': 'Key ' + key, 'Content-Type': 'application/json'}
    if jobfile and os.path.exists(jobfile):
        job = json.load(open(jobfile))
    else:
        req = urllib.request.Request('https://queue.fal.run/' + model, json.dumps(args).encode(), hdr)
        job = json.load(urllib.request.urlopen(req, timeout=120))
        if jobfile:
            json.dump(job, open(jobfile, 'w'))
    t0 = time.time()
    while True:
        st = json.load(urllib.request.urlopen(urllib.request.Request(job['status_url'], headers=hdr), timeout=60))
        if st.get('status') == 'COMPLETED':
            break
        if st.get('status') not in ('IN_QUEUE', 'IN_PROGRESS'):
            if jobfile and os.path.exists(jobfile):
                os.remove(jobfile)
            raise SystemExit('fal error: ' + json.dumps(st)[:300])
        if time.time() - t0 > timeout:
            raise SystemExit('fal timeout: ' + json.dumps(st)[:300])
        time.sleep(10)
    return json.load(urllib.request.urlopen(urllib.request.Request(job['response_url'], headers=hdr), timeout=120))


def fetch(url, out):
    with urllib.request.urlopen(url, timeout=300) as r, open(out, 'wb') as f:
        shutil.copyfileobj(r, f)


def pose(name, what):
    os.makedirs(POSES, exist_ok=True)
    out = os.path.join(POSES, name + '.png')
    res = call(POSE_MODEL, {'prompt': LOOK + ' Pose: ' + what, 'image_urls': [uri(SHEET, 'image/jpeg')],
                            'image_size': {'width': 1280, 'height': 1440}, 'num_images': 1})
    fetch(res['images'][0]['url'], out)
    print(out)


def avatar(img, wav, out):
    os.makedirs(CACHE, exist_ok=True)
    h = hashlib.md5(open(img, 'rb').read() + open(wav, 'rb').read() + AVATAR_MODEL.encode()).hexdigest()
    cached = os.path.join(CACHE, h + '.mp4')
    if not os.path.exists(cached):
        tmp = tempfile.mkdtemp()
        mp3 = os.path.join(tmp, 'v.mp3')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '96k', mp3], check=True)
        mime = 'image/png' if img.lower().endswith('.png') else 'image/jpeg'
        res = call(AVATAR_MODEL, {'image_url': uri(img, mime), 'audio_url': uri(mp3, 'audio/mpeg'),
                                  'prompt': 'He talks to the camera like a friendly Realtor explaining something simple. Natural head movement, '
                                            'calm, hands stay low with open relaxed palms (never a single raised or pointing finger), keeps the same cartoon style.'},
                   jobfile=cached[:-4] + '.job')
        fetch(res['video']['url'], cached)
        os.remove(cached[:-4] + '.job')
        shutil.rmtree(tmp)
    shutil.copy(cached, out)
    print(out)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['pose'] and len(a) == 3:
        pose(a[1], a[2])
    elif a[:1] == ['avatar'] and len(a) == 4:
        avatar(a[1], a[2], a[3])
    else:
        raise SystemExit(__doc__)
