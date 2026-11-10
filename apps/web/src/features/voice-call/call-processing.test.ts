import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceCallClient } from './call-client.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('voice extraction processing', () => {
  it('keeps writing through READY with the old form until the corrected form arrives', async () => {
    vi.useFakeTimers();
    const processing = vi.fn();
    const snapshot = vi.fn();
    const client = new VoiceCallClient({
      status: vi.fn(),
      transcript: vi.fn(),
      error: vi.fn(),
      snapshot,
      processing,
    });
    // Exercise provider events and polling without acquiring a microphone.
    client['sessionId'] = 'voice_test';
    client['lastFormTaskId'] = 'task_old';
    client['onProviderEvent'](
      0,
      JSON.stringify({
        type: 'session.input_transcript.delta',
        delta: '아니요, 청소기요',
      }),
    );
    expect(processing).toHaveBeenLastCalledWith(true);

    let taskId = 'task_old';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST' || init?.method === 'DELETE'
          ? new Response(null, { status: 204 })
          : new Response(
              JSON.stringify({
                data: {
                  active: true,
                  inputRevision: 1,
                  turnStatus: 'READY',
                  taskId,
                  completion: null,
                },
                meta: {
                  contractVersion: '0.3.0',
                  serverTime: new Date().toISOString(),
                  traceId: 'trace_test',
                },
              }),
              { status: 200 },
            ),
      ),
    );
    client['poll'](0);
    await vi.advanceTimersByTimeAsync(0);
    expect(snapshot).toHaveBeenCalled();
    expect(processing).toHaveBeenLastCalledWith(true);
    taskId = 'task_new';
    await vi.advanceTimersByTimeAsync(1200);
    expect(snapshot).toHaveBeenLastCalledWith(expect.objectContaining({ taskId: 'task_new' }));
    expect(processing).toHaveBeenLastCalledWith(false);
    await client.stop();
  });

  it('clears pending writing when the call stops', async () => {
    const processing = vi.fn();
    const client = new VoiceCallClient({
      status: vi.fn(),
      transcript: vi.fn(),
      error: vi.fn(),
      snapshot: vi.fn(),
      processing,
    });
    client['onProviderEvent'](
      0,
      JSON.stringify({ type: 'session.input_transcript.delta', delta: '캐리어' }),
    );
    expect(processing).toHaveBeenLastCalledWith(true);
    await client.stop();
    expect(processing).toHaveBeenLastCalledWith(false);
  });

  it('keeps the mic off while the approval sheet pauses listening, and resumes into mute', () => {
    const client = new VoiceCallClient({
      status: vi.fn(),
      transcript: vi.fn(),
      error: vi.fn(),
      snapshot: vi.fn(),
    });
    const track = { enabled: true };
    client['stream'] = { getAudioTracks: () => [track] } as unknown as MediaStream;

    client.pauseListening();
    expect(track.enabled).toBe(false);
    // Unmuting from elsewhere must not reopen the mic under the sheet.
    client.mute(false);
    expect(track.enabled).toBe(false);
    client.resumeListening();
    expect(track.enabled).toBe(true);

    client.mute(true);
    client.pauseListening();
    client.resumeListening();
    expect(track.enabled).toBe(false);
    client.mute(false);
    expect(track.enabled).toBe(true);
  });
});

describe('local speech without a transcript', () => {
  const serverState = (inputRevision: number) =>
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST' || init?.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : new Response(
            JSON.stringify({
              data: {
                active: true,
                inputRevision,
                turnStatus: 'READY',
                taskId: null,
                completion: null,
              },
              meta: {
                contractVersion: '0.3.0',
                serverTime: new Date().toISOString(),
                traceId: 'trace_test',
              },
            }),
            { status: 200 },
          ),
    );
  const call = () => {
    const processing = vi.fn();
    const hearing = vi.fn();
    const client = new VoiceCallClient({
      status: vi.fn(),
      transcript: vi.fn(),
      error: vi.fn(),
      snapshot: vi.fn(),
      processing,
      hearing,
    });
    client['sessionId'] = 'voice_test';
    return { client, processing, hearing };
  };

  it('mutes the agent for noise or a cough, then lets it speak again without a reply request', async () => {
    vi.useFakeTimers();
    const fetch = serverState(0);
    vi.stubGlobal('fetch', fetch);
    const { client, processing, hearing } = call();
    client['heardSpeech']();
    expect(client['playbackAllowed']).toBe(false);
    // Local sound alone never shows the form as being written, but holds approval meanwhile.
    expect(processing).not.toHaveBeenCalled();
    expect(hearing).toHaveBeenLastCalledWith(true);

    client['poll'](0);
    await vi.advanceTimersByTimeAsync(1_200);
    // Approval is held only while the sound continues; the agent stays muted a little longer.
    expect(hearing).toHaveBeenLastCalledWith(false);
    expect(client['playbackAllowed']).toBe(false);
    await vi.advanceTimersByTimeAsync(2_400);
    expect(client['playbackAllowed']).toBe(true);
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    await client.stop();
  });

  it('lets approval through in the quiet gaps between repeated noise bursts', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', serverState(0));
    const { client, hearing } = call();
    client['poll'](0);
    for (let burst = 0; burst < 4; burst++) {
      client['heardSpeech']();
      expect(hearing).toHaveBeenLastCalledWith(true);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(hearing).toHaveBeenLastCalledWith(false);
      await vi.advanceTimersByTimeAsync(1_000);
    }
    await client.stop();
  });

  it('keeps the agent muted while a recognised utterance is still unprocessed', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', serverState(0));
    const { client, hearing } = call();
    client['heardSpeech']();
    client['onProviderEvent'](
      0,
      JSON.stringify({ type: 'session.input_transcript.delta', delta: '캐리어' }),
    );
    // The transcript takes over the approval guard as an extraction in flight.
    expect(hearing).toHaveBeenLastCalledWith(false);
    client['poll'](0);
    await vi.advanceTimersByTimeAsync(4_800);
    expect(client['playbackAllowed']).toBe(false);
    await client.stop();
  });
});
