"use client";
import {useRef,useState,type ReactNode} from "react";
import "./playground-scan.css";

const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
type ScanDirection = "down"|"right";
const sweepTimes=[.4,.6,.8,...Array.from({length:19},(_,index)=>1+index*.5)];
const scannerModels = {
 "Clean": "Straight capture with the optional finish controls.",
 "Office": "Monochrome toner, clipped whites and a coarse halftone.",
 "Home": "Uneven flatbed lighting and slight colour-channel misalignment.",
 "’80s": "Analogue copier with feed jitter, exposure bands and ink dropout.",
 "2000s": "Early digital scanner with mild tonal steps and block compression artefacts.",
 "Film": "Colour emulsion with a soft highlight shoulder, grain and warm spill around bright edges.",
} as const;
type ScannerModel = keyof typeof scannerModels;
type ScanFinish = {paper:number;scratches:number;age:number;grayscale:boolean};
type ScanRun = {start:number;duration:number;direction:ScanDirection;edge:number;dpi:number;finish:ScanFinish;model:ScannerModel;seed:number};

const halftone=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function surfaceNoise(x:number,y:number,seed:number){
 const n=Math.imul(x^seed,374761393)+Math.imul(y,668265263);
 const mixed=Math.imul(n^(n>>>13),1274126177);
 return ((mixed^(mixed>>>16))>>>0)/4294967296-.5;
}

function scanSize(canvas:HTMLCanvasElement,dpi:number){
 const longEdge=Math.round(297*dpi/25.4);
 const scale=longEdge/Math.max(canvas.width,canvas.height);
 return {width:Math.max(1,Math.round(canvas.width*scale)),height:Math.max(1,Math.round(canvas.height*scale))};
}

