// A classic worker lets MediaPipe load its WASM glue with importScripts.
const assets = new URL('./vendor/eye-tracker/', self.location.href);
const eyeHoldMs = 1000;
let face, hands, closedSince = null;
let lastWrist;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

function puppetPose(points,joints){
  const palm=distance(joints[0],joints[9])||1;
  const clamp=v=>Math.max(0,Math.min(1,v));
  const curls=[4,8,12,16,20].map(tip=>tip===4
    ? clamp(1.5-distance(joints[4],joints[17])/palm)
    : clamp((1.65-distance(joints[tip],joints[0])/palm)*1.3));
  const wrist=points[0],middle=points[9];
  return {x:1-(wrist.x+middle.x)/2,y:(wrist.y+middle.y)/2,
    tilt:(wrist.x-middle.x)/(Math.hypot(wrist.x-middle.x,wrist.y-middle.y)||1),curls};
}

function isFist(joints) {
  let extended = 0;
  const curled = [5, 9, 13, 17].every(base => {
    const knuckle = joints[base], middle = joints[base+1], tip = joints[base+3];
    const a = distance(knuckle, middle), b = distance(middle, tip);
    if (a*b === 0) return false;
    const c = distance(knuckle, tip);
    const cosine = (a*a+b*b-c*c)/(2*a*b);
    if (cosine < -.72) extended++;
    return cosine > -.22 || distance(tip, joints[0]) < distance(middle, joints[0]);
  });
  return curled && extended < 4;
}

self.onmessage = async ({data}) => {
  try {
    if (data.type === 'init') {
      const {FaceLandmarker, HandLandmarker, FilesetResolver} = await import(new URL('vision.js', assets));
      const files = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href);
      const options = name => ({baseOptions:{modelAssetPath:new URL(name+'.task', assets).href}, runningMode:'VIDEO'});
      face = await FaceLandmarker.createFromOptions(files, {...options('face'), numFaces:1, outputFaceBlendshapes:true});
      hands = await HandLandmarker.createFromOptions(files, {...options('hand'), numHands:2});
      self.postMessage({type:'ready'});
      return;
    }
    if (data.type === 'reset') { closedSince = null; lastWrist=null; return; }
    const result = face.detectForVideo(data.frame, data.time);
    const blinks = result.faceBlendshapes[0]?.categories.filter(s => ['eyeBlinkLeft','eyeBlinkRight'].includes(s.categoryName));
    if (blinks?.length !== 2 || blinks.some(s => s.score < .28)) closedSince = null;
    else if (blinks.every(s => s.score > .48)) closedSince ??= data.time;
    const closed = closedSince !== null && data.time - closedSince >= eyeHoldMs;
    const {landmarks,worldLandmarks}=hands.detectForVideo(data.frame,data.time);
    const fists=worldLandmarks.map(isFist);
    // Prefer the jumping hand, then stay with the same wrist if detection order flips.
    let index=0;
    if(landmarks.length===2){
      if(fists[0]!==fists[1])index=fists[1]?1:0;
      else if(lastWrist&&distance(landmarks[1][0],lastWrist)<distance(landmarks[0][0],lastWrist))index=1;
    }
    lastWrist=landmarks[index]?.[0];
    const hand=lastWrist?puppetPose(landmarks[index],worldLandmarks[index]):null;
    self.postMessage({type:'reading', closed, fist:fists.some(Boolean), handVisible:!!hand, hand, generation:data.generation});
  } catch (error) {
    self.postMessage({type:'failed', message:String(error)});
  } finally { data.frame?.close(); }
};
