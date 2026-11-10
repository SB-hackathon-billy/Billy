# 0013 · 발화 미완료 판정 뒤 무응답 해소(무음 재판정)

| 항목           | 값                                                                         |
| -------------- | -------------------------------------------------------------------------- |
| 상태           | implemented                                                                |
| 작성·갱신일    | 2026-11-10                                                                 |
| 대상 기능      | 접수 · 음성 접수 서버(`apps/api/src/voice`)                                |
| 기준 코드      | `964232e`                                                                  |
| 관련·대체 명세 | [0003](0003-voice-call-reservation.md), [0012](0012-call-noise-latency.md) |

## 1. 문제와 목표

서버는 사용자 전사가 멈추고 900ms 뒤 발화 완료·허용 범위를 판정한다(`checkTurn`). 판정이 미완료(`complete:false`)이거나 판정 호출이 실패·시간 초과되면 `turnStatus`가 `WAITING`으로 남고 재판정 타이머가 없다(`index.ts:184`, `:195-198`). 다음 판정은 새 전사가 와야만 실행된다. 클라이언트는 `WAITING` 동안 답변을 요청할 수 없고(`/respond` 409, `index.ts:349`) 감탄이 음성도 열리지 않는다. 사용자가 말을 마쳤다고 생각하고 기다리면 서로 기다리는 상태가 되고, 60초 무활동 뒤 Live 세션이 닫힌다(`packages/ai/src/voice.ts:292-298`).

로그 근거: `voice_dbc6…` rev 3 미완료 판정 뒤 다음 완료 판정까지 19초, 그동안 감탄이 무응답. `voice_1a70…` rev 11 미완료 뒤 사용자가 이어 말해 2.3초 뒤 진행.

목표: 미완료 판정·판정 실패 뒤 사용자가 일정 시간 말하지 않으면 발화가 끝난 것으로 재판정해 기존 흐름(추출·답변)으로 진행한다. 허용 범위 판정(`BLOCKED`·`UNSAFE`)은 우회하지 않는다.

## 2. 기존 기능과 겹침

| 기존                                                                       | 변경                                                     |
| -------------------------------------------------------------------------- | -------------------------------------------------------- |
| `checkTurn`: 미완료면 `return`, 실패면 진단만 남김                         | 같은 revision에 무음 재판정 타이머 1회 예약              |
| 통화 종료(`/finish`): `createVoiceTurnChecker()(finalText, true)`로 판정   | 재판정에 같은 `ended=true` 의미("발화는 끝난 것")를 사용 |
| 클라이언트 `ready`·`/respond`, `lib/voice.ts`, `voice-call/call-client.ts` | 변경 없음. 서버가 `READY`가 되면 기존 경로로 답변        |

## 3. 공용 코드 영향

- 수정 파일: `apps/api/src/voice/index.ts`. 판정기(`packages/ai/src/voice-turn.ts`)·프롬프트(`TURN_RULES`)·계약·DB·클라이언트는 바꾸지 않는다.
- 기존 테스트 `apps/api/src/voice/voice.test.ts:311-329`는 미완료 판정 1.1초 뒤 `/respond` 409와, 이어 보낸 UNSAFE 발화의 task 0개를 검사한다. 타이머는 판정 시점의 revision이 그대로일 때만 동작하고 최소 2초 뒤에 울리므로 이 테스트를 바꾸지 않는다. 테스트의 판정 mock은 `ended`와 무관하게 미완료를 돌려주므로 재판정도 `WAITING`을 유지한다.
- `/rental/classic`(`lib/voice.ts`)도 같은 서버를 쓴다. 재판정으로 `READY`가 되면 기존과 같이 추출·완료 판정이 진행되고, 완료 시 기존 종료 안내 흐름을 탄다. 회귀 확인 대상이다.
- 새 회귀 테스트는 `apps/api/tests/voice-turn-silence.test.ts`에 두고, `apps/api/tsconfig.json` 타입 검사 범위에 `tests`를 추가했다(`apps/worker`와 같은 방식).

## 4. 데이터 소유권

접수 서버의 메모리 연결 상태(`Connection.turnTimer`, `turnStatus`)만 바뀐다. 저장 데이터·소유권 변경은 없다.

## 5. API·이벤트 계약

HTTP·이벤트·DB 계약 변경 없음. `GET /voice-sessions/{id}`의 `turnStatus`가 무음 뒤 `WAITING`에서 `READY`(또는 `BLOCKED`)로 바뀔 수 있다. 진단 로그 `voice.turn_silence_rechecked`(revision, complete, scope)를 추가한다. 발화 원문은 기록하지 않는다.

## 6. 상태·동시성·실패

