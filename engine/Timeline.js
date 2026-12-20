// Timeline math helpers (transport lives in assets/js/app.js).
export const pxPerSecond=(width,duration)=> duration>0? (width-0)/duration:100;
export function rulerTicks(duration,px){
  const steps=[0.1,0.25,0.5,1,2,5,10,30]; let step=steps.find(s=>s*pxPerSecond(px,duration)>70)||30; const out=[];
  for(let t=0;t<=duration+1e-6;t+=step) out.push(+t.toFixed(2)); return {step,ticks:out};
}
export function clampTrim(layer,val){ return Math.max(0,val); }
