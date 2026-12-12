import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CollabGateway } from './collab.gateway';

@Global()
@Module({
  imports: [AuthModule],
  providers: [CollabGateway],
  exports: [CollabGateway],
})
export class WebSocketModule {}
