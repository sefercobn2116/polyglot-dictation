/**
 * PM2 Ecosystem Configuration
 * Polyglot Dictation Backend
 */

export default {
  apps: [
    {
      name: 'polyglot-dictation',
      script: './server.js',
      interpreter: 'node',
      interpreter_args: '--experimental-specifier-resolution=node --loader ts-node/esm',
      cwd: './backend',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      // Logging
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      combine_logs: true,
      merge_logs: true,
      // Restart behavior
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 10000,
      // Source maps
      source_map_support: true,
    }
  ],

  deploy: {
    production: {
      user: 'ubuntu',
      host: 'your-server.com',
      ref: 'origin/main',
      repo: 'git@github.com:your-org/polyglot-dictation.git',
      path: '/var/www/polyglot-dictation',
      'post-deploy': 'cd backend && npm install && pm2 reload ecosystem.config.js --env production',
      'pre-setup': 'mkdir -p /var/www/polyglot-dictation/logs',
    }
  }
};