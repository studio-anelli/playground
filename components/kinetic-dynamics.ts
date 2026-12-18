import { sampleWave, type Wave } from "./kinetic-waves";

export const scopes = ["Global", "Line", "Word", "Letter"] as const;
export const distributions = ["Progressive", "Reverse", "Centre", "Alternate", "Random"] as const;
export type Dynamics = {
  scope?: typeof scopes[number];
  distribution?: typeof distributions[number];
  spread?: number;
  grouping?: number;
  amplitude?: number;
  falloff?: "None"|"Centre"|"Edges";
  seed?: number;
};
type Link = Dynamics & { target:string; wave:number; amount:number };
export const canScope = (p:Link) => p.wave < 3 && ["positionX","positionY","repeatAngle","repeatScale","opacity","fontSize","weight","tracking","secondSize","secondWeight","secondTracking","secondX","secondY","secondRotation","step","jitter","samplingThicknessX","samplingThicknessY","stripSpacing","vertexSize","vertexSpacing","vertexScatter","vertexRotation","repeatSpacingX","repeatSpacingY","inkHue","inkMix"].includes(p.target);
export const isLocal = (p:Link) => canScope(p) && (p.scope === "Line" || p.scope === "Word" || p.scope === "Letter");
// Rotation keeps the selected pivot even when all groups are in sync.
export const distributed = (p:Link) => isLocal(p) && (p.target==="repeatAngle" || p.target==="secondRotation" || (p.spread??45)!==0 || !!p.amplitude || (!!p.falloff && p.falloff!=="None"));
export function parseDynamics(p:Record<string,unknown>):Dynamics {
  if (p.scope === undefined) return {};
  const scope = scopes.find(s=>s===p.scope);
  const distribution = distributions.find(d=>d===(p.distribution ?? "Progressive"));
  const spread = p.spread ?? 45;
  if (!scope || !distribution || typeof spread !== "number" || !Number.isFinite(spread) || spread<0 || spread>360)
    throw new Error("Invalid typography modulation.");
  const result:Dynamics={scope,distribution,spread};
  for(const key of ["grouping","amplitude","seed"] as const){
    const value=p[key];
    if(value===undefined) continue;
    const [min,max]=key==="grouping"?[1,32]:key==="amplitude"?[-100,100]:[0,999];
    if(typeof value!=="number"||!Number.isInteger(value)||value<min||value>max) throw new Error("Invalid distribution setting.");
    result[key]=value;
  }
  if(p.falloff!==undefined){
    if(p.falloff!=="None" && p.falloff!=="Centre" && p.falloff!=="Edges") throw new Error("Invalid falloff.");
    result.falloff=p.falloff;
  }
  return result;
}
export function delay(index:number, count:number, pattern:Dynamics["distribution"],seed=0) {
  switch(pattern) {
    case "Reverse": return count-1-index;
    case "Centre": return Math.floor(Math.abs(index-(count-1)/2));
    case "Alternate": return index%2;
    case "Random": {
      const hash = Math.sin((index+1)*127.1+seed*311.7)*43758.5453;
      return (hash-Math.floor(hash))*Math.max(0,count-1);
    }
    default: return index;
  }
}
type Box = {x:number;y:number;width:number;height:number};
type Letter = Box & {char:string;font:string;word:number;canvas:HTMLCanvasElement;em:number;advanceX:number;baseline:number;capHeight:number};
type Values=Record<string,number>;
type Motion = {dx:number;dy:number;rotation:number;scale:number;values:Values};
export function groupSignal(p:Link,index:number,count:number,waves:Wave[],phases:number[]) {
  const size=p.grouping??1, n=Math.ceil(count/size), i=Math.floor(index/size);
  const pos=n>1?i/(n-1):.5, edge=Math.abs(pos*2-1);
  const amplitude=(p.amplitude??0)/100;
  const gain=n===1 ? 1 : (1-Math.abs(amplitude)*(amplitude>0?1-pos:pos))*
    (n===1?1:p.falloff==="Centre"?1-edge*edge*.85:p.falloff==="Edges" ? .15+edge*edge*.85 : 1);
  const shifted=phases.slice();
  shifted[p.wave]-=delay(i,n,p.distribution,p.seed)*(p.spread??45)/360;
  return sampleWave(waves,shifted,p.wave,.5,.5)*p.amount/100*gain;
}
function motion(links:Link[],index:number,count:number,waves:Wave[],phases:number[],width:number,height:number,base:Values):Motion {
  const values:Values={};

  for(const p of links){
    const value=groupSignal(p,index,count,waves,phases);
    values[p.target]=(values[p.target]||0)+value;
  }
  const v=(key:string)=>values[key]||0;
  const delta=(key:string,min:number,max:number)=>{
    const start=base[key]??0;
    return Math.max(min,Math.min(max,start+v(key)*(max-min)/2))-start;
  };
  const offset=index-(count-1)/2;
  const size=values.secondSize!==undefined?"secondSize":"fontSize";
  const ratio=(key:string,min:number,max:number)=>v(key)?1+delta(key,min,max)/base[key]:1;
  return {values,
    dx:(delta("positionX",-100,100)+delta("secondX",-100,100)+offset*delta("repeatSpacingX",0,100))*width/100,
    dy:(delta("positionY",-100,100)+delta("secondY",-100,100)+offset*delta("repeatSpacingY",0,100))*height/100,
    rotation:(v("repeatAngle")+v("secondRotation"))*Math.PI,
    scale:ratio("repeatScale",5,200)*ratio(size,5,75),
  };
}
function apply(ctx:CanvasRenderingContext2D,box:Box,m:Motion) {
  const x=box.x+box.width/2,y=box.y+box.height/2;
  ctx.translate(x+m.dx,y+m.dy);
  ctx.rotate(m.rotation);
  ctx.scale(m.scale,m.scale);
  ctx.translate(-x,-y);

}
type Paint = {base:Values;second:boolean;weight:number;ink:string;ink2:string;hue:number;mix:number;mixOn:boolean;colour:boolean;
  cache:{get(key:string):HTMLCanvasElement|undefined;put(key:string,c:HTMLCanvasElement):void};scratch:HTMLCanvasElement};
