# LIFT

<img src="./public/icon-192.png" width="96" alt="LIFT 아이콘">

휴대폰 홈 화면에 추가해 쓰는 개인용 운동 기록 웹앱입니다. 오늘 할 루틴과 무게를 추천하고, 세트와 휴식을 기록합니다.

혼자 쓰려고 비공개로 만들던 앱을 정리해 옮긴 저장소라, 이전 커밋 이력은 없습니다. 기획, 코드, 테스트는 AI(Claude)와 함께 만들었습니다.

## 하는 일

- **오늘**: 지난 기록을 보고 A/B 전신 루틴이나 선택 루틴(C/D)을 권합니다. 오래 쉬었거나 피곤한 부위가 있으면 세트를 줄입니다.
- **운동 중**: 세트와 여유 횟수를 기록하고 휴식 시간을 잽니다. 자리가 없으면 대체 종목으로 바꿉니다.
- **기록**: 캘린더에서 지난 운동을 보고 고칩니다. 고치면 다음 추천도 다시 계산합니다.
- **몸상태**: 체중과 근육량의 추세를 봅니다.
- **오프라인**: 기록은 휴대폰(IndexedDB)에 먼저 저장되고, 한 번 연 뒤에는 인터넷 없이도 열립니다.
- **백업(선택)**: Supabase에 로그인하면 기록을 서버에 백업하고 새 기기에서 되돌립니다.

무게와 세트 추천은 AI 모델이 아니라 `src/rules`에 적힌 규칙으로 계산합니다. 시작 무게와 루틴은 한 사람에게 맞춘 기본값이고, 의학적 조언이 아닙니다.

## 무게를 정하는 방법

- 기준 기록이 쌓인 뒤 모든 세트를 목표 횟수만큼 채우면 다음 무게를 권합니다. 한 번에 10% 넘게 올려야 하면 횟수부터 늘리거나 직접 고르게 합니다.
- 8일 이상 쉬면 무게는 그대로 두고 세트를 줄입니다. 21일 이상 쉬면 무게도 조금 낮추거나 직접 고르게 합니다.
- 아파서 멈춘 종목은 무게를 추천하지 않고 직접 고르게 합니다.

## 구조

| 폴더 | 내용 |
|---|---|
| `src/rules` | 루틴, 증량, 복귀, 시간 계산 규칙 |
| `src/data` | IndexedDB 저장과 Supabase 백업 |
| `src/ui` | 화면 |
| `supabase` | 테이블, 접근 권한(RLS), 권한 테스트 |
| `tests`, `e2e` | Vitest 단위 테스트, Playwright 화면 테스트 |

Next.js, React, TypeScript, Dexie, Supabase를 씁니다.

## 실행

```sh
npm ci
npm run dev
```

환경 변수 없이도 백업을 뺀 나머지 기능은 동작합니다. 백업을 쓰려면 `.env.example`을 `.env.local`로 복사해 값을 넣고 `supabase/migrations`를 적용합니다.

**Supabase 대시보드에서 새 회원 가입을 꺼야 합니다.** `supabase/config.toml`의 가입 차단은 로컬에만 적용됩니다.

## 테스트

```sh
npm run typecheck
npm test
npx playwright install webkit chromium
npx supabase start   # 백업 화면 테스트에 필요 (Docker)
npm run e2e
npx supabase test db
```

## 아직 없는 것

- 앱 안에서 회원 가입하거나 비밀번호를 바꾸는 화면
- 서버에 저장된 기록을 완전히 지우는 기능 (지운 기록은 삭제 표시만 남습니다)

글꼴 Wanted Sans는 SIL Open Font License로 배포됩니다(`src/app/fonts/OFL.txt`).
