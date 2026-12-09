import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator';

class PingResponse {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok';
}

@ApiTags('discovery')
@Controller()
export class PingController {
  @Public()
  @Get('ping')
  @ApiOperation({ summary: 'Liveness, used by the clients to validate a typed address' })
  @ApiOkResponse({ type: PingResponse, description: 'The server is up' })
  ping(): PingResponse {
    return { status: 'ok' };
  }
}
