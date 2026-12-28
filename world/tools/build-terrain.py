"""Convert a USGS 3DEP geographic GeoTIFF to a compact local height grid."""
import json, math, sys
from PIL import Image
import numpy as np
im=Image.open(sys.argv[1]); a=np.asarray(im,dtype=float)
scale=im.tag_v2[33550]; tie=im.tag_v2[33922]
lon0,lat0=tie[3],tie[4]; sx,sy=scale[:2]
w,h=97,113; x0,x1,z0,z1=-610,610,-715,715
cos=111320*math.cos(math.radians(43.1565))
def sample(x,z):
 lon=-77.6115+x/cos;lat=43.1565-z/110540
 u=min(a.shape[1]-1,max(0,(lon-lon0)/sx-.5));v=min(a.shape[0]-1,max(0,(lat0-lat)/sy-.5))
 i,j=int(u),int(v);du,dv=u-i,v-j
 return float((1-dv)*((1-du)*a[j,i]+du*a[j,min(i+1,a.shape[1]-1)])+dv*((1-du)*a[min(j+1,a.shape[0]-1),i]+du*a[min(j+1,a.shape[0]-1),min(i+1,a.shape[1]-1)]))
values=[round((sample(x0+(x1-x0)*i/(w-1),z0+(z1-z0)*j/(h-1))-150)*10) for j in range(h) for i in range(w)]
assert min(values)>-500 and max(values)<500
out=dict(source="USGS 3DEP",datum=150,bounds=[x0,x1,z0,z1],width=w,height=h,decimeters=values)
with open(sys.argv[2],"w") as f:json.dump(out,f,separators=(",",":"))
print("Terrain",w,h,"range",min(values)/10+150,max(values)/10+150)
