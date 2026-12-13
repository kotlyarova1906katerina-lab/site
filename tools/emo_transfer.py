"""Перенос эмоций на другой наряд: лицо с нарисованной эмоцией (наряд гл.1) переносится на героя в другом наряде.
python3 face.py <img> <src_base> <dst_base> <эмоция...> [--out папка]"""
import sys, numpy as np, cv2
from PIL import Image
def load(img, n): return np.asarray(Image.open(f'{img}/{n}.webp').convert('RGBA')).astype(np.float32)
def skin(a, top=.33):
    H = a.shape[0]; hsv = cv2.cvtColor(a[..., :3].astype(np.uint8), cv2.COLOR_RGB2HSV)
    m = ((hsv[..., 0] <= 22) | (hsv[..., 0] >= 170)) & (hsv[..., 1] > 25) & (hsv[..., 1] < 150) & (hsv[..., 2] > 120) & (a[..., 3] > 200)
    m[int(H * top):] = False
    return cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
def face_box(a):
    m = skin(a); n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    i = 1 + np.argmax(st[1:, 4]); x, y, w, h, _ = st[i]
    return int(x), int(y), int(w), int(min(h, w * 1.3)), (lab == i)
def gray(a): return cv2.GaussianBlur(cv2.cvtColor(a[..., :3].astype(np.uint8), cv2.COLOR_RGB2GRAY), (3, 3), 0).astype(np.float32) / 255
def ecc(T, S, msk):
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 400, 1e-7)
    try: return cv2.findTransformECC(T, S, np.eye(2, 3, dtype=np.float32), cv2.MOTION_AFFINE, crit, msk, 5)[1]
    except cv2.error: return None
