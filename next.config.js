/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
    };
    return config;
  },
  experimental: {
    // Keep native/binary-backed packages out of the webpack bundle so their
    // files (including the static ffmpeg/ffprobe binaries) are resolved from
    // node_modules at runtime and traced into the serverless deployment.
    serverComponentsExternalPackages: [
      "pg",
      "fluent-ffmpeg",
      "ffmpeg-static",
      "ffprobe-static",
    ],
  },
};

module.exports = nextConfig;
