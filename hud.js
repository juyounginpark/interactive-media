const clock=document.querySelector('#run-clock');
const digits=clock.querySelectorAll('path');
const segments=[
  'M2 0h12l-2 2H4Z','M15 1v11l-2-2V3Z','M15 14v11l-2-2v-7Z',
  'M2 26l2-2h8l2 2Z','M1 14l2 2v7l-2 2Z','M1 1l2 2v7l-2 2Z','M2 13l2-1h8l2 1-2 1H4Z'
];
const numerals=['012345','12','01643','01623','5612','05623','056432','012','0123456','012356']
  .map(keys=>Array.from(keys,key=>segments[key]).join(''));

export const runSeconds=100;
export function showTime(remaining){
  const value=String(Math.ceil(Math.max(0,Math.min(runSeconds,remaining)))).padStart(2,'0');
  if(clock.getAttribute('aria-label')===value)return;
  clock.setAttribute('aria-label',value);
  // A seven-segment 1 uses only the right edge of its cell.
  const center=(3-value.length)*9-(value.startsWith('1')?6:0);
  digits.forEach((digit,i)=>{
    digit.setAttribute('transform','translate('+(i*18+center)+' 0)');
    digit.setAttribute('d',numerals[value[i]]??'');
  });
}

// Local opponents are ranked by the same won amounts as the player.
const rivals=[
  [50,'김영수 사원'],[90,'임수진 선임사원'],[120,'이정희 주임'],[200,'박성호 대리'],
  [260,'조현정 선임대리'],[320,'최미경 과장'],[480,'정상훈 차장'],[580,'안경호 부장대우'],
  [700,'강은숙 부장'],[820,'서영진 이사대우'],[950,'한동철 이사'],[1100,'송혜진 상무보'],
  [1250,'윤미영 상무'],[1600,'오재호 전무'],[2100,'배정호 부사장'],[2500,'한명숙 수석부사장'],
  [3000,'이광수 사장'],[3600,'신경숙 대표이사'],[4300,'권정임 부회장'],[5000,'장기철 회장']
];
const panel=document.querySelector('#standings');
const score=panel.querySelector('output span');
const portrait=panel.querySelector('#portrait');
const rivalName=panel.querySelector('#rival-name');
const record=panel.querySelector('#record');
const gap=panel.querySelector('#gap');
const progress=panel.querySelector('#progress');
const burst=panel.querySelector('#overtake');
const avatarColor=i=>['#949ca3','#85858e','#a5a096','#717c87'][i%4];
const format=value=>value.toLocaleString('ko-KR');
let previousScore,passed=0;
function celebrate(count,place){
  burst.querySelector('small').textContent=count>1?count+'명 추월':rivals[passed][1]+' 추월';
  burst.querySelector('b').textContent=place;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  burst.getAnimations().forEach(animation=>animation.cancel());
  burst.animate(reduced?[{opacity:1},{opacity:1}]:[
    {opacity:0,transform:'translateY(-.4em)'},
    {opacity:1,transform:'none',offset:.14},
    {opacity:1,transform:'none',offset:.8},
    {opacity:0,transform:'none'}
  ],{duration:1900,easing:'ease-out'});
}

export function showScore(amount,blend){
  panel.style.opacity=1-blend;
  if(amount===previousScore)return;
  if(amount<previousScore)burst.getAnimations().forEach(a=>a.cancel());
  previousScore=amount;
  score.textContent=format(amount);
  const next=rivals.findIndex(([target])=>amount<=target);
  const first=next===-1;
  const count=first?rivals.length:next;
  const [target,name]=rivals[first?count-1:count];
  const tie=target===amount;
  const place=rivals.length+1-count-(tie?1:0);
  if(count>passed)celebrate(count-passed,(tie?'공동 ':'')+place+'위');
  passed=count;
  portrait.style.backgroundColor=avatarColor(first?count-1:count);
  rivalName.textContent=name;
  record.textContent=format(target)+'원';
  gap.textContent=tie?'동점':first?'1위 · '+format(amount-target)+'원 앞섬':format(target-amount)+'원 차';
  const from=passed?rivals[passed-1][0]:0;
  progress.style.transform='scaleX('+(first?1:(amount-from)/(target-from))+')';
}

export function showResults(amount){
  const board=document.querySelector('#leaderboard');
  const player=[amount,'나'];
  const entries=[player,...rivals].sort((a,b)=>b[0]-a[0]);
  const index=entries.indexOf(player);
  const rowsPerColumn=Math.ceil(entries.length/2);
  board.style.setProperty('--rows',rowsPerColumn);
  board.style.setProperty('--focus-column',index<rowsPerColumn?'25%':'75%');
  board.style.setProperty('--focus-row',100*(index%rowsPerColumn+.5)/rowsPerColumn+'%');
  board.style.setProperty('--focus-list',100*(index+.5)/entries.length+'%');
  document.querySelector('#ending-score span').textContent=format(amount);
  let place=0;
  const rows=entries.map((entry,i)=>{
    const [value,name]=entry;
    if(value!==entries[i-1]?.[0])place=i+1;
    const tied=place!==i+1||entries[i+1]?.[0]===value;
    const label=(tied?'공동 ':'')+place+'위';
    const row=document.createElement('li');
    const avatar=portrait.cloneNode(true);
    avatar.removeAttribute('id');
    avatar.style.backgroundColor=entry===player?'#fff':avatarColor(rivals.indexOf(entry));
    if(entry===player){
      row.className='me';
      document.querySelector('#ending-rank').textContent='내 순위 '+label+' / '+entries.length+'명';
    }
    const position=document.createElement('span');
    position.textContent=label;
    const total=document.createElement('span');
    total.textContent=format(value)+'원';
    row.append(position,avatar,name,total);
    return row;
  });
  board.replaceChildren(...rows);
}

export function resetScore(){
  burst.getAnimations().forEach(animation=>animation.cancel());
  showScore(0,0);
  showTime(runSeconds);
}
