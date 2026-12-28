// The authorized standing artwork is 240 × 663. Coordinates follow its
// landmarks so the capture retains its original posture when the rig moves.
const jonahPoint=(x,y)=>[-(x-120)*1.76/663,0,(663-y)*1.76/663];
const jp=jonahPoint;
export const personalGuide={personal:true,center:[0,0],joints:{
  pelvis:jp(139,345),torso:jp(135,280),head:jp(125,88),
  upperR:jp(56,145),lowerR:jp(29,230),handR:jp(96,282),
  upperL:jp(195,150),lowerL:jp(207,245),handL:jp(220,357),
  thighR:jp(100,350),shinR:jp(79,470),footR:jp(36,609),toeR:jp(40,654),
  thighL:jp(160,353),shinL:jp(147,472),footL:jp(133,608),toeL:jp(183,648)
 }};

