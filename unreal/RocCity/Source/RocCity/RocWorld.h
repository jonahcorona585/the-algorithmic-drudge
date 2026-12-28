#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RocPeople.h"
#include "RocWorld.generated.h"

class UProceduralMeshComponent;
class UMaterialInstanceDynamic;
class UInstancedStaticMeshComponent;

struct FRocInstance
{
    UInstancedStaticMeshComponent* Component = nullptr;
    int32 Index = INDEX_NONE;
};
struct FRocResident
{
    TArray<FVector> Path;
    TArray<float> Lengths;
    TArray<FRocInstance> Parts;
    FVector Position = FVector::ZeroVector;
    float Yaw = 0;
    float Distance = 0;
    float Total = 0;
    int32 Seed = 0;
};

UCLASS()
class ROCCITY_API ARocWorld : public AActor
{
    GENERATED_BODY()
public:
    ARocWorld();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    void InitializeWorld();
    FVector GetPlayerStart() const { return PlayerStart; }
    int32 ResidentCount() const { return Residents.Num(); }
    bool GetResidentView(int32 Index, FVector& Position, float& Yaw) const;
private:
    UPROPERTY() TObjectPtr<USceneComponent> Root;
    UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> CityMeshes;
    UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> CrowdMeshes;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> CrowdMaterials;
    TArray<FRocResident> Residents;
    FVector PlayerStart = FVector(0,0,1000);
    float Elapsed = 0;
    bool bInitialized = false;
    void BuildWorld();
    void UpdateResidents();
};
