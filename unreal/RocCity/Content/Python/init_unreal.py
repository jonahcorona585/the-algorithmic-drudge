"""Create the two basic materials when the Unreal Editor starts."""
import unreal

tools = unreal.AssetToolsHelpers.get_asset_tools()
editing = unreal.MaterialEditingLibrary
folder = "/Game/Generated"

def material(name):
    path = f"{folder}/{name}"
    existing = unreal.EditorAssetLibrary.load_asset(path)
    if existing:
        return existing, False
    asset = tools.create_asset(name, folder, unreal.Material, unreal.MaterialFactoryNew())
    if not asset:
        raise RuntimeError(f"Could not create {path}")
    asset.set_editor_property("two_sided", True)
    return asset, True

def finish(asset):
    editing.recompile_material(asset)
    unreal.EditorAssetLibrary.save_loaded_asset(asset)

def import_texture(source, name):
    from pathlib import Path
    path = f"{folder}/{name}"
    existing = unreal.EditorAssetLibrary.load_asset(path)
    if existing:
        return existing
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", str(Path(unreal.Paths.project_dir()) / "SourceArt" / source))
    task.set_editor_property("destination_path", folder)
    task.set_editor_property("destination_name", name)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", True)
    tools.import_asset_tasks([task])
    return unreal.EditorAssetLibrary.load_asset(path)

try:
    grain = import_texture("WorldGrain.png", "T_WorldGrain")
    vertex, created = material("M_WorldVertex")
    if created:
        color = editing.create_material_expression(vertex, unreal.MaterialExpressionVertexColor, -350, 0)
        if grain:
            sample = editing.create_material_expression(vertex, unreal.MaterialExpressionTextureSample, -550, 200)
            sample.set_editor_property("texture", grain)
            multiply = editing.create_material_expression(vertex, unreal.MaterialExpressionMultiply, -140, 0)
            editing.connect_material_expressions(color, "RGB", multiply, "A")
            editing.connect_material_expressions(sample, "RGB", multiply, "B")
            editing.connect_material_property(multiply, "", unreal.MaterialProperty.MP_BASE_COLOR)
        else:
            editing.connect_material_property(color, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
        rough = editing.create_material_expression(vertex, unreal.MaterialExpressionConstant, -350, 180)
        rough.set_editor_property("r", 0.82)
        editing.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
        finish(vertex)
    tint, created = material("M_PartTint")
    if created:
        color = editing.create_material_expression(tint, unreal.MaterialExpressionVectorParameter, -350, 0)
        color.set_editor_property("parameter_name", "Tint")
        color.set_editor_property("default_value", unreal.LinearColor(0.4, 0.4, 0.4, 1))
        editing.connect_material_property(color, "", unreal.MaterialProperty.MP_BASE_COLOR)
        rough = editing.create_material_expression(tint, unreal.MaterialExpressionConstant, -350, 180)
        rough.set_editor_property("r", 0.85)
        editing.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
        finish(tint)
    unreal.log("585 Radio materials ready")
except Exception as error:
    unreal.log_error(f"585 Radio material setup failed: {error}")

# The authorized original player artwork supplies a softly blended face texture.
try:
    from pathlib import Path
    face_path = "/Game/Generated/T_JonahFace"
    face = unreal.EditorAssetLibrary.load_asset(face_path)
    if not face:
        task = unreal.AssetImportTask()
        task.set_editor_property("filename", str(Path(unreal.Paths.project_dir()) / "SourceArt" / "JonahFace.png"))
        task.set_editor_property("destination_path", folder)
        task.set_editor_property("destination_name", "T_JonahFace")
        task.set_editor_property("automated", True)
        task.set_editor_property("save", True)
        tools.import_asset_tasks([task])
        face = unreal.EditorAssetLibrary.load_asset(face_path)
    if face:
        mat, created = material("M_JonahFace")
        if created:
            mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
            sample = editing.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -350, 0)
            sample.set_editor_property("texture", face)
            editing.connect_material_property(sample, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
            editing.connect_material_property(sample, "A", unreal.MaterialProperty.MP_OPACITY)
            finish(mat)
    else:
        unreal.log_error("585 Radio could not import Jonah's face texture")
except Exception as error:
    unreal.log_error(f"585 Radio face setup failed: {error}")
