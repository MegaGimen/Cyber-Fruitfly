"""Bundle sampled rigid-body poses and scoring information. No resimulation in JS."""
import json,base64,subprocess
from sim import ROOT,HERE,PUBLIC,world,np,mj
def b64(data):return base64.b64encode(data).decode()
m,d=world()
body=PUBLIC/'body'
parts=json.loads((body/'fly_visual.json').read_text())['parts']
for p in parts:p['id']=m.body(p['body']).id
runs=[]
for name,title in [('reverse_1_intact','追踪 · 连续换向'),('reverse_1_blind','同一路径 · 关闭视觉'),('reverse_1_019','同一路径 · 去掉 AOTU019 输入'),('reverse_1_025','同一路径 · 去掉 AOTU025 输入'),('reverse_1_shuffle','同一路径 · 打乱连接'),('reverse_1_mirror','同一路径 · 交换左右输入'),('full_50_1','完整中枢 · 基本刺激'),('full_100_1','完整中枢 · 增强刺激'),('veer_1_intact','分叉实验 · 先左转'),('veer_-1_intact','分叉实验 · 先右转'),('free4_1_intact','随机轨迹 · 例 5'),('free4_1_blind','随机轨迹 · 例 5 关闭视觉')]:
    a=np.load(ROOT/'results/pursuit'/(name+'.npz'))
    pose=[]
    for q in a['qpos'][::4]:
        d.qpos[:]=q
        mj.mj_kinematics(m,d)
        pose.append(np.column_stack((d.xpos,d.xquat)))
    def samp(x):return x[::4].round(5).tolist()
    runs.append(dict(title=title,id=name,n=m.nbody,poses=b64(np.array(pose,dtype='<f4').tobytes()),
                    p=samp(a['qpos'][:,:2]),target=samp(a['target']),angle=samp(a['yaw']),error=samp(a['error']),
                    turn=samp(a['turn']),score=round(float(np.degrees(abs(a['error'][100:])).mean()),2)))
bundle=subprocess.check_output([str(ROOT/'node_modules/.bin/rolldown'),'chase_view.js','--format','iife','--minify'],cwd=HERE).decode()
licenses='\n'.join((ROOT/k).read_text() for k in ['fly-brain/LICENSE','node_modules/three/LICENSE','flybody/LICENSE'])
html=(HERE/'chase_view.html').read_text().replace('BUNDLE_JS',bundle).replace('DATA_JSON',json.dumps(dict(parts=parts,mesh=b64((body/'fly_visual.bin').read_bytes()),runs=runs))).replace('LICENSE_TEXT',licenses)
(ROOT/'results/pursuit.html').write_text(html)
