# STUDY MATE (그룹 서비스) 기획 문서

> 작성일: 2026-10-11
> 상태: 구현 완료, 테스트 단계 (2026-11-27)
> 2026-11-27: 친구들 전용 옛 사이트는 더 이상 쓰지 않아 저장소에서 삭제함. 새 서비스가 사이트 기본 주소를 씀
> 2026-11-30: 만들면서 바뀐 내용(한 사람 한 그룹, 월간 현황·공부 인증 삭제, 기상·시작 시간 켜고 끄기, Day Off 주당 횟수, 인원 제한, 디데이 하나)을 반영함. 화면 구성은 [IA.md](IA.md)가 기준

---

## 1. 목표

기존 STUDY MATE는 우리 친구들만을 위한 고정 사이트다 (Supabase 테이블 1개, 로그인 없음, 규칙/디데이 하드코딩).
이를 **누구나 가입해서 그룹을 만들고, 친구를 초대해서 공부 벌점 장부를 운영할 수 있는 서비스**로 확장한다.

- 처음에는 옛 사이트를 유지하며 따로 개발했고, 2026-11-27에 옛 사이트를 정리하고 새 서비스로 대체했다.
- 점수/벌금 계산 로직(`src/domain/scoring.js`, `dates.js`)은 최대한 재사용한다.

---

## 2. 요구사항

### 2.1 회원 / 로그인
| 항목 | 내용 |
|---|---|
| 로그인 방식 | **구글 로그인만** (2026-10-11 변경 – 이메일·비밀번호 방식은 뺌) |
| 가입 | 처음 구글로 로그인하면 자동 가입. 구글 계정 이름이 기본 닉네임 |
| 비밀번호 찾기 | 필요 없음 (구글 계정으로 관리) |
| 앱 안 브라우저 | 카카오톡·인스타 등 앱 안 브라우저는 구글이 로그인을 막음 → 외부 브라우저로 열도록 안내 (카톡은 버튼 한 번으로 이동) |
| 프로필 | 그룹 내 표시 이름(닉네임). 그룹마다 다르게 설정 가능하도록 멤버 테이블에 저장 |

### 2.2 그룹
- **누구나 그룹 생성 가능.** 생성자가 자동으로 방장이 된다.
- **한 사용자는 그룹 하나에만 참여** (2026-11-28 변경, 처음에는 여러 그룹 가입이었음). 로그인하면 바로 내 그룹 장부로 간다. 화면에서만 막고 서버 제한은 보류.
- **초대 방법**: 초대 코드(짧은 문자열). 그룹 추가 화면에 코드를 입력하거나 `#/join/<code>` 주소로 연다.
  - 초대 코드 재발급은 화면에서 뺐다 (2026-11-28. DB 함수는 남아 있음).
- **인원 제한**: 방장이 최대 인원(2~50명)을 정할 수 있다. 비우면 제한 없음. 다 차면 초대 코드로 가입할 수 없다.
- 그룹 탈퇴 / 방장의 멤버 내보내기. 혼자 남은 사람이 나가면 그룹이 삭제된다.

### 2.3 방장(관리자)
- 기본: 그룹 생성자 = 방장.
- **방장 양도** 가능.
- **방장 여러 명** 지정 가능 (다른 멤버를 방장으로 승격 / 강등).
- 마지막 방장은 탈퇴하거나 강등될 수 없다 (그룹에 방장이 최소 1명 존재해야 함).

### 2.4 기록 수정 권한 (방장이 그룹별로 선택)
| 모드 | 방장 | 일반 멤버 |
|---|---|---|
| **A. 자율 모드** | 모든 멤버 기록 수정 가능 | **본인 기록만** 수정 가능 |
| **B. 방장 관리 모드** | 모든 멤버 기록 수정 가능 | **수정 불가** (조회만) |

- 이 권한은 UI에서 버튼을 숨기는 것만으로 처리하지 않고, **DB 권한 정책(RLS)으로도 강제**한다.
- 대상 기록: 일별 체크(기상 / 시작시간 / 공부시간 / 상점), Day Off. 벌금 납부 체크는 모드와 상관없이 방장만.

