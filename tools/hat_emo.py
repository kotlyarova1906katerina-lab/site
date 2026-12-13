"""Эмоции для нарядов в шапках: Gemini рисует эмоцию на том же спрайте (на бежевом фоне),
а сюда переносится только лицо — прозрачный фон, шапка, волосы и одежда остаются от оригинала.
python3 hat_emo.py <папка спрайтов> <спрайт> <эмоция>=<картинка Gemini> ... [--out папка]"""
import sys, numpy as np, cv2
from PIL import Image
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from emo_transfer import load, face_box, gray, best_warp, lab

BG = (214, 206, 196)          # фон, на котором спрайт отдавали в Gemini

def on_bg(a):
    al = a[..., 3:4] / 255
    return a[..., :3] * al + np.array(BG, np.float32) * (1 - al)

def transplant(D, G):
    x, y, w, h, dskin = face_box(D)
    pad = int(w * .45)
    X0, Y0 = max(0, x - pad), max(0, y - pad)
    X1, Y1 = min(D.shape[1], x + w + pad), min(D.shape[0], y + h + int(pad * .6))
    Dbg = on_bg(D)
    if G.shape[:2] != D.shape[:2]:
        G = cv2.resize(G, (D.shape[1], D.shape[0]), interpolation=cv2.INTER_CUBIC)
    gD, gG = gray(Dbg)[Y0:Y1, X0:X1], gray(G)[Y0:Y1, X0:X1]
    # выравниваем по тому, что не должно меняться: волосы, шапка, контур (без середины лица)
    ring = np.ones_like(gD, bool)
    cv2.ellipse(ring.view(np.uint8), (int(x - X0 + w / 2), int(y - Y0 + h * .56)), (int(w * .40), int(h * .44)), 0, 0, 360, 0, -1)
    W, err = best_warp(gD, gG, ring, None)
    M = np.array([[1, 0, X0], [0, 1, Y0], [0, 0, 1]], np.float32) @ np.vstack([W, [0, 0, 1]])
    win = cv2.warpAffine(G, M[:2], (X1 - X0, Y1 - Y0), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    tgt = Dbg[Y0:Y1, X0:X1]
    # маска: брови, глаза, нос, рот — мягкий овал внутри кожи лица
    hh, ww = win.shape[:2]; m = np.zeros((hh, ww), np.float32)
    cv2.ellipse(m, (int(x - X0 + w / 2), int(y - Y0 + h * .58)), (int(w * .43), int(h * .46)), 0, 0, 360, 1, -1)
    hull = cv2.dilate(dskin[Y0:Y1, X0:X1].astype(np.uint8), np.ones((11, 11), np.uint8)).astype(np.float32)
    m = m * cv2.GaussianBlur(hull, (0, 0), 3)
    m = cv2.GaussianBlur(m, (0, 0), w * .045)
    m = m * (D[Y0:Y1, X0:X1, 3] / 255)                  # не выходим за силуэт
    m = m[..., None]
    # цвет кожи и яркость — под оригинал
    sl, tl = lab(win), lab(tgt); k = m[..., 0] > .5
    for c in range(3):
        sm, ss = sl[..., c][k].mean(), sl[..., c][k].std() + 1e-3
        tm, ts = tl[..., c][k].mean(), tl[..., c][k].std() + 1e-3
        sl[..., c] = (sl[..., c] - sm) * (ts / ss if c == 0 else 1) + tm
    fixed = cv2.cvtColor(np.clip(sl, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32)
    out = D.copy()
    out[Y0:Y1, X0:X1, :3] = fixed * m + D[Y0:Y1, X0:X1, :3] * (1 - m)
    return out, err

if __name__ == '__main__':
    args = sys.argv[1:]; outdir = None
    if '--out' in args: i = args.index('--out'); outdir = args[i + 1]; args = args[:i] + args[i + 2:]
    img, base, pairs = args[0], args[1], args[2:]
    D = load(img, base)
    for p in pairs:
        emo, path = p.split('=', 1)
        G = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
        o, err = transplant(D, G)
        Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').save(f'{outdir or img}/{base}-{emo}.webp', quality=90)
        print(f'{base}-{emo}: ошибка выравнивания {err * 1e4:.1f}')
