import numpy as np, json, subprocess, base64, gzip,sys
from pathlib import Path
H=Path(__file__).resolve().parent
R=H.parent
P=R/'fly-brain/public/body'
sys.path.insert(0,str(R/'native_fly'))
from sim import world
m,_=world()
assert not m.jnt_pos.any() and not m.qpos0[7:].any()
hd=json.loads((P/'fly_hd.json').read_text())
hd['parts']=json.loads((P/'fly_visual.json').read_text())['parts']
hd['local']={}
for i in range(1,m.nbody):
 b=m.body(i)
 joints=[(m.joint(j).name,m.jnt_axis[j].tolist(),m.jnt_range[j].tolist(),int(m.jnt_qposadr[j]), float(m.qpos_spring[m.jnt_qposadr[j]])) for j in range(1,m.njnt) if m.jnt_bodyid[j]==i]
 hd['local'][b.name]=[m.body(int(m.body_parentid[i])).name,b.pos.tolist(),b.quat.tolist(),joints]
assert sorted(j[3] for obj in hd['local'].values() for j in obj[3])==list(range(7,m.nq))
hd['gait']=json.loads((P/'gait.json').read_text())
hd['stroke']=np.load(R/'fly-brain/body/flysuite/wing_pattern_fmech.npy')[::5].round(5).tolist()
def bundle(path):
 return subprocess.check_output([R/'node_modules/.bin/rolldown',path,'--format','iife','--minify'],cwd=H).decode()
def pack(x):return base64.b64encode(gzip.compress(x,compresslevel=6,mtime=0)).decode()
worker=bundle('worker.mjs')
js=bundle('main.mjs')
data=dict(body=hd,lod=pack((H/'lod.bin').read_bytes()),mesh=pack((P/'fly_visual.bin').read_bytes()),anatomy=pack((H/'anatomy.bin').read_bytes()),worker=pack(worker.encode()))
licenses='\n'.join((R/n).read_text() for n in ['fly-brain/LICENSE','node_modules/three/LICENSE','node_modules/meshoptimizer/LICENSE.md','licenses/FlySuite.txt','flybody/LICENSE','Drosophila_brain_model/LICENSE'])
html=(H/'page.html').read_text().replace('/*APP*/',js).replace('/*DATA*/',json.dumps(data,separators=(',',':'))).replace('LICENSE_TEXT',licenses)
(R/'docs/index.html').write_text(html)

physical={k:data[k] for k in ['body','mesh']}
physical['nq']=m.nq
html=(H/'physics.html').read_text().replace('/*APP*/',bundle('physics.mjs')).replace('/*DATA*/',json.dumps(physical,separators=(',',':'))).replace('LICENSE_TEXT',licenses)
# Normalize generated shader indentation for the new standalone page.
(R/'docs/physics.html').write_text('\n'.join(line.expandtabs(2).rstrip() for line in html.split('\n')))