// Apply the finish to the captured frame shared by the preview and PNG.
function drawFinish(canvas:HTMLCanvasElement,run:ScanRun,context:CanvasRenderingContext2D,
 width:number,height:number){
 const {paper,scratches,age,grayscale}=run.finish;
 const unit=Math.max(width,height)/1100;
 const horizontal=run.direction==="right";
 context.imageSmoothingQuality="high";
 context.drawImage(canvas,0,0,width,height);

 const jamChance=Math.max(0,(paper-75)/25)*.35;
 if(run.model==="Home"&&surfaceNoise(3,7,run.seed)+.5<jamChance){
  const length=horizontal?width:height;
  const start=Math.floor(length*(.48+surfaceNoise(5,9,run.seed)*.45));
  const held=Math.max(1,Math.floor(length*.13));
  const sample=Math.max(1,Math.floor(length*.012));
  // Repeat a narrow slice while the feed stalls, then compress the rest of the scan.
  if(horizontal){
   context.drawImage(canvas,start,0,sample,height,start,0,held,height);
   context.drawImage(canvas,start,0,width-start,height,start+held,0,width-start-held,height);
  }else{
   context.drawImage(canvas,0,start,width,sample,0,start,width,held);
   context.drawImage(canvas,0,start,width,height-start,0,start+held,width,height-start-held);
  }
 }

 if(paper||age||grayscale||run.model!=="Clean"){
  const pixels=context.getImageData(0,0,width,height),data=pixels.data;
  const aging=age/100;
  const monochrome=run.model==="Office"||run.model==="’80s";
  const warmth=run.model==="Film"||monochrome?0:aging;
  const dyeFade=run.model==="Film"?aging:0;
  const softPaper=run.model==="Home"||run.model==="Film";
  const grain=paper*.48*(softPaper?1-.5*paper/100:1)*(run.model==="Film"?.65:1);
  const filmAge=run.model==="Film"&&!grayscale?Math.max(0,(age-65)/35):0;
  const scale=1/unit;
  const filmSource=filmAge?data.slice():null;
  const leakSide=run.seed&1?1:-1;
  const leakCenter=surfaceNoise(19,23,run.seed)*.46;
  const filmLight=(x:number,y:number)=>{
   const i=(clamp(y,0,height-1)*width+clamp(x,0,width-1))*4;
   const r=filmSource![i],g=filmSource![i+1],b=filmSource![i+2];
   return (r*.2126+g*.7152+b*.0722)*.65+Math.max(r,g,b)*.35;
  };
  const channelOffset=Math.max(1,Math.round(2/scale));
  const haloOffset=Math.max(1,Math.round(5/scale));
  for(let y=0;y<height;y++){
   const ny=(y+.5)/height-.5;
   const sy=Math.floor(y*scale);
   const band=Math.sin(y/height*87)*grain*.09;
   const feedJitter=run.model==="’80s"?Math.round(Math.max(0,Math.sin(sy*.31))**8*4/scale):0;
   const exposure=run.model==="’80s"?Math.sin(sy*.036)*15+Math.sin(sy*.59)*5:0;
   const leakDistance=(ny-leakCenter)/.65;
   const filmRadius=Math.max(1,Math.round(unit*(3.5+1.5*Math.sin(sy*.014))));
   for(let x=0;x<width;x++){
    const i=(y*width+x)*4;
    const nx=(x+.5)/width-.5,sx=Math.floor(x*scale);
    const noise=surfaceNoise(sx,sy,run.seed);
    let r=data[i],g=data[i+1],b=data[i+2];
    let luma=r*.2126+g*.7152+b*.0722;
    const filmShadow=run.model==="Film"?.38+.62*clamp(luma/105,0,1):1;
    switch(run.model){
     case "Office":{
      const threshold=halftone[(sy&3)*4+(sx&3)]*12+37;
      const toner=clamp((luma-36)*1.5,0,255);
      r=g=b=toner>threshold?248:23;
      break;
     }
     case "Home":{
      const offset=(y*width+Math.min(width-1,x+channelOffset))*4;
      const light=-(nx*nx*64+ny*ny*22)+Math.sin(sy*.019)*5;
      r=r*.73+data[offset]*.27+light+5;
      g=g+light;
      b=b*.65+data[offset+2]*.35+light+2;
      break;
     }
     case "’80s":{
      const offset=(y*width+Math.min(width-1,x+feedJitter))*4;
      const copy=data[offset]*.2126+data[offset+1]*.7152+data[offset+2]*.0722;
      const dropout=noise>.475&&copy<115?52:0;
      r=g=b=clamp((copy-100)*1.28+104+exposure+noise*37+dropout,12,242);
      break;
     }
     case "2000s":{
      const block=surfaceNoise(sx>>2,sy>>2,run.seed)*5;
      const seam=(sx%4===0||sy%4===0)?-1:0;
      const toneShift=(Math.round(luma/8)*8-luma)*.45+block+seam;
      r+=toneShift;
      g+=toneShift;
      b+=toneShift;
      break;
     }
     case "Film":{
      const offset=(y*width+Math.min(width-1,x+haloOffset))*4;
      const adjacent=Math.max(data[offset],data[offset+1],data[offset+2]);
      const spill=Math.max(0,adjacent-Math.max(164,luma))*.26;
      const shoulder=Math.max(0,luma-168)*(.32+dyeFade*.14);
      const emulsion=noise*(8+13*(1-Math.abs(luma-118)/137))*filmShadow;
      r=14+r*.96-shoulder+emulsion+spill;
      g=9+g*.98-shoulder+emulsion+spill*.27;
      b=14+b*.94-shoulder+emulsion*.82;
      if(filmSource){
       const near=(filmLight(x-filmRadius,y)+filmLight(x+filmRadius,y)
        +filmLight(x,y-filmRadius)+filmLight(x,y+filmRadius))*.25;
       const far=(filmLight(x-2*filmRadius,y-filmRadius)+filmLight(x+2*filmRadius,y+filmRadius)
        +filmLight(x+filmRadius,y-2*filmRadius)+filmLight(x-filmRadius,y+2*filmRadius))*.25;
       const spread=near*.65+far*.35;
       const light=filmLight(x,y);
       const glow=Math.max(0,spread-Math.max(28,light))*filmAge*.65;
       const coolEdge=Math.max(0,light-spread)*filmAge*.35;
       r+=glow*.92;
       g+=glow*.27+coolEdge*.16;
       b+=glow*.38+coolEdge*.32;
      }
      break;
     }
    }
    luma=r*.2126+g*.7152+b*.0722;
    const fade=(noise*grain+band)*filmShadow+warmth*(15-(nx*nx+ny*ny)*64);
    if(monochrome){
     const highlight=clamp((luma-65)/170,0,1);
     data[i]=data[i+1]=data[i+2]=luma+fade+24*aging*highlight**1.5;
    }else if(dyeFade){
     const shadowLift=7*dyeFade*filmShadow*(1-clamp(luma/255,0,1));
     if(grayscale){
      data[i]=data[i+1]=data[i+2]=luma+fade+shadowLift;
     }else{
      // A single irregular edge leak fades into the frame.
      const edgeDistance=(.5-nx*leakSide)/.43;
      const falloff=clamp(1-edgeDistance-edgeDistance*leakDistance*.3-leakDistance**2,0,1);
      const leak=dyeFade*falloff**2*filmShadow;
      const saturation=1-dyeFade*.14;
      const base=luma+fade+shadowLift;
      data[i]=base+(r-luma)*saturation+leak*33;
      data[i+1]=base+(g-luma)*saturation+leak*8;
      data[i+2]=base+(b-luma)*saturation+leak*13;
     }
    }else if(grayscale){
     data[i]=data[i+1]=data[i+2]=luma+fade;
    }else{
     const saturation=1-warmth*.5;
     data[i]=luma+(r-luma)*saturation+fade+warmth*20;
     data[i+1]=luma+(g-luma)*saturation+fade+warmth*7;
     data[i+2]=luma+(b-luma)*saturation+fade-warmth*24;
    }
   }
  }
  context.putImageData(pixels,0,0);
 }
 const softFocus=run.model==="Office"||run.model==="Home";
 const blur=softFocus?Math.max(0,(age-65)/35)*2.1*unit:0;
 if(blur){
  const sharp=document.createElement("canvas");
  sharp.width=width;
  sharp.height=height;
  const sharpContext=sharp.getContext("2d");
  if(sharpContext){
   sharpContext.drawImage(context.canvas,0,0);
   context.save();
   context.globalAlpha=.16;
   // Offset samples soften the finished scan without relying on Canvas filters.
   for(const [x,y] of [[-1,0],[1,0],[0,-1],[0,1]]){
    context.drawImage(sharp,(x-1)*blur,(y-1)*blur,width+2*blur,height+2*blur);
   }
   context.restore();
  }
 }
 let seed=run.seed;
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 }
 const scratchCount=Math.round(scratches*.18);
 const fullLengthChance=Math.max(0,(scratches-30)/70)*.22;
 const fullLength=scratches>=90||surfaceNoise(13,17,run.seed)+.5<fullLengthChance;
 for(let i=0;i<scratchCount;i++){
  const x=random()*width,y=random()*height;
  context.strokeStyle=i%4?"rgba(255,255,255,.26)":"rgba(0,0,0,.24)";
  context.lineWidth=(.4+random()*1.5)*unit;
  context.beginPath();
  const drift=(random()-.5)*3*unit;
  const sweepLength=horizontal?width:height;
  const traverse=i===0&&fullLength;
  const length=traverse?sweepLength:(random()*.55+.03)*sweepLength;
  const startX=traverse&&horizontal?0:x;
  const startY=traverse&&!horizontal?0:y;
  context.moveTo(startX,startY);
  context.lineTo(startX+(horizontal?length:drift),startY+(horizontal?drift:length));
  context.stroke();
 }
 if(run.model==="2000s"||run.model==="Film"||run.model==="Office"||run.model==="’80s"){
  const dustCount=Math.round(Math.max(0,scratches-28)*.25);
  for(let i=0;i<dustCount;i++){
   const x=random()*width,y=random()*height;
   context.fillStyle=i%4?"rgba(255,255,255,.32)":"rgba(0,0,0,.26)";
   context.beginPath();
   context.ellipse(x,y,(.55+random()*1.1)*unit,(.4+random()*.7)*unit,random()*Math.PI,0,Math.PI*2);
   context.fill();
  }
 }
}

