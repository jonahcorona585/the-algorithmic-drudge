#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "RocPawn.generated.h"

class USpringArmComponent;
class USceneComponent;
class UStaticMeshComponent;
class UMaterialInstanceDynamic;
class UCameraComponent;
class UProceduralMeshComponent;
class ACameraActor;
class ARocWorld;

UCLASS()
class ROCCITY_API ARocPawn : public ACharacter
{
    GENERATED_BODY()
public:
    ARocPawn();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void SetupPlayerInputComponent(UInputComponent* Input) override;
private:
    UPROPERTY() TObjectPtr<USpringArmComponent> Boom;
    UPROPERTY() TObjectPtr<UCameraComponent> Camera;
    UPROPERTY() TObjectPtr<USceneComponent> BodyRoot;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> Face;
    UPROPERTY() TObjectPtr<ACameraActor> FollowCamera;
    UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> BodyParts;
    UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> BodyMaterials;
    TWeakObjectPtr<ARocWorld> City;
    float Phase=0, Movement=0;
    int32 FollowIndex=-1;
    void Forward(float V);
    void Right(float V);
    void Yaw(float V);
    void Pitch(float V);
    void Follow();
    void StartSprint();
    void EndSprint();
    void CreateBody();
    void UpdateBody();
    void CreateFace();
};
