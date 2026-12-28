// Keep the facade shader and physical window trim on the same bay grid.
export function facadeStyle(type,rng){
 const modern=type==="office"||type==="commercial",stone=type==="church"||type==="parking";
 return (modern&&rng()<.76?2:stone?1:rng()<.30?1:0)+rng()*.90;
}