const crcTable=Uint32Array.from({length:256},(_,value)=>{
 let crc=value;
 for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 return crc;
});
function pngChunk(type:string,data:Uint8Array){
 const chunk=new Uint8Array(data.length+12),view=new DataView(chunk.buffer);
 view.setUint32(0,data.length);
 for(let i=0;i<4;i++)chunk[4+i]=type.charCodeAt(i);
 chunk.set(data,8);
 let crc=0xffffffff;
 for(let i=4;i<chunk.length-4;i++)crc=(crc>>>8)^crcTable[(crc^chunk[i])&255];
 view.setUint32(chunk.length-4,crc^0xffffffff);
 return chunk;
}
async function encodeScan(canvas:HTMLCanvasElement,dpi:number){
 const {width,height}=scanSize(canvas,dpi);
 const strip=document.createElement("canvas");
 strip.width=width;
 strip.height=Math.min(64,height);
 const context=strip.getContext("2d",{alpha:false,willReadFrequently:true});
 if(!context)throw new Error("Cannot allocate scan strip");
 let top=0;
 const compressed=new ReadableStream<Uint8Array>({
  pull(controller){
   const rows=Math.min(strip.height,height-top);
   // Encode the finished preview in bounded strips, including large 600 DPI files.
   context.imageSmoothingQuality="high";
   context.drawImage(canvas,0,-top,width,height);
   const rgba=context.getImageData(0,0,width,height).data;
   // PNG colour type 6 stores the same four channels as Canvas ImageData.
   const pixelBytes=width*4;
   const rowSize=pixelBytes+1;
   const filtered=new Uint8Array(rows*rowSize);
   for(let y=0;y<rows;y++){
    filtered.set(rgba.subarray(y*pixelBytes,(y+1)*pixelBytes),y*rowSize+1);
   }
   controller.enqueue(filtered);
   top+=rows;
   if(top===height)controller.close();
  },
 }).pipeThrough(new CompressionStream("deflate"));
 const header=new Uint8Array(13),info=new DataView(header.buffer);
 info.setUint32(0,width);info.setUint32(4,height);
 header[8]=8;header[9]=6;
 const density=new Uint8Array(9),densityView=new DataView(density.buffer);
 const pixelsPerMeter=Math.round(dpi/.0254);
 densityView.setUint32(0,pixelsPerMeter);densityView.setUint32(4,pixelsPerMeter);density[8]=1;
 const chunks:BlobPart[]=[Uint8Array.of(137,80,78,71,13,10,26,10),pngChunk("IHDR",header),pngChunk("sRGB",Uint8Array.of(0)),pngChunk("pHYs",density)];
 const reader=compressed.getReader();
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   chunks.push(pngChunk("IDAT",value));
  }
 }finally{
  reader.releaseLock();
  strip.width=0;
 }
 chunks.push(pngChunk("IEND",new Uint8Array()));
 return new Blob(chunks,{type:"image/png"});
}

