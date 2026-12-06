# 종이 행성 산책

[웹에서 플레이](https://juyounginpark.github.io/interactive-media/) · [배포 실행 기록](https://github.com/juyounginpark/interactive-media/actions/workflows/pages.yml)

이 폴더에서 `python serve_game.py`를 실행한 뒤 브라우저에서 http://127.0.0.1:8765 를 연다. 별도 빌드나 패키지 설치는 필요 없다. 게임 화면을 클릭하면 키보드 포커스를 되찾는다.

성인이 도시 행성의 12시 지점에서 자동으로 걷는다. Z를 짧게 탭하면 12px, 0.5초간 누르면 187.5px, 1초간 누르면 최고 250px까지 오른다. 최대 점프는 올라가는 데 1초, 내려오는 데 1초가 걸린다. 0.5초 점프도 0.5초 만에 지면으로 돌아온다. Space를 누르는 동안 아이의 숲이 나타난다. 동전 길은 도시에서만 보이고 수집된다. 숲에서도 진행 거리는 흐르며, 도시로 돌아오면 모아 둔 금액이 다시 표시된다.

게임 오른쪽 아래에는 현재 실행 중인 버전이 표시된다. 게임 업데이트를 마칠 때 `python bump_version.py`를 한 번 실행하면 가운데 번호가 하나 올라간다(예: `v 0.0.1` → `v 0.1.1`).

오른쪽 위 **카메라 조작 켜기**를 누르고 웹캠 사용을 허용한다. 두 눈을 연속으로 1초 이상 감으면 숲 전환이 시작되고, 한쪽 눈이라도 뜨면 도시로 돌아온다. 짧은 깜빡임 사이의 시간은 합산하지 않는다. 한쪽 손이라도 주먹을 쥐면 Z처럼 점프하고 손을 펴면 상승을 마친다. 계속 쥔 손으로는 새 점프가 시작되지 않는다. 키보드와 함께 쓸 때는 두 입력을 모두 놓아야 해당 동작이 해제된다. 카메라 끄기는 웹캠 트랙과 분석 워커를 종료한다.

카메라 영상은 브라우저 안에서 처리한다. `vendor/eye-tracker/`의 얼굴·손 모델과 JS는 인접 프로젝트 `EyeTracker/gaze/dist`에서 가져왔고, WASM은 그 프로젝트가 지정한 MediaPipe Tasks Vision `0.10.22-rc.20250304` 버전을 로컬에 포함했다. `gesture-worker.js`에서 원본의 양눈 감김·열림 임계값(0.48·0.28)과 네 손가락 굽힘 판정을 사용한다. `camera-input.js`가 카메라 수명과 입력 해제를 관리한다.

달리기는 플레이 시간에 따라 113.4px/s에서 시작해 1분에 1.1배, 2분 30초에 1.25배(141.75px/s), 5분에 1.5배(170.1px/s)까지 일정한 비율로 빨라진다. 이후 최고 속도를 유지한다. 도시와 숲은 같은 시계를 사용한다. 가속 시간과 최고 배율은 `world.js`의 `speedRampSeconds`와 `topSpeedMultiplier`에서 조절한다.

## 레퍼런스와 자산 구성

[조명·실물 비례 검수와 동일 구도 전후 비교](art/review/lighting.html)에 최신 도시·숲·중간 상태를 정리했다. 조명은 [lighting.json](lighting.json), 장소 크기는 [landmarks.json](landmarks.json)에서 조정한다. `?lighting=off`를 붙이면 같은 버전에서 새 조명을 끄고 플레이할 수 있다.

[아트 기획서](art/review/index.html)에 원본과 전후 비교, 검수 캡처, 출처 및 측정 결과를 기록했다. `effects.json`에서 효과와 전환 시간을 설정한다. `python art/studio.py`를 실행하면 http://127.0.0.1:8766/art/studio.html 에서 값을 편집하고 게임 화면으로 결과를 확인할 수 있다.

도로의 입체감은 원호를 따라 붙인 표면 질감, 종이 단면과 방향광으로 표현한다. 길가 앞줄은 대비와 그림자가 짙고, 뒷줄은 도시의 회청색 또는 숲의 옅은 민트색을 띤다. 배경은 원경·중경 순으로 색과 대비가 짙어지고 이동 시차가 커진다. `effects.json`의 `sceneryDepth`에서 거리별 대비·채도·색조 혼합량·그림자 배율을 조절한다.

주인공과 우산은 발과 손의 기준점을 유지한 채 위쪽 종이 가장자리의 빛과 색 대비를 살린다. `playerLight`에서 조명 강도를, `adultScale`·`childScale`에서 주인공 크기를 조절한다. 먼 길가 인물·가구·시설에는 `farCurbScale`을 함께 적용한다. [도시·숲 주인공 강조 전후](art/review/people/player-depth.jpg)

두 테마의 우산과 장애물은 같은 기준점에 그린다. 도시에서는 한국 동전을 본뜬 종이 동전이 점프 경로를 표시한다.

|용도|도시|숲|
|---|---|---|
|하늘·구름|회청색 종이, 구름|푸른 햇살 종이, 구름|
|원경·중경|도시 실루엣, 공장 지대|언덕, 숲 띠|
|가까운 배경·가장자리|열린 하늘과 이동하는 공장 지대|큰 나무, 잎이 겹친 숲|
|행성·표면|기계 단면, 도로 테두리|겹종이 단면, 잔디 테두리|
|행성 내부 장식|회전 톱니, 펌프, 벨트 몸체와 움직이는 띠|별빛, 물결 종이|
|지면 장식|건물, 가로등|작은 나무, 꽃|
|플레이어|성인 보행·점프·착지 6장|아이 보행·점프·착지 6장|
|소지품·아이템|노란 우산, 원화 동전 4종|노란 우산|

## 파일과 설정

- `world.js`의 `config`에서 최소·최대 높이와 최고점까지의 시간 `jumpHoldSeconds`를 조절한다. 상승과 하강에는 이 높이와 시간에서 구한 같은 중력이 적용된다. 위치 단위는 960×540 기준 논리 px다.
- `makeWorld`에서 공유 배치와 동전 ID를 생성한다. 원형 좌표와 점프는 양 테마가 공유하고, 수집 판정은 도시에서만 켜진다.
- `road-geometry.js`에서 도로 앞뒤 테두리와 세 차선의 위치를 계산한다. `world.js`는 길가 장식의 폭을 고려해 중앙 차선의 장애물 입구와 간격을 둔다.
- 길가 장식의 지지점은 `landmarks.json`의 `feet`에 원본 이미지의 정규화 좌표로 기록한다. [접지 기획서와 실제 화면 비교](art/review/road-layout.html#grounding)에서 도시·숲의 수정 전후와 측정값을 확인할 수 있다.
- `manifest.json`에 레이어 순서, 테마 대응 ID, 원본 크기, 표시 크기, 기준점, 회전축, 애니메이션 정보를 기록했다. 기준점과 회전축은 이미지 내 0~1 좌표다.
- `game.js`가 입력, 패럴랙스, 자세별 스프라이트 애니메이션, 두 테마의 화면 합성과 도시 동전 표시를 담당한다. 기본 표시 영역은 16:9, 내부 렌더링 해상도는 최대 1920×1080이다.
- `assets/`에 분리된 게임 아트 PNG를 보존한다. 게임은 `assets/finished/`의 가공본과 Kenney 입자를 사용한다. 이미지 교체 시 manifest의 크기와 기준점을 함께 확인한다.
- `art_build.py`는 프로젝트의 art/sources/masters 폴더에서 PNG들을 잘라내고 manifest를 작성한 제작용 스크립트다. 게임 실행에는 사용하지 않는다.


도로 양쪽에는 큰 장소 9종과 작은 길가 소품 11종이 번갈아 등장한다. 도시·숲의 그림, 표시 크기, 받침점은 [landmarks.json](landmarks.json)에서 조정한다. 케이블 릴과 숲의 그루터기는 기존 한 쌍을 재사용한다. [행성 장식 레이어 기획서](art/review/disc-depth.html)

[장소 추가·배치·배경 수정안과 적용 화면](art/review/landscape-expansion.html)

[길가에서 만나는 사람들 — 도시·숲 인물 8쌍의 장면과 배치 기획](art/review/people-encounters.html)

길가에는 인물 장면 8쌍과 양방향 보행자가 등장한다. 도시 NPC의 얼굴에만 검은 모자이크를 적용했다. 원화와 생성 프롬프트는 `art/sources/people/`, 종이결 강도는 `effects.json`의 `peopleGrainMultiplier`, 배치와 몸짓은 `people.js`에서 조정한다. `python art_build.py --people-only`와 `python art/bake.py --people-only`로 인물을 재가공한다. [차량 화면과 후속 이동 오브제 계획표](art/review/moving-objects.html)

## 서류 더미와 길가 배치

점프로 넘는 장애물은 기존 서류 더미 6종과 서류 트레이(39px)·문서 가방(76px)·파일 카트(124px)다. 새 숲 대응물은 고사리 잎·자작나무 껍질·꽃 핀 뿌리다. 두 테마는 같은 지면과 충돌 영역을 쓴다. 폭과 높이에 각각 `obstacles.json`의 `colliderScale`(0.7)을 곱한다. [점프 시간과 장애물 폭 산정 기준](art/review/road-layout.html#jump-course)

대형 장벽은 서류 상자 벽(275×284px), 캐비닛 열(244×308px), 기록물 적재대(268×367px)다. 숲에서는 통나무 벽·산딸기 덤불·이끼 바위로 바뀐다. 진입 약 2.2초 전 안내가 나타난다. Space를 유지하거나 두 눈을 1초 감아 숲에 머무르면 피해 없이 통과한다. 장벽 전후에는 동전길을 비운다. [숲 통과 화면](art/review/people/forest-wall.jpg)

도시에서 부딪히면 현재 보유금의 15%를 원 단위 반올림해 장애물당 한 번 차감한다. 속도는 순간적으로 62%로 내려간 뒤 0.8초 동안 회복되고, 차감액과 종이 파편이 잠깐 보인다. 숲 전환 입력이 인정된 순간부터 새 피격이 면제된다. 장벽 안에서 도시로 복귀하면 충돌 조건을 다시 확인한다. `obstacles.json`의 `cityHit`, `wallEvery`, `wallWarningSeconds`에서 조정한다.

도시의 동전길은 일반 장애물 사이를 곡선으로 잇는다. 기본 아치는 장애물 높이의 1.04배만큼 올라가며, 새 트레이·가방·카트는 권장 점프의 최고점에서도 동전을 받을 수 있도록 높이를 보정한다. 기준 간격 41px에 밀도 0.6을 적용해 동전 중심 간격을 최대 약 68px로 맞춘다. 액면 추첨 확률은 10원 84%, 50원 12%, 100원 3.5%, 500원 0.5%다. 밀도와 곡선 높이·폭은 `obstacles.json`의 `coinTrail`에서 조절한다.

공구함은 성인의 무릎 아래, 회전문은 허리 부근에 오도록 원화 비율을 유지해 축소했다. 큰 송풍기와 회전문은 먼 길가에 세우고, 작은 소품은 가까운 길가에도 배치한다. 각 소품은 실제 받침이 원호에 닿으며, 걸어가거나 점프해 스쳐도 충돌하지 않는다. 도시 화면 양끝의 고정 아파트와 창문 조명은 제거했다.

장애물의 크기·간격은 `obstacles.json`, 판정은 `obstacle-world.js`에서 조절한다. ImageGen으로 제작한 원화는 `art/sources/masters/`의 `city-stacks.png`, `forest-piles.png`, `won-coins.png`다. 프로젝트 루트에서 `python art_build.py --route-only`로 원화를 분리하고, 로컬 서버 실행 중에 `python art/bake.py --route-only`, `python art/build_lighting.py`로 종이 질감과 조명을 출력한다. 콜라주 테두리는 중앙 장애물에만 적용한다. `python art/review/test_obstacles.py`로 충돌 판정과 배치를 검증한다.

추가 차량과 장벽의 원화는 같은 폴더의 `city-cars.png`, `city-office-course.png`, `forest-office-course.png`다. `python art/bake.py --course-additions`로 이 자산만 가공하고, `python art/review/test_city_damage.py`로 도시 피해·숲 면제·감속 회복을 확인한다.

도시의 빗줄기와 우산 낙수는 `effects.json`의 `cityRainStrength`에서 조절한다. 0이면 도시 날씨 효과가 꺼진다.
