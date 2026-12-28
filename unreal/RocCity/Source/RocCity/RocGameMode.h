#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "RocGameMode.generated.h"

class ARocWorld;

UCLASS()
class ROCCITY_API ARocHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};

UCLASS()
class ROCCITY_API ARocGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    ARocGameMode();
    virtual void StartPlay() override;
    virtual void RestartPlayer(AController* NewPlayer) override;
private:
    UPROPERTY() TObjectPtr<ARocWorld> City;
    void EnsureCity();
    void CreateLighting();
    bool bLightsCreated=false;
};
