#include "RocPawn.h"
#include "RocWorld.h"
#include "RocPeople.h"
#include "GameFramework/SpringArmComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Components/CapsuleComponent.h"
#include "Camera/CameraComponent.h"
#include "Camera/CameraActor.h"
#include "GameFramework/PlayerController.h"
#include "Components/StaticMeshComponent.h"
#include "Components/InputComponent.h"
#include "ProceduralMeshComponent.h"
#include "EngineUtils.h"
#include "Materials/MaterialInstanceDynamic.h"

ARocPawn::ARocPawn()
{
    PrimaryActorTick.bCanEverTick=true;
    GetCapsuleComponent()->InitCapsuleSize(35,90);
    GetMesh()->SetVisibility(false);
    GetCharacterMovement()->MaxWalkSpeed=145;
    GetCharacterMovement()->bOrientRotationToMovement=true;
    bUseControllerRotationYaw=false;
    Boom=CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
    Boom->SetupAttachment(RootComponent);
    Boom->TargetArmLength=420;
    Boom->SocketOffset=FVector(0,45,65);
    Boom->bUsePawnControlRotation=true;
    Camera=CreateDefaultSubobject<UCameraComponent>(TEXT("FollowPlayerCamera"));
    Camera->SetupAttachment(Boom,USpringArmComponent::SocketName);
    BodyRoot=CreateDefaultSubobject<USceneComponent>(TEXT("BodyRoot"));
    BodyRoot->SetupAttachment(RootComponent);
    BodyRoot->SetRelativeLocation(FVector(0,0,-90));
}
void ARocPawn::BeginPlay()
{
    Super::BeginPlay();
    for(TActorIterator<ARocWorld> It(GetWorld());It;++It) { City=*It; break; }
    CreateBody();
    CreateFace();
}
void ARocPawn::CreateBody()
{
    TArray<FRocPart> Parts;
    MakeRocPerson(1,true,0,0,Parts);
    for(const FRocPart& Part:Parts)
    {
        UStaticMeshComponent* C=NewObject<UStaticMeshComponent>(this);
        C->SetupAttachment(BodyRoot);
        C->SetStaticMesh(RocShapeMesh(Part.Shape));
        C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        UMaterialInstanceDynamic* Mat=RocTint(this,Part.Color);
        if(Mat) { C->SetMaterial(0,Mat); BodyMaterials.Add(Mat); }
        C->SetRelativeTransform(Part.Transform);
        C->RegisterComponent(); BodyParts.Add(C);
    }
}
void ARocPawn::CreateFace()
{
    UMaterialInterface* Mat=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Generated/M_JonahFace.M_JonahFace"));
    if(!Mat) return;
    Face=NewObject<UProceduralMeshComponent>(this);
    Face->SetupAttachment(BodyRoot); Face->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    TArray<FVector> V,N;
    TArray<int32> I;
    TArray<FVector2D> UV;
    TArray<FLinearColor> Colors;
    constexpr int32 Steps=24;
    for(int32 J=0;J<=Steps;++J) for(int32 K=0;K<=Steps;++K)
    {
        const float U=float(K)/Steps, W=float(J)/Steps;
        const float Y=(.5f-U)*19.f, Z=(.5f-W)*24.f;
        const float Surface=FMath::Sqrt(FMath::Max(.04f,1-FMath::Square(Y/10.5f)-FMath::Square(Z/14.f)));
        const float Nose=1.7f*FMath::Exp(-FMath::Square(Y/3.f)-FMath::Square((Z+1)/4.f));
        V.Add(FVector(2.4f+11*Surface+Nose,Y,160+Z));
        N.Add(FVector(1,Y/18,Z/25).GetSafeNormal());
        UV.Add(FVector2D(U,W)); Colors.Add(FLinearColor::White);
        if(J && K)
        {
            const int32 D=J*(Steps+1)+K,A=D-Steps-2,B=A+1,C=D-1;
            I.Append({A,D,B,A,C,D});
        }
    }
    Face->CreateMeshSection_LinearColor(0,V,I,N,UV,Colors,TArray<FProcMeshTangent>(),false);
    Face->SetMaterial(0,Mat); Face->RegisterComponent();
}
void ARocPawn::UpdateBody()
{
    TArray<FRocPart> Parts;
    MakeRocPerson(1,true,Phase,Movement,Parts);
    for(int32 I=0;I<FMath::Min(Parts.Num(),BodyParts.Num());++I)
        BodyParts[I]->SetRelativeTransform(Parts[I].Transform);
    if(Face) Face->SetRelativeLocation(FVector(0,0,Movement*1.1f*FMath::Cos(Phase*2)));
}
void ARocPawn::Tick(float Dt)
{
    Super::Tick(Dt);
    const float Speed=GetVelocity().Size2D();
    Movement=FMath::FInterpTo(Movement,FMath::Clamp(Speed/145.f,0.f,1.f),Dt,8);
    if(Movement>.01f || Speed>1)
    {
        Phase=FMath::Fmod(Phase+Dt*Speed/125.f*2*PI,2*PI);
        UpdateBody();
    }
    if(FollowIndex>=0 && City.IsValid() && FollowCamera)
    {
        FVector P; float YawValue;
        if(City->GetResidentView(FollowIndex,P,YawValue))
        {
            const FVector Direction=FRotator(0,YawValue,0).Vector();
            const FVector Target=P+FVector(0,0,130);
            const FVector Desired=Target-Direction*360+FVector(0,0,65);
            const FVector Eye=FMath::VInterpTo(FollowCamera->GetActorLocation(),Desired,Dt,5);
            FollowCamera->SetActorLocationAndRotation(Eye,(Target-Eye).Rotation());
        }
    }
}
void ARocPawn::SetupPlayerInputComponent(UInputComponent* Input)
{
    Super::SetupPlayerInputComponent(Input);
    Input->BindAxis(TEXT("MoveForward"),this,&ARocPawn::Forward);
    Input->BindAxis(TEXT("MoveRight"),this,&ARocPawn::Right);
    Input->BindAxis(TEXT("LookYaw"),this,&ARocPawn::Yaw);
    Input->BindAxis(TEXT("LookPitch"),this,&ARocPawn::Pitch);
    Input->BindAction(TEXT("Jump"),IE_Pressed,this,&ACharacter::Jump);
    Input->BindAction(TEXT("Jump"),IE_Released,this,&ACharacter::StopJumping);
    Input->BindAction(TEXT("Follow"),IE_Pressed,this,&ARocPawn::Follow);
    Input->BindAction(TEXT("Sprint"),IE_Pressed,this,&ARocPawn::StartSprint);
    Input->BindAction(TEXT("Sprint"),IE_Released,this,&ARocPawn::EndSprint);
}
void ARocPawn::Forward(float V)
{
    if(FollowIndex<0 && Controller)
        AddMovementInput(FRotator(0,Controller->GetControlRotation().Yaw,0).Vector(),V);
}
void ARocPawn::Right(float V)
{
    if(FollowIndex<0 && Controller)
        AddMovementInput(FRotator(0,Controller->GetControlRotation().Yaw,0).RotateVector(FVector::RightVector),V);
}
void ARocPawn::Yaw(float V) { if(FollowIndex<0) AddControllerYawInput(V); }
void ARocPawn::Pitch(float V) { if(FollowIndex<0) AddControllerPitchInput(V); }
void ARocPawn::StartSprint() { GetCharacterMovement()->MaxWalkSpeed=300; }
void ARocPawn::EndSprint() { GetCharacterMovement()->MaxWalkSpeed=145; }
void ARocPawn::Follow()
{
    APlayerController* PC=Cast<APlayerController>(Controller);
    if(!PC||!City.IsValid()||City->ResidentCount()==0) return;
    ++FollowIndex;
    if(FollowIndex>=City->ResidentCount()) FollowIndex=-1;
    if(FollowIndex<0)
    {
        PC->SetViewTargetWithBlend(this,.4f);
        if(GEngine) GEngine->AddOnScreenDebugMessage(-1,2,FColor::White,TEXT("Following Jonah"));
        return;
    }
    if(!FollowCamera) FollowCamera=GetWorld()->SpawnActor<ACameraActor>();
    if(!FollowCamera) { FollowIndex=-1; return; }
    FVector P; float Angle;
    if(City->GetResidentView(FollowIndex,P,Angle))
    {
        const FVector D=FRotator(0,Angle,0).Vector();
        const FVector Eye=P-D*360+FVector(0,0,195);
        FollowCamera->SetActorLocationAndRotation(Eye,(P+FVector(0,0,130)-Eye).Rotation());
    }
    PC->SetViewTargetWithBlend(FollowCamera,.4f);
    if(GEngine) GEngine->AddOnScreenDebugMessage(-1,2,FColor::White,
        FString::Printf(TEXT("Following resident %d"),FollowIndex+1));
}
