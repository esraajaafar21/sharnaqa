import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module.js';
import { CacheModule } from '@nestjs/cache-manager';
export const { ObserveModule, ObserveInstrument } = createObserveModule();
import {ThrottlerModule,ThrottlerGuard,} from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './user/user.module.js';
import { ChildModule } from './child/child.module.js';
import { CleaningRecordModule } from './modules/cleaning/cleaning-record.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { BoxesModule } from './boxes/boxes.module.js';
import { ExchangesModule } from './exchanges/exchanges.module.js';
import { ShippingModule } from './shipping/shipping.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { WalletModule } from './wallet/wallet.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 10,
      },
    ]),

    PrismaModule,
    CleaningRecordModule,
    CacheModule.register({ isGlobal: true, ttl: 10_000 }),

    ObserveModule.forRoot({
      appKey: 'YOUR_APP_KEY',
      appSecret: 'YOUR_APP_SECRET',
      serviceId: 'sharnaqa',
    }),

    AuthModule,
    UsersModule,
    ChildModule,
    SubscriptionsModule,
    BoxesModule,
    ExchangesModule,
    ShippingModule,
    PaymentsModule,
    WalletModule,
  ],

  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}