import json,subprocess,concurrent.futures,os,hashlib
os.makedirs('texture-downloads',exist_ok=True)
names=['worn_asphalt','worn_brick_wall','concrete_pavement_03','forest_leaves_04','bark_platanus','withered_grass','metal_plate_02','road_damaged_clean']
def fetch(n):
 p='texture-downloads/'+n+'.json'
 subprocess.run(['curl','-fsSL','--retry','2','--max-time','40','https://api.polyhaven.com/files/'+n,'-o',p],check=True)
 d=json.load(open(p));q='texture-downloads/candidates/'+n;os.makedirs(q,exist_ok=True)
 for channel,key in [('color','Diffuse'),('normal','nor_gl'),('roughness','Rough')]:
  if key not in d:continue
  a=d[key]['2k']['jpg'];f=q+'/'+channel+'.jpg'
  subprocess.run(['curl','-fsSL','--retry','2','--max-time','90',a['url'],'-o',f],check=True)
  assert hashlib.md5(open(f,'rb').read()).hexdigest()==a['md5']
 print(n,flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:list(ex.map(fetch,names))