function FloatingScanPanel({children,onClose}:{children:ReactNode;onClose:()=>void}){
 const panel=useRef<HTMLElement>(null);
 const drag=useRef<{id:number;x:number;y:number}|null>(null);
 const [position,setPosition]=useState({x:.5,y:0});
 function move(dx:number,dy:number){
  const element=panel.current,parent=element?.parentElement;
  if(!element||!parent)return;
  const travelX=Math.max(1,parent.clientWidth-element.offsetWidth-16);
  const travelY=Math.max(1,parent.clientHeight-element.offsetHeight-16);
  setPosition(previous=>({x:clamp(previous.x+dx/travelX,0,1),y:clamp(previous.y+dy/travelY,0,1)}));
 }
 return <aside ref={panel} className="playground-scan-panel" aria-label="Scan controls"
  style={{left:`calc(8px + ${position.x*100}% - ${position.x*16}px)`,top:`calc(8px + ${position.y*100}% - ${position.y*16}px)`,transform:`translate(${-position.x*100}%,${-position.y*100}%)`}}>
  <header>
   <button type="button" className="playground-scan-handle" aria-label="Move Scan panel with arrow keys"
    onPointerDown={event=>{
     if(event.button!==0||drag.current)return;
     event.currentTarget.setPointerCapture(event.pointerId);
     drag.current={id:event.pointerId,x:event.clientX,y:event.clientY};
    }}
    onPointerMove={event=>{
     const pointer=drag.current;
     if(pointer?.id!==event.pointerId)return;
     move(event.clientX-pointer.x,event.clientY-pointer.y);
     pointer.x=event.clientX;pointer.y=event.clientY;
    }}
    onLostPointerCapture={()=>{drag.current=null}}
    onKeyDown={event=>{
     const step=event.shiftKey?32:8;
     switch(event.key){
      case "ArrowLeft":move(-step,0);break;
      case "ArrowRight":move(step,0);break;
      case "ArrowUp":move(0,-step);break;
      case "ArrowDown":move(0,step);break;
      default:return;
     }
     event.preventDefault();
    }}>⠿ Scan</button>
   <button type="button" aria-label="Close Scan panel" onClick={onClose}>×</button>
  </header>
  <div className="playground-scan-controls">{children}</div>
 </aside>;
}

