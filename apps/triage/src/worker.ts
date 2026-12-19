import { app } from "#/index.ts";

export { Directory } from "#/server/directory.ts";
export { Egress } from "#/server/egress.ts";
export { Investigation } from "#/server/investigation.ts";

export default {
  async fetch(request, env, ctx) {
    const res = await app.fetch(
      request,
      { ...env, DIRECTORY: ctx.exports.Directory, INVESTIGATION: ctx.exports.Investigation },
      ctx,
    );
    return res;
  },
} satisfies ExportedHandler<Env>;
