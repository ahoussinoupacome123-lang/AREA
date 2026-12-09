import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/public.decorator';
import {
  ApiNotFound,
  ApiPage,
  ApiPagination,
  ApiUnauthorized,
  ApiValidationFailed,
  ErrorEnvelope,
} from '../common/api-docs';
import { ApiError, ErrorCode } from '../common/errors';
import { paginate } from '../common/pagination';
import { EnabledRequest, Run, ValidationVerdict, Workflow, WorkflowInput } from './workflow.dto';
import { WorkflowsService } from './workflows.service';

/** A malformed id is a missing resource, not a 400 with a parser message. */
const uuid = new ParseUUIDPipe({
  exceptionFactory: () => new ApiError(ErrorCode.NOT_FOUND, 'No such workflow'),
});

const NOT_CONNECTED = () =>
  ApiResponse({
    status: 409,
    type: ErrorEnvelope,
    description: 'SERVICE_NOT_CONNECTED: enabling needs every service of the workflow; `details.services` lists the missing ones',
  });

@ApiTags('workflows')
@ApiBearerAuth()
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Get()
  @ApiOperation({ summary: "The user's workflows, oldest first" })
  @ApiPagination()
  @ApiPage(Workflow, 'A page of workflows')
  @ApiUnauthorized()
  async list(@CurrentUser() user: AuthUser, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return paginate(await this.workflows.list(user.id), limit, cursor);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a workflow',
    description: 'Structural validation happens here, on the server (M17, contract section 6).',
  })
  @ApiCreatedResponse({ type: Workflow, description: 'Created' })
  @ApiValidationFailed()
  @NOT_CONNECTED()
  @ApiUnauthorized()
  create(@CurrentUser() user: AuthUser, @Body() body: WorkflowInput): Promise<Workflow> {
    return this.workflows.create(user.id, body);
  }

  @Post('validate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Check a workflow without saving it',
    description:
      'Runs exactly the validation of POST /workflows and writes nothing. The builder asks this ' +
      'instead of re-implementing the rules (answer to Pacome’s architecture question).',
  })
  @ApiOkResponse({ type: ValidationVerdict, description: 'The workflow would be accepted' })
  @ApiValidationFailed()
  @ApiUnauthorized()
  validate(@Body() body: WorkflowInput): ValidationVerdict {
    this.workflows.validate(body);
    return { valid: true };
  }

  @Get(':id')
  @ApiOperation({ summary: 'One workflow' })
  @ApiOkResponse({ type: Workflow, description: 'The workflow' })
  @ApiNotFound()
  @ApiUnauthorized()
  get(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<Workflow> {
    return this.workflows.get(user.id, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Replace a workflow' })
  @ApiOkResponse({ type: Workflow, description: 'Updated' })
  @ApiValidationFailed()
  @ApiNotFound()
  @NOT_CONNECTED()
  @ApiUnauthorized()
  replace(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() body: WorkflowInput) {
    return this.workflows.replace(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a workflow and its runs' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiNotFound()
  @ApiUnauthorized()
  delete(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<void> {
    return this.workflows.delete(user.id, id);
  }

  @Put(':id/enabled')
  @ApiOperation({
    summary: 'Enable or disable a workflow',
    description: 'The one write the mobile client makes (M24): a phone never sends a whole definition to flip a switch.',
  })
  @ApiOkResponse({ type: Workflow, description: 'The new state' })
  @ApiNotFound()
  @NOT_CONNECTED()
  @ApiValidationFailed()
  @ApiUnauthorized()
  setEnabled(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() body: EnabledRequest) {
    return this.workflows.setEnabled(user.id, id, body.enabled);
  }
}

@ApiTags('runs')
@ApiBearerAuth()
@Controller('runs')
export class RunsController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Get()
  @ApiOperation({
    summary: 'What the workflows did, newest first',
    description: 'Contract 8.3. Per-node outcomes name the failing step; `attempts` shows ENG-RETRY.',
  })
  @ApiQuery({ name: 'workflow_id', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiPagination()
  @ApiPage(Run, 'A page of runs')
  @ApiNotFound()
  @ApiUnauthorized()
  async list(
    @CurrentUser() user: AuthUser,
    @Query('workflow_id') workflowId?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    return paginate(await this.workflows.listRuns(user.id, workflowId), limit, cursor);
  }
}
