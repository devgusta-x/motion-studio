// Thin facade kept for the spec's module name: real blending lives in
// BoneMasking.js (bone-masked layered engine). This helper exposes timeline
// time mapping used by the editor transport.
export function mapTimelineTime(time, {loop=true, speed=1, offset=0, duration=0}={}){
  let t=time*speed+offset;
  if(duration>0&&loop) t=((t%duration)+duration)%duration;
  return t;
}
