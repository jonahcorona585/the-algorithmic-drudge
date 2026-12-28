import xml.etree.ElementTree as ET, glob, json, math, re, sys
from collections import Counter
nodes={}; ways={}; relations={}
for f in sorted(glob.glob(sys.argv[1]+'/*.osm')):
 for el in ET.parse(f).getroot():
  id=el.get('id')
  if el.tag=='node': nodes[id]=(float(el.get('lon')),float(el.get('lat')),{t.get('k'):t.get('v') for t in el.findall('tag')})
  elif el.tag=='way': ways[id]=([n.get('ref') for n in el.findall('nd')],{t.get('k'):t.get('v') for t in el.findall('tag')})
  elif el.tag=='relation': relations[id]=([(m.get('type'),m.get('ref'),m.get('role')) for m in el.findall('member')],{t.get('k'):t.get('v') for t in el.findall('tag')})
lon0,lat0=-77.6115,43.1565
sx=111320*math.cos(math.radians(lat0)); sz=110540
def pos(id):
 lon,lat,_=nodes[id]
 return (round((lon-lon0)*sx,1),round((lat0-lat)*sz,1))
xmin,xmax,zmin,zmax=-610,610,-715,715
def inside(p):return xmin<=p[0]<=xmax and zmin<=p[1]<=zmax
def clip(poly):
 for axis,b,sign in [(0,xmin,1),(0,xmax,-1),(1,zmin,1),(1,zmax,-1)]:
  if not poly:return []
  out=[];a=poly[-1];ain=(a[axis]-b)*sign>=0
  for c in poly:
   cin=(c[axis]-b)*sign>=0
   if ain!=cin:
    d=c[axis]-a[axis]
    if d:
     t=(b-a[axis])/d;out.append(tuple(round(a[i]+t*(c[i]-a[i]),1) for i in range(2)))
   if cin:out.append(c)
   a=c;ain=cin
  poly=out
 return poly
def points(ids):
 return [pos(i) for i in ids if i in nodes]
def num(v,default):
 if not v:return default
 m=re.search(r'\d+(?:\.\d+)?',v)
 if not m:return default
 n=float(m.group());return n*0.3048 if ('ft' in v or "'" in v) else n
def centroid(p):return tuple(sum(x[i] for x in p)/len(p) for i in range(2))
buildings=[]; roads=[]; areas=[]; trees=[]; landmarks=[]
roadtypes={'primary':13,'secondary':10,'tertiary':8,'residential':6,'unclassified':6,'service':4,'pedestrian':5,'footway':2.2,'path':2,'cycleway':2.5,'steps':2,'primary_link':7,'secondary_link':6,'busway':6}
for id,(refs,t) in ways.items():
 if len(refs)<2 or any(i not in nodes for i in refs):continue
 p=points(refs);closed=refs[0]==refs[-1]
 if t.get('building') and closed:
  p=clip(p[:-1])
  if len(p)<3:continue
  c=centroid(p); typ=t['building']
  fallback=5 if typ in ('yes','residential','terrace') else 12
  h=max(3,min(180,num(t.get('height'),num(t.get('building:levels'),fallback/3.2)*3.2)))
  name=t.get('name','') if t.get('name') in ['Xerox Tower','Times Square Building','Sibley Square','Legacy Tower','The Metropolitan','Tower 280','First Federal Plaza','Bausch and Lomb Place','Rochester City Hall'] else ''
  buildings.append([p,round(h,1),typ,name])
 elif t.get('highway') in roadtypes and t.get('access') not in ('private','no') and not t.get('indoor') and not t.get('tunnel') and not t.get('level'):
  typ=t['highway'];width=round(min(25,max(1.5,num(t.get('width'),roadtypes[typ]))),1)
  # Keep full segments at edges so graph connections survive.
  if any(inside(q) for q in p):
   roads.append([typ,width,[[q[0],q[1],int(n)] for q,n in zip(p,refs)] ,bool(t.get('bridge') and t.get('bridge')!='no')])
 else:
  kind=None
  if t.get('natural')=='water' or t.get('water')=='river':kind='water'
  elif t.get('leisure') in ('park','garden','pitch','playground','recreation_ground') or t.get('landuse') in ('grass','meadow','recreation_ground'):kind='green'
  elif t.get('amenity')=='parking' and closed:kind='parking'
  if kind and closed:
   p=clip(p[:-1])
   if len(p)>=3:areas.append([kind,p])
# Multipolygon outers (including river). Stitch ways where needed.
def ring_parts(members,role):
 parts=[list(ways[ref][0]) for typ,ref,r in members if typ=='way' and ref in ways and (r or 'outer')==role]
 rings=[]
 while parts:
  p=parts.pop()
  while p[0]!=p[-1]:
   found=False
   for j,q in enumerate(parts):
    if p[-1]==q[0]:p+=q[1:]
    elif p[-1]==q[-1]:p+=q[-2::-1]
    elif p[0]==q[-1]:p=q[:-1]+p
    elif p[0]==q[0]:p=q[:0:-1]+p
    else:continue
    parts.pop(j);found=True;break
   if not found:break
  if p[0]==p[-1] and len(p)>3:rings.append(p[:-1])
 return rings
for id,(members,t) in relations.items():
 if t.get('type')!='multipolygon':continue
 kind='water' if t.get('natural')=='water' or t.get('water')=='river' else 'green' if t.get('leisure')=='park' else None
 if not kind:continue
 for ring in ring_parts(members,'outer'):
  p=clip(points(ring))
  if len(p)>=3:areas.append([kind,p])
for id,(lon,lat,t) in nodes.items():
 p=pos(id)
 if not inside(p):continue
 if t.get('natural')=='tree':trees.append(p)
 if t.get('name') in ['High Falls','Liberty Pole','High Falls Overlook','MLK Park','Martin Luther King Jr. Memorial Park','Austin Steward Plaza','Genesee Crossroads Park','Sister Cities Bridge','The Strong National Museum of Play']:
  landmarks.append([t['name'],p])
out={'version':1,'origin':[lon0,lat0],'bounds':[xmin,xmax,zmin,zmax],'buildings':buildings,'roads':roads,'areas':areas,'trees':trees,'landmarks':landmarks}
with open(sys.argv[2],'w') as f:json.dump(out,f,separators=(',',':'))
print({k:len(v) for k,v in out.items() if isinstance(v,list)},'bytes',__import__('os').path.getsize(sys.argv[2]))
