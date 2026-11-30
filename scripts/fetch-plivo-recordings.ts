import 'dotenv/config';
import { plivoClient } from '../src/pipeline/transfer.js';

async function fetchPlivoRecordings() {
  if (!plivoClient) {
    console.log('No plivoClient configured');
    return;
  }
  try {
    const list = await plivoClient.recordings.list({ limit: 20 });
    console.log('Total Plivo recordings found:', list.length);
    for (const r of list) {
      console.log(`Recording ID: ${r.recordingId} | Call UUID: ${r.callUuid} | URL: ${r.recordingUrl} | Duration: ${r.recordingDurationMs}ms | Created: ${r.recordingStartMs}`);
    }
  } catch (err: any) {
    console.error('Error fetching plivo recordings:', err.message);
  }
}

fetchPlivoRecordings();
