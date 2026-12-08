import {lobbyExit,homeFloor,floorPitch,liftPosition,cabinDepth,ease} from './house-layout.js';
import {roadPointAt} from '../../../../road-geometry.js';

const mix=(a,b,t)=>a+(b-a)*t;

export function apartmentView(s,c){
  const building=s.apartment;
  if(!building)return null;
  const {ring,shaftAt}=building;
  const shaft=roadPointAt(ring,shaftAt,s.distance,c.radius);
  const t=s.home.rideElapsed||0,riding=s.home.step==='lift';
  const floor=riding?liftPosition(t):t?1:homeFloor,depth=riding?cabinDepth(t):0;
  const outside=s.home.step==='unfold'||s.home.step==='done';
  const foot=roadPointAt(ring,s.distance,s.distance,c.radius,(floor-1)*floorPitch+13*depth);
  foot.x+=16*depth*Math.cos(foot.angle);foot.y+=16*depth*Math.sin(foot.angle);
  const emerging=outside?ease((s.distance-lobbyExit)/160):0;
  const playerX=mix(foot.x,c.cx,emerging),playerY=mix(foot.y,c.cy-c.radius,emerging);
  const dx=c.cx-playerX,dy=c.cy-c.radius-playerY;
  return {building,angle:shaft.angle,floor,zoom:1,dx,dy,playerX,playerY,
    playerAngle:mix(foot.angle,0,emerging)};
}
