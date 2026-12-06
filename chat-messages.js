// Each notification has one lifetime and a counterpart at the same point in the forest.
const messages=[
  [['윤 팀장','오늘 안에 검토 부탁해요. 수정할 부분은 빨간색으로 표시해 주세요.'],['사서 선생님','같이 그림책 볼래? 네가 좋아하던 여우가 나와.']],
  [['박 대리','회의실 좀요.'],['옆집 이모','여기 앉아!']],
  [['정 과장','자료 한 부 더 뽑아 줘요.'],['단짝 민지','네 몫의 색종이도 챙겼어.']],
  [['김 부장','퇴근 전에 잠깐 봅시다.'],['할머니','집에 오면 수박 먹자.']],
  [['박 대리','파일 어디까지 됐어요? 거래처에서 아까부터 기다리고 있어서요.'],['단짝 민지','큰 나무 밑에 돗자리 폈어. 놀다 오면 옆에 누워!']],
  [['윤 팀장','수정한 표 다시 보내 줘요.'],['미술 선생님','네가 고른 색이 참 좋다.']],
  [['정 과장','점심 회의 참석 가능하죠?'],['옆집 이모','김밥 한 줄 더 먹을래?']],
  [['김 부장','내일 아침 보고 부탁해요.'],['할아버지','내일 도토리 주우러 가자.']],
  [['박 대리','제 자료도 같이 정리해 줘요.'],['짝꿍 준호','무거운 쪽은 내가 들게.']],
  [['윤 팀장','이것부터요.'],['할머니','천천히 오렴.']],
  [['정 과장','빠진 항목 다시 확인해요.'],['짝꿍 준호','하나 빠져도 괜찮아.']],
  [['김 부장','단체 사진 찍게 모이세요.'],['담임 선생님','너도 와야 사진을 찍지.']],
  [['윤 팀장','제목이 너무 깁니다. 한 줄로 줄여 주세요.'],['사서 선생님','네가 쓴 동화에는 어떤 제목을 붙일까?']],
  [['박 대리','창가 자리 맡아 주실래요? 손님 오신대요.'],['단짝 민지','창가로 와. 무지개 떴어!']],
  [['정 과장','영수증 모서리 맞춰서 붙여 주세요.'],['미술 선생님','삐뚤게 붙인 집이 꼭 춤추는 것 같네.']],
  [['김 부장','도착하면 바로 전화 주세요.'],['할머니','도착했니? 손부터 녹이렴.']],
  [['윤 팀장','파란색으로 통일해 주세요.'],['미술 선생님','하늘을 분홍으로 칠했네. 저녁 하늘이야?']],
  [['박 대리','제 우산도 입구에 좀 갖다 놔 주세요.'],['짝꿍 준호','우산 이쪽으로 기울일게. 붙어 와.']],
  [['정 과장','일정표 빈칸에 미팅 하나 넣죠.'],['할아버지','오후엔 약속 없다. 물수제비 뜨러 갈까?']],
  [['김 부장','엘리베이터 잡고 계세요.'],['옆집 이모','천천히 와. 문 잡고 있을게.']],
  [['윤 팀장','표 안의 숫자, 한 번씩 소리 내서 읽어 보세요.'],['할아버지','매미 몇 마리인지 눈 감고 들어 볼까?']],
  [['박 대리','명찰 하나만 대신 받아 주세요.'],['담임 선생님','네 이름표에 네가 좋아하는 별도 그려 뒀어.']],
  [['정 과장','첨부가 빠졌네요. 다시요.'],['사서 선생님','책 사이에서 네 책갈피 찾았어. 맡아 둘게.']],
  [['김 부장','점심은 빨리 나오는 걸로 하죠.'],['할머니','누룽지 뜸 들이는 중이야. 고소한 냄새 나지?']],
  [['윤 팀장','결재 순서 바뀌었어요. 첫 장부터 다시 올려요.'],['단짝 민지','우리 순서 바꾸자. 네가 먼저 미끄럼틀 타!']],
  [['박 대리','택배 오면 제 책상 밑에 밀어 넣어 주세요.'],['옆집 이모','네 이름으로 편지 왔네. 직접 뜯어 볼래?']],
  [['정 과장','이 도장 말고 빨간 도장으로요.'],['미술 선생님','손가락에 물감 찍어서 앵두를 달아 주자.']],
  [['김 부장','마이크 켜세요. 지금 발표 순서예요.'],['담임 선생님','하고 싶은 말이 생기면 그때 손들어도 돼.']],
  [['윤 팀장','회의록엔 결정된 내용만 남겨 주세요.'],['사서 선생님','이야기 끝에 네 상상을 한 줄 더 적어 볼래?']],
  [['박 대리','복사기 앞이시면 제 원본도 챙겨 주세요.'],['짝꿍 준호','네 그림 떨어졌더라. 안 구겨지게 들고 있어.']],
  [['정 과장','발표 시간 넘었어요. 결론부터요.'],['할아버지','그래서 그 개구리는 어디로 갔니? 마저 들려줘.']],
  [['김 부장','자리는 직급 순으로 붙여 주세요.'],['단짝 민지','내 옆이 비었어. 같이 앉자.']],
  [['윤 팀장','지난번 양식 그대로 써 주세요.'],['미술 선생님','오늘은 종이를 세로로 돌려 그려 볼까?']],
  [['박 대리','커피 주문 마감해요. 지금 고르세요.'],['옆집 이모','유자차랑 보리차 있어. 한 모금씩 맛볼래?']],
  [['정 과장','이 상자들 창고까지 옮겨 주세요.'],['짝꿍 준호','둘이 들자. 하나, 둘!']],
  [['김 부장','주말 행사 참석 여부 오늘 알려 주세요.'],['할머니','토요일에 와도 좋고, 다음 장날에 와도 좋고.']],
  [['윤 팀장','본문이 길어요. 가운데 문단은 접어 두죠.'],['사서 선생님','긴 이야기는 책갈피 끼워 뒀다가 이어 읽자.']],
  [['박 대리','케이블 어디 뒀죠? 회의 곧 시작해요.'],['할아버지','연줄 엉켰구나. 끝부터 같이 풀어 보자.']],
  [['정 과장','봉투는 한 장씩 정확히 세세요.'],['옆집 이모','봉투에 귤 하나 더 넣었다. 길에서 먹어.']],
  [['김 부장','앞줄부터 빈자리 없이 채워 주세요.'],['담임 선생님','뒤에서도 보이니? 키 작은 친구는 앞으로 와.']],
  [['윤 팀장','노란 표시만 먼저 처리해 주세요.'],['단짝 민지','노란 잎만 따라가면 내 비밀 기지가 나와.']],
  [['박 대리','프린터 용지 다 썼어요. 새 묶음 좀요.'],['미술 선생님','종이가 한 장 남았네. 크게 종이배를 접자.']],
  [['정 과장','새 파일명엔 날짜 꼭 붙이세요.'],['할아버지','오늘 주운 돌에 날짜 써 놓을까?']],
  [['김 부장','문 닫고 들어오세요. 회의 중입니다.'],['옆집 이모','문 열어 놨어. 비 피하고 가.']],
  [['윤 팀장','이 페이지 빼고 다시 묶어 주세요.'],['사서 선생님','빠진 쪽을 찾았네. 이제 여우가 어디 갔는지 알겠다!']],
  [['박 대리','식사 중이세요? 답 하나만 부탁해요.'],['할머니','입 안에 든 거 다 먹고 얘기해. 기다릴게.']],
  [['정 과장','통로에 놓인 짐부터 치워 주세요.'],['짝꿍 준호','저 나뭇가지 내가 들게. 그사이 지나가!']],
  [['김 부장','오늘 사진에 빠진 분은 따로 명단 주세요.'],['담임 선생님','사진 한 장 더 찍자. 이번엔 다 모였네.']],
  [['윤 팀장','숫자 바뀌었어요. 그래프도 고쳐 주세요.'],['미술 선생님','선이 번졌네. 그 자리에 구름을 그려 볼까?']],
  [['박 대리','제 충전기 잠깐 찾으러 가 주실래요?'],['단짝 민지','손전등 하나면 돼. 둘이 같이 비추자.']],
  [['정 과장','초 단위는 빼고 분 단위로 적으세요.'],['할아버지','해가 저 나무에 닿을 때까진 더 놀아도 돼.']],
  [['김 부장','오늘 실적 한 줄씩 보내세요.'],['할머니','오늘 제일 웃겼던 거 하나만 들려줄래?']],
  [['윤 팀장','의견 있으면 지금 말씀하세요. 곧 닫습니다.'],['담임 선생님','나중에 생각나면 쪽지로 줘도 좋아.']],
  [['박 대리','서랍 열쇠 아직 갖고 계세요?'],['사서 선생님','책 속 작은 열쇠 봤니? 다음 장을 열어 봐.']],
  [['정 과장','포장은 같은 색 끈으로 묶어 주세요.'],['단짝 민지','내 빨간 실이랑 네 파란 실, 같이 꼬아 보자.']],
  [['김 부장','퇴근하셨어요? 마지막으로 하나만요.'],['할머니','불 끄고 누웠니? 잘 자, 우리 강아지.']],
  [['윤 팀장','버튼 누르기 전에 제 확인부터 받으세요.'],['미술 선생님','이번 판화는 네 손으로 꾹 눌러 볼래?']],
  [['박 대리','먼저 가서 대기 번호 좀 뽑아 주세요.'],['옆집 이모','그네 네 차례야. 뒤에서 살짝 밀어 줄까?']],
  [['정 과장','이번 장은 여백이 너무 많네요.'],['짝꿍 준호','여기 비워 뒀어. 네 딱지도 그려 넣어!']],
  [['김 부장','다들 읽으셨으면 확인 표시 부탁합니다.'],['할아버지','반딧불이 보이면 말 대신 내 손을 꼭 잡아.']]
];
const lifetime=15,capacity=8;
const portraitNames=['윤 팀장','박 대리','정 과장','김 부장','사서 선생님','옆집 이모','단짝 민지','할머니','미술 선생님','할아버지','짝꿍 준호','담임 선생님'];
const randomBetween=(low,high)=>low+Math.random()*(high-low);
function setSender(face,[sender,text]){
  const portrait=portraitNames.indexOf(sender);
  face.querySelector('.chat-avatar').style.backgroundPosition=(portrait%4)*100/3+'% '+Math.floor(portrait/4)*50+'%';
  face.querySelector('strong').textContent=sender;
  face.querySelector('.chat-bubble span').textContent=text;
}

