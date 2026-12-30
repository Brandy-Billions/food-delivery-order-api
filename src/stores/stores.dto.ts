import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { PageDto } from '../common/paging';

export class CreateStoreDto {
  @ApiProperty({ example: 'Mama Put Kitchen' })
  @IsString()
  @Length(2, 80)
  name: string;
}

export class UpdateStoreDto extends PartialType(CreateStoreDto, { skipNullProperties: false }) {
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isOpen?: boolean;
}

export class CreateItemDto {
  @ApiProperty({ example: 'Jollof rice' })
  @IsString()
  @Length(2, 80)
  name: string;

  @ApiProperty({ example: 250000, description: 'Price in kobo' })
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  price: number;

  @ApiProperty({ example: 20 })
  @IsInt()
  @Min(0)
  @Max(100_000)
  stock: number;
}

export class UpdateItemDto extends PartialType(CreateItemDto, { skipNullProperties: false }) {}

export class ListStoresDto extends PageDto {
  @ApiPropertyOptional({ description: 'Start of the store name' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;
}

export class SummaryDto {
  @ApiPropertyOptional({ default: 7, minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days = 7;
}
