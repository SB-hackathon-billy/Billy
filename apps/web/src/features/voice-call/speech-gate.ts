// 통화 중 로컬 발화 감지. 명세: docs/specs/0012-call-noise-latency.md
// A fixed level threshold treats any busy place as constant speech. The gate tracks the ambient
// level and only reports speech that stands well above it for a sustained run of frames.

export const SPEECH_GATE = Object.freeze({
  /** Absolute floor of the threshold (band-limited RMS), the old fixed value. */
  minLevel: 0.025,
  /** Speech must exceed the tracked ambient level by this factor (~+10 dB). */
  floorRatio: 3,
  /** Extra factor while the agent is audible, so its echo does not count as the caller. */
  echoRatio: 2,
  /** Consecutive loud frames (50 ms each) before a run counts as speech. */
  onsetFrames: 4,
  /** Per-frame ambient tracking: drop fast into pauses, rise slowly under steady noise. */
  fallRate: 0.3,
  riseRate: 0.005,
});

export class SpeechGate {
  private ambient = 0;
  private run = 0;

  constructor(private readonly config: typeof SPEECH_GATE = SPEECH_GATE) {}

  /** Feeds one frame's level; returns true while the frame belongs to sustained speech. */
  frame(level: number, agentAudible: boolean): boolean {
    const { minLevel, floorRatio, echoRatio, onsetFrames, fallRate, riseRate } = this.config;
    const threshold =
      Math.max(minLevel, this.ambient * floorRatio) * (agentAudible ? echoRatio : 1);
    this.run = level > threshold ? this.run + 1 : 0;
    this.ambient += (level - this.ambient) * (level < this.ambient ? fallRate : riseRate);
    return this.run >= onsetFrames;
  }
}
