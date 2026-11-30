import 'dotenv/config';
import plivo from 'plivo';

async function testParams() {
  const authId = process.env.PLIVO_AUTH_ID;
  const authToken = process.env.PLIVO_AUTH_TOKEN;
  const phoneNumber = '918064348409';
  const appId = '17370092272385353';

  const ClientClass = (plivo as any)?.Client || (plivo as any)?.default?.Client || plivo;
  const client = new ClientClass(authId, authToken);

  console.log('Trying with app_id (snake_case)...');
  const res = await client.numbers.update(phoneNumber, {
    app_id: appId,
  });
  console.log('Update res:', res);

  const num = await client.numbers.get(phoneNumber);
  console.log('Number full object:', num);
}

testParams().catch(console.error);
