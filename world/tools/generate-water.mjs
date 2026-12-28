// Generate a seamless OpenGL normal map from periodic, crossing wave trains.
const size=Number(process.argv[2]||512),waves=[[3,2,.080,.1],[-2,5,.055,1.2],[9,5,.034,2.3],[-13,8,.022,.7],[22,13,.014,2.1],[31,-19,.009,1.7]];
process.stdout.write("P6\n"+size+" "+size+"\n255\n");
const pixels=Buffer.alloc(size*size*3);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 let dx=0,dy=0;
 for(const [a,b,h,p] of waves){
  const t=2*Math.PI*(a*x+b*y)/size+p,c=Math.cos(t)*h/Math.hypot(a,b);
  dx+=a*c;dy+=b*c;
 }
 const l=Math.hypot(dx,dy,1),i=(y*size+x)*3;
 pixels[i]=Math.round((.5-dx/l*.5)*255);pixels[i+1]=Math.round((.5-dy/l*.5)*255);pixels[i+2]=Math.round((.5+.5/l)*255);
}
process.stdout.write(pixels);
