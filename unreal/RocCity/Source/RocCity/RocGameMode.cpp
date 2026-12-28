#include "RocGameMode.h"
#include "RocWorld.h"
#include "RocPawn.h"
#include "Engine/DirectionalLight.h"
#include "Engine/SkyLight.h"
#include "Engine/SkyAtmosphere.h"
#include "Engine/ExponentialHeightFog.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"

ARocGameMode::ARocGameMode()
{
    DefaultPawnClass=ARocPawn::StaticClass();
    HUDClass=ARocHUD::StaticClass();
}
void ARocGameMode::EnsureCity()
{
    if(!City)
    {
        City=GetWorld()->SpawnActor<ARocWorld>();
        if(City) City->InitializeWorld();
    }
}
void ARocGameMode::CreateLighting()
{
    if(bLightsCreated) return;
    bLightsCreated=true;
    GetWorld()->SpawnActor<ASkyAtmosphere>();
    ADirectionalLight* Sun=GetWorld()->SpawnActor<ADirectionalLight>(FVector::ZeroVector,FRotator(-35,-40,0));
    if(Sun)
    {
        UDirectionalLightComponent* Light=Sun->GetComponent();
        Light->SetMobility(EComponentMobility::Movable);
        Light->SetIntensity(8);
        Light->SetLightColor(FLinearColor(1,.87,.72));
        Light->SetAtmosphereSunLight(true);
    }
    ASkyLight* Sky=GetWorld()->SpawnActor<ASkyLight>();
    if(Sky)
    {
        USkyLightComponent* Light=Sky->GetLightComponent();
        Light->SetMobility(EComponentMobility::Movable);
        Light->SetIntensity(1.1f);
        Light->RecaptureSky();
    }
    GetWorld()->SpawnActor<AExponentialHeightFog>();
}
void ARocGameMode::StartPlay()
{
    EnsureCity(); CreateLighting();
    Super::StartPlay();
}
void ARocGameMode::RestartPlayer(AController* NewPlayer)
{
    if(!NewPlayer) return;
    EnsureCity();
    if(!City) { Super::RestartPlayer(NewPlayer); return; }
    RestartPlayerAtTransform(NewPlayer,FTransform(FRotator(0,0,0),City->GetPlayerStart()));
}
void ARocHUD::DrawHUD()
{
    Super::DrawHUD();
    if(!Canvas) return;
    const FLinearColor Ink(.93f,.91f,.83f,1);
    DrawText(TEXT("585 RADIO  |  DOWNTOWN ROCHESTER"),Ink,24,22,nullptr,1.15f,false);
    DrawText(TEXT("WASD move   Mouse look   Shift run   Space jump   F follow residents"),Ink,24,48,nullptr,1,false);
    DrawText(TEXT("Map © OpenStreetMap contributors  |  Elevation USGS 3DEP"),Ink,24,69,nullptr,.85f,false);
}