def best_warp(T, S, emask, smask):
    """лучшее из: без маски, по маске кожи, без сдвига — по ошибке внутри emask"""
    cands = [np.eye(2, 3, dtype=np.float32)]
    for m in (None, smask):
        w = ecc(T, S, m)
        if w is not None: cands.append(w)
    def err(w):
        r = cv2.warpAffine(S, w, T.shape[::-1], flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        return float(((r - T) ** 2)[emask].mean())
    errs = [err(w) for w in cands]; i = int(np.argmin(errs))
    return cands[i], errs[i]
def h3(w): return np.vstack([w, [0, 0, 1]])
def register2(S0, SE, D, box, dskin):
    """окно цели → полные координаты эмоции: (нейтральное→нейтральное) ∘ (эмоция→своё нейтральное)"""
    x, y, w, h = box; pad = int(w * .35)
    X0, Y0, X1, Y1 = max(0, x - pad), max(0, y - pad), x + w + pad, y + h + int(pad * .4)
    gD, g0, gE = gray(D)[Y0:Y1, X0:X1], gray(S0)[Y0:Y1, X0:X1], gray(SE)[Y0:Y1, X0:X1]
    sk0 = (cv2.dilate(face_box(S0)[4][Y0:Y1, X0:X1].astype(np.uint8), np.ones((9, 9), np.uint8)) > 0).astype(np.uint8) * 255
    face = cv2.dilate(dskin[Y0:Y1, X0:X1].astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    W2, e2 = best_warp(gD, g0, face, sk0)                 # нейтральное своего наряда → нейтральное цели
    ring = np.ones_like(face); cv2.ellipse(ring.view(np.uint8), (int(x - X0 + w / 2), int(y - Y0 + h * .56)), (int(w * .42), int(h * .45)), 0, 0, 360, 0, -1)
    W1, e1 = best_warp(g0, gE, ring.astype(bool), None)   # эмоция → своё нейтральное (по волосам и контуру)
    M = np.array([[1, 0, X0], [0, 1, Y0], [0, 0, 1]], np.float32) @ h3(W1) @ h3(W2)
    return M[:2], (X0, Y0, X1, Y1), (e2, e1)
def lab(x): return cv2.cvtColor(np.clip(x, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
def transplant(img, src_base, dst_base, emo):
    S0, SE, D = load(img, src_base), load(img, f'{src_base}-{emo}'), load(img, dst_base)
    x, y, w, h, dskin = face_box(D)
    # эмоция → нейтральное лицо своего наряда (они почти совпадают), затем → лицо другого наряда
    warp, (X0, Y0, X1, Y1), cc = register2(S0, SE, D, (x, y, w, h), dskin)
    win = cv2.warpAffine(SE, warp, (X1 - X0, Y1 - Y0), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    out = D.copy(); tgt = D[Y0:Y1, X0:X1]
    # маска: внутренняя часть лица (брови, глаза, нос, рот), мягкий край; только по коже/лицу цели
    hh, ww = win.shape[:2]; m = np.zeros((hh, ww), np.float32)
    cx, cy = x - X0 + w / 2, y - Y0 + h * .56
    cv2.ellipse(m, (int(cx), int(cy)), (int(w * .40), int(h * .42)), 0, 0, 360, 1, -1)
    hull = cv2.dilate(dskin[Y0:Y1, X0:X1].astype(np.uint8), np.ones((15, 15), np.uint8)).astype(np.float32)
    m = m * cv2.GaussianBlur(hull, (0, 0), 3)
    m = cv2.GaussianBlur(m, (0, 0), w * .05)[..., None]
    # цвет: подгоняем яркость и оттенок кожи под цель
    sl, tl = lab(win[..., :3]), lab(tgt[..., :3]); k = m[..., 0] > .5
    for c in range(3):
        sm, ss = sl[..., c][k].mean(), sl[..., c][k].std() + 1e-3; tm, ts = tl[..., c][k].mean(), tl[..., c][k].std() + 1e-3
        sl[..., c] = (sl[..., c] - sm) * (ts / ss if c == 0 else 1) + tm
    fixed = cv2.cvtColor(np.clip(sl, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32)
    out[Y0:Y1, X0:X1, :3] = fixed * m + tgt[..., :3] * (1 - m)
    out = lips(out, D, (x, y, w, h), dskin)
    return out, cc
def lip_mask(a, box, sk):
    x, y, w, h = box; L = lab(a[..., :3])
    reg = np.zeros(a.shape[:2], bool); reg[y + int(h * .6):y + int(h * .92), x + int(w * .25):x + int(w * .75)] = True
    skin_px = sk & ~reg
    sa, sl = np.median(L[..., 1][skin_px]), np.median(L[..., 0][skin_px])
    m = reg & (L[..., 1] > sa + 9) & (L[..., 0] < sl + 5)
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
    return m, L
def lips(out, D, box, sk):
    mt, Lt = lip_mask(D, box, sk); mo, Lo = lip_mask(out, box, sk)
    if mt.sum() < 30 or mo.sum() < 30: return out
    dt, do = Lt[mt].mean(0), Lo[mo].mean(0); diff = dt - do
    if abs(diff[1]) < 6 and abs(diff[0]) < 10: return out          # помады нет — губы не трогаем
    f = cv2.GaussianBlur(mo.astype(np.float32), (0, 0), 1.2)[..., None]
    Lo2 = Lo + diff[None, None, :] * f
    rgb = cv2.cvtColor(np.clip(Lo2, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32)
    out = out.copy(); out[..., :3] = rgb * f + out[..., :3] * (1 - f)
    return out
if __name__ == '__main__':
    args = sys.argv[1:]; outdir = None
    if '--out' in args: i = args.index('--out'); outdir = args[i + 1]; args = args[:i] + args[i + 2:]
    img, src, dst, emos = args[0], args[1], args[2], args[3:]
    for e in emos:
        o, cc = transplant(img, src, dst, e)
        Image.fromarray(o.astype(np.uint8), 'RGBA').save(f'{outdir or img}/{dst}-{e}.webp', quality=90)
        print(f'{dst}-{e}: ошибка {cc[0]*1e4:.1f}/{cc[1]*1e4:.1f}')
