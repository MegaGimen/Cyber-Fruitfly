"""Measured responses from Weiss et al., Supplemental Tables 1-2.
Only the I/S subset needed to compare the four functional classes is used.
"""
from pathlib import Path
import os,sys,zipfile,json,hashlib,subprocess
from urllib.request import urlopen
from statistics import mean
from PIL import Image
root=Path(__file__).resolve().parents[1]
work=Path(os.environ.get('CYBER_CONTACT_RATES','/tmp/cyber-inhibit'))
out=root/'results/unified/inhibition'
def save(p,data):
 b=json.dumps(data,separators=(',',':'),ensure_ascii=False,allow_nan=False)+'\n'
 if '--check' in sys.argv: assert b==p.read_text(),p
 else:p.write_text(b)
sensors=[category+str(n)for category in 'IS'for n in range(11)]
classes={'Ia':['I0','I1','I2','I3','I4','I5','I6'],'Ib':['I8','I9','I10'],'Sa':['S0','S1','S2','S6','S7','S10'],'Sb':['S3','S5','S9']}
record={
 'TCC':[[4.4,0.5,0,0,0,0.4,1.3,0.2,2.4,2.6,1.7,0.9,3.6,1.6,0.4,0.2,0.5,5.4,1,0,0.2,2.1],
 [0.9,0.5,0,0,0,0.3,0.8,0.1,0.9,0.8,0.7,0.4,2.2,0.9,0.3,0.2,0.3,1.2,0.5,0,0.1,0.9]],
 'CAF':[[8.6,1.2,0,1.7,0.5,6.6,0.1,17.6,39.6,41.8,44.4,24.5,28.5,31.6,52.2,2.7,60.8,33.0,29.9,1.5,56.9,28.4],
 [2.3,1.2,0,1.2,0.4,3.4,0.1,3.3,3.1,3.2,2.8,3.6,3.8,3.4,3.6,2.6,3.3,2.9,3,1.5,3.9,2.6]],
 'DEN':[[25.9,19.7,23.9,21.6,22.2,19.2,16.5,3.5,1.3,1.1,1.1,29.2,20.8,36.8,32.6,1.3,44.1,25.4,31.4,0,37.3,20.5],
 [4.2,6,4,3.9,3.5,2.9,2.7,2.9,1.4,0.6,0.5,2.9,3.1,3.5,4.5,1.3,3,1.8,3,0,3.9,2.7]]}
def extract():
 work.mkdir(exist_ok=True,parents=True)
 src='https://ars.els-cdn.com/content/image/1-s2.0-S089662731100002X-mmc1.pdf'
 f=work/'mmc1.pdf'
 if not f.is_file():f.write_bytes(urlopen(src,timeout=45).read())
 digest=hashlib.sha256(f.read_bytes()).hexdigest()
 assert digest=='bf79de88b6dafdf9d9d523e9401758cca43a640a5f7793a7e0049f5f172d02c6'
 subprocess.run(['pdfimages','-f','10','-l','11','-png',f,work/'table'],check=True)
 # Record what was transcribed by hand. The hash of the PDF pins the exact
 # images. A nonblank cell check is not being used as independent OCR.
 for i in (0,1):
  im=Image.open(work/f'table-{i:03}.png').convert('L')
  assert im.size==[(1276,397),(1278,396)][i]
  for j in range(22):
   x=round(440+j*38.75)
   for y in (37,59,125):
    assert im.crop((x-16,y-8,x+16,y+9)).getextrema()[0]<100
 assert all(len(row)==22 for entry in record.values()for row in entry)
 assert len(set(sum(classes.values(),[])))==19
 assert set(sensors)-set(sum(classes.values(),[]))=={'I7','S4','S8'}
 assert [row[sensors.index('S5')]for row in record['CAF']]==[60.8,3.3]
 doses={}
 for t in ('CAF','DEN'):
  row=dict(zip(sensors,record[t][0]))
  ctrl=dict(zip(sensors,record['TCC'][0]))
  values={key:round(mean(row[u]-ctrl[u]for u in labels),6)for key,labels in classes.items()}
  doses[t]=values
 data={'doi':'10.1016/j.neuron.2011.01.001','source':src,'sha256':digest,'windowMs':[200,700],'mM':{'CAF':10,'DEN':10,'TCC':30},'sensors':sensors,'classes':classes,'meanAndSE':record,'differenceHz':doses}
 out.mkdir(exist_ok=True,parents=True)
 save(out/'recordings.json',data)
 save(root/'inhibition/rates.json',{k:{p:max(0,v)for p,v in t.items()}for k,t in doses.items()})
 print(doses)
if __name__=='__main__':extract()
