# 585 Radio downtown world

The world is a WebGL scene made from 3D geometry. The simulation owns player routes. Account owners can choose a photo and opt to join, but do not steer the player. A maximum of 12 published players share the downtown area. Camera controls only move the viewer.

## Build and test

From this directory run `npm ci`, `npm test`, then `npm run build`. The build writes `../downtown-world.js`. Serve the repository root over HTTP to test the page and its map data. A WebGL 2 capable browser is required.

The compact `../downtown-map.json` is derived from OpenStreetMap data, licensed under the Open Database License. © OpenStreetMap contributors. See https://www.openstreetmap.org/copyright and https://opendatacommons.org/licenses/odbl/1-0/ . The extract includes mapped building footprints and heights, streets, paths, public green areas and water in the downtown rectangle. Coordinates are converted to local meters and simplified to a tenth of a meter. Unmapped heights are estimated. No Google Maps tiles, imagery or geometry are redistributed. Google Maps was consulted for landmark and location references, including https://www.google.com/maps/search/?api=1&query=Downtown+Rochester+NY . This is a stylized simulation, not a survey or an exact photogrammetric reconstruction.

To refresh the extract, from this directory run `python3 tools/download-map.py` and then `python3 tools/build-map.py osm ../downtown-map.json`. Respect the OpenStreetMap API usage policy. Keep the attribution visible when publishing derived data.

Player appearance uses the account's published front photo for face and clothing colors on a 3D rig. A single view cannot recover exact side and back geometry. Walks use a shared clock, rounded pedestrian routes, two-bone leg IK, planted feet, heel/toe roll, counter-rotating shoulders and timed turns. No private photo is embedded in the code or map. A local-only `?world-test=1` fixture can test the rig on localhost.

Three.js is distributed under the MIT license in `THREE-LICENSE.txt`.

## Terrain and photo façades

The terrain grid is derived from public USGS 3DEP elevation data. Street routes, building foundations, and player foot targets follow the same grid. River boundaries are cut out of the terrain. The five named building façades use cropped photographs by Warren LeMay under CC BY-SA 2.0. See `../downtown-photos/credits.html` for sources and license. The façades are approximate placements on mapped footprints.

The camera automatically follows the signed-in account's own player. Source photos are authenticated and never served through the public member endpoint. An opaque 3D ski mask covers the player's head. A single photo supplies approximate clothing colors, not an exact 3D reconstruction.
