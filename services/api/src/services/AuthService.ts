import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ConflictError, UnauthorizedError } from '../domain/errors.js';
import { toPublicUser, type PublicUser } from '../domain/types.js';
import { loginSchema, parse, registerSchema } from '../domain/validation.js';
import type { UserRepository } from '../repositories/interfaces.js';

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly jwtSecret: string,
    private readonly jwtExpiresIn: string = '1d',
  ) {}

  async register(input: unknown): Promise<AuthResult> {
    const data = parse(registerSchema, input);
    if (await this.users.findByEmail(data.email)) {
      throw new ConflictError('An account with this email already exists');
    }
    const passwordHash = await bcrypt.hash(data.password, 10);
    const user = await this.users.create({ email: data.email, name: data.name, passwordHash });
    return { token: this.sign(user.id), user: toPublicUser(user) };
  }

  async login(input: unknown): Promise<AuthResult> {
    const data = parse(loginSchema, input);
    const user = await this.users.findByEmail(data.email);
    // Same error for "no such user" and "wrong password": don't reveal which emails exist.
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      throw new UnauthorizedError('Invalid email or password');
    }
    return { token: this.sign(user.id), user: toPublicUser(user) };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedError();
    return toPublicUser(user);
  }

  /** Returns the user id in a valid token, or throws. */
  verifyToken(token: string): string {
    try {
      const payload = jwt.verify(token, this.jwtSecret, { algorithms: ['HS256'] });
      if (typeof payload === 'string' || typeof payload.sub !== 'string') {
        throw new Error('bad payload');
      }
      return payload.sub;
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }

  private sign(userId: string): string {
    return jwt.sign({}, this.jwtSecret, {
      subject: userId,
      algorithm: 'HS256',
      expiresIn: this.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    });
  }
}
