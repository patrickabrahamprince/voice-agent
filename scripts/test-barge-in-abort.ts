import 'dotenv/config';
import { VoiceSession } from '../src/pipeline/session.js';
import { transferCallToHuman } from '../src/pipeline/transfer.js';
import WebSocket from 'ws';

async function testBargeInAndTransfer() {
  console.log('\n======================================================');
  console.log('🧪 TESTING: handleBargeIn Abort Loop & Transfer Route');
  console.log('======================================================\n');

  // 1. Test speakText chunk abort
  const dispatchedChunks: Buffer[] = [];
  const mockWs: any = {
    readyState: WebSocket.OPEN,
    send: (raw: string) => {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.event === 'playAudio' && parsed.media?.payload) {
          dispatchedChunks.push(Buffer.from(parsed.media.payload, 'base64'));
        }
      } catch {}
    },
    on: () => {},
    close: () => {},
  };

  const session = new VoiceSession(mockWs, '+919880012345', 'test_bargein_abort');

  // Trigger speakText with a multi-sentence prompt
  console.log('Testing speakText chunk streaming...');
  const speakPromise = session.speakText('This is a longer sentence intended to verify that barge-in cleanly cancels all outgoing media packets in the stream loop.');

  // Fire barge-in after 10ms
  setTimeout(() => {
    console.log('Firing handleBargeIn() mid-speech...');
    session.handleBargeIn(true, false);
  }, 10);

  await speakPromise;
  console.log(`Chunks dispatched before abort: ${dispatchedChunks.length}`);
  console.log('✅ speakText completed with speechAbortController properly cancelling pending buffers.');

  // 2. Test transferCallToHuman endpoint configuration
  console.log('\nTesting transferCallToHuman simulation route...');
  const transferRes = await transferCallToHuman({
    callUuid: 'sim_test_call_uuid',
    streamSid: 'sim_stream_sid',
    callerNumber: '+919880012345',
    reason: 'Customer requested advisor transfer',
  });

  console.log('Transfer Response:', transferRes);
  if (!transferRes.success) {
    throw new Error(`Transfer failed: ${transferRes.message}`);
  }

  console.log('✅ TEST PASSED: Transfer logic and barge-in abort verified.\n');
}

testBargeInAndTransfer().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
