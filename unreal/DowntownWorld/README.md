# 585 Radio Downtown World — Unreal starter

This is a source-only, separate Unreal project. It does not change the live radio site. It creates a first-pass city from the repository's mapped building footprints, paths, roads, land use and USGS terrain. It is a blockout for further work, with basic materials. It does not yet include a finished player, animation, navigation, gameplay, photoreal textures or a packaged game.

## Requirements

- Windows PC with [Unreal Engine](https://www.unrealengine.com/en-US/download), using the 5.9 project association. Unreal MCP availability depends on the installed engine version.
- [Blender](https://www.blender.org/download/) for the background FBX exporter.
- Local Codex for MCP access. Keep the project in the repository so the two root JSON files remain available.

## Build the test level

1. Open `unreal/DowntownWorld/DowntownWorld.uproject`. Enable **Unreal MCP** and the needed toolsets in Plugins if they are not already enabled. Python and editor scripting are enabled in the project descriptor.
2. From the repository root, run `blender -b -P unreal/DowntownWorld/Tools/build_city.py` in a terminal. If Blender is not on PATH, use its full executable path. The seven FBX files appear under `unreal/DowntownWorld/Saved/DowntownImport`.
3. In Unreal create and save a blank level as `/Game/Downtown/Downtown_Prototype`. Open that level. In the Unreal console run `py "C:/path/to/repo/unreal/DowntownWorld/Content/Python/import_downtown.py"`, substituting the actual path.
4. Inspect the viewport and import log. Verify orientation, scale, terrain intersections and materials before building navigation. The script refuses to run in other levels and refuses to duplicate its actors. It reuses existing generated meshes without overwriting them.

## Connect Codex

Open this project's folder in local Codex and trust the project if appropriate. Its `.codex/config.toml` points to `http://127.0.0.1:8000/mcp`. Enable Auto Start Server in Unreal Editor Preferences > Agentic Workflows > Model Context Protocol. Adjust the URL if the editor uses another port. Restart the Codex session after configuration changes. The server must be on the same PC as Codex. Never expose the unauthenticated endpoint to the internet.

For the in-editor Codex panel, follow [Epic's setup guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-external-ai-agents-in-the-unreal-assistant-panel-in-unreal-engine). [Unreal MCP documentation](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-mcp-in-unreal-editor) explains toolsets and connection diagnostics.

## First task for the connected agent

Identify the connected project and available editor tools. Inspect the imported map in the viewport. Add lighting, collision and a pedestrian navigation mesh, then build a proportionate humanoid with a natural walk cycle and a follow camera in a separate test level. Use properly licensed assets and avoid paid services. Verify the result in Play mode before claiming completion.

## Validation

The Blender exporter has been run in background mode against the repository map. Unreal import and MCP connectivity require a local Unreal Editor and have not been tested here. The source data is an existing approximation of Rochester; buildings use supplied footprints and heights. Bridge elevations and detailed interiors are not modeled by this exporter.
