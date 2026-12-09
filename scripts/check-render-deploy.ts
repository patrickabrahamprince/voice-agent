import 'dotenv/config';

const RENDER_BASE = 'https://mittal-palms-voice-agent.onrender.com';
const ADMIN_TOKEN = process.env.ADMIN_SECRET_TOKEN;
if (!ADMIN_TOKEN) throw new Error('ADMIN_SECRET_TOKEN environment variable is required.');

async function checkDeployedVersion() {
  console.log('Querying Render simulator to verify deployed version...');
  
  // 1. Start a test simulated call
  const callRes = await fetch(`${RENDER_BASE}/api/simulator/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-token': ADMIN_TOKEN },
    body: JSON.stringify({ callerNumber: '+919999988888', callerName: 'Eric Dsouza' }),
  });
  
  if (!callRes.ok) {
    console.error('Failed to start simulator call:', callRes.status, await callRes.text());
    return;
  }
  
  const callData = await callRes.json();
  console.log('Simulator call started:', callData.streamSid);
  console.log('Greeting received:', callData.greeting);

  // 2. Send an off-script utterance right at greeting: "Who is this?"
  // If OLD code is running: it will return "Great to connect with you, Eric! I am Nisha Prasad..." and step will be CONFIRM_INTEREST.
  // If NEW code (ec4bafe) is running: it will recognize off-script question!
  const uRes = await fetch(`${RENDER_BASE}/api/simulator/utterance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-token': ADMIN_TOKEN },
    body: JSON.stringify({ streamSid: callData.streamSid, text: 'Who is this?' }),
  });

  const uData = await uRes.json();
  console.log('\nResponse to off-script "Who is this?":');
  console.log('Reply text:', uData.replyText);

  // 3. Hangup
  await fetch(`${RENDER_BASE}/api/simulator/hangup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-token': ADMIN_TOKEN },
    body: JSON.stringify({ streamSid: callData.streamSid }),
  });

  const isOldCode = uData.replyText && uData.replyText.startsWith('Great to connect with you');
  if (isOldCode) {
    console.log('\n⏳ Render is STILL RUNNING PREVIOUS DEPLOY (or currently building).');
  } else {
    console.log('\n🎉 Render is RUNNING NEW DEPLOY (ec4bafe)! Off-script routing active!');
  }
}

checkDeployedVersion().catch((err) => {
  console.error('Error checking deployed version:', err);
});
