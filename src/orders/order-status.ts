import { Role } from '../auth/user.schema';

export enum OrderStatus {
  Placed = 'placed',
  Accepted = 'accepted',
  Preparing = 'preparing',
  Ready = 'ready',
  PickedUp = 'picked_up',
  Delivered = 'delivered',
  Cancelled = 'cancelled',
}

/**
 * The whole order flow in one table: from this status, to that status, by these roles.
 * Anything not listed is refused.
 */
const FLOW: Record<OrderStatus, Partial<Record<OrderStatus, Role[]>>> = {
  [OrderStatus.Placed]: {
    [OrderStatus.Accepted]: [Role.Vendor],
    [OrderStatus.Cancelled]: [Role.Customer, Role.Vendor],
  },
  [OrderStatus.Accepted]: {
    [OrderStatus.Preparing]: [Role.Vendor],
    [OrderStatus.Cancelled]: [Role.Vendor],
  },
  [OrderStatus.Preparing]: { [OrderStatus.Ready]: [Role.Vendor] },
  [OrderStatus.Ready]: { [OrderStatus.PickedUp]: [Role.Rider] },
  [OrderStatus.PickedUp]: { [OrderStatus.Delivered]: [Role.Rider] },
  [OrderStatus.Delivered]: {},
  [OrderStatus.Cancelled]: {},
};

export function canMove(from: OrderStatus, to: OrderStatus, role: Role) {
  return FLOW[from][to]?.includes(role) ?? false;
}
