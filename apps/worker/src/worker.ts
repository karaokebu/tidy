import api, { type AppBindings, CLIENT_IP_HEADER } from "backend";
import { apiContext, createApiClient } from "frontend";
import { createRequestHandler, RouterContextProvider } from "react-router";

export { PuzzleRoom } from "backend/puzzle-room";

const handleRequest = createRequestHandler(
  async () => {
    const build = await import("virtual:react-router/server-build");
    return build;
  },
  import.meta.env.MODE,
);

export default {
  async fetch(request, env, ctx) {
    const bindings: AppBindings = {
      PUZZLE_ROOM: ctx.exports.PuzzleRoom,
      ROOM_ACCESS_LIMIT: env.ROOM_ACCESS_LIMIT,
    };
    if (new URL(request.url).pathname.startsWith("/api/")) {
      const res = await api.fetch(request, bindings, ctx);
      return res;
    }
    const context = new RouterContextProvider();
    context.set(
      apiContext,
      createApiClient(async (input, init) => {
        const apiRequest = new Request(input, init);
        const ip = request.headers.get(CLIENT_IP_HEADER);
        if (ip !== null) {
          apiRequest.headers.set(CLIENT_IP_HEADER, ip);
        }
        const res = await api.fetch(apiRequest, bindings, ctx);
        return res;
      }),
    );
    const res = await handleRequest(request, context);
    return res;
  },
} satisfies ExportedHandler<Env>;
