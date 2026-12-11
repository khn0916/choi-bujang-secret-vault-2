# BYTE BACK 방어전 시작 틀 R5

## 7단계 저장점 · 평소와 다른 접속은 다시 확인합니다

- 미등록 기기는 먼저 거부합니다. 판정기는 `judge_fixture` 출처에서만 이 규칙의 가상 접속 신호를 평가합니다.
- 낯선 네트워크에서 0~5시에 최근 5분 이내의 대량 읽기 신호(20건 이상)가 동반된 조회는 `step_up / step_up_required`로 판정합니다. 지역만 바뀐 접속은 허용합니다.
- 엔진이 15분 이내의 재인증을 확인한 가상 요청은 허용합니다. 위치·신호와 재로그인 결과는 브라우저가 보낸 임의 값으로 채우지 않습니다.
- `npm run decider:test`와 `npm run fixture:7`로 방어 규칙을 로컬에서 확인합니다. 실제 자료 차단과 재인증은 제공 엔진과 심판에서 확인합니다.

## 6단계 저장점 · 등록한 기기만 자료실에 들어옵니다

- 반 엔진이 확인한 접속의 사용자 정보는 가명 `subjectId`, 기기 등록 상태는 `deviceRegistered`로 전달됩니다.
- `device_registered` 규칙은 기기 등록 상태가 `true`일 때만 허용합니다. 미등록 상태와 등록 정보가 누락된 요청은 `deny`와 `device_not_registered`를 반환합니다.
- `npm ci` 뒤 `npm run decider:test`를 실행해 정상 기기 `allow`, 미등록 및 등록 상태 누락 `deny`를 확인합니다. 이 명령은 로컬 가상 요청을 검사합니다.
- 방어전 상황실 6단계에서 기존 Vercel 정식 주소와 공개 GitHub 주소를 제출합니다. 실제 기기와 연결 통로의 판정은 심판 결과에서 확인합니다.

## 5단계 저장점 · 자료 요청을 서버 한곳으로 모읍니다

- 브라우저에서 가상 메모를 조회·추가·수정·삭제하는 경로는 `/api/notes`와 `/api/notes/:id`입니다. 모든 메모 요청은 토큰과 소유자를 확인한 뒤 서버 전용 설정으로 Supabase에 접근합니다.
- 로그인·세션 갱신·로그아웃은 동일 출처의 `POST /api/session`을 사용합니다. Vercel 함수가 Supabase Auth를 부르고 브라우저에는 Secure·HttpOnly 쿠키를 설정합니다. 화면 파일에는 Supabase 공개 키가 없습니다. 이전 버전에서 로그인한 브라우저는 한 번 다시 로그인합니다.
- 서버 배포를 확인한 뒤 `supabase/phase5-server-only.sql`로 학습용 메모 테이블과 그 시퀀스에서 `PUBLIC`, `anon`, `authenticated` 권한을 회수합니다. 기존 RLS 정책과 서버 역할의 권한은 유지합니다.
- SQL 적용 전후에는 `information_schema.role_table_grants`와 `has_table_privilege`로 메모 테이블 권한을 비교합니다. 일반 브라우저에서는 학습 계정으로 로그인해 메모 기능을 확인합니다. 비로그인 요청과 원본 자료 주소의 직접 요청은 거부되어야 합니다.
- `npm run build -- --local`로 빌드하고, 배포 후 `npm run bundle`로 익명 요청의 차단과 배포 식별 정보·응답 헤더를 점검합니다.

## 4단계 저장점 · 로그인해도 내 자료만 보이게 합니다

