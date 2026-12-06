// Distance is the integral of a linear speed ramp followed by constant speed.
export function distanceAtTime(time,c){
  const duration=c.speedRampSeconds,top=c.speed*c.topSpeedMultiplier;
  if(duration<=0)return time*top;
  const ramp=Math.min(time,duration);
  return ramp*(c.speed+(top-c.speed)*ramp/(2*duration))+(time-ramp)*top;
}

// Invert the same curve when planning a jump at a future point on the road.
export function timeAtDistance(distance,c){
  const duration=c.speedRampSeconds,top=c.speed*c.topSpeedMultiplier;
  const rampDistance=duration*(c.speed+top)/2;
  if(duration<=0)return distance/top;
  if(distance>=rampDistance)return duration+(distance-rampDistance)/top;
  const speed=Math.sqrt(c.speed*c.speed+2*(top-c.speed)*distance/duration);
  return 2*distance/(c.speed+speed);
}
