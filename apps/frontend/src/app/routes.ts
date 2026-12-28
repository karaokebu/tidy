import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("launch", "routes/launch.ts"),
  route("manifest.webmanifest", "routes/manifest.ts"),
  route("robots.txt", "routes/robots.ts"),
  route("sitemap.xml", "routes/sitemap.ts"),
  route("puzzles/new", "routes/puzzle-new.tsx"),
  route("puzzles/join", "routes/puzzle-join.tsx"),
  route("puzzles/:roomId", "routes/puzzle-tile.tsx"),
  route("puzzles/:roomId/admin/:mode?/:step?", "routes/puzzle-admin.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