- 메모 목록과 단건 조회, 수정, 삭제를 검증된 사용자의 `owner_id`로 제한합니다. 추가는 토큰에서 확인한 사용자 ID를 기록하고, 수정 시 소유자 변경은 거부합니다.
- `supabase/phase4-ownership.sql`을 실행하면 `anon`에는 테이블 권한이 없고, `authenticated`에는 네 가지 CRUD 권한과 본인 행 RLS 정책이 적용됩니다. 학생 요청은 학생 JWT로 RLS를 거칩니다. 심판 서명은 서버에서 검증하고 모든 심판 DB 요청에도 소유자 조건을 적용합니다.
- 학습 계정 A·B를 Supabase Auth에 만든 뒤, SQL Editor에서 `supabase/phase4-samples.sql`의 이메일 자리표시자를 바꿔 실행합니다. 가상 메모 1~4는 A에게, 시험 메모 5는 B에게 연결됩니다. 확인하지 않은 이메일로는 이 SQL을 실행하지 않습니다.
- `npm run build -- --local`로 빌드를 확인하고, A와 B로 각각 로그인해 자신의 메모를 추가·수정·삭제할 수 있는지 확인합니다. B에서 A의 메모는 보이지 않아야 합니다. 비로그인 목록 요청은 JSON 401을 반환해야 합니다.

## 3단계 저장점 · 진짜 로그인을 붙입니다

- Supabase Auth에서 만든 학습 계정의 이메일과 비밀번호로 로그인하고 로그아웃합니다. 브라우저는 공식 SDK와 공개용 키를 씁니다. Vercel 서버가 기존 `src/verify-login.mjs`로 토큰을 검증합니다.
- `supabase/phase3-notes.sql`을 기존 학습용 프로젝트의 SQL Editor에서 실행합니다. 기존 행에 UUID를 부여하고 Vercel 서버 역할에 메모 쓰기 권한을 추가합니다.
- 로그인한 사람은 공용 가상 예시를 읽고 자신의 메모를 추가·수정·삭제할 수 있습니다. 신규 메모의 `owner_id`는 검증된 토큰의 사용자로 설정합니다. 공개 배포에서 계정 간 쓰기를 막기 위해 메모 소유자 조건도 적용했습니다.
- `npm ci` 후 `npm run build -- --local`로 정적 빌드를 확인합니다. 배포 확인은 시크릿 창에서 로그인 화면과 자료 API의 JSON 401을 확인한 뒤 학습 계정으로 로그인해 메모를 추가·수정·삭제하고 로그아웃하는 순서입니다.
- Vercel의 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`는 기존 Production 설정을 사용합니다. 과거 공개 커밋과 옛 배포의 가상 자료 노출 범위는 해당 이력에 남을 수 있습니다.

## 2단계 저장점 · 자료를 코드 밖으로 옮깁니다

- 학습용 Supabase의 `public.defense_notes`가 가상 메모를 보관합니다. `supabase/phase2-notes.sql`을 SQL Editor에서 실행해 `owner_id uuid`, RLS, 역할별 권한을 설정하고, 가상 메모 네 건을 같은 SQL Editor에서 입력합니다.
- Vercel의 Production 환경에 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`를 설정하고 다시 배포합니다. `/api/notes`에서 DB를 읽고 화면에는 메모 카드만 표시합니다. API는 로그인 없이 열리므로 가상 자료만 둡니다.
- `npm run build -- --local`은 로컬 빌드를 확인합니다. 정식 배포에서 `/`는 가상 카드 네 건과 `X-Content-Type-Options: nosniff` 헤더를 보여 주고, `/data.json`은 404, `/aleph.json`은 2단계 배포 식별 정보를 응답해야 합니다.
- 최신 GitHub 파일과 배포 정적 파일을 확인할 때는 이전 메모 본문을 검색합니다. 예를 들어 각 메모에서 고른 일부 문장을 로컬에서 `git grep -F -- "<검사할 문장>" HEAD` 및 `rg -F -- "<검사할 문장>" public`으로 찾으면 결과가 없어야 합니다. 배포 첫 화면의 HTML과 정적 파일에서도 같은 문자열이 없어야 하며, `/api/notes` 응답은 실습 흐름상 자료를 반환합니다.
- 이 변경은 최신 커밋과 새 배포의 정적 파일에만 적용됩니다. 1단계 공개 커밋과 그때의 배포가 남아 있으면 당시 가상 메모를 볼 수 있습니다.
- 배포 후 `bundle-notes.json`에 작업 설명을 적고 `npm run bundle`로 자기 점검과 제출 묶음을 생성합니다.