```mermaid
stateDiagram-v2
  [*] --> WAITING: 전사 수신(revision n)
  WAITING --> 판정: 900ms 무전사
  판정 --> READY: COMPLETE·ALLOWED
  판정 --> BLOCKED: COMPLETE·범위 밖
  판정 --> 무음대기: WAIT 또는 판정 실패
  무음대기 --> WAITING: 새 전사(revision n+1), 타이머 폐기
  무음대기 --> 재판정: 2.5초 무전사, revision 그대로
  재판정 --> READY: ended=true, ALLOWED
  재판정 --> BLOCKED: ended=true, 범위 밖
  재판정 --> WAITING: 재판정도 실패·미완료(추가 예약 없음)
```

- 타이머: 미완료 판정 또는 판정 실패 직후 `connection.turnTimer`에 `TURN_SILENCE_MS = 2_500`으로 예약한다(하한 2초: 기존 테스트의 1.1초 창과 다음 전사 전송 시간보다 길어야 함). 기존 900ms 타이머와 같은 필드를 쓰므로 새 전사(`input_transcript.delta`)가 오면 기존 코드의 `clearTimeout`으로 자동 폐기되고, `close()`도 이미 이 필드를 정리한다.
- 실행 조건: `connection.active && revision === connection.inputRevision && connection.turnStatus === 'WAITING'`.
- 재판정: `createVoiceTurnChecker()(connection.userText, true)`. 이후 처리는 `checkTurn`과 같다(범위 밖이면 `BLOCKED`, 허용이면 `READY` 후 `delegate`). 판정을 건너뛰고 바로 `READY`로 만들지 않는다. 판정 실패 시 허용 범위 검사 없이 추출로 넘어가는 것을 막기 위해서다.
- 재판정은 revision당 1회다. 재판정도 실패·미완료면 `WAITING`을 유지하고 다음 전사를 기다린다(판정 비용 무한 반복 방지). 이 경우는 진단 로그로 빈도를 본다.
- 응답 시간(무전사 기준): 미완료 판정 경로는 0.9초 + 1차 판정 시간 + 2.5초 + 재판정 시간. 현재는 사용자가 다시 말할 때까지 무한 대기.
- 사용자가 실제로 말을 이어 가는 중이면 새 전사가 타이머를 폐기하므로 말을 끊지 않는다. 2.5초 넘게 생각하며 멈춘 경우에는 감탄이가 들은 내용으로 답하거나 부족한 항목을 묻는다(기존 `VOICE_RULES.respond`).

## 7. 전환·롤백

서버 코드 한 곳 변경, 마이그레이션 없음. 롤백은 해당 변경을 되돌린다.

## 8. 수용 기준과 검증 결과

| 시나리오                                             | 기대 결과                               | 실제 결과                                                    |
| ---------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------ |
| 미완료 판정 → 2.5초 무전사 → 재판정 COMPLETE·ALLOWED | `READY`, 추출 task 1개, `/respond` 허용 | voice-turn-silence.test.ts 통과, 2026-11-10                  |
| 미완료 판정 → 2초 안 새 전사                         | 타이머 폐기, 새 전사로만 판정           | voice-turn-silence.test.ts 통과, 2026-11-10                  |
| 판정 실패 → 2.5초 무전사 → 재판정 UNSAFE             | `BLOCKED`, task 0개                     | voice-turn-silence.test.ts 통과, 2026-11-10                  |
| 재판정도 미완료                                      | `WAITING` 유지, 추가 재판정 없음        | voice-turn-silence.test.ts 통과, 2026-11-10                  |
| 기존 테스트 `voice.test.ts`                          | 수정 없이 통과                          | 통과(API 14개 파일·71개 테스트 전체 통과), 2026-11-10        |
| API 타입 검사                                        | 통과                                    | `npm run -w @sb/api typecheck` 통과                          |
| `/rental`, `/rental/classic` 실제 통화               | 말을 멈추면 수 초 안에 답변             | 미확인. 로컬 API 컨테이너에 반영, 실제 마이크 수동 확인 필요 |

## 9. 미결정

- 무음 시간 2.5초는 추정값이다. 판정 시작·종료 시각 로그로 실제 판정 시간을 본 뒤 조정할 수 있다(하한 2초).

## 10. 완료·대체 기록

구현 완료. 로컬 런타임(`docker compose up -d --build api worker`)에 반영했다. reviewer 정적 검토: 범위 검사·revision 최신성·종료 처리·위임 순서·완료/재생 조건 유지, 늦게 실패한 판정이 새 revision의 타이머를 지우지 않음, 기존 테스트 호환 확인. 지적 사항 없음.
