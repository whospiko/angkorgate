import { Module } from "@nestjs/common";
import { AngkorGateModule } from "@angkorgate/nestjs";
import { ClinicController } from "./clinic.controller";

@Module({
  imports: [
    AngkorGateModule.forRoot({
      isGlobal: true,
      baseUrl: process.env.ANGKORGATE_URL || "http://localhost:8080",
      apiKey: process.env.ANGKORGATE_API_KEY,
      webhookSecret: process.env.ANGKORGATE_WEBHOOK_SECRET,
      useJwks: true,
    }),
  ],
  controllers: [ClinicController],
})
export class AppModule {}
