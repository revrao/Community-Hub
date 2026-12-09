import type { NextConfig } from "next";
import thumbnails from "./src/lib/event-thumbnails.json";
const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  logging: false,
  async headers() {
    return Object.values(thumbnails).flatMap(({ variants }) =>
      variants.map(({ filename }) => ({
        source: filename,
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      })),
    );
  },
};
export default config;
