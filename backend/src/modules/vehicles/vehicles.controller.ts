import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthPrincipal } from '../../common/decorators/current-user.decorator';
import { CustomizeVehicleDto, EquipVehicleDto } from './vehicles.dto';
import { VehiclesService } from './vehicles.service';

@ApiTags('Vehicles & Garage')
@ApiBearerAuth('access-token')
@Controller('api/v1/vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get('garage')
  @ApiOperation({ summary: 'List owned vehicles, specs, and customizations' })
  getGarage(@CurrentUser() user: AuthPrincipal) {
    return this.vehiclesService.getGarage(user.userId);
  }

  @Post(':vehicleId/equip')
  @ApiOperation({ summary: 'Equip an owned vehicle for world spawning' })
  equip(
    @CurrentUser() user: AuthPrincipal,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: EquipVehicleDto,
  ) {
    return this.vehiclesService.equipVehicle(user.userId, vehicleId, dto);
  }

  @Patch(':vehicleId/customize')
  @ApiOperation({ summary: 'Customize paint, rims, neon underglow, or license plate' })
  customize(
    @CurrentUser() user: AuthPrincipal,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: CustomizeVehicleDto,
  ) {
    return this.vehiclesService.customizeVehicle(user.userId, vehicleId, dto);
  }
}
