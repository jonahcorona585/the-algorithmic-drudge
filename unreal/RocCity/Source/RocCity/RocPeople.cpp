#include "RocPeople.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/Material.h"
#include "Engine/StaticMesh.h"

UStaticMesh* RocShapeMesh(ERocShape Shape)
{
    switch (Shape)
    {
    case ERocShape::Sphere: return LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    case ERocShape::Cylinder: return LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    default: return LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
    }
}

UMaterialInstanceDynamic* RocTint(UObject* Outer, FColor Color)
{
    UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Generated/M_PartTint.M_PartTint"));
    if (!Base) Base = UMaterial::GetDefaultMaterial(MD_Surface);
    UMaterialInstanceDynamic* Instance = UMaterialInstanceDynamic::Create(Base, Outer);
    if (Instance) Instance->SetVectorParameterValue(TEXT("Tint"), FLinearColor(Color));
    return Instance;
}

void MakeRocPerson(int32 Seed, bool bJonah, float Phase, float Movement, TArray<FRocPart>& Out)
{
    Out.Reset();
    FRandomStream Rng(Seed);
    const FColor Shirts[] = {FColor(66,79,98), FColor(107,68,57), FColor(59,81,74), FColor(118,108,88), FColor(52,60,73)};
    const FColor Skins[] = {FColor(112,71,49), FColor(174,117,79), FColor(204,151,113), FColor(84,53,39)};
    const FColor Pants[] = {FColor(38,54,75), FColor(69,68,63), FColor(57,75,96)};
    const FColor Shirt = bJonah ? FColor(185,133,69) : Shirts[Rng.RandRange(0,4)];
    const FColor Skin = bJonah ? FColor(149,101,72) : Skins[Rng.RandRange(0,3)];
    const FColor Denim = bJonah ? FColor(69,97,122) : Pants[Rng.RandRange(0,2)];
    const FColor Shoe = bJonah ? FColor(186,133,64) : FColor(46,43,40);
    const FColor Hair(48,34,27), Sole(49,41,34), Trim(133,89,43);
    auto Add = [&](ERocShape Shape, FColor Color, FVector Pos, FVector Size, FQuat Rot = FQuat::Identity)
    {
        Out.Add({Shape, Color, FTransform(Rot, Pos, Size / 100.0)});
    };
    auto Oval = [&](FColor C, FVector P, FVector S) { Add(ERocShape::Sphere, C, P, S); };
    auto Limb = [&](FColor C, FVector A, FVector B, float Diameter)
    {
        const FVector D = B-A;
        const FQuat Q = FQuat::FindBetweenNormals(FVector::UpVector, D.GetSafeNormal());
        Add(ERocShape::Cylinder, C, (A+B)*.5, FVector(Diameter,Diameter,D.Size()), Q);
    };
    const float Bob = Movement * 1.1f * FMath::Cos(Phase*2);
    Oval(Denim, FVector(0,0,92+Bob), FVector(24,35,24));
    Oval(Shirt, FVector(0,0,116+Bob), FVector(28,41,53));
    Oval(Shirt, FVector(-7,0,137+Bob), FVector(20,28,19));
    if (bJonah)
    {
        Oval(Shirt, FVector(11,0,108+Bob), FVector(8,23,15));
        for (int32 S : {-1,1})
            Limb(Trim, FVector(10,S*4,140+Bob), FVector(14,S*5,123+Bob), .65f);
    }
    Oval(Skin, FVector(0,0,143+Bob), FVector(12,12,14));
    Oval(Skin, FVector(1,0,160+Bob), FVector(22,21,28));
    if(!bJonah) Oval(Skin, FVector(11,0,159+Bob), FVector(5,6,7));
    for (int32 S : {-1,1})
    {
        Oval(Skin, FVector(0,S*10,160+Bob), FVector(5,4,8));
        if(!bJonah) Oval(Hair, FVector(10,S*4,163+Bob), FVector(2,3,2));
    }
    Oval(Hair, FVector(-3,0,169+Bob), FVector(20,20,12));
    if (bJonah || Seed%4==1)
    {
        const FColor Cap = bJonah ? FColor(180,134,72) : Shirt;
        Oval(Cap, FVector(0,0,172+Bob), FVector(23,23,11));
        Oval(Cap, FVector(10,0,170+Bob), FVector(19,21,2.5));
    }
    for (int32 S : {-1,1})
    {
        const float P = Phase + (S==1 ? 0 : PI);
        const float Swing = FMath::Sin(P);
        const float Lift = FMath::Max(0.f, -FMath::Cos(P)) * 10 * Movement;
        const FVector Hip(0,S*9,92+Bob);
        const FVector Ankle(24*Swing*Movement,S*10,8+Lift);
        const FVector D = (Ankle-Hip).GetSafeNormal();
        FVector Forward = FVector::ForwardVector - D*FVector::DotProduct(D,FVector::ForwardVector);
        Forward.Normalize();
        const float Half = FVector::Distance(Hip,Ankle)*.5f;
        const float Bend = FMath::Sqrt(FMath::Max(0.f,46.f*46.f-Half*Half));
        const FVector Knee = (Hip+Ankle)*.5f + Forward*Bend;
        Limb(Denim, Hip, Knee, 15);
        Oval(Denim, Knee, FVector(15,15,15));
        Limb(Denim, Knee, Ankle+FVector(0,0,3), 12);
        const FQuat FootRot = FRotator(0,0,0).Quaternion() * FRotator(10*Swing*Movement,0,0).Quaternion();
        Add(ERocShape::Sphere, Shoe, Ankle+FVector(5,0,-1), FVector(27,13,12), FootRot);
        Add(ERocShape::Cube, Sole, Ankle+FVector(5,0,-6), FVector(25,12,2), FootRot);
        const FVector Shoulder(0,S*19,136+Bob);
        const FVector Elbow(FMath::Sin(P)*-10*Movement-2,S*22,112+Bob);
        const FVector Wrist(FMath::Sin(P)*-17*Movement+3,S*21,93+Bob);
        Oval(Shirt, Shoulder, FVector(15,15,15));
        Limb(Shirt, Shoulder, Elbow, 14);
        Oval(Shirt, Elbow, FVector(12,12,12));
        Limb(Shirt, Elbow, Wrist, 10);
        Oval(Skin, Wrist-FVector(0,0,4), FVector(7,6,11));
    }
}
