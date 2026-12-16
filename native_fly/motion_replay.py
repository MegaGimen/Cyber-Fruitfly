"""Render the saved MuJoCo states only. No interpolation or synthetic poses."""
import json,base64,subprocess
from sim import ROOT,HERE,PUBLIC,world,np,mj
def b64(data):return base64.b64encode(data).decode()
m,d=world()
body=PUBLIC/'body'
parts=json.loads((body/'fly_visual.json').read_text())['parts']
for p in parts: p['id']=m.body(p['body']).id
runs=[]
for name,title in [('motor_base','步行 · 神经节律与辅助协调'),('motor_interrupt','步行 · 600 ms 切断 E2 输出'),('walk_native','步行 · 直接连接肌肉'),('power_extended','起飞 · 延长试验'),('power_vacuum','起飞 · 300 ms 移除空气'),('power_wingcut','起飞 · 断开翅膀'),('power_idle','起飞 · 无刺激'),('power_attitude','起飞 · 关闭姿态辅助')]:
    a=np.load(ROOT/'results/mechanisms'/(name+'.npz'))
    pose=[]
    for q in a['qpos']:
        d.qpos[:]=q
        mj.mj_kinematics(m,d)
        pose.append(np.column_stack((d.xpos,d.xquat)))
    iswalk='load' in a
    if iswalk:
        values=a['mn_rate'][:,21]
        contact=(a['load']>.001).astype(int).tolist()
    else:
        values=a['hz'][:,2]
        contact=(a['contact']>0).tolist()
    runs.append(dict(title=title,id=name,n=m.nbody,walk=iswalk,poses=b64(np.array(pose,dtype='<f4').tobytes()),
                rate=values.round(2).tolist(),contact=contact,pos=(a['qpos'][:,:3]*10).round(4).tolist()))
bundle=subprocess.check_output([str(ROOT/'node_modules/.bin/rolldown'),'motion_view.js','--format','iife','--minify'],cwd=HERE).decode()
licenses='\n'.join((ROOT/k).read_text() for k in ['fly-brain/LICENSE','node_modules/three/LICENSE','flybody/LICENSE'])
html=(HERE/'motion_view.html').read_text().replace('BUNDLE_JS',bundle).replace('DATA_JSON',json.dumps(dict(parts=parts,mesh=b64((body/'fly_visual.bin').read_bytes()),runs=runs))).replace('LICENSE_TEXT',licenses)
(ROOT/'results/motion.html').write_text(html)
