// The recordings keep their native tempos and advance on the shared game clock.
export const mix = {master:.80, music:.42, ambience:.47, effects:.65, duck:.52, chatGap:2, cityChatGap:4};
const loops=['city-score','forest-score','wall-pulse','rain','heavy-rain','downpour','forest-air'];
const introCues=['alarm','door','canopy'];
const cues=[...introCues,'city-jump','forest-jump','city-land','forest-land','won-10','won-50','won-100','won-500',
  'city-chat','forest-chat','forest-entry','city-entry','impact','wall-warning','wall-clear','city-clock','forest-clock','clock-tick'];

export function createSound(state, wallStart, rainStrength, button){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio){button.hidden=true;return {wake(){},unlock(){},update(){},seek(){},play(){},finish(){},restart(){}}}
  const files=new Map(), buffers=new Map(), voices=new Map(), active=new Set();
  const warned=new WeakSet();
  let ctx, program, music, cityTone, air, fx, output, loading, loopsReady=false, lastChat=-Infinity, quietUntil=0;
  let previousTime=state.time, previousDistance=state.distance, weather={overcast:0,night:0};
  let forestAudible=state.themeBlend>=.5;
  let lastTick=0;
  let muted=false, ended=false;
  try{muted=localStorage.getItem('blink-muted')==='yes'}catch{}
  const url=id=>new URL(introCues.includes(id)?'./assets/intro/'+id+'.wav':'./assets/finished/audio/'+id+'.ogg',import.meta.url);
  // Fetch before interaction so the first jump can play during loop decoding.
  for(const id of [...cues,...loops]){
    const data=fetch(url(id)).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()})
      .catch(err=>{console.warn('BLINK audio',id,err);return null});
    files.set(id,data);
  }
  function label(){
    const audible=!!ctx&&!muted;
    button.textContent=audible?'소리 끄기':'소리 켜기';
    button.setAttribute('aria-pressed',String(audible));
  }
  function bus(parent,volume){
    const g=ctx.createGain();g.gain.value=volume;g.connect(parent);return g;
  }
  function weights(){
    const outside=state.home?Math.min(1,Math.max(0,(state.distance-state.home.exitAt+20)/100)):1;
    const angle=state.themeBlend*Math.PI/2;
    const city=state.themeBlend===1?0:Math.cos(angle), forest=Math.sin(angle);
    const {overcast,night}=weather;
    const finale=Math.PI/2*Math.min(1,Math.max(0,(state.time-wallStart)/3));
    return [city*Math.cos(finale)*outside,forest,city*Math.sin(finale),
      (.16+.56*outside)*city*(1-overcast)*rainStrength,.93*city*(overcast-night)*rainStrength,1.14*city*night*rainStrength,forest];
  }
  function stopLoops(){
    for(const {source,gain} of voices.values()){source.stop();source.disconnect();gain.disconnect()}
    voices.clear();
  }
  function startLoops(){
    if(ended||!ctx||ctx.state!=='running'||muted||document.hidden||voices.size||!loopsReady)return;
    const start=ctx.currentTime+.025, levels=weights();
    loops.forEach((id,i)=>{
      const buffer=buffers.get(id);
      if(!buffer)return;
      const parent=id==='city-score'?cityTone:(id==='forest-score'||id==='wall-pulse')?music:air;
      const source=ctx.createBufferSource(),gain=bus(parent,levels[i]);
      source.buffer=buffer;source.loop=true;source.connect(gain);
      const elapsed=id==='wall-pulse'?((state.time-wallStart)%buffer.duration+buffer.duration)%buffer.duration:state.time;
      source.start(start,(elapsed+.025)%buffer.duration);
      voices.set(id,{source,gain,level:levels[i]});
    });
  }
  function initialize(){
    ctx=new Audio();
    const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-8;limiter.ratio.value=4;
    limiter.connect(ctx.destination);output=bus(limiter,mix.master);program=bus(output,1);
    music=bus(program,mix.music);air=bus(program,mix.ambience);fx=bus(output,mix.effects);
    cityTone=ctx.createBiquadFilter();cityTone.type='highshelf';cityTone.frequency.value=2600;
    cityTone.gain.value=-weather.overcast-1.5*weather.night;cityTone.connect(music);
    loading=new Map();
    for(const [id,file] of files){
      loading.set(id,file.then(async data=>{
        if(data)buffers.set(id,await ctx.decodeAudioData(data));
      }).catch(err=>console.warn('BLINK audio decode',id,err)));
    }
    files.clear();
    Promise.all(loops.map(id=>loading.get(id))).then(()=>{loopsReady=true;startLoops()});
    ctx.onstatechange=startLoops;
  }
  function unlock(){
    if(ended||muted||document.hidden)return;
    if(!ctx)initialize();
    if(ctx.state!=='running')ctx.resume().then(startLoops).catch(()=>{});
    else startLoops();
    label();
  }
  function play(id){
    if(ended||!ctx||muted||document.hidden||!loading.has(id))return;
    const chat=id.endsWith('-chat'), priority=id==='wall-warning'||id.endsWith('-clock')||id==='impact';
    if(chat){
      const gap=id==='city-chat'?mix.cityChatGap:mix.chatGap;
      if(state.time-lastChat<gap||state.time<quietUntil)return;
      lastChat=state.time;
    }
    if(priority)quietUntil=state.time+.8;
    const at=performance.now(), run=state;
    const emit=()=>{
      if(ended||run!==state||muted||document.hidden||ctx.state!=='running'||!buffers.has(id)||performance.now()-at>400)return;
      if(priority){
        const p=program.gain,now=ctx.currentTime;
        if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(now);
        else{const level=p.value;p.cancelScheduledValues(now);p.setValueAtTime(level,now)}
        p.linearRampToValueAtTime(mix.duck,now+.025);
        p.setValueAtTime(mix.duck,now+.16);p.linearRampToValueAtTime(1,now+.56);
      }
      const source=ctx.createBufferSource();
      const volume=id==='clock-tick' ? .26 : id==='city-chat' ? .30 : chat ? .40 : priority ? .86 : id.startsWith('won-') ? .61 : .56;
      const gain=bus(fx,volume);
      source.buffer=buffers.get(id);source.connect(gain);active.add(source);
      source.onended=()=>{source.disconnect();gain.disconnect();active.delete(source)};
      source.start();
    };
    if(buffers.has(id)&&ctx.state==='running')emit();
    else Promise.all([loading.get(id),ctx.resume()]).then(emit).catch(()=>{});
  }
  function update(nextWeather,beat){
    const tick=Math.floor(beat);
    if(tick>lastTick)play('clock-tick');
    lastTick=tick;
    if(cityTone&&(weather.overcast!==nextWeather.overcast||weather.night!==nextWeather.night)){
      cityTone.gain.setTargetAtTime(-nextWeather.overcast-1.5*nextWeather.night,ctx.currentTime,.04);
    }
    weather=nextWeather;
    if(!forestAudible&&state.themeBlend>=.56){forestAudible=true;play('forest-entry')}
    else if(forestAudible&&state.themeBlend<=.44){forestAudible=false;play('city-entry')}
    if(state.time>=wallStart&&previousTime<wallStart)play(state.target?'forest-clock':'city-clock');
    for(const o of state.objects){
      if(o.collisionType!=='wall')continue;
      if(!state.target&&!warned.has(o)&&state.distance>=o.warningAt&&state.distance<o.entry&&
         (!o.joinedWall||o.entry===state.obstacleRoute.firstWallEntry)){
        warned.add(o);play('wall-warning');
      }
      if(!o.joinedWall&&state.target&&o.impactAt===null&&previousDistance<o.exit&&state.distance>=o.exit)play('wall-clear');
    }
    previousTime=state.time;previousDistance=state.distance;
    if(!voices.size)return;
    const levels=weights();
    loops.forEach((id,i)=>{
      const voice=voices.get(id);
      if(voice&&levels[i]!==voice.level){
        voice.gain.gain.setTargetAtTime(levels[i],ctx.currentTime,.018);voice.level=levels[i];
      }
    });
  }
  function pause(){
    stopLoops();
    for(const source of active)source.stop();
    if(ctx){program.gain.cancelScheduledValues(ctx.currentTime);program.gain.value=1;ctx.suspend().catch(()=>{})}
  }
  button.addEventListener('click',()=>{
    muted=!!ctx&&!muted;
    try{localStorage.setItem('blink-muted',muted?'yes':'no')}catch{}
    if(muted)pause();else unlock();
    label();document.querySelector('canvas').focus();
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)pause();else if(ctx&&!muted)unlock();
  });
  label();
  function finish(){ended=true;pause()}
  function seek(nextWeather,beat){
    previousDistance=state.distance;
    stopLoops();update(nextWeather,beat);startLoops();
  }
  function restart(nextState){
    state=nextState;ended=false;previousTime=previousDistance=quietUntil=lastTick=0;
    forestAudible=false;lastChat=-Infinity;weather={overcast:0,night:0};
    if(cityTone){cityTone.gain.cancelScheduledValues(ctx.currentTime);cityTone.gain.value=0}
    unlock();
  }
  async function wake(){
    unlock();
    if(!ctx||muted)return;
    try{await Promise.all([loading.get('alarm'),ctx.resume()]);play('alarm')}catch{}
  }
  return {wake,unlock,update,seek,play,finish,restart};
}
