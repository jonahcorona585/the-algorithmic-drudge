#pragma once
#include "CoreMinimal.h"

class UStaticMesh;
class UMaterialInstanceDynamic;

enum class ERocShape : uint8 { Sphere, Cylinder, Cube };
struct FRocPart
{
    ERocShape Shape;
    FColor Color;
    FTransform Transform;
};

// Coordinates are centimeters relative to the character's feet, with +X forward.
void MakeRocPerson(int32 Seed, bool bJonah, float Phase, float Movement, TArray<FRocPart>& Out);
UStaticMesh* RocShapeMesh(ERocShape Shape);
UMaterialInstanceDynamic* RocTint(UObject* Outer, FColor Color);
