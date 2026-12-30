import type { NextConfig } from "next";
import path from 'path';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
  transpilePackages: [],
  outputFileTracingRoot: path.join(__dirname, '../../'),
  serverExternalPackages: ['@cursor/sdk'],
  turbopack: {},
  webpack: (config, { isServer }) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true
    };

    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      {
        module: /web-ifc/,
        message: /Critical dependency: require function is used in a way/,
      },
    ];
    
    if (!isServer) {
      config.resolve.fallback = { 
        fs: false, 
        path: false 
      };
    }
    
    return config;
  },
  async rewrites() {
    return [
      { source: '/home', destination: '/edificio/index.html' },
      { 
        source: '/wasm/:path*', 
        destination: '/wasm/:path*' 
      }
    ];
  },
  // Pantallas viejas: los enlaces guardados siguen funcionando.
  async redirects() {
    return [
      { source: '/obras', destination: '/cliente/dashboard', permanent: false },
      { source: '/obras/nueva', destination: '/cliente/proyectos/nuevo', permanent: false },
      { source: '/cliente/obras/nueva', destination: '/cliente/proyectos/nuevo', permanent: false },
      { source: '/cliente/asignar', destination: '/cliente/presupuesto', permanent: false },
      { source: '/cliente/organiza', destination: '/cliente/dashboard', permanent: false },
    ];
  },
  staticPageGenerationTimeout: 180,
  env: {
    NEXT_PUBLIC_WASM_PATH: '/wasm/',
  }
};

export default nextConfig;
