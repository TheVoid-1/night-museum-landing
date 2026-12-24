// Works stand in a row along x. Positions and sizes are metres, true to the real objects.
export const WORKS = {
  zenobia:   { x: 0,    plinth: [.62, .78, .62], size: 1.124, rot: 0,    tile: 1.3, grain: .00016 },
  waterston: { x: 3.4,  plinth: [.36, 1.22, .36], size: .302, rot: 0,    tile: 3.2, grain: .00005 },
  arrow:     { x: 6.6,  plinth: [.52, 1.02, .52], size: .545, rot: 0,    tile: 2.4, grain: .0001 },
  tecumseh:  { x: 10.4, plinth: [2.2, .5, 1.05],  size: .931, rot: 0,    tile: 1.0, grain: .0002 },
}
// t: point looked at, above the plinth (x,y,z). az/el in degrees, d in metres (for a 16:9 screen).
// shift: where the work sits on screen, wide and tall. light: resting place of the hand, -1..1.
// reach: how far the light is held from the work. tall: overrides for upright screens.
export const STOPS = [
  { id:'top',       w:'zenobia',   t:[-.01,.93,.02], az:-24, el:-4, d:1.06, shift:[.42,-.05],light:[.84,.30], reach:.22,tall:{ d:1.22, shift:[-.10,.20], light:[.52,.60], reach:.23 } },
  { id:'zenobia',   w:'zenobia',   t:[0,.54,0],      az:16,  el:2,  d:2.75, shift:[-.36,-.02],light:[-.62,.50], reach:.46, tall:{ d:3.2, shift:[0,.22], light:[.5,.62] } },
  { id:'cave',      w:'zenobia',   t:[.05,.66,.08],  az:40,  el:6,  d:1.12, shift:[.38,-.02], light:[.86,.34],  reach:.29, tall:{ t:[.05,.60,.08], d:1.75, shift:[0,.20], light:[.62,.50], reach:.27 } },
  { id:'waterston', w:'waterston', t:[0,.20,0],      az:-14, el:0,  d:.64,  shift:[-.36,-.06],light:[-.18,.46], reach:.115,tall:{ d:.78, shift:[0,.22], light:[.5,.66] } },
  { id:'braid',     w:'waterston', t:[0,.225,-.01],  az:-142,el:5,  d:.46,  shift:[.36,-.06], light:[.16,.52],  reach:.095,tall:{ d:.56, shift:[0,.23], light:[-.5,.7] } },
  { id:'arrow',     w:'arrow',     t:[0,.31,.02],    az:-22, el:3,  d:1.16, shift:[-.36,-.04],light:[-.66,.58], reach:.23, tall:{ d:1.78, shift:[0,.31], light:[.5,.74] } },
  { id:'tecumseh',  w:'tecumseh',  t:[-.42,.44,.1],  az:24,  el:7,  d:2.55, shift:[.40,-.06], light:[.16,.52],  reach:.46, tall:{ t:[-.46,.46,.1], d:3.2, shift:[0,.24], light:[-.6,.72] } },
  { id:'capitol',   w:'tecumseh',  t:[.1,.42,0],     az:196, el:9,  d:3.3,  shift:[-.40,-.05],light:[-.2,.55], reach:1.05, tall:{ t:[-.15,.42,0], d:4.3, shift:[0,.22], light:[.1,.8], reach:1.05 } },
  { id:'hall',      w:null,        t:[5.35,.95,0],   az:0,   el:3,  d:15.6, shift:[0,.10],  light:[-.12,.42], reach:4.6, tall:{ t:[4.6,1.0,0], az:-66, d:7.8, shift:[.06,.16], light:[-.3,.55] } },
  { id:'visit',     w:'zenobia',   t:[0,.70,0],      az:150, el:4,  d:2.1,  shift:[.52,-.06], light:[.80,.5],   reach:.42, tall:{ d:3.0, shift:[.36,.30], light:[.2,.8], glow:.03 } },
  { id:'colophon',  w:'zenobia',   t:[0,.66,0],      az:196, el:0,  d:3.4,  shift:[.56,-.02], light:[.80,.55],  reach:.7,  tall:{ d:7.2, shift:[0,.57], light:[.3,.75] } },
]
