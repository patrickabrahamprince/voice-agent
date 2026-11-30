import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { pcmToMulaw, mulawToWav, transcribeAudioTelephony } from '../src/pipeline/tts.js';

async function main() {
  console.log('\n======================================================');
  console.log('🧪 TESTING: PCM -> G.711 µ-law -> mulawToWav -> STT');
  console.log('======================================================\n');

  const file267 = path.resolve('data/recordings/call_267.wav');
  if (!fs.existsSync(file267)) {
    throw new Error(`File not found: ${file267}`);
  }

  const rawWav = fs.readFileSync(file267);
  console.log(`Original WAV size: ${rawWav.length} bytes`);

  // Slice first ~2.0 seconds of PCM audio (8000Hz * 2 bytes * 2.0s = 32,000 bytes)
  const pcmSlice = rawWav.subarray(44, 44 + 32000);
  console.log(`Extracted 16-bit PCM slice: ${pcmSlice.length} bytes (~${(pcmSlice.length / 16000).toFixed(1)}s)`);

  // 1. Convert to 8kHz G.711 mulaw (simulating incoming Plivo telephony stream chunks)
  const mulawStream = pcmToMulaw(pcmSlice);
  console.log(`Encoded to G.711 mulaw: ${mulawStream.length} bytes (${mulawStream.length / 8000}s)`);

  // 2. Run through session.ts exact mulawToWav conversion
  const reconstructedWav = mulawToWav(mulawStream);
  console.log(`Reconstructed WAV: ${reconstructedWav.length} bytes (Header: ${reconstructedWav.subarray(0, 4).toString('ascii')}, Format: ${reconstructedWav.readUInt16LE(20)}, Rate: ${reconstructedWav.readUInt32LE(24)}Hz)`);

  // 3. Transcribe reconstructed WAV via Sarvam STT
  const startTime = Date.now();
  const transcript = await transcribeAudioTelephony(reconstructedWav);
  const elapsed = Date.now() - startTime;

  console.log(`\nSTT Result (${elapsed}ms): "${transcript}"\n`);

  if (!transcript || transcript.length === 0) {
    console.error('❌ STT returned empty transcript!');
    process.exit(1);
  }

  console.log('✅ TEST PASSED: mulawToWav + transcribeAudioTelephony pipeline verified.\n');
}

main().catch((err) => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
