"""Meshy GLB (iskeletsiz) -> oyun eklemlerine agirliklandirilmis player.glb.
Kullanim: python3 -I scripts/bake-player-model.py girdi.glb public/models/player.glb"""
import sys, io, json, struct
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

src, dst = sys.argv[1], sys.argv[2]
raw = open(src, 'rb').read()
n = struct.unpack_from('<I', raw, 12)[0]
g = json.loads(raw[20:20+n]); blob = raw[28+n:]

def view(i):
    v = g['bufferViews'][i]; o = v.get('byteOffset', 0)
    return blob[o:o+v['byteLength']]

def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
    assert v.get('byteStride') in (None, k*np.dtype(t).itemsize)
    return np.frombuffer(blob, t, a['count']*k, v.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(-1, k).copy()

prim = g['meshes'][0]['primitives'][0]
P = acc(prim['attributes']['POSITION']).astype(float)
N = acc(prim['attributes']['NORMAL']); UV = acc(prim['attributes']['TEXCOORD_0'])
I = acc(prim['indices']).reshape(-1, 3).astype(np.int64)

# Modeli oyunun rig olculerine tasi (ayak tabani y=0)
MY = [-0.952, -0.83, -0.43, 0.0, 0.57, 0.70, 0.946]
RY = [0.0, 0.08, 0.48, 0.87, 1.36, 1.47, 1.73]
def remap(p):
    p = np.array(p, float)
    p[..., 1] = np.interp(p[..., 1], MY, RY)
    p[..., 0] *= 1.08; p[..., 2] *= 0.94
    return p

# Eklemler (model uzayi). side -1 = x<0
J = {}
# Kollar simetrik degil: her taraf modelden ayri olculdu
ARMS = {'R': ((-0.195, 0.53, -0.04), (-0.275, 0.25, -0.04), (-0.262, 0.0, 0.0), (-0.248, -0.13, 0.02)),
        'L': ((0.195, 0.53, -0.04), (0.228, 0.25, -0.04), (0.207, 0.0, 0.02), (0.193, -0.13, 0.05))}
for s, k in ((-1, 'R'), (1, 'L')):
    J['sh'+k], J['el'+k], J['wr'+k], J['tip'+k] = ARMS[k]
    J['hp'+k] = (s*0.095, -0.02, -0.02); J['kn'+k] = (s*0.120, -0.43, -0.01); J['an'+k] = (s*0.150, -0.83, -0.04); J['toe'+k] = (s*0.170, -0.92, 0.09)

BONES = ['pelvis', 'torso', 'head'] + [b+k for k in 'RL' for b in ('sh', 'el', 'wr', 'hp', 'kn', 'an')]
SEG = {'pelvis': [((0, -0.01, -0.02), (0, 0.08, -0.02))], 'torso': [((0, 0.16, -0.02), (0, 0.50, -0.03))],
       'head': [((0, 0.72, -0.02), (0, 0.90, -0.02))]}
for k in 'RL':
    for b, e in (('sh', 'el'), ('el', 'wr'), ('wr', 'tip'), ('hp', 'kn'), ('kn', 'an'), ('an', 'toe')):
        a, c = np.array(J[b+k]), np.array(J[e+k])
        SEG[b+k] = [(tuple(a+(c-a)*0.3), tuple(a+(c-a)*0.7))]

# Jeodezik bolutleme: kaynak noktali kose birlestirme + Dijkstra
_, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); w = w.ravel()
V = np.zeros((w.max()+1, 3)); V[w] = P
T = w[I]
E = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0)
E = E[E[:, 0] != E[:, 1]]
L = np.linalg.norm(V[E[:, 0]]-V[E[:, 1]], axis=1)+1e-6
A = coo_matrix((np.r_[L, L], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),)*2).tocsr()

def segdist(p, a, b):
    a, b = np.array(a), np.array(b); d = b-a
    t = np.clip((p-a) @ d/(d @ d), 0, 1)
    return np.linalg.norm(p-a-t[:, None]*d, axis=1)

D = np.full((len(BONES), len(V)), np.inf)
direct = np.stack([segdist(V, *SEG[b][0]) for b in BONES])
for bi, b in enumerate(BONES):
    rad = {'torso': 0.17, 'pelvis': 0.13, 'head': 0.11}.get(b, 0.075)
    seeds = np.where((direct[bi] < rad) & (direct.argmin(0) == bi))[0]
    assert len(seeds), b
    D[bi] = dijkstra(A, indices=seeds, min_only=True)
lab = np.where(np.isfinite(D.min(0)), D.argmin(0), direct.argmin(0))

