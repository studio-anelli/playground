const clamp=(value,min=0,max=255)=>Math.max(min,Math.min(max,value));
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const smoothstep=(low,high,x)=>{
 const t=clamp((x-low)/(high-low),0,1);
 return t*t*(3-2*t);
};

export function adjustImage(data,width,unit,{exposure,shadows,whites,blacks,highlights,luminance,sharpness}){
 const tonal=exposure||shadows||whites||blacks||highlights||luminance;
 if(!tonal&&!sharpness)return;
 const gain=2**(exposure/2.2);
 const curve=Float32Array.from({length:256},(_,i)=>{
  const t=i/255;
  const black=1-smoothstep(0,.35,t),white=smoothstep(.65,1,t);
  const shadow=(1-smoothstep(.18,.67,t))*(1-black*.76);
  const highlight=smoothstep(.34,.83,t)*(1-white*.76);
  return clamp(255*(t*gain+.27*shadows*shadow+.27*highlights*highlight+
   .21*blacks*black+.21*whites*white+.25*luminance*4*t*(1-t)));
 });
 const sourceLuma=sharpness?new Float32Array(data.length/4):null;
 if(sourceLuma){
  for(let i=0;i<sourceLuma.length;i++){
   const j=i*4;
   sourceLuma[i]=luma(data[j],data[j+1],data[j+2]);
  }
 }
 const radius=Math.max(1,Math.round(unit*1.35));
 const height=data.length/4/width;
 for(let i=0;i<data.length/4;i++){
  const j=i*4;
  if(!data[j+3])continue;
  const center=sourceLuma?sourceLuma[i]:luma(data[j],data[j+1],data[j+2]);
  let delta=tonal?curve[Math.round(center)]-center:0;
  if(sourceLuma){
   const x=i%width,y=Math.floor(i/width);
   let sum=center,weight=1;
   for(const neighbor of [
    x>=radius?i-radius:i,x+radius<width?i+radius:i,
    y>=radius?i-radius*width:i,y+radius<height?i+radius*width:i
   ]){
    const alpha=data[neighbor*4+3]/255;
    sum+=sourceLuma[neighbor]*alpha;
    weight+=alpha;
   }
   const detail=center-sum/weight;
   delta+=clamp(detail*sharpness*1.8,-28,28);
  }
  for(let channel=0;channel<3;channel++)data[j+channel]+=delta;
 }
}
