import { Role } from '../src/auth/user.schema';
import { canMove, OrderStatus as S } from '../src/orders/order-status';

describe('order flow', () => {
  it('allows exactly these moves', () => {
    const allowed: string[] = [];
    for (const from of Object.values(S)) {
      for (const to of Object.values(S)) {
        for (const role of Object.values(Role)) {
          if (canMove(from, to, role)) allowed.push(`${from} > ${to} by ${role}`);
        }
      }
    }
    expect(allowed.sort()).toEqual([
      'accepted > cancelled by vendor',
      'accepted > preparing by vendor',
      'picked_up > delivered by rider',
      'placed > accepted by vendor',
      'placed > cancelled by customer',
      'placed > cancelled by vendor',
      'preparing > ready by vendor',
      'ready > picked_up by rider',
    ]);
  });
});
