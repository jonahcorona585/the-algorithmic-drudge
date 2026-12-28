"""Retarget 100STYLE arm directions to the Downtown World procedural rig.
Requires numpy and scipy. Source data licensed CC BY 4.0, Ian Mason et al.
"""
import json,re,io,math,os
import numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.signal import find_peaks
from pathlib import Path

def read_bvh(file):
 text=Path(file).read_text();hier,motion=text.split('MOTION',1)
 toks=re.findall(r"[{}]|[^\s{}]+",hier);i=1;joints=[];channel=0
 def parse(parent=-1,end=False):
  nonlocal i,channel
  kind=toks[i];i+=1
  if kind=='End':
   assert toks[i]=='Site';i+=1;name='End'
  else:name=toks[i];i+=1
  assert toks[i]=='{';i+=1
  assert toks[i]=='OFFSET';i+=1
  offset=np.array(list(map(float,toks[i:i+3])));i+=3
  chans=[]
  if toks[i]=='CHANNELS':
   i+=1;n=int(toks[i]);i+=1;chans=toks[i:i+n];i+=n
  idx=len(joints);joints.append((name,parent,offset,chans,channel));channel+=len(chans)
  while toks[i]!='}':parse(idx)
  i+=1
 parse()
 lines=motion.strip().splitlines();fps=1/float(lines[1].split(':')[1].strip())
 values=np.loadtxt(io.StringIO('\n'.join(lines[2:])))
 assert values.shape[1]==channel,(values.shape,channel)
 return joints,values,fps

def extract(file,walking):
 joints,values,fps=read_bvh(file);n=len(values);rots=[];pos=[];names={}
 for name,parent,offset,chans,start in joints:
  names[name]=len(rots)
  angles=[(k,c[0]) for k,c in enumerate(chans) if c.endswith('rotation')]
  local=R.from_euler(''.join(c for _,c in angles),values[:,[start+k for k,_ in angles]],degrees=True) if angles else R.identity(n)
  if parent<0:
   rotation=local;position=values[:,start:start+3]
  else:
   rotation=rots[parent]*local;position=pos[parent]+rots[parent].apply(np.tile(offset,(n,1)))
  rots.append(rotation);pos.append(position)
 root=pos[0];forward=rots[0].apply(np.tile([0,0,1],(n,1)))
 yaw=np.arctan2(forward[:,0],forward[:,2]);unrotate=R.from_euler('y',-yaw[:,None])
 dirs=[]
 for a,b in [('RightShoulder','RightElbow'),('RightElbow','RightWrist'),('LeftShoulder','LeftElbow'),('LeftElbow','LeftWrist')]:
  d=unrotate.apply(pos[names[b]]-pos[names[a]]);d/=np.linalg.norm(d,axis=1)[:,None];dirs.append(d)
 dirs=np.stack(dirs,axis=1)
 if walking:
  foot=unrotate.apply(pos[names['RightAnkle']]-root)[:,2]
  peaks,_=find_peaks(foot,distance=int(.53*fps),prominence=2)
  peaks=[int(p) for p in peaks if .20*n<p<.80*n]
  candidates=[]
  for a,b in zip(peaks,peaks[1:]):
   if .55<(b-a)/fps<1.8:
    score=np.linalg.norm(dirs[a]-dirs[b])+abs((a+b)/2-n/2)/n*.3
    candidates.append((score,a,b))
  if not candidates:raise ValueError('No gait cycles '+file)
  _,a,b=min(candidates)
 else:
  span=min(int(fps*3.5),int(n*.35));start=int(n*.25);stop=int(n*.75)-span
  choices=[(np.linalg.norm(dirs[a]-dirs[a+span]),a,a+span) for a in range(start,max(start+1,stop),max(1,int(fps*.1)))]
  _,a,b=min(choices)
 frames=[]
 for f in np.linspace(a,b,48,endpoint=False):
  j=int(f);t=f-j;d=dirs[j]*(1-t)+dirs[j+1]*t;d/=np.linalg.norm(d,axis=1)[:,None]
  frames.append(np.round(d,4).tolist())
 return {'duration':round((b-a)/fps,4),'frames':frames,'sourceFrames':[a,b]}
import sys
if len(sys.argv)!=3:raise SystemExit('Usage: convert-mocap.py source-directory output.json')
source=Path(sys.argv[1]);destination=Path(sys.argv[2])
names=['Neutral_FW','Proud_FW','HandsInPockets_FW','Rushed_FW','Neutral_ID','HandsInPockets_ID','OnPhoneRight_ID']
out={'version':1,'source':'The 100STYLE Dataset - Ian Mason','license':'CC-BY-4.0','changes':'Trimmed, resampled and converted to heading-relative arm directions','clips':{}}
for name in names:
 out['clips'][name]=extract(source/(name+'.bvh'),name.endswith('_FW'))
 print(name,out['clips'][name]['duration'])
destination.write_text(json.dumps(out,separators=(',',':'))+'\n')
