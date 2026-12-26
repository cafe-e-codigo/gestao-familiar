/**
 * DatabaseModule — provê a conexão PostgreSQL (`Conexao`, pool `pg`) e a fecha
 * uma única vez no shutdown da aplicação.
 */
import { Module } from "@nestjs/common";
import type { OnApplicationShutdown } from "@nestjs/common";
import { Conexao } from "../adapters/persistence/conexao.js";

@Module({
  providers: [
    {
      provide: Conexao,
      useFactory: () => Conexao.abrir(process.env.DATABASE_URL ?? ""),
    },
  ],
  exports: [Conexao],
})
export class DatabaseModule implements OnApplicationShutdown {
  private encerrada = false;

  constructor(private readonly conexao: Conexao) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.encerrada) return;
    this.encerrada = true;
    await this.conexao.fechar();
  }
}
