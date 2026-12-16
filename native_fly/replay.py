"""Bundle actual body poses in an offline WebGL playback."""
import json,base64,subprocess
from sim import ROOT,HERE,PUBLIC,world,np,mj
def b64(data): return base64.b64encode(data).decode()
m,d=world()
body=PUBLIC/'body'
parts=json.loads((body/'fly_visual.json').read_text())['parts']
for p in parts: p['id']=m.body(p['body']).id
runs=[]
for name,title in [('closed/sugar_none','糖刺激 · 闭环'),('closed/light_none','同光照 · 无糖'),('closed/sugar_synapses','糖刺激 · 断开突触'),('closed/sugar_motor','糖刺激 · 切断运动输出'),('closed/loom_none','暗球逼近'),('closed/odor_none','气味源'),('light_none','全幅肌肉输出 · 翻倒'),('closed/long','2 秒 · 完整输出'),('closed/long_wings','2 秒 · 断开翅膀'),('closed/long_legs','2 秒 · 断开腿部')]:
    f=ROOT/'results'/name
    a=np.load(str(f)+'.npz')
    pose=[]
    for q in a['qpos']:
        d.qpos[:]=q
        mj.mj_kinematics(m,d)
        pose.append(np.column_stack((d.xpos,d.xquat)))
    runs.append(dict(title=title,n=m.nbody,poses=b64(np.array(pose,dtype='<f4').tobytes()),
                     spike=a['totals'][:,[1,2,6]].tolist(),cmd=abs(a['ctrl']).max(1).round(4).tolist()))
bundle=subprocess.check_output([str(ROOT/'node_modules/.bin/rolldown'),'viewer.js','--format','iife','--minify'],cwd=HERE).decode()
licenses='\n'.join((ROOT/k).read_text() for k in ['fly-brain/LICENSE','node_modules/three/LICENSE','flybody/LICENSE'])
html=(HERE/'viewer.html').read_text().replace('BUNDLE_JS',bundle).replace('DATA_JSON',json.dumps(dict(parts=parts,mesh=b64((body/'fly_visual.bin').read_bytes()),runs=runs))).replace('LICENSE_TEXT',licenses)
(ROOT/'results/replay.html').write_text(html)
