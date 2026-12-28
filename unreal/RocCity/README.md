# 585 Radio Downtown — Unreal Engine

This standalone Unreal Engine 5.7 C++ project builds a playable downtown from the existing 585 Radio map and USGS elevation grid. The live radio website remains unchanged. The Unreal project runs in the editor or as a native packaged application. Publishing it to a browser requires a separate streaming or deployment solution.

## Windows quick start

The project targets Unreal Engine 5.7, including the 5.7.4 patch. Use the `UE_5.7` installation folder.

After installing Unreal Engine 5.7 and Visual Studio 2022 (17.14 recommended) with Game development with C++ and a Windows SDK, extract the full repository and double-click `Start_RocCity.cmd` in this folder. The launcher stages the map data, builds the Editor target and opens the project. It writes build output to `%LOCALAPPDATA%\585Radio\RocCityBuild.log`. If the engine is installed in a custom folder, enter that folder when prompted. The launcher has not yet been tested on Windows.

Press Play in the editor to test the city. If the build fails, the launcher displays matching error lines and the full log location.

## Open the project manually

1. Install [Unreal Engine 5.7](https://www.unrealengine.com/download) and the platform's C++ toolchain. On Windows, install Visual Studio with the Game development with C++ workload and Windows SDK.
2. From the repository root, run `python unreal/RocCity/Tools/prepare_world.py`. This stages the existing map and terrain for packaging. The editor can also read the repository originals during development.
3. Open `unreal/RocCity/RocCity.uproject`, generate project files and build the Editor target if prompted. Open the project in the editor.
4. The editor's Python startup script creates materials and imports the face texture into `Content/Generated`. Check the Output Log for the message “585 Radio materials ready”. If it did not run, execute `Content/Python/init_unreal.py` using the editor's Python console or the `py` command, then save the generated assets.
5. Press Play in the default level. Use WASD to walk, the mouse to look, Shift to run, Space to jump and F to cycle through the autonomous residents and return to Jonah.

## What is included

- Downtown building footprints, road and sidewalk surfaces, parks, water and terrain from the existing map. Buildings have procedural façades and roof geometry.
- A playable Jonah character with a 3D articulated body, clothing colors and a face texture cropped from the existing authorized player artwork. The single image cannot provide a complete 3D likeness.
- Seventeen possible resident routes selected near the existing roster anchors. Residents walk along mapped sidewalks and can be followed by the camera. Some anchors may be skipped when a sufficiently long route is unavailable.
- Third-person movement and camera, a basic walking gait and a daylight sky.
- Runtime generation uses instancing for crowd body parts and chunked meshes for city geometry.

## Verification and limitations

The data staging script validates required fields and terrain dimensions. The source was prepared without Unreal Editor or the Unreal C++ toolchain, so compilation, material import, lighting, visual quality and play-in-editor still require an engine test. The source is a first playable implementation. It has no scanned full-body skeletal mesh, motion-capture animation, baked photogrammetry, detailed interiors or finished cinematic lighting. The face is a curved front projection and can require adjustment in the editor.

Before packaging, run the staging script again, open the editor to generate and save materials, and check that `Content/Generated` contains the materials and face texture. Package the desired native target from the editor. The project includes the data directory and generated assets in the packaging settings. Back up generated assets if you want to retain them between machines.

## Data and credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Elevation is from USGS 3DEP. The face crop comes from the existing repository's `scene-cast/jonah-stand.webp` player artwork. No third-party map tiles are included.
