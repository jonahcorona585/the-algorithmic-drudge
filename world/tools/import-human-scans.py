"""Convert HSRD-100 LOD2 OBJ scans to compact, indexed browser meshes.
Usage: python3 import-human-scans.py INPUT_DIRECTORY OUTPUT_DIRECTORY
Source: https://huggingface.co/datasets/digitalrealitylab/HSRD-100 (CC BY 4.0)
"""
import sys, pathlib, struct, hashlib, json
from PIL import Image
src,out=map(pathlib.Path,sys.argv[1:3]);out.mkdir(parents=True,exist_ok=True)
records=[]
for folder in sorted(src.glob('HSR*-Body-*')):
 if not folder.is_dir(): continue
 obj=next(folder.glob('*_LOD2.obj')); png=next(folder.glob('*_diffuse.png'))
 v=[];uv=[];pos=[];tex=[];indices=[];lookup={}
 # Right-handed conversion from scan Z-up to Three.js Y-up.
 centers={'HSR0015':(.10,-.055),'HSR0023':(0,-.015),'HSR0027':(0,.10),'HSR0042':(.04,0),'HSR0081':(-.02,-.04)}
 id=folder.name; cx,cy=centers[id.split('-')[0]]
 for line in obj.open():
  s=line.split()
  if not s:continue
  if s[0]=='v':v.append(tuple(map(float,s[1:4])))
  elif s[0]=='vt':uv.append(tuple(map(float,s[1:3])))
  elif s[0]=='f':
   face=[]
   for token in s[1:]:
    p=token.split('/');key=(int(p[0])-1,int(p[1])-1)
    if key not in lookup:
     lookup[key]=len(pos)//3
     x,y,z=v[key[0]];pos.extend((cx-x,z, y-cy));tex.extend(uv[key[1]])
    face.append(lookup[key])
   for j in range(1,len(face)-1):indices.extend((face[0],face[j],face[j+1]))
 # File header, xyz, uv, triangle indices. All little-endian.
 data=struct.pack('<4sII',b'HSM1',len(pos)//3,len(indices))+struct.pack('<%sf'%len(pos),*pos)+struct.pack('<%sf'%len(tex),*tex)+struct.pack('<%sI'%len(indices),*indices)
 (out/(id+'.mesh')).write_bytes(data)
 im=Image.open(png).convert('RGB');im.thumbnail((1024,1024));im.save(out/(id+'.webp'),'WEBP',quality=86,method=6)
 cover=src/(id+'.jpg')
 if cover.exists():
  im=Image.open(cover).convert('RGB');im.thumbnail((800,500));im.save(out/(id+'-views.webp'),'WEBP',quality=85,method=6)
 records.append({'id':id,'mesh':id+'.mesh','texture':id+'.webp','views':id+'-views.webp',
  'source':'https://huggingface.co/datasets/digitalrealitylab/HSRD-100/tree/main/data/'+id.split('-')[0]+'/'+id,
  'license':'CC BY 4.0','sourceObjSha256':hashlib.sha256(obj.read_bytes()).hexdigest(),
  'sourceTextureSha256':hashlib.sha256(png.read_bytes()).hexdigest(),'triangles':len(indices)//3})
(out/'manifest.json').write_text(json.dumps({'attribution':'HSRD-100 by Digital Reality Lab','license':'https://creativecommons.org/licenses/by/4.0/','source':'https://huggingface.co/datasets/digitalrealitylab/HSRD-100','changes':'LOD2 converted to Y-up indexed meshes, textures resized and compressed. Selected scans are additionally posed in the browser.','scans':records},indent=2)+'\n')
