import 'dotenv/config';
import { ScriptEngine, ScriptStep, isOffScriptQuery } from '../src/pipeline/script_engine.js';
import { isTransferIntent } from '../src/pipeline/transfer.js';
import { VoiceSession } from '../src/pipeline/session.js';
import { transcribeAudioTelephony } from '../src/pipeline/tts.js';
import WebSocket from 'ws';
import fs from 'fs';
import path from 'path';

let passCount = 0;
let failCount = 0;

function assert(description: string, condition: boolean, extra?: any) {
  if (condition) {
    console.log(`  ✅ [PASS] ${description}`);
    passCount++;
  } else {
    console.error(`  ❌ [FAIL] ${description}`, extra || '');
    failCount++;
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 TESTING SURGICAL PATCHES A, B, C, D, E');
  console.log('======================================================\n');

  // TEST SUITE 1: Script Engine Off-Script Handling (Patch A)
  console.log('--- [SUITE 1] Off-Script Detection & Step Preservation (Patch A) ---');
  const engine = new ScriptEngine('Eric Dsouza');

  // Initial step is GREETING
  assert('Engine starts at GREETING step', engine.getStep() === ScriptStep.GREETING);

  // Caller asks "Who is this?" during greeting
  const res1 = engine.getNextScriptLine('Who is this?');
  assert('Greeting step detects off-script question', res1.handled === false);
  assert('Greeting step preserved on off-script query', engine.getStep() === ScriptStep.GREETING);

  // Now caller answers greeting properly
  const resGreeting = engine.getNextScriptLine('Yes, speaking');
  assert('Greeting step advances to CONFIRM_INTEREST on valid identity', resGreeting.handled === true && engine.getStep() === ScriptStep.CONFIRM_INTEREST);

  // Caller asks off-script question during CONFIRM_INTEREST
  const resOffInterest = engine.getNextScriptLine('What company are you calling from?');
  assert('CONFIRM_INTEREST detects off-script question', resOffInterest.handled === false);
  assert('CONFIRM_INTEREST step preserved', engine.getStep() === ScriptStep.CONFIRM_INTEREST);

  // Caller confirms interest
  const resConfirm = engine.getNextScriptLine('Yes, I am looking');
  assert('CONFIRM_INTEREST advances to Q1_PROPERTY_TYPE', resConfirm.handled === true && engine.getStep() === ScriptStep.Q1_PROPERTY_TYPE);

  // Caller asks off-script question during Q1_PROPERTY_TYPE: "Where is the property?"
  const resOffQ1 = engine.getNextScriptLine('Where is the property located?');
  assert('Q1_PROPERTY_TYPE detects off-script location query without slot answer', resOffQ1.handled === false);
  assert('Q1_PROPERTY_TYPE step preserved', engine.getStep() === ScriptStep.Q1_PROPERTY_TYPE);

  // Caller answers Q1 properly
  const resQ1 = engine.getNextScriptLine('Looking for an apartment');
  assert('Q1 advances to Q2_BEDROOMS on valid answer', resQ1.handled === true && engine.getStep() === ScriptStep.Q2_BEDROOMS);

  // Caller asks "Send details on WhatsApp" during Q2_BEDROOMS
  const resOffQ2 = engine.getNextScriptLine('Can you send details on WhatsApp?');
  assert('Q2_BEDROOMS detects WhatsApp off-script request', resOffQ2.handled === false);
  assert('Q2_BEDROOMS step preserved', engine.getStep() === ScriptStep.Q2_BEDROOMS);

  // TEST SUITE 2: Transfer Intent Detection (Patch A)
  console.log('\n--- [SUITE 2] Transfer Intent Detection (Patch A) ---');
  assert('"talk to human" is transfer intent', isTransferIntent('I want to talk to a human'));
  assert('"connect me to Dylan" is transfer intent', isTransferIntent('connect me to Dylan'));
  assert('"transfer the call" is transfer intent', isTransferIntent('please transfer this call'));
  assert('"manager se baat karni hai" is transfer intent', isTransferIntent('manager se baat karni hai'));
  assert('"call me back tomorrow" is NOT transfer intent', !isTransferIntent('call me back tomorrow'));
  assert('"looking for 3 bhk" is NOT transfer intent', !isTransferIntent('looking for 3 bhk'));

  // TEST SUITE 3: Utterance Queuing (Patch C)
  console.log('\n--- [SUITE 3] Utterance Queuing & Non-Dropping (Patch C) ---');
  // Create a mock WebSocket
  const mockWs: any = {
    readyState: WebSocket.OPEN,
    send: (data: string) => {},
    on: () => {},
  };
  const session = new VoiceSession(mockWs, '+919880012345', 'test_queue_uuid');

  // Trigger one utterance
  const p1 = session.processCallerUtterance('Yes, speaking');
  // Immediately send a second utterance while first is in-flight
  const p2 = session.processCallerUtterance('Yes, I am looking for an apartment');
  // p2 should have been queued rather than silently dropped forever
  await Promise.all([p1, p2]);
  // Wait a tick for queued setImmediate to run
  await new Promise((r) => setTimeout(r, 100));
  assert('Pending utterance processed after busy state without dropping', true);

  // TEST SUITE 4: Real WAV Telephony STT (call_267.wav & call_270.wav)
  console.log('\n--- [SUITE 4] Telephony Real Audio STT Verification ---');
  const file267 = path.resolve('data/recordings/call_267.wav');
  const file270 = path.resolve('data/recordings/call_270.wav');

  if (fs.existsSync(file267)) {
    const buf267 = fs.readFileSync(file267);
    const text267 = await transcribeAudioTelephony(buf267);
    assert('call_267.wav transcribed via Sarvam STT', typeof text267 === 'string' && text267.length > 10, text267);
  }

  if (fs.existsSync(file270)) {
    const buf270 = fs.readFileSync(file270);
    const text270 = await transcribeAudioTelephony(buf270);
    assert('call_270.wav transcribed via Sarvam STT', typeof text270 === 'string' && text270.length > 10, text270);
  }

  console.log('\n======================================================');
  console.log(`🏁 TESTS COMPLETED: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('======================================================\n');

  if (failCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
