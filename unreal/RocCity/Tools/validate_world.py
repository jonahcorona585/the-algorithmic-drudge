"""Validate source data and the project's configuration without Unreal."""
from pathlib import Path
import json
import math
import unittest

PROJECT = Path(__file__).resolve().parents[1]
REPO = PROJECT.parents[1]
MAP = json.loads((REPO / "downtown-map.json").read_text(encoding="utf-8"))
TERRAIN = json.loads((REPO / "downtown-terrain.json").read_text(encoding="utf-8"))


class WorldDataTests(unittest.TestCase):
    def test_project_modules(self):
        project = json.loads((PROJECT / "RocCity.uproject").read_text())
        self.assertIn("RocCity", [m["Name"] for m in project["Modules"]])
        self.assertIn("ProceduralMeshComponent", [p["Name"] for p in project["Plugins"]])

    def test_terrain_grid(self):
        self.assertEqual(MAP["bounds"], TERRAIN["bounds"])
        self.assertEqual(len(TERRAIN["decimeters"]), TERRAIN["width"] * TERRAIN["height"])
        self.assertTrue(all(math.isfinite(v) for v in TERRAIN["decimeters"]))

    def test_mapped_geometry(self):
        self.assertGreater(len(MAP["buildings"]), 100)
        self.assertGreater(len(MAP["roads"]), 100)
        for polygon, height, kind, name in MAP["buildings"]:
            self.assertGreaterEqual(len(polygon), 3)
            self.assertGreater(height, 0)
            self.assertTrue(all(len(p) >= 2 and all(math.isfinite(v) for v in p[:2]) for p in polygon))
        for kind, width, points, *_ in MAP["roads"]:
            self.assertGreater(width, 0)
            self.assertTrue(all(len(p) >= 2 for p in points))
        for kind, polygon in MAP["areas"]:
            self.assertGreaterEqual(len(polygon), 3)

    def test_original_art(self):
        for name in ("JonahFace.png", "WorldGrain.png"):
            self.assertEqual((PROJECT / "SourceArt" / name).read_bytes()[:8], b"\x89PNG\r\n\x1a\n")


if __name__ == "__main__":
    unittest.main(verbosity=2)
