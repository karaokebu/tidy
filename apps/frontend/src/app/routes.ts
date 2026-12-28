import { route, type RouteConfig } from "@react-router/dev/routes";

export default [
  route("en?", "routes/home.tsx"),
  route("launch", "routes/launch.ts"),
  route("manifest.webmanifest", "routes/manifest.ts"),
  route("robots.txt", "routes/robots.ts"),
  route("sitemap.xml", "routes/sitemap.ts"),
  route("en?/puzzles/new", "routes/puzzle-new.tsx"),
  route("en?/puzzles/join", "routes/puzzle-join.tsx"),
  route("en?/puzzles/:roomId", "routes/puzzle-tile.tsx"),
  route("en?/puzzles/:roomId/admin/:mode?/:step?", "routes/puzzle-admin.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
