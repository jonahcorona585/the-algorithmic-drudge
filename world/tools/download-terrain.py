"""Fetch the public USGS 3DEP elevation raster used by this world."""
import sys, urllib.parse, urllib.request
params=dict(bbox="-77.619,43.150,-77.604,43.163",bboxSR="4326",imageSR="4326",size="129,129",format="tiff",pixelType="F32",interpolation="RSP_BilinearInterpolation",f="image")
url="https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?"+urllib.parse.urlencode(params)
with urllib.request.urlopen(url,timeout=120) as r,open(sys.argv[1] if len(sys.argv)>1 else "dem.tif","wb") as f:f.write(r.read())
