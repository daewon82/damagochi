
# 프로젝트명: 레트로 픽셀 다마고치 웹 시뮬레이터 (Retro Pixel Tamagotchi Simulator)
## 개발 및 배포 환경: Next.js (App Router) / Tailwind CSS / TypeScript / Vercel 배포
## 데이터 아키텍처: Client-side LocalStorage 기반 영구 상태 관리 (DB 미사용)

---

## 1. 데이터 모델 및 다마고치 상태 구조 (TypeScript Types)

게임의 핵심 루프와 진화 시스템을 제어하기 위한 데이터 모델 명세입니다.

```typescript
export type GrowthStage = 'EGG' | 'BABY' | 'TODDLER' | 'TEEN' | 'ADULT' | 'SECRET' | 'SENIOR' | 'DEAD';
export type CharacterId = 'EGG' | 'SIROBEBI' | 'MARU' | 'TONGARI' | 'HASHI' | 'TAMA' | 'KUCHITAMA' | 'MAME' | 'GINJIRO' | 'KUCHIPACHI' | 'HASHIZO' | 'GOJO' | 'NYORO' | 'OYAJI' | 'SENIOR_ALL';

export interface TamagotchiStatus {
  id: CharacterId;
  name: string;
  stage: GrowthStage;
  age: number;          // 현실 시간 1시간 = 다마고치 1세 (또는 개발 테스트용 축소 시간)
  hunger: number;       // 0 ~ 100 (0이 되면 위험)
  affection: number;    // 0 ~ 100 (0이 되면 스트레스)
  training: number;     // 0 ~ 100 (교육 수치)
  isSleeping: boolean;
  isSick: boolean;
  poopCount: number;    // 화면에 쌓인 똥의 개수 (최대 4개, 방치 시 질병 유발)
  
  // 진화 분기용 트래킹 변수
  careMistakes: number; // 방치 횟수 (밥 안 주거나 똥 안 치운 누적 횟수)
  evolutionTicks: number; // 다음 진화까지 남은 틱/시간
}
2. 핵심 게임 루프 및 실시간 스케줄러 로직
게임 틱 주기: 10초마다 전체 스탯이 백그라운드 및 포그라운드에서 감산 및 연산됨.

수치 감소 공식:

일반 상태: 1틱당 hunger -2, affection -1

똥이 쌓인 상태 (poopCount > 0): 1틱당 affection -3, isSick 확률 10% 증가

취침 상태 (isSleeping === true): hunger -0.5 (감소 속도 둔화), affection +1

3. 완벽 진화 트리 매트릭스 알고리즘 (Evolution Engine)
다마고치가 특정 나이(evolutionTicks === 0)에 도달했을 때 실행되는 조건문 분기 매트릭스입니다.

TypeScript
switch (currentStage) {
  case 'EGG':
    // 1분 경과 시 조건 없이 진화
    nextId = 'SIROBEBI'; stage = 'BABY';
    break;

  case 'BABY':
    // 1시간 경과 후 자동 진화
    nextId = 'MARU'; stage = 'TODDLER';
    break;

  case 'TODDLER':
    // 어린이 -> 청소년 분기 (방치 횟수 기준)
    if (careMistakes <= 2) { nextId = 'TAMA'; stage = 'TEEN'; }
    else { nextId = 'KUCHITAMA'; stage = 'TEEN'; }
    break;

  case 'TEEN':
    // 청소년 -> 성인 분기 (트레이닝도 및 방치 복합 연산)
    if (currentId === 'TAMA') {
      if (careMistakes === 0 && training >= 80) { nextId = 'MAME'; stage = 'ADULT'; }
      else if (careMistakes <= 3) { nextId = 'GINJIRO'; stage = 'ADULT'; }
      else { nextId = 'KUCHIPACHI'; stage = 'ADULT'; }
    } else if (currentId === 'KUCHITAMA') {
      if (careMistakes <= 4) { nextId = 'HASHIZO'; stage = 'ADULT'; }
      else if (careMistakes <= 7) { nextId = 'GOJO'; stage = 'ADULT'; }
      else { nextId = 'NYORO'; stage = 'ADULT'; }
    }
    break;

  case 'ADULT':
    // 히든 아저씨 캐릭터 진화 이스터에그 조건
    if (currentId === 'MAME' && careMistakes >= 5 && poopCount >= 2) {
      nextId = 'OYAJI'; stage = 'SECRET';
    } else if (age >= 15) {
      nextId = 'SENIOR_ALL'; stage = 'SENIOR';
    }
    break;

  case 'SENIOR':
    if (age >= 25 || hunger === 0) {
      nextId = 'DEAD'; stage = 'DEAD';
    }
    break;
}
4. UI/UX 레이아웃 명세 (정통 계란형 다마고치 웹 테마)
프레임 극대화 (Retro Handheld Frame): 전체 화면 중앙에 레트로한 노란색/분홍색 계란 형태의 플라스틱 다마고치 기기 외형 패널 구축.

픽셀 디스플레이 (LCD Screen):

계란 한가운데 w-64 h-48 크기의 격자무늬 배경인 녹회색 다크 스크린(bg-[#8b956d]) 구현.

글자 및 캐릭터는 가독성이 높은 흑백 픽셀 그래픽 형태로 표현 (font-mono 또는 도트 폰트 스타일 적용).

상단 스탯 바 아이콘: 밥(고기 아이콘), 전등(수면), 하트(애정), 주사기(치료) 상태가 활성화 여부에 따라 LCD 스크린 상단에 도트로 표현됨.

하단 물리 버튼 3개 (A, B, C):

A 버튼 (왼쪽): 메뉴 선택 및 전환 (밥 주기 ➡️ 놀아주기 ➡️ 치료하기 ➡️ 청소하기 순환)

B 버튼 (가운데): 선택한 메뉴 실행 (Confirm)

C) 버튼 (오른쪽): 취소 또는 현재 메뉴 빠져나오기 (Cancel)

5. Claude 코딩 구현 명령 지시문
"위 게임 기획 및 진화 매트릭스 명세서에 부합하는 Next.js (App Router) 전체 소스 코드를 작성해 줘.

사용자의 실시간 조작 버튼 액션(밥 주기, 놀아주기, 똥 치우기, 불 끄기, 주사 맞추기)이 상태 스탯 수치와 정밀하게 유기적으로 연동되도록 인터랙션 코드를 작성해 줘.

useEffect와 setInterval을 조합하여 게임이 꺼지거나 브라우저 탭이 백그라운드에 있어도 시간이 누적되어 LocalStorage에 저장되고, 재접속 시 공백기 동안의 수치가 차감 연산되어 진화나 사망이 대리 정산되는 '오프라인 방치 정산 시스템'을 구현해 줘.

LCD 스크린 내에 표시될 각 진화 단계별 캐릭터들(마메치, 알, 아기 등)의 모습을 단순 텍스트가 아닌, Tailwind CSS의 테두리 또는 CSS 이모지 픽셀 아트를 활용해 움직이는 듯한 애니메이션 효과(animate-bounce 등)를 주어 레트로 감성을 시각적으로 극대화해 줘.

모든 코드는 에러 없이 카피해서 바로 실행할 수 있도록 단일 컴포넌트 구조 혹은 폴더 구조가 명확히 분리된 완성형 코드로 빌드해 줘."