const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const surfaces=new WeakMap();

// Three contiguous box passes approximate a Gaussian without sampling gaps.
function blurPass(input,output,rows,columns,rowStep,columnStep,radius){
 const count=radius*2+1;
 for(let row=0;row<rows;row++){
  const start=row*rowStep;
  let sum=input[start]*(radius+1);
  for(let x=1;x<=radius;x++)sum+=input[start+Math.min(columns-1,x)*columnStep];
  for(let x=0;x<columns;x++){
   output[start+x*columnStep]=sum/count;
   sum+=input[start+Math.min(columns-1,x+radius+1)*columnStep]-
    input[start+Math.max(0,x-radius)*columnStep];
  }
 }
}
function surfaceFor(geometry,w,h,puff,smoothing,unit){
 const previous=surfaces.get(geometry);
 if(previous?.puff===puff&&previous.smoothing===smoothing)return previous;
 const {distance,alpha}=geometry;
 const relief=new Float32Array(distance.length);
 const scratch=new Float32Array(distance.length);
 const radius=(7+puff*.68)*unit,lift=(2+puff*.8)*unit;
 let top=h,bottom=0;
 for(let i=0;i<distance.length;i++){
  if(alpha[i]){
   const y=Math.floor(i/w);
   top=Math.min(y,top);bottom=Math.max(y,bottom);
  }
  const t=clamp(distance[i]/radius);
  relief[i]=lift*Math.sqrt(t*(2-t));
 }
 const filterRadius=(1+Math.round(smoothing*.065))*unit;
 for(let pass=0;pass<3;pass++){
  blurPass(relief,scratch,h,w,w,1,filterRadius);
  blurPass(scratch,relief,w,h,1,w,filterRadius);
 }
 const surface={puff,smoothing,relief,top,span:Math.max(1,bottom-top)};
 surfaces.set(geometry,surface);
 return surface;
}
export function shadeMaterial(context,geometry,{w,h,unit=1,colors,puff,shine,spread,detail,smoothing,vibrance,light}){
 const {alpha,pixels}=geometry;
 const image=context.createImageData(w,h),out=image.data;
 const palette=colors.map(rgb);
 const {relief,top,span}=surfaceFor(geometry,w,h,puff,smoothing,unit);
 const power=14+280*(1-spread/100)**2;
 const lightZ=Math.sqrt(Math.max(.12,1-light.x**2-light.y**2));
 const halfLength=Math.hypot(light.x,light.y,1+lightZ);
 const hx=light.x/halfLength,hy=light.y/halfLength,hz=(1+lightZ)/halfLength;
 const influence=detail/100,chroma=1+vibrance*.006;
 const strength=shine/100,stripWidth=.075+spread*.0017;
 for(let y=1;y<h-1;y++){
  // The pigment gradient stays in place as the environment reflections move.
  const position=(1-clamp((y-top)/span))*2,index=position<1?0:1,blend=position-index;
  const [a,b]=[palette[index],palette[index+1]];
  const tint=a.map((c,i)=>c+(b[i]-c)*blend);
  const luma=tint[0]*.2126+tint[1]*.7152+tint[2]*.0722;
  const pigment=tint.map(c=>clamp(luma+(c-luma)*chroma,0,255));
  for(let x=1;x<w-1;x++){
   const i=y*w+x;
   if(!alpha[i])continue;
   const offset=i*4;
   const gx=(relief[i-1]-relief[i+1])*.5,gy=(relief[i-w]-relief[i+w])*.5;
   const z=1/Math.hypot(gx,gy,1),nx=gx*z,ny=gy*z;
   const diffuse=Math.max(0,nx*light.x+ny*light.y+z*lightZ);
   const alignment=Math.max(0,nx*hx+ny*hy+z*hz);
   const rx=2*nx*z,ry=2*ny*z;
   const strip=Math.exp(-(((rx-light.x*.72)/stripWidth)**2+((ry-light.y*.65)/.88)**2));
   const darkBand=Math.exp(-(((ry-.38+light.y*.22)/.23)**2));
   const rim=(1-z)**2*33;
   const reflection=strength*(strip*138+alignment**power*225)+rim;
   const illumination=(.56+.51*diffuse)*(1-darkBand*.68*strength);
   for(let c=0;c<3;c++){
    const source=pixels?pixels[offset+c]:pigment[c];
    out[offset+c]=(pigment[c]+(source-pigment[c])*influence)*illumination+reflection;
   }
   out[offset+3]=alpha[i];
  }
 }
 context.putImageData(image,0,0);
}
