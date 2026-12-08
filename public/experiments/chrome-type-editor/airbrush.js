const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function pigment(x,y){
 let n=Math.imul(x,374761393)+Math.imul(y,668265263);
 n=Math.imul(n^(n>>>13),1274126177);
 return ((n^(n>>>16))>>>0)/4294967295-.5;
}
function grainAt(x,y,scale){
 const gx=x/scale,gy=y/scale;
 const ix=Math.floor(gx),iy=Math.floor(gy),fx=gx-ix,fy=gy-iy;
 const top=pigment(ix,iy)*(1-fx)+pigment(ix+1,iy)*fx;
 const bottom=pigment(ix,iy+1)*(1-fx)+pigment(ix+1,iy+1)*fx;
 return top*(1-fy)+bottom*fy;
}

export function paintAirbrush(output,source,width,unit,{amount,softness,grain,tint,shadow,highlight}){
 if(!amount){output.set(source);return;}
 const dark=rgb(shadow),light=rgb(highlight);
 const scale=22+softness*70;
 const range=1/(3*scale);
 const radii=[3,9,20].map(radius=>Math.max(1,Math.round(radius*unit*softness)));
 const taps=radii.flatMap((r,i)=>{
  const d=Math.max(1,Math.round(r*.707));
  const weight=[.8,.65,.45][i];
  return [[-r,0],[r,0],[0,-r],[0,r],[-d,-d],[d,-d],[-d,d],[d,d]]
   .map(([dx,dy])=>({dx,offset:(dx+dy*width)*4,weight}));
 });
 const grainScale=Math.max(1,unit*1.35);
 for(let i=0;i<source.length;i+=4){
  const alpha=source[i+3];
  output[i+3]=alpha;
  if(!alpha)continue;
  const x=(i/4)%width,y=Math.floor(i/4/width);
  const sr=source[i],sg=source[i+1],sb=source[i+2];
  let r=sr,g=sg,b=sb,weight=1;
  if(softness){
   for(const tap of taps){
    if(x+tap.dx<0||x+tap.dx>=width)continue;
    const j=i+tap.offset;
    if(j<0||j>=source.length||!source[j+3])continue;
    const contrast=(Math.abs(sr-source[j])+Math.abs(sg-source[j+1])+Math.abs(sb-source[j+2]))*range;
    const w=source[j+3]/255*softness*tap.weight/(1+contrast**4);
    r+=source[j]*w;g+=source[j+1]*w;b+=source[j+2]*w;weight+=w;
   }
  }
  r/=weight;g/=weight;b/=weight;
  const value=luma(r,g,b);
  const t=value/255;
  // Lower the brightest peaks and retain broad gradients across the surface.
  const tone=255*(t-.15*softness*t**3);
  const saturation=(Math.max(r,g,b)-Math.min(r,g,b))/255;
  const wash=tint*(1-saturation*.72);
  const shade=(1-t)**1.2*wash*.9;
  const cream=t**2*wash*.78;
  const speckle=grain?grainAt(x,y,grainScale)*grain*38*(.65+.35*(1-t)):0;
  for(let c=0;c<3;c++){
   const original=source[i+c];
   const smooth=c===0?r:c===1?g:b;
   const body=tone+(smooth-value)*(.96-softness*.12);
   const coloured=body*(1-shade-cream)+dark[c]*shade+light[c]*cream;
   output[i+c]=original+(coloured-original+speckle)*amount;
  }
 }
}
