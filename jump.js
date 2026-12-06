// Heights are radial distances from the common road surface.
export function holdForHeight(height,c){
  return c.jumpHoldSeconds*(1-Math.sqrt(Math.max(0,1-height/c.maxJumpHeight)));
}

export function sampleJump(height,velocity,dt,c){
  const next=height+velocity*dt-c.gravity*dt*dt/2;
  return {height:Math.min(c.maxJumpHeight,Math.max(0,next)),velocity:velocity-c.gravity*dt};
}
