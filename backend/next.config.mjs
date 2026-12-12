/** @type {import('next').NextConfig} */
const nextConfig = {
  // API-only backend: the React frontend lives in ../frontend
  reactStrictMode: true,
  serverExternalPackages: ["bcryptjs"],
};
export default nextConfig;
