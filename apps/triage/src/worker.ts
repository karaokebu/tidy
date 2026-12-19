import { app } from "#/app.ts";

export { Directory } from "#/directory.ts";
export { Egress } from "#/egress.ts";
export { Investigation } from "#/investigation.ts";

export default {
  async fetch(request, env, ctx) {
    const res = await app.fetch(
      request,
      {
        ...env,
        directory: ctx.exports.Directory.getByName("main"),
        investigation: (threadId: string) => ctx.exports.Investigation.getByName(threadId),
      },
      ctx,
    );
    return res;
  },
} satisfies ExportedHandler<Env>;
