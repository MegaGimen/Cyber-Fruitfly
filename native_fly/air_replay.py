"""Same viewing angles and matched targets in visual flight controls."""
import json,base64,subprocess
from sim import ROOT,HERE,PUBLIC,world,np,mj
def b64(data):return base64.b64encode(data).decode()
m,d=world()
body=PUBLIC/'body'
parts=json.loads((body/'fly_visual.json').read_text())['parts']
for p in parts:p['id']=m.body(p['body']).id
runs=[]
for name,title in [('606_1_intact_novel','新轨迹 · 追近'),('606_1_blind_novel','新轨迹 · 关闭视觉'),('606_1_symmetric','新轨迹 · 取消差动转向'),('606_1_brake','新轨迹 · 近距离减速'),('606_-1_intact_novel','镜像轨迹 · 追近'),('606_-1_blind_novel','镜像轨迹 · 关闭视觉'),('606_-1_brake','镜像轨迹 · 近距离减速'),('42_1_intact','初始轨迹 · 仅转向'),('42_1_intact_approach','初始轨迹 · 转向与加速'),('42_1_blind','初始轨迹 · 关闭视觉')]:
    a=np.load(ROOT/'results/ecology'/('flight_'+name+'.npz'))
    pose=[]
    for q in np.vstack([m.qpos0,a['pose'][:-1]])[::2]:
        d.qpos[:]=q
        mj.mj_kinematics(m,d)
        pose.append(np.column_stack((d.xpos,d.xquat)))
    t,angle,err,turn,tx,ty,x,y,z,up=a['history'].T
    pose[0][:,2]+=.132
    def sample(v):return v[::2].round(6).tolist()
    runs.append(dict(title=title,id=name,n=m.nbody,poses=b64(np.array(pose,dtype='<f4').tobytes()),p=sample(np.column_stack((x,y))),target=sample(np.column_stack((tx,ty))),angle=sample(angle),error=sample(err),turn=sample(turn*0 if 'symmetric' in name else turn),score=round(float(np.hypot(tx-x,ty-y)[100:].mean()*10),2)))
bundle=subprocess.check_output([str(ROOT/'node_modules/.bin/rolldown'),'air_view.js','--format','iife','--minify'],cwd=HERE).decode()
licenses='\n'.join((ROOT/k).read_text() for k in ['fly-brain/LICENSE','node_modules/three/LICENSE','flybody/LICENSE'])
html=(HERE/'chase_view.html').read_text().replace('果蝇视觉追踪','空中追踪实验').replace('地面追踪','空中追踪').replace('直线距离','水平距离').replace('平均绝对偏角','平均水平距离').replace('转向指令','胸部高度').replace('BUNDLE_JS',bundle).replace('DATA_JSON',json.dumps(dict(parts=parts,mesh=b64((body/'fly_visual.bin').read_bytes()),runs=runs))).replace('LICENSE_TEXT',licenses)
(ROOT/'results/air.html').write_text(html)
