"use client";
import {useState} from "react";
import GridDelayKnob from "./grid-delay-knob";

export type DelayTarget="positionX"|"positionY"|"rotation"|"scale"|"delay"|"spacing"|"amplitude"|"speed"|"columns"|"rows"|"inkHue"|"bgHue"|"blendMode"|"deformAmount"|"deformFrequency"|"deformFlow"|"globalStrength"|"globalSize"|"globalGrowth"|"blackHold"|"feedbackAmount"|"feedbackDecay"|"feedbackRefresh"|"feedbackBlend";
export const beatDivisions=["2 bars","1 bar","1/2","1/4","1/8","1/16","1/32","1/4 dotted","1/8 dotted","1/16 dotted","1/4 triplet","1/8 triplet","1/16 triplet"] as const;
export type BeatDivision=typeof beatDivisions[number];
export const divisionBeats:Record<BeatDivision,number>={"2 bars":8,"1 bar":4,"1/2":2,"1/4":1,"1/8":.5,"1/16":.25,"1/32":.125,"1/4 dotted":1.5,"1/8 dotted":.75,"1/16 dotted":.375,"1/4 triplet":2/3,"1/8 triplet":1/3,"1/16 triplet":1/6};
export const syncSeconds=(bpm:number,division:BeatDivision)=>60/bpm*divisionBeats[division];
export type DelayWave={shape:"sine"|"triangle"|"square"|"noise"|"ramp";rate:number;depth:number;phase:number;enabled:boolean;sync?:boolean;division?:BeatDivision};
export type DelayPatch={id:string;wave:number;target:DelayTarget;amount:number};
export type DelayInputGains=Partial<Record<DelayTarget,number>>;
export const knownTargets:DelayTarget[]=["positionX","positionY","rotation","scale","speed","amplitude","columns","rows","spacing","delay","blackHold","inkHue","bgHue","blendMode","deformAmount","deformFrequency","deformFlow","globalStrength","globalSize","globalGrowth","feedbackAmount","feedbackDecay","feedbackRefresh","feedbackBlend"];
const targets=knownTargets;
const targetSections=[{name:"SOURCE MOTION",items:targets.slice(0,6)},{name:"GRID & TIME",items:targets.slice(6,10)},{name:"BLACK DELAY / COLOUR",items:targets.slice(10,14)},{name:"CELL OPTICS",items:targets.slice(14,17)},{name:"GLOBAL OPTICS",items:targets.slice(17,20)},{name:"FEEDBACK",items:targets.slice(20)}];
const labels:Record<DelayTarget,string>={positionX:"Position X",positionY:"Position Y",rotation:"Rotation",scale:"Source scale",delay:"Time delay",spacing:"Grid spacing",amplitude:"Motion range",speed:"Motion speed",columns:"Grid columns",rows:"Grid rows",inkHue:"Font color / Hue",bgHue:"Background / Hue",blendMode:"Blend selection",deformAmount:"Cell lens strength",deformFrequency:"Cell lens curvature",deformFlow:"Cell lens breathing",globalStrength:"Global lens strength",globalSize:"Global lens size",globalGrowth:"Global lens growth",blackHold:"Black mode hold",feedbackAmount:"Feedback amount",feedbackDecay:"Feedback decay",feedbackRefresh:"Feedback refresh",feedbackBlend:"Feedback blend selection"};
const colors=["#3875ff","#ef3d32","#ffd528"];
type Props={waves:DelayWave[];patches:DelayPatch[];gains:DelayInputGains;bpm:number;onWaves:(w:DelayWave[])=>void;onPatches:(p:DelayPatch[])=>void;onGain:(target:DelayTarget,value:number)=>void};

