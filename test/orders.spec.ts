import { randomUUID } from 'node:crypto';
import { getConnectionToken } from '@nestjs/mongoose';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/setup';

process.env.RATE_LIMIT = process.env.AUTH_RATE_LIMIT = '100000';

type Auth = { Authorization: string };

describe('Food Delivery Order API', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    setupApp(app);
    await app.listen(0);
    // Wait for the indexes, because the duplicate email test depends on one.
    const connection = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(connection.models).map((model) => model.init()));
  });

  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  async function newUser(role: 'customer' | 'vendor' | 'rider'): Promise<Auth> {
    const { body } = await http()
      .post('/auth/register')
      .send({ email: `${randomUUID()}@example.com`, password: 'password123', role })
      .expect(201);
    return { Authorization: `Bearer ${body.accessToken}` };
  }

  async function newStore(stock = 10) {
    const vendor = await newUser('vendor');
    const store = await http().post('/stores').set(vendor).send({ name: 'Test Kitchen' }).expect(201);
    const add = async (name: string, price: number) => {
      const url = `/stores/${store.body._id}/items`;
      const { body } = await http().post(url).set(vendor).send({ name, price, stock }).expect(201);
      return body._id as string;
    };
    return { vendor, id: store.body._id as string, rice: await add('Rice', 2000), fish: await add('Fish', 5000) };
  }
  type TestStore = Awaited<ReturnType<typeof newStore>>;

  function place(customer: Auth, store: TestStore, items: [string, number][] = [[store.rice, 1]]) {
    return http()
      .post('/orders')
      .set(customer)
      .send({
        storeId: store.id,
        address: '12 Allen Avenue, Ikeja',
        items: items.map(([menuItemId, quantity]) => ({ menuItemId, quantity })),
      });
  }

  const move = (who: Auth, orderId: string, status: string) =>
    http().patch(`/orders/${orderId}/status`).set(who).send({ status });

  async function stockOf(store: TestStore, itemId: string) {
    const { body } = await http().get(`/stores/${store.id}/menu`).expect(200);
    return body.find((item: { _id: string }) => item._id === itemId).stock;
  }

  async function readyOrder(store: TestStore, customer: Auth) {
    const { body } = await place(customer, store).expect(201);
    for (const status of ['accepted', 'preparing', 'ready']) await move(store.vendor, body._id, status).expect(200);
    return body._id as string;
  }

  describe('accounts and roles', () => {
    it('logs in with the right password only, and refuses a duplicate email', async () => {
      const account = { email: `${randomUUID()}@example.com`, password: 'password123' };
      await http().post('/auth/register').send({ ...account, role: 'customer' }).expect(201);
      await http().post('/auth/register').send({ ...account, role: 'customer' }).expect(409);
      await http().post('/auth/login').send(account).expect(200);
      await http().post('/auth/login').send({ ...account, password: 'wrong-password' }).expect(401);
    });

    it('keeps each role to its own actions', async () => {
      const store = await newStore();
      const customer = await newUser('customer');
      await http().get('/orders').expect(401);
      await http().post('/stores').set(customer).send({ name: 'Nope' }).expect(403);
      await http().get('/orders/available').set(customer).expect(403);
      await place(store.vendor, store).expect(403);
    });

    it("stops a vendor changing or viewing another vendor's store", async () => {
      const store = await newStore();
      const other = await newUser('vendor');
      await http().patch(`/stores/${store.id}`).set(other).send({ isOpen: false }).expect(403);
      await http().patch(`/stores/${store.id}/items/${store.rice}`).set(other).send({ price: 1 }).expect(403);
      await http().get(`/stores/${store.id}/summary`).set(other).expect(403);
    });
  });

  it('rejects a menu update with a missing or negative value', async () => {
    const store = await newStore();
    for (const change of [{ price: null }, { stock: -1 }, { name: null }]) {
      await http().patch(`/stores/${store.id}/items/${store.rice}`).set(store.vendor).send(change).expect(400);
    }
    await http().patch(`/stores/${store.id}`).set(store.vendor).send({ isOpen: null }).expect(400);
  });

  describe('placing an order', () => {
    it('uses database prices, reserves stock and keeps the price paid', async () => {
      const store = await newStore(10);
      const customer = await newUser('customer');
      const { body } = await place(customer, store, [[store.rice, 2], [store.fish, 1]]).expect(201);
      expect(body).toMatchObject({ total: 9000, status: 'placed' });
      expect(await stockOf(store, store.rice)).toBe(8);

      const url = `/stores/${store.id}/items/${store.rice}`;
      await http().patch(url).set(store.vendor).send({ price: 9999 }).expect(200);
      const saved = await http().get(`/orders/${body._id}`).set(customer).expect(200);
      expect(saved.body.total).toBe(9000);
    });

    it('takes no stock at all when one of the items is unavailable', async () => {
      const store = await newStore(5);
      const customer = await newUser('customer');
      await place(customer, store, [[store.rice, 2], [store.fish, 6]]).expect(409);
      expect(await stockOf(store, store.rice)).toBe(5);
    });

    it('never sells more than there is when orders arrive together', async () => {
      const store = await newStore(5);
      const customer = await newUser('customer');
      const responses = await Promise.all(Array.from({ length: 20 }, () => place(customer, store)));
      expect(responses.filter((r) => r.status === 201)).toHaveLength(5);
      expect(responses.filter((r) => r.status === 409)).toHaveLength(15);
      expect(await stockOf(store, store.rice)).toBe(0);
    });

    it('rejects bad orders', async () => {
      const [store, other] = [await newStore(), await newStore()];
      const customer = await newUser('customer');
      await place(customer, store, []).expect(400);
      await place(customer, store, [[store.rice, 0]]).expect(400);
      await place(customer, store, [[store.rice, 1], [store.rice, 1]]).expect(400);
      await place(customer, store, [[other.rice, 1]]).expect(404);
      await http().patch(`/stores/${store.id}`).set(store.vendor).send({ isOpen: false }).expect(200);
      await place(customer, store).expect(409);
    });
  });

  describe('order flow', () => {
    it('goes from placed to delivered, with a history', async () => {
      const store = await newStore();
      const [customer, rider] = [await newUser('customer'), await newUser('rider')];
      const id = await readyOrder(store, customer);

      await http().post(`/orders/${id}/claim`).set(rider).expect(200);
      await move(rider, id, 'picked_up').expect(200);
      const { body } = await move(rider, id, 'delivered').expect(200);
      expect(body.history.map((change: { status: string }) => change.status)).toEqual([
        'placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered',
      ]);

      const summary = await http().get(`/stores/${store.id}/summary`).set(store.vendor).expect(200);
      expect(summary.body).toEqual({
        days: 7,
        revenue: 2000,
        orders: { delivered: 1 },
        topItems: [{ name: 'Rice', quantity: 1 }],
      });
    });

    it('refuses skipped steps and the wrong person', async () => {
      const store = await newStore();
      const customer = await newUser('customer');
      const { body } = await place(customer, store).expect(201);
      await move(store.vendor, body._id, 'delivered').expect(409);
      await move(customer, body._id, 'accepted').expect(409);
      await move(await newUser('customer'), body._id, 'cancelled').expect(404);
      await move(await newUser('vendor'), body._id, 'accepted').expect(404);
      await move(await newUser('rider'), body._id, 'picked_up').expect(404);
    });

    it('returns stock when cancelled, and only once', async () => {
      const store = await newStore(10);
      const customer = await newUser('customer');
      const { body } = await place(customer, store, [[store.rice, 4]]).expect(201);
      const responses = await Promise.all([
        move(customer, body._id, 'cancelled'),
        move(store.vendor, body._id, 'cancelled'),
        move(customer, body._id, 'cancelled'),
      ]);
      expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409]);
      expect(await stockOf(store, store.rice)).toBe(10);
    });

    it('does not let an order be both accepted and cancelled', async () => {
      const store = await newStore();
      const customer = await newUser('customer');
      const { body } = await place(customer, store).expect(201);
      const responses = await Promise.all([
        move(store.vendor, body._id, 'accepted'),
        move(customer, body._id, 'cancelled'),
      ]);
      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it('gives an order to one rider only', async () => {
      const store = await newStore();
      const id = await readyOrder(store, await newUser('customer'));
      const riders = await Promise.all(Array.from({ length: 5 }, () => newUser('rider')));
      const responses = await Promise.all(riders.map((rider) => http().post(`/orders/${id}/claim`).set(rider)));
      expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    });
  });

  it('pages through orders without gaps or repeats', async () => {
    const store = await newStore();
    const customer = await newUser('customer');
    const placed: string[] = [];
    for (let i = 0; i < 5; i++) placed.unshift((await place(customer, store).expect(201)).body._id);

    const seen: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const url: string = `/orders?limit=2${cursor && `&cursor=${cursor}`}`;
      const { body } = await http().get(url).set(customer).expect(200);
      seen.push(...body.data.map((order: { _id: string }) => order._id));
      cursor = body.nextCursor;
    }
    expect(seen).toEqual(placed);
  });

  it('treats special characters in a search as plain text', async () => {
    await http().get('/stores').query({ search: '(.*' }).expect(200, { data: [], nextCursor: null });
  });
});
