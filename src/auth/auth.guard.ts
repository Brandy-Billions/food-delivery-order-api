import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { Role } from './user.schema';

export interface CurrentUser {
  id: string;
  role: Role;
}
type AuthedRequest = Request & { user?: CurrentUser };

const IS_PUBLIC = 'isPublic';
const ROLES = 'roles';

/** Every route needs a token unless it is marked @Public(). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const Me = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<AuthedRequest>().user,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.readToken(request.headers.authorization);
    const allowed = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (allowed && !allowed.includes(user.role)) {
      throw new ForbiddenException(`Only a ${allowed.join(' or ')} can do this`);
    }
    request.user = user;
    return true;
  }

  private async readToken(header = ''): Promise<CurrentUser> {
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Missing bearer token');
    try {
      const { sub, role } = await this.jwt.verifyAsync<{ sub: string; role: Role }>(token);
      return { id: sub, role };
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
