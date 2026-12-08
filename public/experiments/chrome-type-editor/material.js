const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function shadeMaterial(context,geometry,{w,h,colors,puff,shine,spread,detail,light}){
 const {distance:d,alpha,pixels}=geometry;
 const image=context.createImageData(w,h),out=image.data;
 const palette=colors.map(rgb);
 const radius=7+puff*1.36, lift=2+puff*.71;
 const relief=new Float32Array(d.length);
 for(let i=0;i<d.length;i++){
  const t=clamp(d[i]/radius);
  relief[i]=lift*Math.sqrt(t*(2-t));
 }
 const power=7+(100-spread)*.72;
 const lightZ=Math.sqrt(Math.max(.12,1-light.x**2-light.y**2));
 const influence=detail/100;
 for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){
  const i=y*w+x;
  if(!alpha[i])continue;
  const offset=i*4;
  const nx=(relief[i-4]-relief[i+4])/8,ny=(relief[i-4*w]-relief[i+4*w])/8;
  const n=Math.hypot(nx,ny,1),z=1/n;
  const diffuse=(nx*light.x+ny*light.y+lightZ)*z;
  const spec=Math.max(0,diffuse)**power*shine*2.35;
  const reflection=clamp(.51+ny*z*.54+nx*z*.24+(y/h-.5)*.23);
  const position=reflection*2,index=position<1?0:1,blend=position-index;
  const rim=(1-z)**2*52;
  for(let c=0;c<3;c++){
   const tint=palette[index][c]*(1-blend)+palette[index+1][c]*blend;
   const source=pixels?pixels[offset+c]:tint;
   out[offset+c]=(tint+(source-tint)*influence)*(.67+.34*Math.max(0,diffuse))+spec+rim;
  }
  out[offset+3]=alpha[i];
 }
 context.putImageData(image,0,0);
}