const shapes={sine:"M1 12 Q6 -5 12 12 T23 12",triangle:"M1 18 7 6 13 18 19 6 23 14",square:"M1 18V6H8V18H16V6H23V18",noise:"M1 12 4 9 7 17 10 4 13 20 16 8 19 15 23 11",ramp:"M1 18 12 6V18L23 6"};
export function WaveRack({waves,onWaves,bpm}:Pick<Props,"waves"|"onWaves"|"bpm">){
 function updateWave(i:number,key:keyof DelayWave,value:number|string|boolean){onWaves(waves.map((w,j)=>j===i?{...w,[key]:value}:w))}

 return <>{waves.map((w,i)=><section key={i} className="gd-block gd-module mf-wave">
 <h2 style={{color:colors[i]}}>Wave {i+1}<button aria-label={"Wave "+(i+1)} aria-pressed={w.enabled} onClick={()=>updateWave(i,"enabled",!w.enabled)} style={w.enabled?{background:colors[i],color:i===2?"#171715":"white"}:{}}>{w.enabled?"ON":"OFF"}</button></h2>
 <div className="mf-shapes">{Object.entries(shapes).map(([name,d])=><button key={name} title={name} aria-label={"Wave "+(i+1)+" "+name} aria-pressed={w.shape===name} style={w.shape===name?{background:colors[i],color:"#151514"}:{}} onClick={()=>updateWave(i,"shape",name)}><svg width="29" height="27" viewBox="0 0 24 24"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.6"/></svg></button>)}</div>
 <div className="gd-controls"><label className="gd-wave-sync"><input type="checkbox" checked={!!w.sync} onChange={e=>updateWave(i,"sync",e.target.checked)}/> BPM sync</label>{w.sync?<label className="gd-wave-division">DIVISION <output>{(1/syncSeconds(bpm,w.division??"1/4")).toFixed(2)} Hz</output><select value={w.division??"1/4"} aria-label={"Wave "+(i+1)+" beat division"} onChange={e=>updateWave(i,"division",e.target.value)}>{beatDivisions.map(d=><option key={d} value={d}>{d}</option>)}</select></label>:<GridDelayKnob compact name="Rate" value={w.rate} min={.01} max={4} step={.01} unit="Hz" accent={colors[i]} onChange={rate=>updateWave(i,"rate",rate)}/>}<GridDelayKnob compact name="Depth" value={w.depth} min={0} max={100} step={1} unit="%" accent={colors[i]} onChange={depth=>updateWave(i,"depth",depth)}/></div></section>)}</>
}
export default function GridDelayPatchBay({waves,patches,gains,onPatches,onGain}:Props){
 const [edit,select]=useState(""),[assigned,filter]=useState(false);
 return <div className="mf-matrix">
 <div className="mf-filter"><strong>MODULATION</strong><button aria-pressed={assigned} onClick={()=>filter(!assigned)}>Assigned only</button></div>
 <div className="mf-row mf-head"><strong>Destination</strong>{waves.map((_,i)=><b key={i} style={{color:colors[i]}}>W{i+1}</b>)}</div>
 {assigned&&!patches.length&&<p>No patches assigned.</p>}
 {targetSections.map(section=>{
 const items=section.items.filter(t=>!assigned||patches.some(p=>p.target===t));
 return items.length>0&&<section key={section.name}><h3>{section.name}</h3>{items.map(target=>{
 const active=patches.find(p=>p.id===edit&&p.target===target);
 return <div key={target}><div className="mf-row"><span>{labels[target]}</span>{waves.map((_,wave)=>{
 const p=patches.find(q=>q.target===target&&q.wave===wave);
 return <button key={wave} aria-label={"Wave "+(wave+1)+" to "+labels[target]} aria-expanded={!!p&&p.id===edit} style={p?{background:colors[wave],color:wave===2?"#171715":"white"}:{}} onClick={()=>{
 if(p){select(edit===p.id?"":p.id);return}
 const id="c"+wave+"-"+target;
 onPatches([...patches,{id,target,wave,amount:30}]);select(id)
 }}>{p?(p.amount>0?"+":"")+p.amount:"·"}</button>})}</div>
 {active&&<div className="mf-edit"><input type="range" min="-100" max="100" step="1" style={{accentColor:colors[active.wave]}} aria-label={"Modulation amount "+labels[target]} value={active.amount} onChange={e=>onPatches(patches.map(p=>p.id===edit?{...p,amount:Number(e.target.value)}:p))}/><output>{active.amount}%</output>
 <label>× <input aria-label={"Input multiplier "+labels[target]} type="number" value={gains[target]??1} min="0" max="4" step=".25" onChange={e=>onGain(target,Math.max(0,Math.min(4,Number(e.target.value))))}/></label>
 <button aria-label={"Disconnect "+labels[target]} onClick={()=>{onPatches(patches.filter(p=>p.id!==edit));select("")}}>×</button></div>}
 </div>})}</section>})}</div>
}
