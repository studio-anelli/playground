// Sample only connected outputs. Keep visual readback out of the knob-based mode.
export function visualSignals() {
  const size = 40;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", {willReadFrequently:true})!;
  const previous = new Map<string, Uint8ClampedArray>();
  let last = -Infinity;
  let shape = "";
  return {
    reset() { previous.clear(); last = -Infinity; },
    due(now:number, key:string) {
      if (shape !== key || now < last) { this.reset(); shape = key; }
      if (now - last < 98) return false;
      last = now;
      return true;
    },
    density(count:number, width:number, height:number) {
      const perMegapixel = count * 1e6 / Math.max(1,width*height);
      return perMegapixel / (perMegapixel + 1600);
    },
    read(node:"grid"|"feedback"|"vertex", image?:HTMLCanvasElement) {
      if (!image) { previous.delete(node); return 0; }
      ctx.clearRect(0,0,size,size);
      ctx.drawImage(image,0,0,size,size);
      const data = ctx.getImageData(0,0,size,size).data;
      const prior = previous.get(node);
      let area = 0, difference = 0, overlap = 0;
      for(let i=0;i<data.length;i+=4) {
        const a = data[i+3]/255;
        area += a;
        if(!prior) continue;
        const b = prior[i+3]/255;
        overlap += Math.min(a,b);
        if (node === "grid") {
          let delta = Math.abs(a-b);
          for (let c=i;c<i+3;c++) delta = Math.max(delta,Math.abs(a*data[c]-b*prior[c])/255);
          difference += delta;
        }
      }
      if(node !== "vertex") previous.set(node,data);
      if(node === "grid") return Math.min(1,difference*5/(size*size));
      if(node === "feedback") return area ? overlap/area : 0;
      return area/(size*size);
    }
  };
}
