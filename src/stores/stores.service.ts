import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { toPage } from '../common/paging';
import { CreateItemDto, CreateStoreDto, ListStoresDto, UpdateItemDto, UpdateStoreDto } from './stores.dto';
import { MenuItem, Store } from './stores.schema';

@Injectable()
export class StoresService {
  constructor(
    @InjectModel(Store.name) private readonly stores: Model<Store>,
    @InjectModel(MenuItem.name) private readonly items: Model<MenuItem>,
  ) {}

  create(ownerId: string, dto: CreateStoreDto) {
    return this.stores.create({ ...dto, ownerId: new Types.ObjectId(ownerId) });
  }

  async list({ search, cursor, limit }: ListStoresDto) {
    const rows = await this.stores
      .find({
        ...(search ? { name: { $regex: `^${escapeRegex(search)}`, $options: 'i' } } : {}),
        ...(cursor ? { _id: { $lt: new Types.ObjectId(cursor) } } : {}),
      })
      .select('-ownerId')
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
    return toPage(rows, limit);
  }

  async menu(storeId: string) {
    const store = await this.findOrFail(storeId);
    return this.items.find({ storeId: store._id }).sort({ name: 1 }).lean();
  }

  async update(ownerId: string, storeId: string, dto: UpdateStoreDto) {
    const store = await this.findOwned(ownerId, storeId);
    return store.set(dto).save();
  }

  async addItem(ownerId: string, storeId: string, dto: CreateItemDto) {
    const store = await this.findOwned(ownerId, storeId);
    return this.items.create({ ...dto, storeId: store._id });
  }

  async updateItem(ownerId: string, storeId: string, itemId: string, dto: UpdateItemDto) {
    const store = await this.findOwned(ownerId, storeId);
    const item = await this.items.findOneAndUpdate(
      { _id: new Types.ObjectId(itemId), storeId: store._id },
      { $set: dto },
      { new: true, runValidators: true },
    );
    if (!item) throw new NotFoundException('Menu item not found');
    return item;
  }

  async findOrFail(storeId: string) {
    const store = await this.stores.findById(storeId);
    if (!store) throw new NotFoundException('Store not found');
    return store;
  }

  async findOwned(ownerId: string, storeId: string) {
    const store = await this.findOrFail(storeId);
    if (!store.ownerId.equals(ownerId)) throw new ForbiddenException('This is not your store');
    return store;
  }

  async ownedIds(ownerId: string) {
    const stores = await this.stores.find({ ownerId: new Types.ObjectId(ownerId) }).select('_id').lean();
    return stores.map((store) => store._id);
  }
}

/** Without this, a search such as "(" would crash the query, and a crafted one could be very slow. */
function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
