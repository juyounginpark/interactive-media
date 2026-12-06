// The depth at the crown is the paper's oblique cut. Most of that cut
// follows the curved rim, while the fixed component gives the front face
// its screen-space offset. The two projected curbs never intersect.
const cut={x:-77,y:44},fixed=.20;
// Lane -1 sits at the far roadside, 0 is the runner, +1 is the near roadside.
export const roadLanes={far:-.44,center:0,near:.44};

export function laneSpan(angle){
  const cos=Math.cos(angle),sin=Math.sin(angle);
  return {x:cut.x*(1-fixed)+fixed*(cut.x*cos+cut.y*sin),
    y:cut.y*(1-fixed)+fixed*(cut.y*cos-cut.x*sin)};
}

export function roadRing(c,lane){
  const tangent=lane*(1-fixed)*cut.x,normal=c.radius-lane*(1-fixed)*cut.y;
  return {x:c.cx+lane*fixed*cut.x,y:c.cy+lane*fixed*cut.y,
    radius:Math.hypot(normal,tangent),phase:Math.atan2(tangent,normal)};
}

export function ringPoint(ring,angle,offset=0){
  const a=angle+ring.phase,r=ring.radius+offset;
  return {x:ring.x+r*Math.sin(a),y:ring.y-r*Math.cos(a),angle:a};
}
