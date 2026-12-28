# Interior data

The Riverside Convention Center cutaway uses OpenStreetMap indoor features, licensed under the Open Database License (ODbL 1.0). © OpenStreetMap contributors, https://www.openstreetmap.org/copyright

The map is a visualization of mapped public features. Floor heights, partition heights, and door openings are inferred for the cutaway. The model does not represent a verified architectural survey. Other buildings remain exterior-only until suitable openly licensed indoor data is available.

Source query for Overpass

```
[out:json][timeout:45];nwr["indoor"](43.149,-77.622,43.163,-77.603);out body geom;
```

Run `node world/tools/build-interiors.mjs overpass.json downtown-map.json downtown-interiors.json` from the repository root to regenerate. Google Maps content is not extracted or used as model geometry.