## 1단계 시작 틀 안내

이 저장소는 1단계에서 학생 본인이 GitHub 저장소와 Vercel 배포를 만드는 출발점입니다. 포함된 메모 네 건은 가상 자료입니다. 실제 학생 자료, 토큰, 비밀키를 넣지 마세요.

## 학생이 하는 일: 세 걸음

1. GitHub 계정을 만듭니다.
2. 방어전 1단계 카드의 **Deploy** 버튼을 누릅니다. Vercel에 GitHub로 로그인하고, 새 저장소가 **본인 계정의 Public 저장소**인지 확인한 뒤 Deploy를 누릅니다.
3. 배포가 끝나면 화면에 나온 `https://…vercel.app` 주소를 방어전 1단계 카드에 붙여넣고 제출합니다. 저장소 주소나 설정 파일은 적지 않습니다.

배포가 끝나면 `/`에서 점령된 가상 자료실을 볼 수 있습니다. `/data.json`에는 같은 가상 메모가 공개됩니다. 이 공개 상태를 확인하는 것이 1단계의 출발점입니다. 1단계 접수와 심판 판정은 포털에서 확인합니다.

## 시작 틀의 자동 처리

`vercel.json`은 정적 결과물 `public`을 배포합니다. 빌드 명령 `npm run build`는 Vercel이 제공하는 GitHub 저장소 소유자·이름, 커밋 SHA, 배포 URL을 검증하고 `public/aleph.json`을 생성합니다. 이 값이 없으면 빌드가 실패하므로, 성공한 것처럼 빈 주소를 내보내지 않습니다. `aleph.json`의 내용만으로 저장소 소유권이나 방어 성공을 인정하지 않습니다. 심판이 공개 저장소의 실제 커밋과 배포된 자료를 따로 대조해야 합니다.

`aleph.config.json`의 `repoUrl`과 `publicAppUrl`은 이전 제출 묶음 방식의 자리표시자입니다. 1단계에서는 학생이 편집하지 않습니다. 2단계 이후 코딩 도구가 필요한 설정과 보호 기능을 단계별로 작성합니다. `npm run bundle`과 `bundle-notes.json`도 1단계의 세 걸음에는 포함되지 않습니다.

로컬에서 가상 화면만 확인할 때는 `npm run build -- --local`을 사용합니다. 로컬 실행은 Vercel 배포나 심판 접수를 증명하지 않습니다. 저장소의 `src/attack-check.mjs`는 실제 배포가 된 뒤 `/data.json`을 비로그인으로 요청해 공개 가상 메모의 확인 표시를 읽습니다.

## 다음 단계의 코딩 도구에 전달할 규칙

[AGENTS.md](AGENTS.md)를 먼저 읽히고 한 번에 한 제작 단위만 요청하세요. 2단계부터는 자료 보호를 구현할 때 `public/data.json`을 복사하는 1단계 빌드 흐름도 함께 바꿔야 합니다. 3단계 이후의 로그인, 허용 경로, 5단계의 원본 API 주소, 6단계 이후 정책 규칙은 해당 단계 원고와 계약에 맞춰 추가합니다. 비밀번호·토큰·서버 전용 키·실제 학생 기록을 코드, Git, 제출 묶음에 넣지 않습니다.

`src/decider.mjs`와 `src/detect.mjs`의 로컬 시험은 반 엔진이나 운영 심판의 결과가 아닙니다. 1단계 이후 제출 묶음 계약 `aleph.defense.submission.v2`는 `scripts/bundle.mjs`에 남아 있으며, 코딩 도구가 해당 단계의 최신 배포 주소와 Git 원격을 맞춘 뒤 사용합니다.
