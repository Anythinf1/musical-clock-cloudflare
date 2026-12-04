import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: (process.env.CLOCK_ALLOWED_DEV_ORIGINS ?? "").split(",").map(origin => origin.trim()).filter(Boolean),
};
export default config;
