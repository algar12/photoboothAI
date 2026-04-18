/**
 * Logger Module - Winston-based structured logging
 * Outputs to console + rotating file logs
 */

'use strict';

const winston = require('winston');
const path = require('path');
const fs = require('fs');
require('winston-daily-rotate-file');

function setupLogger() {
  const logDir = process.env.LOG_DIR || path.join(process.cwd(), 'logs');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

  const logLevel = process.env.LOG_LEVEL || 'info';

  const consoleFormat = winston.format.combine(
    winston.format.colorize({ all: true }),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ level, message, timestamp, ...meta }) => {
      const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `[${timestamp}] ${level}: ${message}${metaStr}`;
    })
  );

  const fileFormat = winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  );

  const transports = [
    // Console output
    new winston.transports.Console({ format: consoleFormat, level: logLevel }),

    // Combined rotating log
    new winston.transports.DailyRotateFile({
      filename: path.join(logDir, 'photobooth-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: process.env.LOG_MAX_SIZE || '20m',
      maxFiles: process.env.LOG_MAX_FILES || '14d',
      format: fileFormat,
      level: 'info',
    }),

    // Error-only log
    new winston.transports.DailyRotateFile({
      filename: path.join(logDir, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: '10m',
      maxFiles: '30d',
      format: fileFormat,
      level: 'error',
    }),
  ];

  const logger = winston.createLogger({
    level: logLevel,
    transports,
    exitOnError: false,
  });

  return logger;
}

module.exports = { setupLogger };
