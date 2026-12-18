import { sampleWave, type Wave } from "./kinetic-waves";

export const scopes = ["Global", "Word", "Letter"] as const;
export const distributions = ["Progressive", "Reverse", "Centre", "Alternate", "Random"] as const;
export type Dynamics = {
  scope?: typeof scopes[number];
  distribution?: typeof distributions[number];
  spread?: number;
};
type Link = Dynamics & { target:string; wave:number; amount:number };
export const canScope = (p:Link) => p.wave < 3 && ["positionX","positionY","repeatAngle","repeatScale","opacity"].includes(p.target);
export const isLocal = (p:Link) => canScope(p) && (p.scope === "Word" || p.scope === "Letter");
export function parseDynamics(p:Record<string,unknown>):Dynamics {
  if (p.scope === undefined) return {};
  const scope = scopes.find(s=>s===p.scope);
  const distribution = distributions.find(d=>d===(p.distribution ?? "Progressive"));
  const spread = p.spread ?? 45;
  if (!scope || !distribution || typeof spread !== "number" || !Number.isFinite(spread) || spread<0 || spread>360)
    throw new Error("Invalid word or letter modulation.");
  return {scope,distribution,spread};
}
export function delay(index:number, count:number, pattern:Dynamics["distribution"]) {
  switch(pattern) {
    case "Reverse": return count-1-index;
    case "Centre": return Math.floor(Math.abs(index-(count-1)/2));
    case "Alternate": return index%2;
    case "Random": {
      const hash = Math.sin((index+1)*127.1)*43758.5453;
      return (hash-Math.floor(hash))*Math.max(0,count-1);
    }
    default: return index;
  }
}
type Box = {x:number;y:number;width:number;height:number};
type Letter = Box & {word:number;canvas:HTMLCanvasElement;em:number;advanceX:number;baseline:number;capHeight:number};
type Motion = {dx:number;dy:number;rotation:number;scale:number;alpha:number};
function motion(links:Link[], index:number,count:number, waves:Wave[], phases:number[],em:number):Motion {
  let dx=0,dy=0,rotation=0,scale=1,alpha=1;
  for(const p of links) {
    const shifted = phases.slice();
    shifted[p.wave] -= delay(index,count,p.distribution)*(p.spread ?? 45)/360;
    const value = Math.max(-1,Math.min(1,sampleWave(waves,shifted,p.wave,.5,.5))) * p.amount/100;
    switch(p.target) {
      case "positionX": dx += value*em*.5; break;
      case "positionY": dy += value*em*.5; break;
      case "repeatAngle": rotation += value*Math.PI/2; break;
      case "repeatScale": scale += value*.8; break;
      case "opacity": alpha -= Math.abs(p.amount)/200 - value*.5; break;
    }
  }
  return {dx,dy,rotation,scale:Math.max(.1,Math.min(3,scale)),alpha:Math.max(0,Math.min(1,alpha))};
}
function apply(ctx:CanvasRenderingContext2D,box:Box,m:Motion) {
  const x=box.x+box.width/2,y=box.y+box.height/2;
  ctx.translate(x+m.dx,y+m.dy);
  ctx.rotate(m.rotation);
  ctx.scale(m.scale,m.scale);
  ctx.translate(-x,-y);
  ctx.globalAlpha *= m.alpha;
}
// Transform cached glyphs and their sampling regions together. A word transform
// encloses its letter transforms, so both scopes can be patched simultaneously.
export function drawDynamics<G extends Letter>(ctx:CanvasRenderingContext2D, letters:G[], links:Link[],
  waves:Wave[], phases:number[], rotation:number, x=0, y=0):G[] {
  const words:Box[]=[];
  for(const g of letters) {
    const box=words[g.word];
    if(!box) words[g.word]={x:g.x,y:g.y,width:g.width,height:g.height};
    else {
      const right=Math.max(box.x+box.width,g.x+g.width), bottom=Math.max(box.y+box.height,g.y+g.height);
      box.x=Math.min(box.x,g.x); box.y=Math.min(box.y,g.y);
      box.width=right-box.x; box.height=bottom-box.y;
    }
  }
  const wordLinks=links.filter(p=>p.scope==="Word"), letterLinks=links.filter(p=>p.scope==="Letter");
  const motions=words.map((_,i)=>motion(wordLinks,i,words.length,waves,phases,letters[0].em));
  const {width,height}=ctx.canvas;
  ctx.save();
  ctx.translate(width/2+x*width/100,height/2+y*height/100);
  ctx.rotate(rotation*Math.PI/180);
  ctx.translate(-width/2,-height/2);
  const result=letters.map((g,i)=>{
    ctx.save();
    if(wordLinks.length) apply(ctx,words[g.word],motions[g.word]);
    if(letterLinks.length) apply(ctx,g,motion(letterLinks,i,letters.length,waves,phases,g.em));
    ctx.drawImage(g.canvas,g.x,g.y);
    const {a,b,c,d,e,f}=ctx.getTransform();
    ctx.restore();
    const cx=g.x+g.width/2,cy=g.y+g.height/2;
    const w=Math.abs(a)*(g.width-8)+Math.abs(c)*(g.height-8)+8;
    const h=Math.abs(b)*(g.width-8)+Math.abs(d)*(g.height-8)+8;
    return {...g,x:a*cx+c*cy+e-w/2,y:b*cx+d*cy+f-h/2,width:w,height:h,
      advanceX:a*g.advanceX+c*g.baseline+e,baseline:b*g.advanceX+d*g.baseline+f};
  });
  ctx.restore();
  return result;
}
