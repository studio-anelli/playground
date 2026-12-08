const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));

function smoothRelief(relief,w,h,step){
 const horizontal=new Float32Array(relief.length),result=new Float32Array(relief.length);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const row=y*w;
  horizontal[row+x]=(.4*relief[row+x]+.24*(relief[row+Math.max(0,x-step)]+relief[row+Math.min(w-1,x+step)])+
   .06*(relief[row+Math.max(0,x-2*step)]+relief[row+Math.min(w-1,x+2*step)]));
 }
 for(let y=0;y<h;y++){
  const a=Math.max(0,y-step)*w,b=Math.min(h-1,y+step)*w;
  const c=Math.max(0,y-2*step)*w,d=Math.min(h-1,y+2*step)*w;
  for(let x=0;x<w;x++)result[y*w+x]=.4*horizontal[y*w+x]+.24*(horizontal[a+x]+horizontal[b+x])+.06*(horizontal[c+x]+horizontal[d+x]);
 }
 return result;
}

export function shadeMaterial(context,geometry,{w,h,colors,puff,shine,spread,detail,smoothing,vibrance,light}){
 const {distance:d,alpha,pixels}=geometry;
 const image=context.createImageData(w,h),out=image.data;
 const palette=colors.map(rgb);
 const radius=7+puff*1.36,lift=2+puff*.71;
 let relief=new Float32Array(d.length);
 for(let i=0;i<d.length;i++){
  const t=clamp(d[i]/radius);
  relief[i]=lift*Math.sqrt(t*(2-t));
 }
 if(smoothing>0)relief=smoothRelief(relief,w,h,Math.max(1,Math.round(smoothing*.12)));
 const power=9+370*(1-spread/100)**2;
 const lightZ=Math.sqrt(Math.max(.12,1-light.x**2-light.y**2));
 const halfLength=Math.hypot(light.x,light.y,1+lightZ);
 const hx=light.x/halfLength,hy=light.y/halfLength,hz=(1+lightZ)/halfLength;
 const influence=detail/100,chroma=1+vibrance*.013;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x;
  if(!alpha[i])continue;
  const offset=i*4;
  const gx=(relief[i-1]-relief[i+1])*.5,gy=(relief[i-w]-relief[i+w])*.5;
  const z=1/Math.hypot(gx,gy,1),nx=gx*z,ny=gy*z;
  const diffuse=Math.max(0,nx*light.x+ny*light.y+z*lightZ);
  const alignment=Math.max(0,nx*hx+ny*hy+z*hz);
  const spec=(alignment**power*3.1+alignment**12*.22)*shine;
  const reflection=clamp(.5+ny*.65+nx*.27+(y/h-.5)*.24);
  const position=reflection*2,index=position<1?0:1,blend=position-index;
  const a=palette[index],b=palette[index+1];
  const r=a[0]+(b[0]-a[0])*blend,g=a[1]+(b[1]-a[1])*blend,blue=a[2]+(b[2]-a[2])*blend;
  const luma=r*.2126+g*.7152+blue*.0722;
  const lightLevel=.74+.33*diffuse,rim=(1-z)**2*34;
  const tr=clamp(luma+(r-luma)*chroma,0,255),tg=clamp(luma+(g-luma)*chroma,0,255),tb=clamp(luma+(blue-luma)*chroma,0,255);
  out[offset]=(tr+(pixels?pixels[offset]-tr:0)*influence)*lightLevel+spec+rim;
  out[offset+1]=(tg+(pixels?pixels[offset+1]-tg:0)*influence)*lightLevel+spec+rim;
  out[offset+2]=(tb+(pixels?pixels[offset+2]-tb:0)*influence)*lightLevel+spec+rim;
  out[offset+3]=alpha[i];
 }
 context.putImageData(image,0,0);
}
