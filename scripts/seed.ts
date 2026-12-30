import 'dotenv/config';

/**
 * Creates demo accounts, a store and a menu through the running API.
 * Usage: start the API, then run: npm run seed
 */
const url = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3001}`;
const suffix = Date.now();
const password = 'demo-password';

async function post(path: string, body: object, token?: string) {
  const response = await fetch(url + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} failed: ${response.status} ${await response.text()}`);
  return response.json();
}

async function main() {
  const tokens: Record<string, string> = {};
  for (const role of ['customer', 'vendor', 'rider']) {
    const email = `${role}-${suffix}@example.com`;
    tokens[role] = (await post('/auth/register', { email, password, role })).accessToken;
    console.log(`${role}: ${email} / ${password}`);
  }

  const store = await post('/stores', { name: 'Demo Kitchen' }, tokens.vendor);
  const menu = [
    { name: 'Jollof rice', price: 250000, stock: 20 },
    { name: 'Fried plantain', price: 80000, stock: 30 },
    { name: 'Grilled fish', price: 450000, stock: 5 },
  ];
  console.log(`store: ${store._id}`);
  for (const item of menu) {
    const { _id } = await post(`/stores/${store._id}/items`, item, tokens.vendor);
    console.log(`item: ${_id} ${item.name}`);
  }
}

void main();
