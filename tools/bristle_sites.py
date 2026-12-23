"""Register the relative positions in Hiroi Fig. 2B to the two moving lobes.
Read only morphology, never drop locations, behavior, motor scores or rewards.
"""
from bristle_joint import rotate,translate
from bristle_displacement import base,destination,save
import math,json,statistics as st
from collections import Counter
# Lateral outline of Fig 2B in the 1218 px source rendering. Where it joins
# the haustellum, follow the contour of the lobe, not the outer shaft.
profile=[
 [648,550,569],[655,529,576],[665,512,583],[679,493,587],[692,480,588],
 [710,464,586],[728,454,581],[744,451,577],[755,450,577],
 [774,448,583],[790,448,591],[807,451,601],[822,455,610],
 [840,462,607],[860,472,613],[879,483,615],[893,494,616],[906,505,617],
 [915,517,617],[925,530,604],[934,547,588],[939,558,576]]
def span(y):
 for (a,x,u),(b,z,v) in zip(profile,profile[1:]):
  if a<=y<=b:
   w=(y-a)/(b-a)
   return x+w*(z-x),u+w*(v-u)
 raise ValueError(y)
def dot(a,b):return sum(x*y for x,y in zip(a,b,strict=True))
def minus(a,b):return [x-y for x,y in zip(a,b,strict=True)]
def add(a,b):return [x+y for x,y in zip(a,b,strict=True)]
def scale(u,k):return [v*k for v in u]
def unit(u):return scale(u,1/math.hypot(*u))
def cross(a,b):return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
def area(a,b):return a[0]*b[1]-a[1]*b[0]
def interpolate(nodes,w):return [dot(values,w)for values in zip(*nodes,strict=True)]
def coordinates(lobe,labels,variant,angles,rig):
 joints=rig['joints']
 shape=rig['ends'][lobe]
 name=shape['name']
 def world(p):
  _,offset,q,_=joints[name]
  a=angles['rest']
  v=rotate(rotate(p,q),[math.cos(a/2),math.sin(a/2),0,0])
  x=translate(v,offset)
  for joint in ['haustellum','rostrum']:
   _,o,r,_=joints[joint];x=translate(rotate(x,r),o)
  return rotate(x,joints['head'][2])
 X=list(map(world,shape['points']))
 out=1 if st.mean(q[1] for q in X)>0 else -1
 assert out==1-2*lobe
 mean=list(map(st.mean,zip(*X)))
 # Leading eigenvector of the two-dimensional projected covariance.
 u=[q[0]-mean[0] for q in X];v=[q[2]-mean[2] for q in X]
 theta=.5*math.atan2(2*dot(u,v),dot(u,u)-dot(v,v)) if variant=='axis' else 0
 posterior=[-math.cos(theta),0,-math.sin(theta)]
 dorsal=[-math.sin(theta),0,math.cos(theta)]
 pts=[(dot(x,posterior),dot(x,dorsal))for x in X]
 norm=[[0.,0.,0.]for _ in X]
 triangles=shape['triangles']
 for tri in triangles:
  a,b,c=[X[i]for i in tri]
  n=cross(minus(b,a),minus(c,a))
  for i in tri:norm[i]=add(norm[i],n)
 sign=1 if sum(dot(minus(x,mean),m) for x,m in zip(X,norm))>0 else -1
 norm=[unit(scale(n,sign))for n in norm]
 low=min(x for x,y in pts);high=max(x for x,y in pts)
 report=[]
 # Store all vectors in one local frame. Invert an orthonormal transform
 # by projecting onto the transformed local coordinate axes.
 O=world([0,0,0]);basis=[minus(world(e),O)for e in ([1,0,0],[0,1,0],[0,0,1])]
 def local(v):return [round(dot(v,q),9)for q in basis]
 def one(key,i,a,b):
  y=low+(high-low)*(b-profile[0][0])/(profile[-1][0]-profile[0][0])
  ends=[]
  for tri in triangles:
   for t,j in zip(tri,tri[1:]+tri[:1]):
    (h,m),(k,n)=pts[t],pts[j]
    if (h<y)!=(k<y):ends.append(m+(n-m)*(y-h)/(k-h))
  l,r=span(b)
  z=min(ends)+(max(ends)-min(ends))*(a-l)/(r-l)
  assert l<a<r
  hits=[]
  for j,tri in enumerate(triangles):
   A,B,C=[pts[k]for k in tri]
   P=minus((y,z),A);D=minus(B,A);E=minus(C,A)
   if abs(area(D,E))<1e-15:continue
   g=area(P,E)/area(D,E);h=area(D,P)/area(D,E);w=[1-g-h,g,h]
   if min(w)<-1e-9:continue
   pos=interpolate([X[k]for k in tri],w)
   hits.append((out*pos[1],j,w))
  assert hits,(name,key,i)
  d,j,w=max(hits)
  tri=triangles[j]
  normal=unit(interpolate([norm[k]for k in tri],w))
  ventral=unit(minus(scale(dorsal,-1),scale(normal,-dot(dorsal,normal))))
  assert abs(dot(normal,ventral))<1e-8
  loc=interpolate([shape['points'][k]for k in tri],w)
  assert math.dist([dot(world(loc),posterior),dot(world(loc),dorsal)],[y,z])<1e-8
  report.append(dict(name=key+str(i),face=j,weight=[round(k,9)for k in w],point=[round(k,9)for k in loc],normal=local(normal),tangent=local(ventral)))
 for label in ('L','S','I'):
  for j,p in enumerate(labels[label],1):one(label,j,*p)
 assert len(report)==31 and len(set(tuple(q['point'])for q in report))==31
 print(variant,name,len(set(q['face']for q in report)),round(math.degrees(theta),2),round(high-low,4))
 return {'anterior':local(scale(posterior,-1)),'dorsal':local(dorsal),'length':high-low,'rotation':theta,'side':out,'sites':report}
def main():
 rig=json.load(open(base/'labella/geometry.json'))
 src=json.load(open(destination/'hairs.json'))
 angles=json.load(open(base/'bristle/angle.json'))
 rows=src['figure2']['points']
 result={method:[coordinates(i,rows,method,angles,rig)for i in (0,1)] for method in ('direct','axis')}
 result['scaleMm']={k:v['um']/1000 for k,v in src['figure1'].items()}
 save(base/'bristle/sites.json',result)
if __name__=='__main__':main()
