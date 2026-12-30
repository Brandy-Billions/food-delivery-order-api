# Food Delivery Order API

[![CI](https://github.com/Brandy-Billions/food-delivery-order-api/actions/workflows/ci.yml/badge.svg)](https://github.com/Brandy-Billions/food-delivery-order-api/actions/workflows/ci.yml)

The order backend for a food delivery app with three kinds of user: customers, vendors and riders. It handles menus, stock, orders from placed to delivered, and rider assignment.

**Built with:** Nest.js, TypeScript, MongoDB, Mongoose, Jest, GitHub Actions

## Order flow

```mermaid
stateDiagram-v2
    [*] --> placed: customer
    placed --> accepted: vendor
    accepted --> preparing: vendor
    preparing --> ready: vendor
    ready --> picked_up: rider who claimed it
    picked_up --> delivered: rider
    placed --> cancelled: customer or vendor
    accepted --> cancelled: vendor
```

The rules live in one table, [`order-status.ts`](src/orders/order-status.ts). Anything not in it is refused, and every change is recorded with who made it and when.

## Problems it solves

| Problem | What this API does |
| --- | --- |
| Two customers buy the last plate | "Enough stock" is part of the update itself, so only one succeeds. |
| One item in a basket is sold out | Stock and the order are saved in one MongoDB transaction, so nothing is taken. |
| Five riders tap "claim" together | The update only matches an order with no rider, so exactly one wins. |
| The vendor accepts while the customer cancels | The update only matches the status that was checked. The slower one gets `409`. |
| The customer app sends a fake price | Prices are read from the database, never from the request. |
| The menu price changes later | The name and price are copied into the order. |
| Someone guesses an order id | You only see orders you are part of. Others return `404`. |

## Endpoints

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | Anyone | Get an access token |
| GET | `/stores`, `/stores/:id/menu` | Anyone | Browse stores and menus |
| POST, PATCH | `/stores`, `/stores/:id`, `/stores/:id/items` | Vendor | Manage a store and its menu |
| GET | `/stores/:id/summary` | Vendor | Revenue, order counts and top items |
| POST | `/orders` | Customer | Place an order |
| GET | `/orders`, `/orders/:id` | Everyone, own orders | List and view orders |
| PATCH | `/orders/:id/status` | Depends on the step | Move an order along, or cancel it |
| GET | `/orders/available` | Rider | Orders ready for pickup |
| POST | `/orders/:id/claim` | Rider | Take an order |
| GET | `/health` | Anyone | Checks the database |

Interactive docs are at `/docs`. Prices are in kobo.

## Run it

You need Node.js 22 and a MongoDB replica set (transactions require one): Docker, or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.

```bash
npm install
cp .env.example .env      # then fill in the values
docker compose up -d      # skip this if you use Atlas
npm run start:dev         # http://localhost:3001/docs
npm run seed              # in a second terminal: demo accounts, store and menu
```

## Tests

```bash
npm test
```

These run against a real MongoDB, because the race conditions are the point. They write test data, so use a local database rather than your live one. They include 20 customers racing for 5 plates and 5 riders claiming one order.

## Limits

This is a portfolio project. It has no payments, live location or notifications, and anyone can register as a vendor or rider. Rate limits are kept in memory, so running several copies would need a shared store such as Redis.
