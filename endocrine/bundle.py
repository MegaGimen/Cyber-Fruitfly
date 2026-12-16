"""Build a portable experiment with 3-D articulated poses sampled locally from FlyBody."""
from pathlib import Path
import json,sys,subprocess,base64
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
sys.path.insert(0,str(ROOT/'native_fly'))
from sim import np,mj,world,PUBLIC
m,d=world()
def pose(q):
    d.qpos[:]=q
    d.qpos[:7]=[0,0,0,1,0,0,0]
    mj.mj_kinematics(m,d)
    return np.column_stack((d.xpos*10,d.xquat)).astype('<f4')
base=m.qpos0.copy()
base[21:27]=m.qpos_spring[21:27]
def bake():
    path=ROOT/'results/mechanisms'
    data=np.load(path/'motor_base.npz')
    q=data['qpos'].copy()
    q[:,21:27]=base[21:27]
    act=data['rate'][:,0,:]
    angle=np.arctan2((act[:,1]-10)/4.5,(act[:,0]-4)/1.8)
    wing=np.load(path/'power_extended.npz')['qpos']
    def sample(name,source):
        return name,base64.b64encode(np.array([pose(a) for a in source]).tobytes()).decode()
    def select(phase,vals):
        return np.argmin(abs(np.exp(1j*phase)-np.exp(1j*vals)))
    walk=[q[100+select(x,angle[100:])] for x in np.arange(48)*2*np.pi/48]
    fly=[wing[100+select(x,np.arange(600)*.002*218*2*np.pi)] for x in np.arange(48)*2*np.pi/48]
    acts=[sample('rest',[base]),sample('walk',walk),sample('flight',fly)]
    for task in ('feed','groom','songL','songR','antenna'):
        poses=[]
        for i in range(24):
            p=base.copy()
            u=i/23
            if task=='feed':p[10]=-.95*u;p[12]=-.55*u
            if task=='groom':
                for k,sd in enumerate(['left','right']):
                    w=u if not k else 1-u
                    for joint,val in zip(['coxa','femur','tibia','coxa_abduct'],[1.1,-.13,-.6-w*.55,.3*w]):
                        p[m.joint(joint+'_T1_'+sd).qposadr[0]]=val
                p[9]=-.25*u
            if task.startswith('song'):
                j=21 if task=='songL' else 24
                p[j:j+3]=[.25+.32*u,.15,-.4+.25*u]
            if task=='antenna':
                for sd in ['left','right']:p[m.joint('antenna_'+sd).qposadr[0]]=u*.4-.13
            poses.append(p)
        acts.append(sample(task,poses))
    return dict(acts)
body=PUBLIC/'body'
parts=json.loads((body/'fly_visual.json').read_text())['parts']
for part in parts:part['id']=m.body(part['body']).id
data=dict(poses=bake(),parts=parts,n=m.nbody,mesh=base64.b64encode((body/'fly_visual.bin').read_bytes()).decode())
bundle=subprocess.check_output([str(ROOT/'node_modules/.bin/rolldown'),'app.mjs','--format','iife','--minify'],cwd=HERE).decode()
licenses='\n'.join((ROOT/k).read_text() for k in ['fly-brain/LICENSE','node_modules/three/LICENSE','licenses/FlySuite.txt','flybody/LICENSE'])
html=(HERE/'index.html').read_text().replace('PAYLOAD',json.dumps(data)).replace('SOURCE_JS',bundle).replace('LICENSES',licenses)
(ROOT/'docs/hormones.html').write_text(html)
