export class WorkerEntrypoint<E = unknown> {
  protected readonly ctx: ExecutionContext;
  protected readonly env: E;

  public constructor(ctx: ExecutionContext, env: E) {
    this.ctx = ctx;
    this.env = env;
  }
}
