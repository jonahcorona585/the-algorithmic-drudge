"""Stage the repository's attributed map data for Unreal editor and packaging."""
from pathlib import Path
import json
import shutil

project = Path(__file__).resolve().parents[1]
repo = project.parents[1]
destination = project / "Content" / "WorldData"
destination.mkdir(parents=True, exist_ok=True)
for name, required in (
    ("downtown-map.json", ("buildings", "roads", "areas", "bounds")),
    ("downtown-terrain.json", ("bounds", "width", "height", "decimeters")),
):
    source = repo / name
    data = json.loads(source.read_text(encoding="utf-8"))
    missing = [key for key in required if key not in data]
    if missing:
        raise ValueError(f"{name} is missing {missing}")
    if "decimeters" in data and len(data["decimeters"]) != data["width"] * data["height"]:
        raise ValueError("Terrain grid size does not match its dimensions")
    shutil.copy2(source, destination / name)
    print(f"Staged {name}")
