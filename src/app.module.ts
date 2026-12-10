import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { MaintenanceModule } from './maintenance/maintenance.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './user/user.module.js';
import { ChildModule } from './child/child.module.js';

import { CleaningRecordModule } from './modules/cleaning/cleaning-record.module.js';
import { ClothingItemModule } from './modules/clothing-item/clothing-item.module.js';
import { RentalsModule } from './modules/rentals/rentals.module.js';
import { TradeInModule } from './modules/trade-in/trade-in.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { ScheduleModule } from '@nestjs/schedule';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { BoxesModule } from './boxes/boxes.module.js';
import { ExchangesModule } from './exchanges/exchanges.module.js';
import { ShippingModule } from './shipping/shipping.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { WalletModule } from './wallet/wallet.module.js';
import { CartModule } from './cart/cart.module.js';
import { PurchaseModule } from './purchase/purchase.module.js';
import { CheckoutModule } from './checkout/checkout.module.js';
import { AdminModule } from './admin/admin.module.js';
import { DeliveryAreaModule } from './delivery-area/delivery-area.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 300,
      },
    ]),

    CacheModule.register({
      isGlobal: true,
      ttl: 10_000,
    }),

    ObserveModule.forRoot({
      appKey: 'YOUR_APP_KEY',
      appSecret: 'YOUR_APP_SECRET',
      serviceId: 'sharnaqa',
    }),
MaintenanceModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    ChildModule,

    SubscriptionsModule,
    BoxesModule,
    ExchangesModule,
    ShippingModule,
    PaymentsModule,
    WalletModule,

    ClothingItemModule,
    CleaningRecordModule,
    RentalsModule,
    TradeInModule,
    CatalogModule,
    CartModule,
    PurchaseModule,
    CheckoutModule,
    AdminModule,
    DeliveryAreaModule,
  ],

  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