# Anatomik sinirlar (yukseklige gore)
idx = {b: i for i, b in enumerate(BONES)}
y = V[:, 1]
central = np.isin(lab, [idx['pelvis'], idx['torso'], idx['head']])
lab[central & (y >= 0.655)] = idx['head']
lab[central & (y < 0.655) & (y >= 0.07)] = idx['torso']
lab[central & (y < 0.07)] = idx['pelvis']
for k in 'RL':
    lab[(lab == idx['an'+k]) & (y > -0.80)] = idx['kn'+k]

# El/kol ile bacak birbirine yapisik: konuma gore kesin ayir
full = {b+k: segdist(V, J[b+k], J[e+k]) for k in 'RL' for b, e in (('sh', 'el'), ('el', 'wr'), ('wr', 'tip'), ('hp', 'kn'), ('kn', 'an'))}
# Ten rengi = el
tex = np.array(Image.open(io.BytesIO(view(g['images'][g['textures'][g['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']))).convert('RGB'), float)
c = tex[(np.clip(UV[:, 1], 0, .999)*tex.shape[0]).astype(int), (np.clip(UV[:, 0], 0, .999)*tex.shape[1]).astype(int)]
skin = np.zeros(len(V), bool)
skin[w] = (c[:, 0] > 80) & (c[:, 0] > c[:, 1]*1.1) & (c[:, 1] >= c[:, 2]*.95)
hand = skin & (np.abs(V[:, 0]) > 0.13) & (y < 0.04) & (y > -0.20)
for _ in range(2):
    near_hand = hand.copy()
    near_hand[E[hand[E[:, 0]], 1]] = True; near_hand[E[hand[E[:, 1]], 0]] = True
    hand = near_hand & (np.abs(V[:, 0]) > 0.14)
for k, side in (('R', -1), ('L', 1)):
    armx = 0.214 if k == 'R' else np.interp(y, [-0.12, 0.0, 0.10, 0.22], [0.155, 0.160, 0.166, 0.180])
    isarm = (V[:, 0]*side > armx) & (y < 0.22) & (y > -0.20)
    isarm &= (y >= -0.015) | hand
    isarm |= hand & (V[:, 0]*side > 0)
    lab[isarm] = np.where(y < 0.005, idx['wr'+k], idx['el'+k])[isarm]
    wrong = ~isarm & np.isin(lab, [idx['el'+k], idx['wr'+k]]) & (y < 0.22) & (V[:, 0]*side > 0)
    lab[wrong & (y < 0.0)] = idx['hp'+k]; lab[wrong & (y >= 0.0) & (y < 0.07)] = idx['pelvis']; lab[wrong & (y >= 0.07)] = idx['torso']
ARM = [idx[b+k] for k in 'RL' for b in ('el', 'wr')]
LEG = [idx[b] for b in ('pelvis', 'hpR', 'hpL', 'knR', 'knL', 'torso')]
def bridge(a, b): return (np.isin(a, ARM) & np.isin(b, LEG) & ((V[:, 1].min() < 9)))
low = (V[E[:, 0], 1] < 0.20) & (V[E[:, 1], 1] < 0.20)
cut = low & (bridge(lab[E[:, 0]], lab[E[:, 1]]) | bridge(lab[E[:, 1]], lab[E[:, 0]]))
E = E[~cut]
a3 = np.isin(lab[T], ARM); l3 = np.isin(lab[T], LEG)
keep = ~(a3.any(1) & l3.any(1) & (V[T, 1].max(1) < 0.20))
cutI, cutT = I[~keep], T[~keep]; I = I[keep]; print('kesilen ucgen', len(cutI))
A = coo_matrix((np.ones(2*len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),)*2).tocsr()

# Model elleri parmaksiz tek parca: el oyunun parmakli eliyle degistirilir, kol mansette biter
handpart = hand | (np.isin(lab, [idx['wrR'], idx['wrL']]) & (y < -0.02))
drop = handpart[w[I]].all(1); I = I[~drop]; print('el ucgeni silindi', int(drop.sum()))
for k in 'RL': lab[lab == idx['wr'+k]] = idx['el'+k]

# Eklem gecislerini yumusat
W = np.eye(len(BONES))[lab]
deg = np.zeros(len(V)); np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1)
Au = A
for _ in range(14):
    W = 0.5*W + 0.5*(Au @ W)/np.maximum(deg, 1)[:, None]
order = np.argsort(-W, axis=1)[:, :4]
wt = np.take_along_axis(W, order, 1); wt /= wt.sum(1, keepdims=True)
JOINTS = order[w].astype(np.uint8); WEIGHTS = wt[w].astype(np.float32)

patchP, patchN, patchUV, patchJ, patchI = [], [], [], [], []
for tri, wt3 in zip(cutI, cutT):
    body = [j for j in range(3) if lab[wt3[j]] in LEG]
    bone = lab[wt3[body[0]]]
    patchI.append(len(P)+len(patchP)+np.arange(3))
    for j in range(3):
        patchP.append(P[tri[j]]); patchN.append(N[tri[j]]); patchUV.append(UV[tri[body[0]]]); patchJ.append(bone)
if patchI:
    pj = np.zeros((len(patchP), 4), np.uint8); pj[:, 0] = patchJ
    pw = np.zeros((len(patchP), 4), np.float32); pw[:, 0] = 1
    P = np.vstack([P, patchP]); N = np.vstack([N, patchN]); UV = np.vstack([UV, patchUV])
    JOINTS = np.vstack([JOINTS, pj]); WEIGHTS = np.vstack([WEIGHTS, pw]); I = np.vstack([I, patchI])

# Bind ters matrisleri: rig uzayi -> eklem yerel uzayi
def Tm(p): M = np.eye(4); M[:3, 3] = -np.array(p); return M
def align(a, b):
    a = a/np.linalg.norm(a); b = b/np.linalg.norm(b)
    v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    M = np.eye(4); M[:3, :3] = np.eye(3)+K+K @ K/(1+c); return M
def bone_inv(a, b, target):
    a, b = remap(J[a]), remap(J[b]); t = np.array(target, float)
    S = np.eye(4); S[1, 1] = np.linalg.norm(t)/np.linalg.norm(b-a)
    down = np.array([0, -1.0, 0])
    return align(down, t) @ S @ align(b-a, down) @ Tm(a)
inv = {'pelvis': np.eye(4), 'torso': Tm((0, 0.92, 0)), 'head': Tm((0, 1.45, 0))}
for k, side in (('R', -1), ('L', 1)):
    inv['sh'+k] = bone_inv('sh'+k, 'el'+k, (0, -0.275, 0))
    inv['el'+k] = bone_inv('el'+k, 'wr'+k, (0, -0.255, 0))
    fa = remap(J['wr'+k])-remap(J['el'+k])
    th = -side*1.28  # oyunun ayakta bilek donusu
    Ry = np.eye(4); Ry[0, 0] = Ry[2, 2] = np.cos(th); Ry[0, 2] = np.sin(th); Ry[2, 0] = -np.sin(th)
    inv['wr'+k] = Ry.T @ align(fa, np.array([0, -1.0, 0])) @ Tm(remap(J['wr'+k]))
    inv['hp'+k] = bone_inv('hp'+k, 'kn'+k, (0, -0.39, 0))
    inv['kn'+k] = bone_inv('kn'+k, 'an'+k, (0, -0.40, 0.032))
    inv['an'+k] = Tm(remap(J['an'+k]))

# GLB yaz (dokular 1024px)
out = bytearray(); views = []; accs = []
def addview(b):
    while len(out) % 4: out.append(0)
    views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(b)}); out.extend(b); return len(views)-1
