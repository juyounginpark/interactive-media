const palm=new Path2D('M-43 -28 Q-26 -12 -34 9 L-28 22 Q-5 20 34 13 Q43 5 28 -7 L-9 -37 Z');
const sleeve=new Path2D('M-160 -170 L-70 -170 L-4 -44 L-54 -17 Z');
const cuff=new Path2D('M-55 -21 L-6 -47 L2 -32 L-46 -8 Z');

export function puppetHand(){
  let reading,lastSeen=0,lastTime=0;
  const pose={x:0,y:0,tilt:0,curls:[0,0,0,0,0]};
  function track(hand){
    if(hand){reading=hand;lastSeen=performance.now()}
    else if(hand===undefined)reading=null;
  }
  function update(now,state,held){
    const hand=now-lastSeen<150?reading:null;
    const smooth=1-Math.exp(-(now-lastTime)/55);
    lastTime=now;
    const approach=(a,b)=>a+(b-a)*smooth;
    const lift=held?1:0;
    pose.x=approach(pose.x,hand?(hand.x-.5)*114:Math.sin(state.phase*.5)*4);
    pose.y=approach(pose.y,hand?(hand.y-.5)*56:Math.sin(state.phase)*3-19*lift);
    pose.tilt=approach(pose.tilt,hand?hand.tilt*.48:-.16*lift);
    for(let i=0;i<5;i++){
      const curl=hand?hand.curls[i]:held?.94:.19+.14*Math.sin(state.phase+i*1.6);
      pose.curls[i]=approach(pose.curls[i],curl);
    }
  }

  // Attach the threads in actor space, but keep the wrist above the runner
  // even when the camera follows a jump.
  function draw(g,height,handX,handY,forest){
    const actor=g.getTransform(),scale=g.canvas.width/960;
    const knots=[[-6,-height*.23],[0,-height*.54],[handX,handY],[0,-height*.94]]
      .map(([x,y])=>actor.transformPoint({x,y}));
    g.save();
    g.setTransform(scale,0,0,scale,0,0);
    g.translate(320+pose.x,112+pose.y);
    g.rotate(pose.tilt);
    const local=g.getTransform().inverse();
    const ink=forest?'#30355c':'#090909',rim=forest?'#ede2c4':'#eee';
    g.lineJoin=g.lineCap='round';
    const fingers=[];
    for(let i=0;i<4;i++){
      const curl=pose.curls[4-i],length=[35,46,51,46][i];
      const x=-27+i*19,y=16-i*3;
      const middleX=x+(i-1)*5+curl*8,middleY=y+length*(.58-.28*curl);
      const tipX=middleX-3-17*curl,tipY=middleY+length*(.42-.58*curl);
      const finger=new Path2D();
      finger.moveTo(x,y-6);finger.lineTo(middleX,middleY);finger.lineTo(tipX,tipY);
      fingers.push(finger);
      const end=local.transformPoint(knots[i]);
      g.beginPath();g.moveTo(tipX,tipY);
      const sag=(1-curl)*7;
      g.quadraticCurveTo((tipX+end.x)/2-sag,(tipY+end.y)/2+sag,end.x,end.y);
      g.strokeStyle=rim;g.lineWidth=3.1;g.globalAlpha=.52;g.stroke();
      g.strokeStyle=ink;g.lineWidth=1.65;g.globalAlpha=.95;g.stroke();
    }
    g.globalAlpha=1;
    function shape(path,color,edge){
      g.strokeStyle=edge;g.lineWidth=3;g.stroke(path);
      g.fillStyle=color;g.fill(path);
    }
    function finger(path,width){
      g.strokeStyle=rim;g.lineWidth=width+2.5;g.stroke(path);
      g.strokeStyle=ink;g.lineWidth=width;g.stroke(path);
    }
    shape(sleeve,ink,rim);
    fingers.forEach((path,i)=>finger(path,i?12:10));
    shape(palm,ink,rim);
    const thumb=new Path2D(),bend=pose.curls[0];
    thumb.moveTo(-28,5);thumb.quadraticCurveTo(-52,14,-43+24*bend,36-13*bend);
    finger(thumb,13);
    shape(cuff,rim,ink);
    g.fillStyle=ink;g.beginPath();g.arc(-39,-21,3,0,Math.PI*2);g.fill();
    g.restore();
  }
  return {track,update,draw};
}
