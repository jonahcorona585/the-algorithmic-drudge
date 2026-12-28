// Heading-relative right-foot pitch sampled from The 100STYLE Dataset
// (Ian Mason et al., CC BY 4.0), Neutral_FW frames 3866–3951.
// The rest angle is removed and extreme toe flex is softened for the boot.
export const toeAngles=[.0544,.1336,.2545,.3637,.4138,.4379,.4491,.4556,.4627,.4687,.4736,.4782,.4827,.4868,.4926,.5057,.535,.5828,.6611,.79,.9879,1.243,1.4641,1.5367,1.4485,1.3189,1.1435,.9316,.6896,.4307,.1991,.0539];
export function walkingPitch(phase){
 const n=toeAngles.length,p=(((phase%1)+1)%1)*n,i=Math.floor(p),t=p-i;
 const a=toeAngles[(i+n-1)%n],b=toeAngles[i],c=toeAngles[(i+1)%n],d=toeAngles[(i+2)%n];
 const v=.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 return .80*Math.tanh((v-.46)*.95/.80);
}
export function smoothStep(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
export function turnBlend(phase){return Math.min(smoothStep(phase/.2),smoothStep((1-phase)/.2));}