function makeFace(message,theme,color){
  const face=document.createElement('div');
  face.className='chat-face '+theme;
  const avatar=document.createElement('span');
  avatar.className='chat-avatar';avatar.setAttribute('aria-hidden','true');
  const bubble=document.createElement('div');bubble.className='chat-bubble';
  bubble.style.setProperty('--paper','url("assets/finished/chat/paper-'+color+'.webp")');
  const name=document.createElement('strong');
  const body=document.createElement('span');
  bubble.append(name,body);face.append(avatar,bubble);
  setSender(face,message);
  return face;
}

function createFlood(container,nextMessage){
  const flyers=[];
  let nextBeat=0,spread=Math.random();
  return function rise(elapsed,beats,deliver){
    container.hidden=false;
    const height=container.clientHeight;
    if(deliver && nextBeat<=beats){
      const face=makeFace(nextMessage()[0],'city',Math.floor(Math.random()*capacity));
      face.classList.add('flood-flyer');
      spread=(spread+.618+randomBetween(-.11,.11))%1;
      face.style.left=(spread*100)+'%';
      face.style.setProperty('--anchor',(-spread*100)+'%');
      container.append(face);
      flyers.push({face,born:elapsed,firstBeat:beats,speed:randomBetween(.22,.43),
        drift:randomBetween(-19,19),tilt:randomBetween(-4.5,4.5)});
      nextBeat=beats+randomBetween(.85,1.15);
    }
    for(let i=flyers.length-1;i>=0;i--){
      const f=flyers[i],age=elapsed-f.born;
      const dy=height*f.speed*(age+.13*(beats-f.firstBeat));
      if(dy>height+160){f.face.remove();flyers.splice(i,1);continue}
      f.face.style.transform='translate(var(--anchor)) translate3d('+age*f.drift+'px,'+(-dy)+'px,0) rotate('+f.tilt+'deg)';
    }
  };
}

