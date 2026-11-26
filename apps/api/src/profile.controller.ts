import { Controller, Get, Header, Headers } from '@nestjs/common';
import { ProfileService } from './profile.service.js';

@Controller({ path: 'me', version: '1' })
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  getProfile(@Headers('authorization') authorization: string | undefined) {
    return this.profiles.getProfile(authorization);
  }
}