def addacc(a, ctype, typ, **kw):
    accs.append({'bufferView': addview(a.tobytes()), 'componentType': ctype, 'count': len(a), 'type': typ, **kw}); return len(accs)-1
Q = remap(P).astype(np.float32)
attrs = {'POSITION': addacc(Q, 5126, 'VEC3', min=Q.min(0).tolist(), max=Q.max(0).tolist()),
         'NORMAL': addacc(N.astype(np.float32), 5126, 'VEC3'), 'TEXCOORD_0': addacc(UV.astype(np.float32), 5126, 'VEC2'),
         'JOINTS_0': addacc(JOINTS, 5121, 'VEC4'), 'WEIGHTS_0': addacc(WEIGHTS, 5126, 'VEC4')}
ind = addacc(I.astype(np.uint32).ravel(), 5125, 'SCALAR')
images = []
for im in g['images']:
    pic = Image.open(io.BytesIO(view(im['bufferView']))).convert('RGB'); pic.thumbnail((1024, 1024), Image.LANCZOS)
    b = io.BytesIO(); pic.save(b, 'JPEG', quality=90); images.append({'mimeType': 'image/jpeg', 'bufferView': addview(b.getvalue())})
extras = {'bones': BONES, 'inverses': [inv[b].T.ravel().tolist() for b in BONES]}  # sutun sirali
doc = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'extras': extras}],
       'meshes': [{'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
       'materials': g['materials'], 'textures': g['textures'], 'images': images, 'accessors': accs,
       'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
if 'samplers' in g: doc['samplers'] = g['samplers']
js = json.dumps(doc).encode(); js += b' '*(-len(js) % 4); out += b'\0'*(-len(out) % 4)
open(dst, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28+len(js)+len(out)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)
print('ok', len(V), {b: int((lab == i).sum()) for i, b in enumerate(BONES)})
