/** @type {import('next').NextConfig} */
const nextConfig = {
  // msedge-tts memakai WebSocket (paket `ws`); jangan di-bundle supaya jalan normal di Node.
  serverExternalPackages: ['msedge-tts'],
};

export default nextConfig;
