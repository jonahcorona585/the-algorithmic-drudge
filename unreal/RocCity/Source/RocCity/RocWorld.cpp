#include "RocWorld.h"
#include "ProceduralMeshComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/Material.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Engine/StaticMesh.h"
#include "Algo/Reverse.h"

namespace
{
    // Map coordinates are east and south in meters. Unreal uses north and east in cm.
    FVector ToUE(double East, double South, double Height)
    {
        return FVector(-South*100, East*100, Height*100);
    }
    FVector2D Point(const TSharedPtr<FJsonValue>& V)
    {
        const auto& A=V->AsArray();
        return A.Num()>=2 ? FVector2D(A[0]->AsNumber(), A[1]->AsNumber()) : FVector2D::ZeroVector;
    }
    double Cross2(FVector2D A, FVector2D B) { return A.X*B.Y-A.Y*B.X; }
    struct FTerrainGrid
    {
        TArray<double> H;
        int32 W=0, N=0;
        double X0=-610,X1=610,Z0=-715,Z1=715;
        double Height(double X,double Z) const
        {
            if(W<2 || N<2 || H.Num()!=W*N) return 0;
            const double U=FMath::Clamp((X-X0)/(X1-X0)*(W-1),0.,double(W-1));
            const double V=FMath::Clamp((Z-Z0)/(Z1-Z0)*(N-1),0.,double(N-1));
            const int32 I=FMath::Min(W-2,FMath::FloorToInt(U)), J=FMath::Min(N-2,FMath::FloorToInt(V));
            const double S=U-I,T=V-J; const int32 K=J*W+I;
            return (S+T<=1 ? H[K]*(1-S-T)+H[K+1]*S+H[K+W]*T
                : H[K+W+1]*(S+T-1)+H[K+W]*(1-S)+H[K+1]*(1-T))*.1;
        }
        FVector Ground(FVector2D P, double Offset=0) const { return ToUE(P.X,P.Y,Height(P.X,P.Y)+Offset); }
    };
    bool ReadJson(const FString& Name,TSharedPtr<FJsonObject>& Out)
    {
        const FString Staged=FPaths::ProjectContentDir()/TEXT("WorldData")/Name;
        const FString Source=FPaths::ProjectDir()/TEXT("../..")/Name;
        FString Text;
        if(!FFileHelper::LoadFileToString(Text,*Staged) && !FFileHelper::LoadFileToString(Text,*Source)) return false;
        return FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Out) && Out.IsValid();
    }
    struct FBatch
    {
        TArray<FVector> V,N;
        TArray<int32> I;
        TArray<FVector2D> UV;
        TArray<FLinearColor> C;
        void Tri(FVector A,FVector B,FVector D,FColor Color,FVector Facing)
        {
            FVector Normal=FVector::CrossProduct(B-A,D-A).GetSafeNormal();
            if(Normal.IsNearlyZero()) return;
            if(FVector::DotProduct(Normal,Facing)<0) { Swap(B,D); Normal=-Normal; }
            const int32 K=V.Num(); const FLinearColor L(Color);
            V.Append({A,B,D}); N.Append({Normal,Normal,Normal}); C.Append({L,L,L});
            auto Project=[&](FVector P)->FVector2D
            {
                const FVector M=Normal.GetAbs();
                if(M.Z>M.X && M.Z>M.Y) return FVector2D(P.X/300,P.Y/300);
                if(M.X>M.Y) return FVector2D(P.Y/300,P.Z/300);
                return FVector2D(P.X/300,P.Z/300);
            };
            UV.Append({Project(A),Project(B),Project(D)});
            // Unreal's front face is clockwise.
            I.Append({K,K+2,K+1});
        }
        void Quad(FVector A,FVector B,FVector D,FVector E,FColor Color,FVector Facing)
        { Tri(A,B,D,Color,Facing); Tri(A,D,E,Color,Facing); }
    };
    // Ear clipping preserves concave mapped footprints.
    TArray<FIntVector> Triangulate(const TArray<FVector2D>& P)
    {
        TArray<FIntVector> Out;
        if(P.Num()<3) return Out;
        TArray<int32> R; double Area=0;
        for(int32 I=0;I<P.Num();++I) { R.Add(I); Area+=Cross2(P[I],P[(I+1)%P.Num()]); }
        if(Area<0) Algo::Reverse(R);
        int32 Guard=P.Num()*P.Num();
        while(R.Num()>3 && Guard-->0)
        {
            bool Cut=false;
            for(int32 I=0;I<R.Num();++I)
            {
                const int32 A=R[(I+R.Num()-1)%R.Num()],B=R[I],C=R[(I+1)%R.Num()];
                if(Cross2(P[B]-P[A],P[C]-P[B])<=1e-7) continue;
                bool Inside=false;
                for(int32 Q:R)
                {
                    if(Q==A||Q==B||Q==C) continue;
                    const double U=Cross2(P[B]-P[A],P[Q]-P[A]);
                    const double V=Cross2(P[C]-P[B],P[Q]-P[B]);
                    const double W=Cross2(P[A]-P[C],P[Q]-P[C]);
                    if(U>1e-7 && V>1e-7 && W>1e-7) { Inside=true; break; }
                }
                if(Inside) continue;
                Out.Add(FIntVector(A,B,C)); R.RemoveAt(I); Cut=true; break;
            }
            if(!Cut) break;
        }
        if(R.Num()==3) Out.Add(FIntVector(R[0],R[1],R[2]));
        return Out;
    }
    struct FChunk { FBatch Solid, Detail; };
    FVector2D Center(const TArray<FVector2D>& P)
    {
        FVector2D C(0,0); for(FVector2D V:P) C+=V;
        return P.Num() ? C/P.Num() : C;
    }
    double SignedArea(const TArray<FVector2D>& P)
    {
        double A=0; for(int32 I=0;I<P.Num();++I) A+=Cross2(P[I],P[(I+1)%P.Num()]);
        return A;
    }
    void GroundPolygon(FBatch& B,const TArray<FVector2D>& P,const FTerrainGrid& G,FColor Color,double Z)
    {
        // Subdivide long edges so parks and water follow the elevation grid.
        TFunction<void(FVector2D,FVector2D,FVector2D,int32)> Triangle;
        Triangle=[&](FVector2D A,FVector2D D,FVector2D E,int32 Depth)
        {
            const double AD=(D-A).SizeSquared(), DE=(E-D).SizeSquared(), EA=(A-E).SizeSquared();
            if(Depth<14 && FMath::Max3(AD,DE,EA)>64)
            {
                if(AD>=DE && AD>=EA) { const FVector2D M=(A+D)*.5; Triangle(A,M,E,Depth+1); Triangle(M,D,E,Depth+1); }
                else if(DE>=EA) { const FVector2D M=(D+E)*.5; Triangle(D,M,A,Depth+1); Triangle(M,E,A,Depth+1); }
                else { const FVector2D M=(E+A)*.5; Triangle(E,M,D,Depth+1); Triangle(M,A,D,Depth+1); }
                return;
            }
            B.Tri(G.Ground(A,Z),G.Ground(D,Z),G.Ground(E,Z),Color,FVector::UpVector);
        };
        for(FIntVector T:Triangulate(P)) Triangle(P[T.X],P[T.Y],P[T.Z],0);
    }
    FVector MapNormal(FVector2D N) { return FVector(-N.Y,N.X,0); }
    void AddBuilding(FChunk& B,const TArray<FVector2D>& P,double Height,const FString& Type,const FString& Name,const FTerrainGrid& G)
    {
        if(P.Num()<3) return;
        if(Name==TEXT("The Metropolitan")) Height=119.5;
        Height=FMath::Max(3.5,Height);
        const FVector2D Mid=Center(P);
        const double Base=G.Height(Mid.X,Mid.Y), Top=Base+Height;
        const bool Modern=Type==TEXT("office")||Type==TEXT("commercial");
        const FColor Brick[]={FColor(117,97,82),FColor(133,116,100),FColor(104,99,91),FColor(126,90,70)};
        const FColor Wall=Modern ? FColor(91,106,115) : Brick[GetTypeHash(Name+FString::SanitizeFloat(Mid.X))%4];
        const FColor Roof(72,74,73), Glass=Modern ? FColor(58,84,99) : FColor(54,68,74);
        const double Sign=SignedArea(P)>0 ? 1 : -1;
        for(int32 I=0;I<P.Num();++I)
        {
            const FVector2D A=P[I],D=P[(I+1)%P.Num()],Edge=D-A;
            const double L=Edge.Size(); if(L<.01) continue;
            const FVector2D N=FVector2D(Sign*Edge.Y/L,-Sign*Edge.X/L);
            const FVector Facing=MapNormal(N);
            B.Solid.Quad(G.Ground(A,-.5),G.Ground(D,-.5),ToUE(D.X,D.Y,Top),ToUE(A.X,A.Y,Top),Wall,Facing);
            if(L<2.7) continue;
            const int32 Bays=FMath::Max(1,FMath::FloorToInt(L/(Modern?3.3:2.6)));
            const int32 Floors=FMath::Min(42,FMath::FloorToInt(Height/3.2));
            const FVector2D Offset=N*.055;
            for(int32 Floor=0;Floor<Floors;++Floor)
            {
                const double Low=Base+Floor*3.2+(Modern?.38:.76), High=Base+Floor*3.2+(Modern?2.85:2.58);
                if(High>Top-.25) continue;
                for(int32 Bay=0;Bay<Bays;++Bay)
                {
                    const double Pad=Modern?.08:.22;
                    const FVector2D Lp=A+Edge*((Bay+Pad)/Bays)+Offset;
                    const FVector2D Rp=A+Edge*((Bay+1-Pad)/Bays)+Offset;
                    if(Low<G.Height(Lp.X,Lp.Y)+.18) continue;
                    B.Detail.Quad(ToUE(Lp.X,Lp.Y,Low),ToUE(Rp.X,Rp.Y,Low),
                        ToUE(Rp.X,Rp.Y,High),ToUE(Lp.X,Lp.Y,High),Glass,Facing);
                    if(!Modern && Floor<4)
                        B.Detail.Quad(ToUE(Lp.X,Lp.Y,Low-.09),ToUE(Rp.X,Rp.Y,Low-.09),
                            ToUE(Rp.X,Rp.Y,Low),ToUE(Lp.X,Lp.Y,Low),FColor(160,145,122),Facing);
                }
            }
        }
        for(FIntVector T:Triangulate(P))
        {
            const auto A=P[T.X],D=P[T.Y],E=P[T.Z];
            B.Solid.Tri(ToUE(A.X,A.Y,Top),ToUE(D.X,D.Y,Top),ToUE(E.X,E.Y,Top),Roof,FVector::UpVector);
        }
    }
    void AddStrip(FBatch& B,FVector2D A,FVector2D D,double Left,double Right,const FTerrainGrid& G,FColor C,double Z)
    {
        const FVector2D E=D-A; const double L=E.Size(); if(L<.05) return;
        const FVector2D N(-E.Y/L,E.X/L);
        const int32 Steps=FMath::Max(1,FMath::CeilToInt(L/7));
        for(int32 K=0;K<Steps;++K)
        {
            const FVector2D P=A+E*(double(K)/Steps),Q=A+E*(double(K+1)/Steps);
            B.Quad(G.Ground(P+N*Left,Z),G.Ground(Q+N*Left,Z),
                G.Ground(Q+N*Right,Z),G.Ground(P+N*Right,Z),C,FVector::UpVector);
        }
    }
    bool Contains(const TArray<FVector2D>& P,FVector2D Q)
    {
        bool Inside=false;
        for(int32 I=0,J=P.Num()-1;I<P.Num();J=I++)
        {
            const FVector2D A=P[I],B=P[J];
            if((A.Y>Q.Y)!=(B.Y>Q.Y) && Q.X<(B.X-A.X)*(Q.Y-A.Y)/(B.Y-A.Y)+A.X) Inside=!Inside;
        }
        return Inside;
    }
    void AddTree(FBatch& B,FVector Base,int32 Seed)
    {
        FRandomStream R(Seed);
        const double H=R.FRandRange(520,800),Rad=R.FRandRange(190,280);
        const FColor Bark(83,66,48);
        for(int32 I=0;I<8;++I)
        {
            const double A=2*PI*I/8,D=2*PI*(I+1)/8;
            const FVector U(FMath::Cos(A),FMath::Sin(A),0),V(FMath::Cos(D),FMath::Sin(D),0);
            B.Quad(Base+U*17,Base+V*17,Base+V*10+FVector(0,0,H*.65),
                Base+U*10+FVector(0,0,H*.65),Bark,(U+V).GetSafeNormal());
        }
        const FVector Center=Base+FVector(0,0,H*.72);
        for(int32 J=0;J<5;++J) for(int32 I=0;I<9;++I)
        {
            auto At=[&](int32 X,int32 Y)
            {
                const double A=2*PI*X/9,B=-PI/2+PI*Y/5;
                return Center+FVector(Rad*FMath::Cos(B)*FMath::Cos(A),
                    Rad*FMath::Cos(B)*FMath::Sin(A),H*.36*FMath::Sin(B));
            };
            const FVector A=At(I,J),D=At(I+1,J),E=At(I+1,J+1),F=At(I,J+1);
            const int32 Tint=R.RandRange(-5,5);
            B.Quad(A,D,E,F,FColor(67+Tint,103+Tint,53+Tint),((A+D+E+F)*.25-Center).GetSafeNormal());
        }
    }
    void AddLamp(FBatch& B,FVector P,FVector2D N)
    {
        const FVector Dir=MapNormal(N).GetSafeNormal(),Side(-Dir.Y,Dir.X,0);
        const FColor Metal(71,76,73),Lens(205,193,153);
        const FVector Top=P+FVector(0,0,610),Arm=Top+Dir*110;
        for(int32 I=0;I<6;++I)
        {
            const double A=2*PI*I/6,D=2*PI*(I+1)/6;
            const FVector U(FMath::Cos(A),FMath::Sin(A),0),V(FMath::Cos(D),FMath::Sin(D),0);
            B.Quad(P+U*9,P+V*9,Top+V*5,Top+U*5,Metal,(U+V).GetSafeNormal());
        }
        B.Quad(Top-Side*7,Arm-Side*7,Arm+Side*7,Top+Side*7,Metal,FVector::UpVector);
        B.Quad(Arm-Dir*27-Side*15,Arm+Dir*27-Side*15,Arm+Dir*27+Side*15,
            Arm-Dir*27+Side*15,Lens,-FVector::UpVector);
    }
    struct FRoad
    {
        FString Type;
        double Width=6;
        TArray<FVector2D> Points;
    };
    void AddPath(FRocResident& R,const TArray<FRoad>& Roads,FVector2D Target,int32 Side,const FTerrainGrid& G)
    {
        double Best=DBL_MAX,At=0; int32 Which=INDEX_NONE;
        TArray<TArray<FVector2D>> Paths;
        for(int32 K=0;K<Roads.Num();++K)
        {
            const FRoad& Road=Roads[K];
            if(Road.Type==TEXT("steps")||Road.Type==TEXT("cycleway")||Road.Type==TEXT("footway")||
                Road.Type==TEXT("path")||Road.Type==TEXT("pedestrian")||Road.Points.Num()<2) continue;
            double RoadLength=0;
            for(int32 I=1;I<Road.Points.Num();++I) RoadLength+=(Road.Points[I]-Road.Points[I-1]).Size();
            if(RoadLength<12) continue;
            TArray<FVector2D> P;
            for(int32 I=0;I<Road.Points.Num();++I)
            {
                const FVector2D Prev=Road.Points[FMath::Max(0,I-1)],Next=Road.Points[FMath::Min(Road.Points.Num()-1,I+1)];
                const FVector2D E=(Next-Prev).GetSafeNormal(),N(-E.Y,E.X);
                P.Add(Road.Points[I]+N*(Side*(Road.Width*.5+1.0)));
            }
            double D=0;
            for(int32 I=1;I<P.Num();++I)
            {
                const FVector2D E=P[I]-P[I-1]; const double L=E.Size();
                if(L<.1) continue;
                const double T=FMath::Clamp(FVector2D::DotProduct(Target-P[I-1],E)/(L*L),0.,1.);
                const double Error=(P[I-1]+E*T-Target).SizeSquared();
                if(Error<Best) { Best=Error; Which=Paths.Num(); At=D+T*L; }
                D+=L;
            }
            Paths.Add(P);
        }
        if(Which==INDEX_NONE) return;
        const auto& P=Paths[Which];
        TArray<double> Dist; Dist.Add(0);
        for(int32 I=1;I<P.Num();++I) Dist.Add(Dist.Last()+(P[I]-P[I-1]).Size());
        const double Start=FMath::Max(0.,At-25), End=FMath::Min(Dist.Last(),At+25);
        if(End-Start<2) return;
        for(int32 Step=0;Step<=24;++Step)
        {
            const double D=FMath::Lerp(Start,End,double(Step)/24);
            int32 I=1; while(I<Dist.Num()-1 && Dist[I]<D) ++I;
            const double T=(D-Dist[I-1])/FMath::Max(.001,Dist[I]-Dist[I-1]);
            const FVector2D Q=FMath::Lerp(P[I-1],P[I],T);
            R.Path.Add(G.Ground(Q,.34));
            if(R.Lengths.Num()==0) R.Lengths.Add(0);
            else R.Lengths.Add(R.Lengths.Last()+FVector::Distance(R.Path[R.Path.Num()-2],R.Path.Last()));
        }
    }
}

