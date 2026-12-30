import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { compare, hash } from 'bcryptjs';
import { Model, mongo } from 'mongoose';
import { LoginDto, RegisterDto } from './auth.dto';
import { Role, User } from './user.schema';

const ROUNDS = 10;
const DUPLICATE_KEY = 11000;

@Injectable()
export class AuthService {
  // Compared against when the email is unknown, so both failures take about the same time.
  private readonly dummyHash = hash('no-such-user', ROUNDS);

  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly jwt: JwtService,
  ) {}

  async register({ email, password, role }: RegisterDto) {
    try {
      const user = await this.users.create({ email, role, passwordHash: await hash(password, ROUNDS) });
      return this.issueToken(user.id, role);
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login({ email, password }: LoginDto) {
    const user = await this.users.findOne({ email });
    const matches = await compare(password, user?.passwordHash ?? (await this.dummyHash));
    if (!user || !matches) throw new UnauthorizedException('Wrong email or password');
    return this.issueToken(user.id, user.role);
  }

  private async issueToken(userId: string, role: Role) {
    return { accessToken: await this.jwt.signAsync({ sub: userId, role }) };
  }
}