// Each strip recycles its offscreen paper cards while its own offset keeps the edges staggered.
function createSurge(container,nextMessage){
  let strips=[],layout='';
  return function scroll(elapsed){
    const width=container.clientWidth,height=container.clientHeight;
    const columns=Math.max(1,Math.round(width/Math.min(360,Math.max(225,width*.28))));
    const pitch=Math.ceil(Math.max(50,Math.min(86,width*.053)));
    const rows=Math.ceil(height/pitch)+3;
    const key=[columns,pitch,rows].join('/');
    if(key!==layout){
      for(const {strip} of strips)strip.remove();
      layout=key;
      strips=Array.from({length:columns},(_,i)=>{
        const strip=document.createElement('div');
        strip.className='flood-strip';
        strip.style.left=(100*i/columns)+'%';
        strip.style.width=(100/columns)+'%';
        strip.style.setProperty('--pitch',pitch+'px');
        for(let j=0;j<rows;j++){
          strip.append(makeFace(nextMessage()[0],'city',Math.floor(Math.random()*capacity)));
        }
        container.append(strip);
        return {strip,speed:randomBetween(.78,1.04),delay:(i*.17)%.48,first:0};
      });
    }
    for(const lane of strips){
      const distance=Math.max(0,elapsed-lane.delay)*height*lane.speed;
      const first=Math.max(0,Math.floor((distance-height)/pitch)-1);
      while(lane.first<first){
        const face=lane.strip.firstElementChild;
        lane.strip.append(face);
        setSender(face,nextMessage()[0]);
        lane.first++;
      }
      lane.strip.style.transform='translateY('+(-distance+first*pitch)+'px)';
    }
  };
}

