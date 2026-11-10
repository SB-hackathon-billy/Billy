import { describe, expect, it } from 'vitest';
import { SpeechGate } from './speech-gate.js';

const feed = (gate: SpeechGate, level: number, frames: number, agentAudible = false) => {
  let speech = false;
  for (let i = 0; i < frames; i++) speech = gate.frame(level, agentAudible);
  return speech;
};

describe('call speech gate', () => {
  it('stops treating steady background noise as speech once it adapts', () => {
    const gate = new SpeechGate();
    // Noise louder than the old fixed threshold counted as speech for the whole call.
    expect(feed(gate, 0.05, 10)).toBe(true);
    expect(feed(gate, 0.05, 120)).toBe(false);
    expect(feed(gate, 0.05, 1_000)).toBe(false);
  });

  it('still hears a caller who speaks clearly over adapted noise', () => {
    const gate = new SpeechGate();
    feed(gate, 0.05, 2_000);
    expect(feed(gate, 0.25, 4)).toBe(true);
    expect(feed(gate, 0.05, 1)).toBe(false);
  });

  it('ignores short clicks and bumps', () => {
    const gate = new SpeechGate();
    feed(gate, 0.004, 40);
    expect(feed(gate, 0.3, 3)).toBe(false);
    expect(feed(gate, 0.004, 1)).toBe(false);
  });

  it('keeps hearing ordinary speech with pauses between words', () => {
    const gate = new SpeechGate();
    feed(gate, 0.005, 40);
    const heard: boolean[] = [];
    for (let word = 0; word < 8; word++) {
      heard.push(feed(gate, 0.12, 6));
      feed(gate, 0.01, 2);
    }
    expect(heard.every(Boolean)).toBe(true);
  });

  it('requires a louder voice while the agent is audible so its echo is not the caller', () => {
    const quiet = () => {
      const gate = new SpeechGate();
      feed(gate, 0.004, 40);
      return gate;
    };
    expect(feed(quiet(), 0.04, 6)).toBe(true);
    expect(feed(quiet(), 0.04, 6, true)).toBe(false);
    expect(feed(quiet(), 0.12, 6, true)).toBe(true);
  });
});
