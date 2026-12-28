"""Download four small OSM API extracts for the downtown world."""
import pathlib, time, urllib.request
out=pathlib.Path("osm");out.mkdir(exist_ok=True)
for i,(s,w,n,e) in enumerate([
 (43.150,-77.619,43.1565,-77.6115),(43.150,-77.6115,43.1565,-77.604),
 (43.1565,-77.619,43.163,-77.6115),(43.1565,-77.6115,43.163,-77.604)]):
 url=f"https://api.openstreetmap.org/api/0.6/map?bbox={w},{s},{e},{n}"
 req=urllib.request.Request(url,headers={"User-Agent":"585RadioDowntown/1.0 (OpenStreetMap extract for city simulation)"})
 with urllib.request.urlopen(req,timeout=120) as r:(out/f"tile-{i}.osm").write_bytes(r.read())
 time.sleep(2)
