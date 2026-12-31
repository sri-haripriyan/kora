import { Injectable } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class UsersService {
  constructor(private readonly authService: AuthService) {}

  async findById(userId: string) {
    return this.authService.getUserById(userId);
  }
}
