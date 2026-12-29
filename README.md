# 골프 런치모니터

폰 카메라로 볼 스피드, 발사각, 좌우 출발 방향을 재고 예상 캐리를 계산하는 웹앱입니다. Next.js(App Router)와 TypeScript로 만들었습니다.

## 실행

```powershell
npm install
npm run dev
```

http://localhost:3000 을 엽니다.

| 명령 | 하는 일 |
|---|---|
| `npm test` | 계산, 영상 해석, 저장 형식 테스트 |
| `npm run typecheck` | 타입 검사 |
| `npm run lint` | 코드 규칙 검사 |
| `npm run build` / `npm start` | 배포용 빌드 / 실행 |

## 화면

- `/live` 실시간 측정: 폰 2대(옆, 뒤)로 샷을 자동 감지합니다. 옆 폰 하나로도 쓸 수 있습니다.
- `/monitor` 영상 분석: 공 앞 30~50cm에서 찍은 슬로모션 영상을 열면 공과 궤적을 자동으로 찾습니다. 못 찾으면 직접 찍습니다.

카메라는 https 주소에서만 열립니다. 폰으로 시험하려면 배포한 주소를 쓰세요. PC의 localhost는 예외입니다.

두 폰은 [PeerJS](https://peerjs.com) 공개 서버를 거쳐 연결을 맺고, 측정한 숫자만 주고받습니다. 영상은 보내지 않습니다.

## 구조

```
src/
  app/                      페이지 주소만 담당 (/live, /monitor)
  components/               여러 기능이 함께 쓰는 화면 (헤더)
  config/site.ts            사이트 이름, 메뉴
  lib/                      여러 기능이 함께 쓰는 코드
  features/live-monitor/    실시간 측정
    lib/                    공 감지, 궤적 찾기, 두 카메라 합치기. 화면과 무관
    device/                 카메라, 폰끼리 연결
    components/             화면
  features/launch-monitor/  영상 분석, 그리고 공통 계산과 샷 기록
    index.ts                바깥에 공개하는 것
    lib/                    계산 (탄도, 속도와 각도, 단위). React와 무관
    detect/                 영상에서 공, 임팩트, 궤적 자동 인식. analyze-source.ts만 브라우저에 의존
    video/                  영상 열기, 프레임 이동, 예시 샷
    data/                   설정과 샷 기록 저장
    components/             화면
```

`/`는 `next.config.ts`에서 `/live`로 넘깁니다. 홈 화면을 만들 때 그 항목을 지웁니다.

규칙은 두 가지입니다.

- 기능은 `src/features/<이름>/`에 모으고, 밖에서는 그 폴더의 `index.ts`만 가져다 씁니다.
- `src/app/`의 페이지는 얇게 두고 기능을 불러오기만 합니다.

## 기능을 추가할 때

아래는 아직 만들지 않았습니다. 추가할 자리만 정해 둔 것입니다.

| 기능 | 위치 |
|---|---|
| 회원가입, 로그인 | `src/features/auth/`, `src/app/(auth)/login`, `src/app/(auth)/signup` |
| 게시판 | `src/features/board/`, `src/app/board`, `src/app/board/[id]` |
| DB 연결 | `src/server/db/` (서버에서만 사용) |
| 외부에 여는 API | `src/app/api/` |

1. 메뉴는 `src/config/site.ts`의 `navigation`에 추가합니다.
2. 샷 기록을 회원 계정에 저장하려면 `data/shot-repository.ts`의 `ShotRepository`를 API용으로 하나 더 구현하고 `shotRepository`를 바꿉니다. 화면은 그대로입니다.
3. 권한 검사는 화면이 아니라 서버(데이터를 읽고 쓰는 곳)에서 합니다.

## 측정의 한계

- 볼 스피드와 발사각은 영상에서 잰 값이고, 캐리는 추정치입니다. 스핀은 클럽별 가정값입니다.
- 영상 분석은 쉬고 있는 공의 지름(42.67mm)으로 거리를 잽니다. 공이 화면 안에서 두 번 이상 찍혀야 하고, 빠른 샷은 960fps나 0.5배 렌즈가 필요합니다. 0.5배 렌즈의 왜곡은 보정하지 않습니다.
- 느리게 늘려 저장된 영상은 실제 촬영 속도를 알아야 합니다. 파일에 적혀 있으면 읽고, 없으면 240fps로 가정합니다.
- 스핀은 잴 수 없습니다. 좌우 방향은 뒤 폰이 있을 때만 나옵니다.
- 실시간 측정은 보통 60fps라 빠른 샷은 공이 두세 프레임만 찍힙니다. 밝은 곳이 아니면 공이 번져 감지하지 못합니다.
- 좌우로 벗어난 샷은 공이 옆 폰에 가까워지거나 멀어져 속도 오차가 커집니다.
- 영상은 서버로 보내지 않고 브라우저 안에서 처리합니다.
