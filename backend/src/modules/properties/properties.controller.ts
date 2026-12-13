import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { MoveFurnitureDto, PlaceFurnitureDto, UpdateApartmentDto } from './properties.dto';
import { PropertiesService } from './properties.service';

@ApiTags('Properties & Apartments')
@ApiBearerAuth('access-token')
@Controller('api/v1/properties')
export class PropertiesController {
  constructor(private readonly propertiesService: PropertiesService) {}

  @Get('mine')
  @ApiOperation({ summary: 'List owned apartments' })
  listMine(@CurrentUser() user: AuthPrincipal) {
    return this.propertiesService.listMyProperties(user.userId);
  }

  @Get(':apartmentId')
  @ApiOperation({ summary: 'Inspect owned or partner-accessible apartment interior & furniture' })
  getDetail(
    @CurrentUser() user: AuthPrincipal,
    @Param('apartmentId', ParseUUIDPipe) apartmentId: string,
  ) {
    return this.propertiesService.getPropertyDetail(user.userId, apartmentId);
  }

  @Patch(':apartmentId')
  @ApiOperation({ summary: 'Update apartment name, interior theme, or partner access' })
  updateApartment(
    @CurrentUser() user: AuthPrincipal,
    @Param('apartmentId', ParseUUIDPipe) apartmentId: string,
    @Body() dto: UpdateApartmentDto,
  ) {
    return this.propertiesService.updateApartment(user.userId, apartmentId, dto);
  }

  @Post(':apartmentId/furniture')
  @ApiOperation({ summary: 'Place an owned furniture piece inside an apartment within room bounds' })
  placeFurniture(
    @CurrentUser() user: AuthPrincipal,
    @Param('apartmentId', ParseUUIDPipe) apartmentId: string,
    @Body() dto: PlaceFurnitureDto,
  ) {
    return this.propertiesService.placeFurniture(user.userId, apartmentId, dto);
  }

  @Patch(':apartmentId/furniture/:placementId')
  @ApiOperation({ summary: 'Move, rotate, or recolor placed furniture' })
  moveFurniture(
    @CurrentUser() user: AuthPrincipal,
    @Param('apartmentId', ParseUUIDPipe) apartmentId: string,
    @Param('placementId', ParseUUIDPipe) placementId: string,
    @Body() dto: MoveFurnitureDto,
  ) {
    return this.propertiesService.moveFurniture(user.userId, apartmentId, placementId, dto);
  }

  @Delete(':apartmentId/furniture/:placementId')
  @ApiOperation({ summary: 'Remove furniture from an apartment' })
  removeFurniture(
    @CurrentUser() user: AuthPrincipal,
    @Param('apartmentId', ParseUUIDPipe) apartmentId: string,
    @Param('placementId', ParseUUIDPipe) placementId: string,
  ) {
    return this.propertiesService.removeFurniture(user.userId, apartmentId, placementId);
  }
}
