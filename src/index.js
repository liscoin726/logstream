const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');

class LogStream extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = {
      level: config.level || 'info',
      output: config.output || 'console',
      file: config.file || './logs/app.log',
      ...config
    };

    this.levels = {
      error: 0,
      warn: 1,
      info: 2,
      debug: 3
    };

    this.buffer = [];
    this.stream = null;

    if (this.config.output === 'file') {
      this._initStream();
    }
  }

  _initStream() {
    const dir = path.dirname(this.config.file);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.stream = fs.createWriteStream(this.config.file, { flags: 'a' });
  }

  log(level, message, meta = {}) {
    const levelValue = this.levels[level];
    if (levelValue === undefined || levelValue > this.levels[this.config.level]) {
      return;
    }

    const entry = {
      level,
      message,
      meta,
      timestamp: new Date().toISOString()
    };

    this._write(entry);
    this.emit('log', entry);
  }

  error(message, meta) {
    this.log('error', message, meta);
  }

  warn(message, meta) {
    this.log('warn', message, meta);
  }

  info(message, meta) {
    this.log('info', message, meta);
  }

  debug(message, meta) {
    this.log('debug', message, meta);
  }

  _write(entry) {
    const formatted = this._format(entry);

    if (this.config.output === 'console') {
      console.log(formatted);
    } else if (this.config.output === 'file' && this.stream) {
      this.stream.write(formatted + '\n');
    }
  }

  _format(entry) {
    let formatted = `[${entry.timestamp}] ${entry.level.toUpperCase()}: ${entry.message}`;

    if (Object.keys(entry.meta).length > 0) {
      formatted += ` ${JSON.stringify(entry.meta)}`;
    }

    return formatted;
  }

  close() {
    if (this.stream) {
      this.stream.end();
      this.stream = null;
    }
  }
}

class LogAggregator extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = {
      bufferSize: config.bufferSize || 100,
      flushInterval: config.flushInterval || 5000,
      ...config
    };

    this.buffer = [];
    this.timer = setInterval(() => this.flush(), this.config.flushInterval);
  }

  add(entry) {
    this.buffer.push(entry);

    if (this.buffer.length >= this.config.bufferSize) {
      this.flush();
    }
  }

  flush() {
    if (this.buffer.length === 0) {
      return;
    }

    const entries = this.buffer.splice(0);
    this.emit('flush', entries);
    return entries;
  }

  close() {
    this.flush();
    clearInterval(this.timer);
  }
}

class LogFilter extends EventEmitter {
  constructor(config = {}) {
    super();
    this.config = {
      levels: config.levels || [],
      patterns: config.patterns || [],
      ...config
    };
  }

  filter(entry) {
    if (this.config.levels.length > 0 && !this.config.levels.includes(entry.level)) {
      return false;
    }

    if (this.config.patterns.length > 0) {
      const message = entry.message.toLowerCase();
      for (const pattern of this.config.patterns) {
        if (message.includes(pattern.toLowerCase())) {
          return false;
        }
      }
    }

    return true;
  }

  process(entries) {
    return entries.filter(entry => this.filter(entry));
  }
}

class LogRouter extends EventEmitter {
  constructor(config = {}) {
    super();
    this.routes = [];
  }

  addRoute(condition, handler) {
    this.routes.push({ condition, handler });
  }

  route(entry) {
    for (const { condition, handler } of this.routes) {
      if (condition(entry)) {
        handler(entry);
      }
    }
  }

  routeMany(entries) {
    for (const entry of entries) {
      this.route(entry);
    }
  }
}

module.exports = {
  LogStream,
  LogAggregator,
  LogFilter,
  LogRouter
};
