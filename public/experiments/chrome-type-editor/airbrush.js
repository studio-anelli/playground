const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function pigment(x,y){
 let n=Math.imul(x,374761393)+Math.imul(y,668265263);
 n=Math.imul(n^(n>>>13),1274126177);
 return ((n^(n>>>16))>>>0)/4294967295-.5;
}

export function paintAirbrush(output,source,width,unit,{amount,softness,grain,shadow,highlight}){
 const dark=rgb(shadow),light=rgb(highlight);
 const darkLuma=luma(...dark),lightLuma=luma(...light);
 const radius=Math.max(1,Math.round((2+softness*9)*unit));
 const taps=[[-radius,0],[radius,0],[0,-radius],[0,radius],
  [-radius,-radius],[radius,-radius],[-radius,radius],[radius,radius]];
 for(let i=0;i<source.length;i+=4){
  const alpha=source[i+3];
  output[i+3]=alpha;
  if(!alpha)continue;
  const x=(i/4)%width,y=Math.floor(i/4/width);
  let r=source[i],g=source[i+1],b=source[i+2],weight=1;
  if(softness){
   for(const [dx,dy] of taps){
    if(x+dx<0||x+dx>=width)continue;
    const j=i+(dx+dy*width)*4;
    if(j<0||j>=source.length)continue;
    const contrast=(Math.abs(source[i]-source[j])+Math.abs(source[i+1]-source[j+1])+
     Math.abs(source[i+2]-source[j+2]))/(3*(15+softness*45));
    const w=source[j+3]/255*softness*.7/(1+contrast**4);
    r+=source[j]*w;g+=source[j+1]*w;b+=source[j+2]*w;weight+=w;
   }
  }
  r/=weight;g/=weight;b/=weight;
  const value=luma(r,g,b);
  const t=value/255;
  const shade=(1-t)**1.55*.64,cream=t**2*.72;
  const speckle=pigment(x,y)*grain*20;
  for(let c=0;c<3;c++){
   const original=source[i+c];
   const smooth=c===0?r:c===1?g:b;
   const coloured=value+(smooth-value)*.84+(dark[c]-darkLuma)*shade+(light[c]-lightLuma)*cream;
   output[i+c]=original+(coloured-original+speckle)*amount;
  }
 }
}
