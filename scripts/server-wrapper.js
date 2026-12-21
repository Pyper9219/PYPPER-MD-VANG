// PYPPER MD - HTTP Server Binding Wrapper
// Patches Express/http server to bind to 0.0.0.0 on $PORT for Render compatibility

const http = require('http');
const originalListen = http.Server.prototype.listen;

const RENDER_PORT = process.env.PORT || 3000;

http.Server.prototype.listen = function(port, ...args) {
  // Render requires binding to 0.0.0.0 on $PORT
  const listenPort = process.env.PORT ? RENDER_PORT : port;
  const listenHost = '0.0.0.0';

  if (typeof port === 'number' && (args.length === 0 || typeof args[0] === 'function' || typeof args[0] === 'object')) {
    console.log('[PYPPER-MD] Binding HTTP server to 0.0.0.0:' + listenPort);
    return originalListen.call(this, listenPort, listenHost, ...args.slice(args[0] === 'function' ? 0 : 1));
  }
  // If hostname is explicitly provided, use it
  if (typeof port === 'number' && typeof args[0] === 'string') {
    console.log('[PYPPER-MD] Binding HTTP server to ' + args[0] + ':' + port);
    return originalListen.call(this, port, args[0], ...args.slice(1));
  }
  return originalListen.call(this, port, ...args);
};

// Also patch Express app.listen if express is used
try {
  const express = require('express');
  const originalExpressListen = express.application.listen;
  const listenPort = process.env.PORT ? RENDER_PORT : port;
  const listenHost = '0.0.0.0';
  express.application.listen = function(port, ...args) {
    if (typeof port === 'number' && (args.length === 0 || typeof args[0] === 'function' || typeof args[0] === 'object')) {
      console.log('[PYPPER-MD] Binding Express server to 0.0.0.0:' + listenPort);
      return originalExpressListen.call(this, listenPort, listenHost, ...args.slice(args[0] === 'function' ? 0 : 1));
    }
    if (typeof port === 'number' && typeof args[0] === 'string') {
      console.log('[PYPPER-MD] Binding Express server to ' + args[0] + ':' + port);
      return originalExpressListen.call(this, port, args[0], ...args.slice(1));
    }
    return originalExpressListen.call(this, port, ...args);
  };
} catch (e) {
  // Express not loaded yet, will be patched when loaded
  const Module = require('module');
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    const result = originalLoad.call(this, request, parent, isMain);
    if (request === 'express' && result && result.application && result.application.listen) {
      const originalExpressListen = result.application.listen;
      const listenPort = process.env.PORT ? RENDER_PORT : port;
      const listenHost = '0.0.0.0';
      result.application.listen = function(port, ...args) {
        if (typeof port === 'number' && (args.length === 0 || typeof args[0] === 'function' || typeof args[0] === 'object')) {
          console.log('[PYPPER-MD] Binding Express server to 0.0.0.0:' + listenPort);
          return originalExpressListen.call(this, listenPort, listenHost, ...args.slice(args[0] === 'function' ? 0 : 1));
        }
        if (typeof port === 'number' && typeof args[0] === 'string') {
          console.log('[PYPPER-MD] Binding Express server to ' + args[0] + ':' + port);
          return originalExpressListen.call(this, port, args[0], ...args.slice(1));
        }
        return originalExpressListen.call(this, port, ...args);
      };
    }
    return result;
  };
}

console.log('[PYPPER-MD] HTTP server binding wrapper loaded - will bind to 0.0.0.0:$PORT');