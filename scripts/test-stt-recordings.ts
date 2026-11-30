import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { transcribeAudioTelephony } from '../src/pipeline/tts.js';

async function testRecordings() {
  const dir = path.join(process.cwd(), 'data', 'recordings');
  const files = ['call_267.wav', 'call_270.wav'];

  for (const f of files) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) {
      console.log(`File not found: ${p}`);
      continue;
    }
    const buf = fs.readFileSync(p);
    console.log(`\nTesting ${f} (${buf.length} bytes)...`);
    const t0 = Date.now();
    try {
      const res = await transcribeAudioTelephony(buf);
      console.log(`Result for ${f} in ${Date.now() - t0}ms: "${res}"`);
    } catch (err: any) {
      console.error(`Error transcribing ${f}:`, err.message);
    }
  }
}

testRecordings().catch(console.error);