// Hosts supply a frame synchronously, including WebGL frames before presentation.
export function usePlaygroundScan(onSourceChange:()=>void){
 const scanCanvas=useRef<HTMLCanvasElement>(null),scanHead=useRef<HTMLDivElement>(null);
 const bypassDelayRef=useRef(true);
 const [bypassDelay,setBypassDelay]=useState(true);
 const scanModeRef=useRef(false),scanRun=useRef<ScanRun|null>(null);
 const scanOffset=useRef({x:0,y:0}),scanDrag=useRef<{id:number;x:number;y:number}|null>(null);
 const [scanMode,setScanMode]=useState(false),[scanDirection,setScanDirection]=useState<ScanDirection>("down");
 const [sweepIndex,setSweepIndex]=useState(()=>sweepTimes.indexOf(4));
 const scanTime=sweepTimes[sweepIndex];
 const [scanStatus,setScanStatus]=useState<"ready"|"scanning"|"complete">("ready");
 const [scanDpi,setScanDpi]=useState(150);
 const [scanModel,setScanModel]=useState<ScannerModel>("Clean");
 const [scanFinish,setScanFinish]=useState<ScanFinish>({paper:0,scratches:0,age:0,grayscale:false});
 const [scanMessage,setScanMessage]=useState("");
 const [saving,setSaving]=useState(false);
 const finishedScan=useRef<HTMLCanvasElement|null>(null);
 function toggleScan(){
  const enabled=!scanModeRef.current;
  scanModeRef.current=enabled;
  scanRun.current=null;
  scanOffset.current={x:0,y:0};
  finishedScan.current=null;
  setScanMessage("");
  onSourceChange();
  setScanStatus("ready");
  setScanMode(enabled);
 }
 function startScan(){
  finishedScan.current=null;
  setScanMessage("");
  scanRun.current={start:performance.now(),duration:scanTime*1000,direction:scanDirection,edge:0,
   dpi:scanDpi,finish:scanFinish,model:scanModel,seed:Math.random()*4294967296>>>0};
  setScanStatus("scanning");
 }
 async function saveScan(){
  const captured=finishedScan.current,run=scanRun.current;
  if(!captured||!run||saving)return;
  setSaving(true);
  try{
   const png=await encodeScan(captured,run.dpi);
   const url=URL.createObjectURL(png);
   const link=document.createElement("a");
   link.href=url;link.download=`memory-field-scan-${run.dpi}dpi.png`;link.click();
   window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{if(scanRun.current===run)setScanMessage("Could not save PNG.");}
  finally{setSaving(false);}
 }
 function drawScan(now:number,input:HTMLCanvasElement,background:string){
   const scanOutput=scanCanvas.current,head=scanHead.current;
   const context=scanOutput?.getContext("2d",{alpha:false});
   if(!scanOutput||!context||!head)return;
   const scanContext=context;
   const {clientWidth:w,clientHeight:h}=scanOutput;
   const run=scanRun.current;
   const width=scanOutput.width,height=scanOutput.height;
   const horizontal=run?.direction==="right";
   const length=horizontal?width:height;
   if(run?.edge===length)return;
   const edge=run?Math.floor(length*clamp((now-run.start)/run.duration,0,1)):0;
   const previous=run?.edge??0;
   function drawStrip(from:number,to:number,opacity:number){
    const size=to-from;
    if(size<=0)return;
    const x=horizontal?from:0,y=horizontal?0:from;
    const sw=horizontal?size:width,sh=horizontal?height:size;
    scanContext.fillStyle=background;
    scanContext.fillRect(x,y,sw,sh);
    scanContext.globalAlpha=opacity;
    scanContext.drawImage(input,x*input.width/width,y*input.height/height,
     sw*input.width/width,sh*input.height/height,x,y,sw,sh);
    scanContext.globalAlpha=1;
   }
   drawStrip(previous,edge,1);
   drawStrip(edge,length,run ? .45 : 1);
   head.hidden=!run||edge===length;
   if(run){
    run.edge=edge;
    head.classList.toggle("playground-scan-head-vertical",horizontal);
    head.style.transform=horizontal?`translateX(${edge/width*w}px)`:`translateY(${edge/height*h}px)`;
    if(edge===length){
     try{
      const raw=document.createElement("canvas");
      raw.width=width;raw.height=height;
      const snapshot=raw.getContext("2d",{alpha:false});
      if(!snapshot)throw new Error("Scan processing failed");
      drawFinish(scanOutput,run,snapshot,width,height);
      scanContext.drawImage(raw,0,0);
      finishedScan.current=raw;
      const size=scanSize(raw,run.dpi);
      setScanMessage(`${size.width} × ${size.height} px · ${run.dpi} DPI`);
     }catch{setScanMessage("Could not prepare this scan for export.");}
     setScanStatus("complete");
    }
   }
  }

 function resize(width:number,height:number){
  const canvas=scanCanvas.current;
  if(!canvas)return;
  canvas.width=width;canvas.height=height;
  if(scanRun.current){
   scanRun.current=null;
   finishedScan.current=null;
   setScanMessage("");
   setScanStatus("ready");
  }
 }
 return {
  active:scanMode,toggle:toggleScan,resize,draw:drawScan,
  getInput:()=>!scanModeRef.current?null:bypassDelayRef.current?"source":"output",
  getOffset:()=>scanModeRef.current?scanOffset.current:{x:0,y:0},
  status:scanStatus==="complete"?(scanMessage||"Scan complete"):scanStatus==="scanning"?"Scanning · move the source":"Ready to scan",
  actions:<><button type="button" onClick={startScan}>{scanStatus==="scanning"?"Restart scan":"Start scan"}</button>{scanStatus==="complete"&&finishedScan.current&&<button type="button" disabled={saving} onClick={saveScan}>{saving?"Saving…":"Save PNG"}</button>}</>,
  layer:<><canvas
   ref={scanCanvas} hidden={!scanMode} className={"playground-scan-canvas"+(scanMode?" is-active":"")} tabIndex={scanMode?0:-1}
   aria-label="Scan canvas. Drag or use the arrow keys to move the source."
   onPointerDown={event=>{
    if(event.button!==0||scanDrag.current)return;
    event.currentTarget.setPointerCapture(event.pointerId);
    scanDrag.current={id:event.pointerId,x:event.clientX,y:event.clientY};
   }}
   onPointerMove={event=>{
    const drag=scanDrag.current;
    if(drag?.id!==event.pointerId)return;
    const bounds=event.currentTarget.getBoundingClientRect();
    scanOffset.current.x+=(event.clientX-drag.x)/bounds.width;
    scanOffset.current.y+=(event.clientY-drag.y)/bounds.height;
    drag.x=event.clientX;drag.y=event.clientY;
   }}
   onLostPointerCapture={()=>{scanDrag.current=null}}
   onKeyDown={event=>{
    const offset=scanOffset.current, step=event.shiftKey ? .05 : .01;
    switch(event.key){
     case "ArrowLeft":offset.x-=step;break;
     case "ArrowRight":offset.x+=step;break;
     case "ArrowUp":offset.y-=step;break;
     case "ArrowDown":offset.y+=step;break;
     default:return;
    }
    event.preventDefault();
   }}/><div ref={scanHead} className="playground-scan-head" hidden={!scanMode||scanStatus!=="scanning"}/></>,
  panel:scanMode?(<FloatingScanPanel onClose={toggleScan}>
    <label className="playground-scan-check"><input type="checkbox" checked={bypassDelay} disabled={scanStatus==="scanning"} onChange={event=>{
     bypassDelayRef.current=event.target.checked;
     setBypassDelay(event.target.checked);
     scanRun.current=null;
     onSourceChange();
     setScanStatus("ready");
    }}/> Bypass delay</label>
    <p>{bypassDelay?"Scan the live text or image.":"Scan the delayed grid with its current effects."}</p>
    <label className="playground-scan-control">Direction<select value={scanDirection} onChange={event=>setScanDirection(event.target.value as ScanDirection)}>
     <option value="down">Top to bottom</option><option value="right">Left to right</option>
    </select></label>
    <label className="playground-scan-control">Sweep time <output>{scanTime} s</output>
     <input type="range" min={0} max={sweepTimes.length-1} step={1} value={sweepIndex}
      aria-valuetext={`${scanTime} seconds`} onChange={event=>setSweepIndex(event.currentTarget.valueAsNumber)}/>
    </label>
    <label className="playground-scan-control">DPI<select value={scanDpi} onChange={event=>setScanDpi(Number(event.target.value))}>
     {[72,96,150,200,300,600].map(dpi=><option key={dpi} value={dpi}>{dpi} DPI</option>)}
    </select></label>
    <label className="playground-scan-control">Imaging process<select value={scanModel} onChange={event=>setScanModel(event.target.value as ScannerModel)}>
     {Object.keys(scannerModels).map(model=><option key={model}>{model}</option>)}
    </select></label>
    <p>{scannerModels[scanModel]}</p>
    <label className="playground-scan-check"><input type="checkbox" checked={scanFinish.grayscale}
     onChange={event=>setScanFinish(finish=>({...finish,grayscale:event.target.checked}))}/> Greyscale</label>
    {(["paper","scratches","age"] as const).map(key=><label key={key} className="playground-scan-control">
     {key[0].toUpperCase()+key.slice(1)} <output>{scanFinish[key]}%</output>
     <input type="range" min={0} max={100} value={scanFinish[key]}
      onChange={event=>setScanFinish(finish=>({...finish,[key]:Number(event.target.value)}))}/>
    </label>)}
    <p>Finish settings apply to the next scan. PNG size uses a 297 mm long edge and keeps the canvas proportions.</p>
    <p>Drag the source during a scan, or let its motion run. With the canvas focused, use the arrow keys to move it.</p>
</FloatingScanPanel>
):null,
 };
}