### 2.5 그룹 설정 (방장만 수정 가능)
| 설정 | 기본값 | 비고 |
|---|---|---|
| 그룹 이름 | (만들 때 입력) | |
| 기록 모드 | 자유 모드 | 2.4 |
| 인원 | 제한 없음 | 최대 2~50명 |
| 최소 공부시간 | 3시간 | 미달 시 -1. 끌 수 없음 |
| 공부 시작 시간 | 켜짐, 08:40 | 못 지키면 -1. **끌 수 있음**. 모든 멤버 공통(멤버별·요일별 시작 시간은 없앰) |
| 기상 | 꺼짐, 07:00 | 못 지키면 -1. 켜면 장부에 기상 줄이 생김 |
| 상점 | 켜짐, 7시간 | 달성 시 +1. 끄면 상점 줄 숨김, 점수 계산에서 제외 |
| 상벌금 단위 | 500원/점 | |
| Day Off 주당 횟수 | 제한 없음 | 0~7회. 넘으면 DB에서 거절 |
| **디데이** | 없음 | **하나만**, 이름 + 날짜. 방장이 저장/삭제 (DB는 3개까지 허용) |

### 2.6 화면 / 기능
- **주간 장부** (기존 화면): 주차 이동, 멤버 카드, 일별 체크, 일일 점수, 쌓인 벌금, 입금 체크.
- **월간 벌점 현황**: 만들었다가 삭제함 (2026-11-28).
- **공부 인증**: 만들었다가 삭제함 (2026-11-29. DB 칸 `cert_enabled`, `cert_done`은 남아 있고 쓰지 않음).
- **그룹 관리**: 그룹 설정, 디데이, 멤버 목록, 방장 지정/해제/넘기기, 내보내기, 그룹 나가기, 초대 코드.
- **그룹 추가**: 그룹이 없을 때만. 새 그룹 만들기, 코드로 참여하기.
- **계정 관리**: 그룹 닉네임 변경, 로그아웃, 회원 탈퇴.
- 멤버 카드 순서: 기존에는 localStorage였음 → 그룹 단위로 DB 저장, 방장이 정렬 (§7)

---

## 3. 기술 구성

### 3.1 백엔드: Supabase (새 프로젝트)
- **Auth**: Google OAuth만 사용 (이메일 가입은 Supabase에서 꺼 둠). 로컬 테스트 서버에서만 이메일 로그인을 켜서 테스트용 계정으로 확인.
- **DB**: Postgres + RLS로 그룹별 데이터 분리와 권한 처리.
- **RPC (Postgres function)**: 그룹 생성, 초대 코드로 가입, 방장 양도처럼 여러 테이블을 한 번에 바꾸는 작업은 `security definer` 함수로 처리.
- 옛 사이트가 쓰던 Supabase 프로젝트(친구 계정 소유)는 이 서비스와 무관하며 건드리지 않는다.

### 3.2 프론트엔드
- **Vite + Vanilla JS + Tailwind v4** (확정)
- 배포: main에 올리면 GitHub Actions가 단위 테스트 → 빌드 → Pages 배포. 사이트 기본 주소(`/`). 해시 라우팅(`#/join/<code>`)

---

## 4. 데이터 모델

기존의 "테이블 1개 + 특수 행(`master_list`, `global_settings`) + 컬럼 용도 변경(`time_done_list`=Day Off, `notes`=요일별 목표시간, `Notes`=JSON 메타)" 구조를 정규화한다.

```
profiles            (사용자 기본 정보)
  id (= auth.users.id) PK
  email
  display_name
  created_at

groups
  id PK
  name
  invite_code UNIQUE
  edit_mode          'self' | 'admin_only'     -- 2.4 권한 모드
  max_members        smallint null             -- 2~50, null이면 제한 없음
  min_study_hours    numeric  default 3
  start_enabled      boolean  default true
  default_start_time time     default '08:40'  -- 모든 멤버 공통 시작 시간
  wake_enabled       boolean  default false
  wake_time          time     default '07:00'
  bonus_enabled      boolean  default true
  bonus_hours        numeric  default 7
  fine_unit          int      default 500
  day_off_limit      smallint null             -- 주당 0~7회, null이면 제한 없음
  cert_enabled       boolean  default false    -- 공부 인증(삭제됨), 쓰지 않음
  created_by → profiles.id
  created_at

group_ddays          (DB는 그룹당 최대 3개를 트리거로 제한, 화면은 하나만 씀)
  id PK
  group_id → groups.id
  label              예) "수능"
  target_date        date
  sort_order

group_members
  group_id → groups.id
  user_id  → profiles.id
  role               'admin' | 'member'
  nickname
  sort_order
  joined_at
  start_week         date   -- 점수 계산 시작 주 (기존 master_list 역할)
  PK (group_id, user_id)

member_day_targets   (요일별 목표 시작시간 – 처음 설계. 지금 화면은 그룹 공통 시작 시간만 쓴다)
  group_id, user_id, weekday(0~6), start_time
  PK (group_id, user_id, weekday)

daily_records        (일 단위 기록 – 기존 *_done_list 배열 대체)
  group_id, user_id, date
  study_done   boolean null     -- 공부시간 달성
  start_done   boolean null     -- 시작시간 지킴
  wake_done    boolean null     -- 기상 지킴
  bonus_done   boolean null     -- 상점
  cert_done    boolean null     -- 공부 인증(삭제됨), 쓰지 않음
  is_day_off   boolean default false   -- 주당 횟수는 트리거로 제한
  updated_by → profiles.id
  updated_at
  PK (group_id, user_id, date)

fine_payments        (벌금 납부 – 기존 Notes.finePaid 대체)
  id PK
  group_id, user_id
  settled_through_week  date   -- 이 주까지 정산 완료
  amount                int
  recorded_by → profiles.id
  created_at
```

