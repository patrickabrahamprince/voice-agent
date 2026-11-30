import 'dotenv/config';
import plivo from 'plivo';

async function checkApp() {
  const authId = process.env.PLIVO_AUTH_ID;
  const authToken = process.env.PLIVO_AUTH_TOKEN;
  const appId = '17370092272385353';

  const ClientClass = (plivo as any)?.Client || (plivo as any)?.default?.Client || plivo;
  const client = new ClientClass(authId, authToken);

  console.log(`Checking Application ${appId}...`);
  const app = await client.applications.get(appId);
  console.log('App Name:', app.appName);
  console.log('Answer URL:', app.answerUrl);
  console.log('Answer Method:', app.answerMethod);
  console.log('Hangup URL:', app.hangupUrl);
  console.log('Hangup Method:', app.hangupMethod);

  // If hangupUrl is not set, set it
  if (!app.hangupUrl || app.hangupUrl.includes('localhost')) {
    console.log('Updating hangup_url to production endpoint...');
    await client.applications.update(appId, {
      hangup_url: 'https://mittal-palms-voice-agent.onrender.com/hangup',
      hangup_method: 'POST',
    });
    console.log('✅ Hangup URL updated to https://mittal-palms-voice-agent.onrender.com/hangup');
  }
}

checkApp().catch(console.error);
