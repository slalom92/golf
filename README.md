# 골프 런치모니터

슬로모션 영상에서 공 위치를 찍어 볼 스피드, 발사각, 예상 캐리를 계산하는 웹앱입니다. Next.js(App Router)와 TypeScript로 만들었습니다.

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

## 구조

```
src/
  app/                      페이지 주소만 담당 (/monitor)
  components/               여러 기능이 함께 쓰는 화면 (헤더)
  config/site.ts            사이트 이름, 메뉴
  lib/                      여러 기능이 함께 쓰는 코드
  features/launch-monitor/  런치모니터 기능 전체
    index.ts                바깥에 공개하는 것
    lib/                    계산 (탄도, 속도와 각도, 단위). React와 무관
    video/                  영상 열기, 프레임 이동, 예시 샷
    data/                   설정과 샷 기록 저장
    components/             화면
```

`/`는 `next.config.ts`에서 `/monitor`로 넘깁니다. 홈 화면을 만들 때 그 항목을 지웁니다.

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

1. 메뉴는 `src/config/site.ts`의 `navigation`에 추가합니다. 항목이 2개가 되면 헤더에 메뉴가 나타납니다.
2. 샷 기록을 회원 계정에 저장하려면 `data/shot-repository.ts`의 `ShotRepository`를 API용으로 하나 더 구현하고 `shotRepository`를 바꿉니다. 화면은 그대로입니다.
3. 권한 검사는 화면이 아니라 서버(데이터를 읽고 쓰는 곳)에서 합니다.

## 측정의 한계

- 볼 스피드와 발사각은 영상에서 잰 값이고, 캐리는 추정치입니다. 스핀은 클럽별 가정값입니다.
- 옆에서 찍은 영상 하나로는 좌우 방향과 스핀을 잴 수 없습니다.
- 영상은 서버로 보내지 않고 브라우저 안에서 처리합니다.