// Integrate ticks/second: 1 before the finale, 1→2 during the stack, then 2→9 during the flood.
export function chatBeatAt(time,wallStart,floodStart,endTime){
  if(time<=wallStart)return time;
  const stackSeconds=floodStart-wallStart;
  if(time<floodStart){
    const t=time-wallStart;
    return wallStart+t+.5*t*t/stackSeconds;
  }
  const t=Math.min(time,endTime)-floodStart;
  return wallStart+1.5*stackSeconds+t*(2+7/3*(t/(endTime-floodStart))**2);
}

export function createChat(feed,onArrive,wallStart,flood,floodStart,surgeStart){
  const entries=[];
  let deck=[],previousMessage,untilNext=5,previousTime=0,inBurst=0,previousBlend=-1;
  const rise=createFlood(flood,nextMessage);
  const surge=createSurge(flood,nextMessage);
  const floodBeat=wallStart+1.5*(floodStart-wallStart);
  let previousBeat=0;
  let nextRushSound=floodStart;
  function nextMessage(){
    if(!deck.length){
      deck=messages.slice();
      for(let i=deck.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [deck[i],deck[j]]=[deck[j],deck[i]];
      }
      if(deck.at(-1)===previousMessage)[deck[0],deck[deck.length-1]]=[deck.at(-1),deck[0]];
    }
    const pair=deck.pop();previousMessage=pair;
    return pair;
  }
  function deliver(time,forest){
    const pair=nextMessage();
    const row=document.createElement('div');row.className='chat-row';
    const clip=document.createElement('div');clip.className='chat-clip';
    const card=document.createElement('div');card.className='chat-card';
    const faces=[makeFace(pair[0],'city',inBurst),makeFace(pair[1],'forest',(inBurst+4)%capacity)];
    faces[0].ariaHidden=String(forest);faces[1].ariaHidden=String(!forest);
    card.append(...faces);clip.append(card);row.append(clip);feed.append(row);
    entries.push({row,faces,born:time});
    onArrive?.(forest);
    inBurst=(inBurst+1)%capacity;
  }
  return function update(time,blend,weather,beat){
    // Use the smoothed weather weights so an interval already in progress also speeds up.
    if(time>=floodStart){
      const elapsed=time-floodStart;
      if(!feed.hidden){
        feed.style.opacity=String(Math.max(0,1-elapsed/.35));
        if(elapsed>=.35){feed.hidden=true;feed.replaceChildren();entries.length=0}
      }
      rise(elapsed,beat-floodBeat,time<surgeStart);
      if(time>=surgeStart)surge(time-surgeStart);
      if(time>=nextRushSound){onArrive?.(false);nextRushSound=time+4}
      return;
    }
    const rush=time>=wallStart;
    const rate=rush?1:1+.65*weather.overcast+1.35*weather.night;
    if(rush&&previousTime<wallStart)untilNext=0;
    else untilNext-=rush?beat-previousBeat:(time-previousTime)*rate;
    previousBeat=beat;
    previousTime=time;
    const forest=blend>=.5;
    if(blend!==previousBlend){
      feed.style.setProperty('--forest-chat',String(blend));
      if(forest!==(previousBlend>=.5)){
        for(const {faces} of entries){
          faces[0].ariaHidden=String(forest);faces[1].ariaHidden=String(!forest);
        }
      }
      previousBlend=blend;
    }
    while(entries.length && time-entries[0].born>=lifetime)entries.shift().row.remove();
    if(untilNext<=0 && (rush||entries.length<capacity)){
      if(entries.length===capacity)entries.shift().row.remove();
      deliver(time,forest);
      untilNext=rush?randomBetween(.30,.48):inBurst?randomBetween(3.7,4.7):randomBetween(11,15);
    }
    for(const {row,born} of entries){
      const age=time-born;
      const progress=Math.min(1,age/.34,(lifetime-age)/.35);
      if(progress<1||row.style.getPropertyValue('--open')!=='1'){
        const open=1-(1-progress)**3;
        row.style.setProperty('--open',String(open));
        row.style.gridTemplateRows=open+'fr';
      }
    }
  };
}