- 날짜 단위 행(`daily_records`)으로 바꾸면 **월간 집계가 단순한 SQL 집계**로 가능해진다 (기존 주 단위 배열로는 월 경계 처리가 번거로움).
- 점수 규칙은 domain 로직(`scoring.js`, `fines.js`)에서 계산한다: 날마다 X 하나당 -1, 상점 +1, Day Off와 오늘 이후는 제외. 마지막 입금 다음 주부터 점수를 이어서 합하고, 상점이 미납 벌점을 깎는다.

### 4.1 권한 정책 (RLS) 요약
| 테이블 | 조회 | 수정 |
|---|---|---|
| groups | 그룹 멤버 | 방장 |
| group_ddays | 그룹 멤버 | 방장 |
| group_members | 그룹 멤버 | 본인 닉네임은 본인, role/내보내기는 방장 |
| daily_records, member_day_targets | 그룹 멤버 | 방장: 전체 / 멤버: `edit_mode='self'`이고 본인 행일 때만 |
| fine_payments | 그룹 멤버 | 방장 |

- 그룹 가입은 테이블 직접 insert가 아니라 `join_group(code, nickname)` RPC로만 가능 (인원이 다 차면 거절).
- 방장 수 0명 방지는 DB 트리거로 강제.

---

## 5. 주요 사용자 흐름

1. **가입**: 구글로 계속하기 → 처음이면 자동 가입
2. **그룹 만들기**: [그룹 추가] → 이름·닉네임 입력 → 그룹 생성 (본인 방장) → 그룹 관리 맨 아래 초대 코드를 복사해 공유
3. **초대 받기**: [그룹 추가] → 초대 코드 입력 → 닉네임 입력 → 그룹 가입
4. **매일 기록**: 로그인하면 바로 이번 주 장부 → 체크 (기록 모드에 따라 본인 또는 방장이)
5. **정산**: 장부 카드 아래 쌓인 벌금 확인 → 방장이 [입금] 체크
6. **관리**: 설정 변경, 디데이, 방장 지정/넘기기, 멤버 내보내기, 카드 순서

---

## 6. 개발 단계

[plans/PLAN_group-service.md](plans/PLAN_group-service.md) 참고 (0~6단계).

---

## 7. 결정 사항 (2026-10-11 기본값으로 확정, 만들면서 변경 가능)

| 항목 | 결정 |
|---|---|
| 프론트 스택 | Supabase(새 프로젝트) + Vite + Vanilla JS + Tailwind v4 |
| 배포 | GitHub Actions로 Pages 배포. 사이트 기본 주소 `/` (2026-11-27 `/app/`에서 이동, 옛 `/app/` 링크는 자동으로 넘겨 줌) |
| Day Off 규칙 | 기본은 제한 없음 (옛 사이트와 동일). 방장이 주당 횟수를 정할 수 있음 (2026-11-28) |
| 벌금 납부 체크 | 방장만 |
| 카드 정렬 순서 | 그룹 공통, 방장만 변경 |
| 옛 사이트 데이터 이전 | 하지 않음 (옛 사이트 사용 종료) |
| 수정 이력 | `updated_by`만 저장, 표시 안 함 |
| 지난 기록 수정 | 제한 없음 (권한 모드만 적용) |
| 월간 벌금 | 월간 현황을 삭제해서 없음 (2026-11-28) |
| 그룹 수 | 한 사람당 하나 (2026-11-28) |
| 친구 초대 | 초대 코드만 (2026-11-28) |

세부 구현 계획: [plans/PLAN_group-service.md](plans/PLAN_group-service.md)