ARocWorld::ARocWorld()
{
    PrimaryActorTick.bCanEverTick=true;
    Root=CreateDefaultSubobject<USceneComponent>(TEXT("WorldRoot"));
    SetRootComponent(Root);
}
void ARocWorld::BeginPlay()
{
    Super::BeginPlay();
    InitializeWorld();
}
void ARocWorld::InitializeWorld()
{
    if(bInitialized) return;
    bInitialized=true;
    BuildWorld();
}
void ARocWorld::BuildWorld()
{
    TSharedPtr<FJsonObject> Map,Elev;
    if(!ReadJson(TEXT("downtown-map.json"),Map)||!ReadJson(TEXT("downtown-terrain.json"),Elev))
    {
        UE_LOG(LogTemp,Error,TEXT("585 Radio: missing map data. Run Tools/prepare_world.py."));
        return;
    }
    FTerrainGrid G;
    G.W=Elev->GetIntegerField(TEXT("width")); G.N=Elev->GetIntegerField(TEXT("height"));
    const auto& Bounds=Elev->GetArrayField(TEXT("bounds"));
    if(Bounds.Num()==4)
    {
        G.X0=Bounds[0]->AsNumber(); G.X1=Bounds[1]->AsNumber();
        G.Z0=Bounds[2]->AsNumber(); G.Z1=Bounds[3]->AsNumber();
    }
    for(const auto& H:Elev->GetArrayField(TEXT("decimeters"))) G.H.Add(H->AsNumber());
    if(G.W<2||G.N<2||G.H.Num()!=G.W*G.N) return;
    UMaterialInterface* Vertex=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/Generated/M_WorldVertex.M_WorldVertex"));
    if(!Vertex) Vertex=UMaterial::GetDefaultMaterial(MD_Surface);
    auto Emit=[&](const FBatch& B,const FString& Name,bool Collision)
    {
        if(B.V.Num()==0) return;
        UProceduralMeshComponent* C=NewObject<UProceduralMeshComponent>(this,*Name);
        C->SetupAttachment(Root); C->bUseAsyncCooking=true; C->bUseComplexAsSimpleCollision=true;
        C->SetMaterial(0,Vertex);
        C->CreateMeshSection_LinearColor(0,B.V,B.I,B.N,B.UV,B.C,TArray<FProcMeshTangent>(),Collision,false);
        C->SetCollisionEnabled(Collision ? ECollisionEnabled::QueryAndPhysics : ECollisionEnabled::NoCollision);
        C->RegisterComponent(); CityMeshes.Add(C);
    };
    FBatch Ground;
    auto GridPoint=[&](int32 I,int32 J)
    {
        return G.Ground(FVector2D(FMath::Lerp(G.X0,G.X1,double(I)/(G.W-1)),
            FMath::Lerp(G.Z0,G.Z1,double(J)/(G.N-1))));
    };
    for(int32 J=0;J<G.N-1;++J) for(int32 I=0;I<G.W-1;++I)
    {
        const FColor Soil(104,108,89);
        const FVector A=GridPoint(I,J),B=GridPoint(I+1,J),C=GridPoint(I,J+1),D=GridPoint(I+1,J+1);
        Ground.Tri(A,B,C,Soil,FVector::UpVector);
        Ground.Tri(D,C,B,Soil,FVector::UpVector);
    }
    Emit(Ground,TEXT("Terrain"),true);
    Ground=FBatch();
    TMap<FIntPoint,FChunk> Chunks;
    auto Chunk=[&](FVector2D P)->FChunk&
    { return Chunks.FindOrAdd(FIntPoint(FMath::FloorToInt(P.X/180),FMath::FloorToInt(P.Y/180))); };
    for(const auto& Entry:Map->GetArrayField(TEXT("buildings")))
    {
        const auto& A=Entry->AsArray(); if(A.Num()<4) continue;
        TArray<FVector2D> P;
        for(const auto& V:A[0]->AsArray()) P.Add(Point(V));
        if(P.Num()<3) continue;
        AddBuilding(Chunk(Center(P)),P,A[1]->AsNumber(),A[2]->AsString(),A[3]->AsString(),G);
    }
    int32 TreeSeed=0;
    for(const auto& Entry:Map->GetArrayField(TEXT("areas")))
    {
        const auto& A=Entry->AsArray(); if(A.Num()<2) continue;
        TArray<FVector2D> P; for(const auto& V:A[1]->AsArray()) P.Add(Point(V));
        if(P.Num()<3) continue;
        const FString Type=A[0]->AsString();
        const FColor Color=Type==TEXT("water") ? FColor(53,92,107) :
            Type==TEXT("green") ? FColor(79,112,64) : FColor(92,93,89);
        GroundPolygon(Chunk(Center(P)).Solid,P,G,Color,.07);
        if(Type==TEXT("green"))
        {
            double X0=DBL_MAX,X1=-DBL_MAX,Z0=DBL_MAX,Z1=-DBL_MAX;
            for(FVector2D Q:P)
            {
                X0=FMath::Min(X0,Q.X); X1=FMath::Max(X1,Q.X);
                Z0=FMath::Min(Z0,Q.Y); Z1=FMath::Max(Z1,Q.Y);
            }
            // Sparse planting within mapped green space.
            for(double X=FMath::CeilToInt(X0/13)*13.;X<X1;X+=13)
                for(double Z=FMath::CeilToInt(Z0/13)*13.;Z<Z1;Z+=13)
                {
                    const FVector2D Q(X,Z);
                    if(Contains(P,Q) && (++TreeSeed%3)!=0)
                        AddTree(Chunk(Q).Detail,G.Ground(Q,.07),TreeSeed);
                }
        }
    }
    for(const auto& V:Map->GetArrayField(TEXT("trees")))
    {
        const FVector2D Q=Point(V);
        AddTree(Chunk(Q).Detail,G.Ground(Q,.07),++TreeSeed);
    }
    int32 Lamps=0;
    TArray<FRoad> Roads;
    for(const auto& Entry:Map->GetArrayField(TEXT("roads")))
    {
        const auto& A=Entry->AsArray(); if(A.Num()<3) continue;
        FRoad Road; Road.Type=A[0]->AsString(); Road.Width=A[1]->AsNumber();
        for(const auto& V:A[2]->AsArray()) Road.Points.Add(Point(V));
        const bool Walk=Road.Type==TEXT("footway")||Road.Type==TEXT("path")||
            Road.Type==TEXT("steps")||Road.Type==TEXT("pedestrian")||Road.Type==TEXT("cycleway");
        const bool Major=Road.Type==TEXT("primary")||Road.Type==TEXT("secondary")||Road.Type==TEXT("tertiary");
        const double Half=FMath::Max(1.,Road.Width*.5);
        for(int32 I=1;I<Road.Points.Num();++I)
        {
            const FVector2D A=Road.Points[I-1],D=Road.Points[I];
            FChunk& B=Chunk((A+D)*.5);
            if(Walk) AddStrip(B.Solid,A,D,-Half,Half,G,FColor(151,147,134),.24);
            else
            {
                AddStrip(B.Solid,A,D,-Half-1.65,-Half,G,FColor(148,146,136),.22);
                AddStrip(B.Solid,A,D,Half,Half+1.65,G,FColor(148,146,136),.22);
                AddStrip(B.Solid,A,D,-Half,Half,G,FColor(62,64,63),.18);
                if(Major && Lamps<240 && (D-A).Size()>32)
                {
                    const FVector2D E=D-A; const double L=E.Size();
                    const FVector2D N(-E.Y/L,E.X/L),Q=(A+D)*.5+N*(Half+.85);
                    AddLamp(B.Detail,G.Ground(Q,.22),-N); ++Lamps;
                }
                if(Major && (D-A).Size()>8)
                {
                    const FVector2D E=D-A; const double L=E.Size();
                    for(double T=2;T+2.5<L;T+=8)
                        AddStrip(B.Detail,A+E*(T/L),A+E*((T+2.5)/L),-.07,.07,G,FColor(214,186,94),.22);
                }
            }
        }
        Roads.Add(MoveTemp(Road));
    }
    int32 Index=0;
    for(auto& Pair:Chunks)
    {
        Emit(Pair.Value.Solid,FString::Printf(TEXT("CitySolid_%d"),Index),true);
        Emit(Pair.Value.Detail,FString::Printf(TEXT("CityDetail_%d"),Index),false);
        ++Index;
    }
    // The original roster anchors are used to select nearby sidewalk routes.
    const FVector2D Anchors[]={{450,-145},{-70,190},{-270,-35},{560,200},{450,200},
        {155,70},{-160,-430},{110,-90},{405,12},{-250,20},{-90,220},{485,-120},
        {510,160},{20,-120},{180,145},{350,-55},{-200,-160}};
    for(int32 I=0;I<UE_ARRAY_COUNT(Anchors);++I)
    {
        FRocResident R; R.Seed=I+2;
        AddPath(R,Roads,Anchors[I],I%2 ? -1 : 1,G);
        if(R.Path.Num()<2 || R.Lengths.Num()!=R.Path.Num() || R.Lengths.Last()<200) continue;
        R.Total=R.Lengths.Last(); R.Distance=FMath::Fmod(float(I)*713.f,R.Total);
        TArray<FRocPart> Parts; MakeRocPerson(R.Seed,false,0,0,Parts);
        for(const FRocPart& Part:Parts)
        {
            UInstancedStaticMeshComponent* Mesh=nullptr;
            const FString Key=FString::Printf(TEXT("%d_%s"),int32(Part.Shape),*Part.Color.ToHex());
            for(UInstancedStaticMeshComponent* Existing:CrowdMeshes)
                if(Existing->ComponentTags.Contains(FName(*Key))) { Mesh=Existing; break; }
            if(!Mesh)
            {
                Mesh=NewObject<UInstancedStaticMeshComponent>(this);
                Mesh->ComponentTags.Add(FName(*Key)); Mesh->SetupAttachment(Root);
                Mesh->SetStaticMesh(RocShapeMesh(Part.Shape));
                UMaterialInstanceDynamic* Mat=RocTint(this,Part.Color);
                if(Mat) { Mesh->SetMaterial(0,Mat); CrowdMaterials.Add(Mat); }
                Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
                Mesh->RegisterComponent(); CrowdMeshes.Add(Mesh);
            }
            R.Parts.Add({Mesh,Mesh->AddInstance(FTransform::Identity,true)});
        }
        Residents.Add(MoveTemp(R));
    }
    // Put Jonah at the closest mapped sidewalk to his existing anchor.
    FRocResident Start; AddPath(Start,Roads,FVector2D(385,80),1,G);
    if(Start.Path.Num()>0) PlayerStart=Start.Path[Start.Path.Num()/2]+FVector(0,0,92);
    UpdateResidents();
}
void ARocWorld::UpdateResidents()
{
    for(FRocResident& R:Residents)
    {
        if(R.Total<=0||R.Path.Num()<2) continue;
        // Slow down and turn in place at both ends of each sidewalk route.
        const float Travel=FMath::Fmod(Elapsed*135.f+R.Distance,2*R.Total);
        const bool Reverse=Travel>R.Total;
        const float Raw=Reverse ? 2*R.Total-Travel : Travel;
        const float Zone=FMath::Min(90.f,R.Total*.20f);
        auto Ease=[&](float X) { const float U=FMath::Clamp(X/Zone,0.f,1.f); return Zone*U*U*(2-U); };
        float D=Raw;
        if(Raw<Zone) D=Ease(Raw);
        else if(R.Total-Raw<Zone) D=R.Total-Ease(R.Total-Raw);
        const float Move=FMath::SmoothStep(0.f,1.f,FMath::Min(Raw,R.Total-Raw)/Zone);
        int32 I=1; while(I<R.Lengths.Num()-1 && R.Lengths[I]<D) ++I;
        const float T=(D-R.Lengths[I-1])/FMath::Max(1.f,R.Lengths[I]-R.Lengths[I-1]);
        R.Position=FMath::Lerp(R.Path[I-1],R.Path[I],T);
        const FVector Before=(R.Path[I]-R.Path[FMath::Max(0,I-2)]).GetSafeNormal2D();
        const FVector After=(R.Path[FMath::Min(R.Path.Num()-1,I+1)]-R.Path[I-1]).GetSafeNormal2D();
        const FVector Dir=FMath::Lerp(Before,After,T).GetSafeNormal2D();
        R.Yaw=Dir.Rotation().Yaw+(Reverse ? 180.f : 0.f);
        const float TurnRange=FMath::Min(55.f,R.Total*.12f);
        if(FMath::Abs(Travel-R.Total)<TurnRange)
        {
            const float U=FMath::SmoothStep(0.f,1.f,(Travel-R.Total+TurnRange)/(2*TurnRange));
            R.Yaw=Dir.Rotation().Yaw+180*U;
        }
        else if(Travel<TurnRange || Travel>2*R.Total-TurnRange)
        {
            const float Signed=Travel<TurnRange ? Travel : Travel-2*R.Total;
            const float U=FMath::SmoothStep(0.f,1.f,(Signed+TurnRange)/(2*TurnRange));
            R.Yaw=Dir.Rotation().Yaw+180*(1-U);
        }
        const FTransform Base(FRotator(0,R.Yaw,0),R.Position,FVector(.95f+.025f*(R.Seed%5)));
        TArray<FRocPart> Parts; MakeRocPerson(R.Seed,false,Elapsed*6.8f,Move,Parts);
        for(int32 K=0;K<FMath::Min(Parts.Num(),R.Parts.Num());++K)
            if(R.Parts[K].Component)
                R.Parts[K].Component->UpdateInstanceTransform(R.Parts[K].Index,Parts[K].Transform*Base,true,false,true);
    }
    for(UInstancedStaticMeshComponent* C:CrowdMeshes) C->MarkRenderStateDirty();
}
void ARocWorld::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    Elapsed+=DeltaSeconds;
    if(Residents.Num()) UpdateResidents();
}
bool ARocWorld::GetResidentView(int32 Index,FVector& Position,float& Yaw) const
{
    if(!Residents.IsValidIndex(Index)) return false;
    Position=Residents[Index].Position; Yaw=Residents[Index].Yaw; return true;
}
