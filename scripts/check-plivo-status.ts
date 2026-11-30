import 'dotenv/config';
import plivo from 'plivo';

async function checkPlivo() {
  const authId = process.env.PLIVO_AUTH_ID;
  const authToken = process.env.PLIVO_AUTH_TOKEN;
  const phoneNumber = process.env.PLIVO_PHONE_NUMBER || '+918064348409';

  console.log(`Checking Plivo Account: ${authId}`);
  const ClientClass = (plivo as any)?.Client || (plivo as any)?.default?.Client || plivo;
  const client = new ClientClass(authId, authToken);
  console.log('Client keys:', Object.keys(client));

  try {
    // 1. Get Phone Number Details
    console.log('\n--- Plivo Phone Numbers ---');
    const numbers = await client.numbers.list();
    console.log(`Found ${numbers.length} numbers:`);
    for (const n of numbers) {
      console.log(`- Number: ${n.number} | AppID: ${n.appId} | SubAccount: ${n.subAccount} | Active: ${n.active}`);
    }

    // 2. Get Applications Details
    console.log('\n--- Plivo Applications ---');
    const apps = await client.applications.list();
    console.log(`Found ${apps.length} applications:`);
    for (const a of apps) {
      console.log(`- App: "${a.appName}" (ID: ${a.appId}) | Answer URL: ${a.answerUrl} | Hangup URL: ${a.hangupUrl}`);
    }

    // 3. Get Last 10 Calls
    console.log('\n--- Last 10 Calls ---');
    const calls = await client.calls.list({ limit: 10 });
    console.log(`Found ${calls.length} recent calls:`);
    for (const c of calls) {
      console.log(`- Time: ${c.initiationTime} | From: ${c.fromNumber} | To: ${c.toNumber} | Status: ${c.callStatus} | Hangup Cause: ${c.hangupCause} | Code: ${c.hangupCauseCode}`);
    }

  } catch (err: any) {
    console.error('Plivo API Error:', err.message, err.stack);
  }
}

checkPlivo().catch(console.error);
