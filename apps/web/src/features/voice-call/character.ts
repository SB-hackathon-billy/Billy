// 통화 캐릭터 상태. 화면은 이 enum만 렌더러에 넘기므로 2D 일러스트를 3D 모델로 바꿔도 로직이 그대로다.
import type { VoiceStatus } from '@sb/contracts';

export const CharacterState = {
  IDLE: 'IDLE',
  CONNECTING: 'CONNECTING',
  GREETING: 'GREETING',
  LISTENING: 'LISTENING',
  THINKING: 'THINKING',
  SPEAKING: 'SPEAKING',
  WAITING_APPROVAL: 'WAITING_APPROVAL',
  RESERVING: 'RESERVING',
  DONE: 'DONE',
  RETRYING: 'RETRYING',
  ERROR: 'ERROR',
} as const;
export type CharacterState = (typeof CharacterState)[keyof typeof CharacterState];

/** 화면에 보이는 상태 안내(명세 0010). 상태 판정은 그대로이고 표시 문구만 정한다. */
export const characterStateLabels: Record<CharacterState, string> = {
  IDLE: '통화를 기다리고 있어요',
  CONNECTING: '연결하고 있어요',
  GREETING: '감탄이가 인사하고 있어요',
  LISTENING: '듣고 있어요. 편하게 말씀하세요',
  THINKING: '생각하고 있어요. 잠시만요',
  SPEAKING: '감탄이가 말하고 있어요',
  WAITING_APPROVAL: '신청 내용을 확인해 주세요',
  RESERVING: '예약을 신청하고 있어요',
  DONE: '신청을 마쳤어요',
  RETRYING: '다시 시도하고 있어요',
  ERROR: '연결이 끊겼어요',
};

export type ApprovalPhase = 'collecting' | 'review' | 'reserving' | 'done' | 'retrying';

export interface CharacterInput {
  voice: VoiceStatus;
  phase: ApprovalPhase;
  /** An extraction for the latest utterance is queued/running. */
  thinking: boolean;
  userSpoke: boolean;
}

/** Pure mapping from what the call recorded to the character's state. Order = priority. */
export function deriveCharacterState(input: CharacterInput): CharacterState {
  if (input.phase === 'reserving') return CharacterState.RESERVING;
  if (input.phase === 'done') return CharacterState.DONE;
  if (input.phase === 'retrying') return CharacterState.RETRYING;
  if (input.phase === 'review') return CharacterState.WAITING_APPROVAL;
  switch (input.voice) {
    case 'IDLE':
    case 'CLOSED':
      return CharacterState.IDLE;
    case 'CONNECTING':
      return CharacterState.CONNECTING;
    case 'ERROR':
    case 'RECONNECT_REQUIRED':
      return CharacterState.ERROR;
    case 'SPEAKING':
      return input.userSpoke ? CharacterState.SPEAKING : CharacterState.GREETING;
    case 'LISTENING':
      return input.thinking ? CharacterState.THINKING : CharacterState.LISTENING;
  }
}

/**
 * Props shared by the 3D renderer (Character3D, GLB clips named after CharacterState) and the 2D
 * fallback shown while the model loads or when WebGL is unavailable.
 */
export interface CharacterRendererProps {
  state: CharacterState;
  /** 0..1 share of required intake items already collected. */
  progress: number;
  reducedMotion: boolean;
}