function tint(p:Paint,v:Values){
  const t=p.mixOn?Math.min(1,Math.max(0,.5+.5*(p.mix+(v.inkMix||0)))):0;
  const [r,g,b]=[1,3,5].map(i=>parseInt(p.ink.slice(i,i+2),16)*(1-t)+parseInt(p.ink2.slice(i,i+2),16)*t);
  const angle=(p.hue+(v.inkHue||0))*Math.PI, c=Math.cos(angle), s=Math.sin(angle)/Math.sqrt(3);
  const grey=(r+g+b)/3;
  return "rgb("+[r*c+grey*(1-c)+(b-g)*s,g*c+grey*(1-c)+(r-b)*s,b*c+grey*(1-c)+(g-r)*s].map(Math.round).join(",")+")";
}
function paintGlyph(g:Letter,v:Values,p?:Paint){
  if(!p) return g;
  let raster=g.canvas, x=g.x,y=g.y;
  const delta=v.weight||v.secondWeight;
  if(delta){
    const weight=Math.max(100,Math.min(900,Math.round((p.weight+delta*400)/10)*10));
    const font=weight+" "+g.em+"px "+g.font;
    const key=JSON.stringify(["dynamic",font,g.char,p.ink]);
    const probe=p.scratch.getContext("2d")!;
    probe.font=font;
    const m=probe.measureText(g.char);
    const cached=p.cache.get(key);
    if(cached) raster=cached;
    else {
      raster=document.createElement("canvas");
      raster.width=Math.max(1,Math.ceil(m.actualBoundingBoxLeft+m.actualBoundingBoxRight)+8);
      raster.height=Math.max(1,Math.ceil(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)+8);
      const ctx=raster.getContext("2d")!;ctx.font=font;ctx.fillStyle=p.ink;
      ctx.fillText(g.char,m.actualBoundingBoxLeft+4,m.actualBoundingBoxAscent+4);
      p.cache.put(key,raster);
    }
    x+=(g.width-raster.width)/2;y=g.baseline-m.actualBoundingBoxAscent-4;
  }
  if(p.colour){
    const tmp=p.scratch;
    if(tmp.width!==raster.width)tmp.width=raster.width;
    if(tmp.height!==raster.height)tmp.height=raster.height;
    const ctx=tmp.getContext("2d")!;
    ctx.clearRect(0,0,tmp.width,tmp.height);ctx.drawImage(raster,0,0);
    ctx.globalCompositeOperation="source-in";ctx.fillStyle=tint(p,v);ctx.fillRect(0,0,tmp.width,tmp.height);
    ctx.globalCompositeOperation="source-over";raster=tmp;
  }
  return {...g,canvas:raster,x,y,width:raster.width,height:raster.height};
}
function bounds(letters:Letter[],indices:number[]){
  const boxes:Box[]=[];
  letters.forEach((g,i)=>{
    const box=boxes[indices[i]];
    if(!box)boxes[indices[i]]={x:g.x,y:g.y,width:g.width,height:g.height};
    else{
      const right=Math.max(box.x+box.width,g.x+g.width),bottom=Math.max(box.y+box.height,g.y+g.height);
      box.x=Math.min(box.x,g.x);box.y=Math.min(box.y,g.y);
      box.width=right-box.x;box.height=bottom-box.y;
    }
  });
  return boxes;
}
export function drawDynamics<G extends Letter>(ctx:CanvasRenderingContext2D, letters:G[], links:Link[],
  waves:Wave[], phases:number[], rotation:number, x=0, y=0, paint?:Paint) {
  const {width,height}=ctx.canvas;
  const base=paint?.base??{repeatScale:100,fontSize:35,secondSize:35};
  const relevant=links.filter(p=>paint?.second ? !["weight","fontSize","tracking"].includes(p.target) : !p.target.startsWith("second"));
  let line=-1;
  const lines=letters.map((g,i)=>{if(!i||letters[i-1].baseline!==g.baseline)line++;return line});
  const levels=([["Line",lines],["Word",letters.map(g=>g.word)],["Letter",letters.map((_,i)=>i)]] as const).flatMap(([scope,indices])=>{
    const active=relevant.filter(p=>p.scope===scope);
    if(!active.length)return [];
    const boxes=bounds(letters,indices);
    return [{indices,boxes,moves:boxes.map((_,i)=>motion(active,i,boxes.length,waves,phases,width,height,base))}];
  });
  const values=letters.map((_,i)=>{
    const v:Values={};
    for(const level of levels){
      const part=level.moves[level.indices[i]].values;
      for(const k in part)v[k]=(v[k]||0)+part[k];
    }
    return v;
  });
  const offsets:number[]=[];
  for(let i=0;i<letters.length;){
    const start=i;let width=0;
    while(i<letters.length && lines[i]===lines[start]){
      offsets[i]=width;
      if(lines[i+1]===lines[i]){
        const key=paint?.second?"secondTracking":"tracking";
        const start=base[key]??0;
        width+=(Math.max(-10,Math.min(30,start+(values[i][key]||0)*20))-start)*letters[i].em/100;
      }
      i++;
    }
    for(let k=start;k<i;k++)offsets[k]-=width/2;
  }
  ctx.save();
  ctx.translate(width/2+x*width/100,height/2+y*height/100);
  ctx.rotate(rotation*Math.PI/180);
  ctx.translate(-width/2,-height/2);
  const result=letters.map((letter,i)=>{
    ctx.save();
    ctx.translate(offsets[i],0);
    for(const level of levels){
      const j=level.indices[i];apply(ctx,level.boxes[j],level.moves[j]);
    }
    const g=paintGlyph(letter,values[i],paint);
    ctx.drawImage(g.canvas,g.x,g.y);
    const {a,b,c,d,e,f}=ctx.getTransform();
    ctx.restore();
    const cx=g.x+g.width/2,cy=g.y+g.height/2;
    const w=Math.abs(a)*(g.width-8)+Math.abs(c)*(g.height-8)+8;
    const h=Math.abs(b)*(g.width-8)+Math.abs(d)*(g.height-8)+8;
    return {...letter,local:values[i],x:a*cx+c*cy+e-w/2,y:b*cx+d*cy+f-h/2,width:w,height:h,
      advanceX:a*g.advanceX+c*g.baseline+e,baseline:b*g.advanceX+d*g.baseline+f};
  });
  ctx.restore();
  return result;
}
