"""Import generated city layers into a dedicated, saved Unreal test map.

Run in Unreal Editor via the Python console:
    py "C:/path/to/DowntownWorld/Content/Python/import_downtown.py"
"""
from pathlib import Path
import unreal

PROJECT = Path(__file__).resolve().parents[2]
SOURCE = PROJECT / "Saved" / "DowntownImport"
LAYERS = ("Terrain", "Buildings", "Roads", "Walkways", "Green", "Parking", "Water")
DEST = "/Game/Downtown/Generated"
MAP = "/Game/Downtown/Downtown_Prototype"

def run():
    world = unreal.EditorLevelLibrary.get_editor_world()
    if not world or world.get_path_name().split(".")[0] != MAP:
        raise RuntimeError("Open the saved blank level " + MAP + " before importing.")
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    existing = {a.get_actor_label() for a in actors.get_all_level_actors()}
    if any("Downtown_" + name in existing for name in LAYERS):
        raise RuntimeError("Downtown actors already exist. Use a fresh test level or remove those actors manually.")
    missing = [name for name in LAYERS if not (SOURCE / (name + ".fbx")).is_file()]
    if missing:
        raise RuntimeError("Run Tools/build_city.py in Blender first. Missing: " + ", ".join(missing))

    library = unreal.EditorAssetLibrary
    meshes = {}
    # Reuse existing generated assets; never overwrite user assets.
    for name in LAYERS:
        path = DEST + "/" + name
        mesh = library.load_asset(path) if library.does_asset_exist(path) else None
        if mesh is None:
            task = unreal.AssetImportTask()
            task.filename = str(SOURCE / (name + ".fbx"))
            task.destination_path = DEST
            task.destination_name = name
            task.automated = True
            task.replace_existing = False
            task.save = True
            options = unreal.FbxImportUI()
            options.set_editor_property("import_as_skeletal", False)
            options.set_editor_property("import_mesh", True)
            options.set_editor_property("import_animations", False)
            options.set_editor_property("import_materials", True)
            task.options = options
            unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
            mesh = library.load_asset(path)
        if not isinstance(mesh, unreal.StaticMesh):
            raise RuntimeError("Expected a static mesh at " + path + ". Check the Unreal import log.")
        meshes[name] = mesh

    for name, mesh in meshes.items():
        actor = actors.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0,0,0))
        if not actor:
            raise RuntimeError("Could not spawn " + name)
        actor.set_actor_label("Downtown_" + name)
        component = actor.get_component_by_class(unreal.StaticMeshComponent)
        component.set_static_mesh(mesh)
    unreal.EditorLevelLibrary.save_current_level()
    unreal.log("Downtown layers imported. Check scale, alignment, materials and collision in the viewport.")

run()
