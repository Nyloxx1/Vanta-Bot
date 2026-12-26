const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const configuredLevel = process.env.LOG_LEVEL || 'info';

function write(level, message, details) {
  if ((levels[level] ?? 20) < (levels[configuredLevel] ?? 20)) return;
  const suffix = details ? ` ${JSON.stringify(details)}` : '';
  const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}${suffix}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = Object.freeze({
  debug: (message, details) => write('debug', message, details),
  info: (message, details) => write('info', message, details),
  warn: (message, details) => write('warn', message, details),
  error: (message, details) => write('error', message, details),
});
