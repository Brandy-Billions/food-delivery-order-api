import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import type { CurrentUser } from '../auth/auth.guard';
import { Role } from '../auth/user.schema';
import { PageDto, toPage } from '../common/paging';
import { MenuItem } from '../stores/stores.schema';
import { StoresService } from '../stores/stores.service';
import { canMove, OrderStatus } from './order-status';
import { Order, OrderLine } from './order.schema';
import { ListOrdersDto, OrderLineDto, PlaceOrderDto } from './orders.dto';

@Injectable()
export class OrdersService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Order.name) private readonly orders: Model<Order>,
    @InjectModel(MenuItem.name) private readonly items: Model<MenuItem>,
    private readonly stores: StoresService,
  ) {}

  /** Stock for every item and the order itself are saved together, or nothing is. */
  async place(customerId: string, dto: PlaceOrderDto) {
    const store = await this.stores.findOrFail(dto.storeId);
    if (!store.isOpen) throw new ConflictException('This store is closed');

    return this.inTransaction(async (session) => {
      const lines: OrderLine[] = [];
      for (const line of dto.items) lines.push(await this.reserve(store._id, line, session));

      const by = new Types.ObjectId(customerId);
      const [order] = await this.orders.create(
        [
          {
            customerId: by,
            storeId: store._id,
            lines,
            total: lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
            address: dto.address,
            status: OrderStatus.Placed,
            history: [{ status: OrderStatus.Placed, by, at: new Date() }],
          },
        ],
        { session },
      );
      return order;
    });
  }

  async list(me: CurrentUser, { status, cursor, limit }: ListOrdersDto) {
    const rows = await this.orders
      .find({
        ...(await this.visibleTo(me)),
        ...(status ? { status } : {}),
        ...(cursor ? { _id: { $lt: new Types.ObjectId(cursor) } } : {}),
      })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    return toPage(rows, limit);
  }

  async get(me: CurrentUser, id: string) {
    const order = await this.orders.findOne({ ...(await this.visibleTo(me)), _id: new Types.ObjectId(id) });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  /** Oldest first, so the order that has waited longest is offered first. */
  async available({ cursor, limit }: PageDto) {
    const rows = await this.orders
      .find({
        status: OrderStatus.Ready,
        riderId: null,
        ...(cursor ? { _id: { $gt: new Types.ObjectId(cursor) } } : {}),
      })
      .select('storeId address total createdAt')
      .sort({ _id: 1 })
      .limit(limit + 1)
      .lean();
    return toPage(rows, limit);
  }

  /** "riderId is still null" is part of the update itself, so only one rider can win. */
  async claim(riderId: string, id: string) {
    const order = await this.orders.findOneAndUpdate(
      { _id: new Types.ObjectId(id), status: OrderStatus.Ready, riderId: null },
      { $set: { riderId: new Types.ObjectId(riderId) } },
      { new: true },
    );
    if (!order) throw new ConflictException('This order is no longer available');
    return order;
  }

  async changeStatus(me: CurrentUser, id: string, to: OrderStatus) {
    const current = await this.get(me, id);
    if (!canMove(current.status, to, me.role)) {
      throw new ConflictException(`A ${me.role} cannot change this order from ${current.status} to ${to}`);
    }

    return this.inTransaction(async (session) => {
      // Matches on the status we just checked. If someone changed it since, nothing is updated.
      const updated = await this.orders.findOneAndUpdate(
        { _id: current._id, status: current.status },
        {
          $set: { status: to },
          $push: { history: { status: to, by: new Types.ObjectId(me.id), at: new Date() } },
        },
        { new: true, session },
      );
      if (!updated) throw new ConflictException('The order was changed by someone else. Reload and try again');
      if (to === OrderStatus.Cancelled) await this.restock(updated.lines, session);
      return updated;
    });
  }

  async summary(ownerId: string, storeId: string, days: number) {
    const store = await this.stores.findOwned(ownerId, storeId);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const recent = { storeId: store._id, createdAt: { $gte: since } };

    const [byStatus, topItems] = await Promise.all([
      this.orders.aggregate<{ _id: OrderStatus; orders: number; total: number }>([
        { $match: recent },
        { $group: { _id: '$status', orders: { $sum: 1 }, total: { $sum: '$total' } } },
      ]),
      this.orders.aggregate<{ name: string; quantity: number }>([
        { $match: { ...recent, status: OrderStatus.Delivered } },
        { $unwind: '$lines' },
        {
          $group: {
            _id: '$lines.menuItemId',
            name: { $last: '$lines.name' },
            quantity: { $sum: '$lines.quantity' },
          },
        },
        { $sort: { quantity: -1, name: 1 } },
        { $limit: 5 },
        { $project: { _id: 0, name: 1, quantity: 1 } },
      ]),
    ]);

    return {
      days,
      revenue: byStatus.find((row) => row._id === OrderStatus.Delivered)?.total ?? 0,
      orders: Object.fromEntries(byStatus.map((row) => [row._id, row.orders])),
      topItems,
    };
  }

  /** "Enough stock" is part of the update itself, so two customers cannot both buy the last one. */
  private async reserve(storeId: Types.ObjectId, line: OrderLineDto, session: ClientSession): Promise<OrderLine> {
    const filter = { _id: new Types.ObjectId(line.menuItemId), storeId };
    const item = await this.items.findOneAndUpdate(
      { ...filter, stock: { $gte: line.quantity } },
      { $inc: { stock: -line.quantity } },
      { session },
    );
    if (item) return { menuItemId: item._id, name: item.name, price: item.price, quantity: line.quantity };

    const existing = await this.items.findOne(filter).session(session);
    if (!existing) throw new NotFoundException(`Menu item ${line.menuItemId} is not sold by this store`);
    throw new ConflictException(`Only ${existing.stock} of ${existing.name} left`);
  }

  private async restock(lines: OrderLine[], session: ClientSession) {
    await this.items.bulkWrite(
      lines.map((line) => ({
        updateOne: { filter: { _id: line.menuItemId }, update: { $inc: { stock: line.quantity } } },
      })),
      { session },
    );
  }

  /** Customers see their own orders, vendors their stores' orders, riders the ones they claimed. */
  private async visibleTo({ id, role }: CurrentUser) {
    if (role === Role.Vendor) return { storeId: { $in: await this.stores.ownedIds(id) } };
    const userId = new Types.ObjectId(id);
    return role === Role.Rider ? { riderId: userId } : { customerId: userId };
  }

  /** The driver reruns `work` if it collides with another transaction, so it must not have outside effects. */
  private inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    return this.connection.withSession((session) => session.withTransaction(() => work(session)));
  }
}
