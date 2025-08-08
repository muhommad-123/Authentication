import { Injectable, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import * as bcrypt from 'bcryptjs'; // Changed from bcrypt to bcryptjs
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class UsersService {
  private readonly SALT_ROUNDS = 10;
  private readonly jwtSecret = 'secret_key';

  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async create(user: Partial<User>): Promise<{ success: boolean }> {
    try {
      // Email uniqueness check
      const existing = await this.usersRepository.findOne({ where: { email: user.email } });
      if (existing) {
        return { success: false };
      }
      // Validate password exists
      if (!user.password) {
        throw new BadRequestException('Password is required');
      }
      // Validate password strength (optional)
      if (user.password.length < 8) {
        throw new BadRequestException('Password must be at least 8 characters');
      }
      // Hash password with bcryptjs
      const hashedPassword = await bcrypt.hash(user.password, this.SALT_ROUNDS);
      // Create and save user
      const newUser = this.usersRepository.create({
        ...user,
        password: hashedPassword,
      });
      await this.usersRepository.save(newUser);
      return { success: true };
    } catch (error) {
      console.error('Error creating user:', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to create user');
    }
  }

  async findAll(): Promise<User[]> {
    try {
      return await this.usersRepository.find();
    } catch (error) {
      console.error('Error fetching users:', error);
      throw new InternalServerErrorException('Failed to fetch users');
    }
  }

  async verifyPassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
    try {
      return await bcrypt.compare(plainPassword, hashedPassword);
    } catch (error) {
      console.error('Error verifying password:', error);
      throw new InternalServerErrorException('Failed to verify password');
    }
  }

  async login(email: string, password: string): Promise<{ success: boolean; token?: string }> {
    const user = await this.usersRepository.findOne({ where: { email } });
    if (!user) {
      return { success: false, token: '' };
    }
    const isMatch = await this.verifyPassword(password, user.password);
    if (!isMatch) {
      return { success: false, token: '' };
    }
    const token = this.jwtService.sign({ sub: user.id, email: user.email }, { secret: this.jwtSecret });
    return { success: true, token };
  }
}