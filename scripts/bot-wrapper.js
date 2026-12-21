// PYPPER MD - Runtime .menu Banner Override + Local Commands
// Monkey-patches Baileys makeWASocket to intercept .imagine and other commands
// before the obfuscated index.js handlers run. Also loads local commands from ./commands.

const fs = require('fs');
const path = require('path');
const Module = require('module');
let sharp = null;
try {
  sharp = require('sharp');
} catch (e) {
  console.log('[PYPPER-MD] sharp not available (native module), banner generation disabled:', e.message);
}
const EventEmitter = require('events');

const BASE = path.join(__dirname, '..');
const BANNER_PATH = path.join(BASE, 'assets', 'custom-banner.png');
const COMMANDS_DIR = path.join(BASE, 'commands');
let bannerBuffer = null;
let baileysPatched = false;
let localCommands = {};
let patchCount = 0;

// Load local commands from ./commands directory
function loadLocalCommands() {
  if (!fs.existsSync(COMMANDS_DIR)) return {};
  const files = fs.readdirSync(COMMANDS_DIR).filter(f => f.endsWith('.js'));
  const commands = {};
  for (const file of files) {
    try {
      const cmd = require(path.join(COMMANDS_DIR, file));
      if (cmd && cmd.pattern && cmd.run) {
        commands[cmd.pattern] = cmd;
        if (cmd.aliases) {
          cmd.aliases.forEach(alias => { commands[alias] = cmd; });
        }
        console.log(`[PYPPER-MD] Loaded local command: ${cmd.pattern}`);
      }
    } catch (e) {
      console.error(`[PYPPER-MD] Failed to load command ${file}:`, e.message);
    }
  }
  console.log(`[PYPPER-MD] Total local commands loaded: ${Object.keys(commands).length}`);
  return commands;
}

// Load and cache the banner buffer at startup (stays under 400 MB RAM limit)
async function loadBanner() {
  if (bannerBuffer) return bannerBuffer;
  const fallbackPath = path.join(BASE, 'assets', 'botimage.jpg');
  try {
    if (fs.existsSync(BANNER_PATH)) {
      bannerBuffer = fs.readFileSync(BANNER_PATH);
    } else if (fs.existsSync(fallbackPath)) {
      bannerBuffer = fs.readFileSync(fallbackPath);
    } else if (sharp) {
      bannerBuffer = await sharp({
        create: { width: 1200, height: 630, channels: 3, background: { r: 10, g: 10, b: 42 } }
      })
        .png()
        .toBuffer();
    }
  } catch (e) {
    console.error('[PYPPER-MD] Failed to load banner:', e.message);
  }
  return bannerBuffer;
}

function isMenuMessage(msg) {
  if (!msg || typeof msg !== 'object') return false;
  const text = (msg.caption || msg.text || msg.content || '').toString();
  const menuKeywords = ['.menu', 'menu', 'MENU', '📋', '☰', 'DARKZONE-MD', 'PYPPER-MD'];
  if (menuKeywords.some(k => text.includes(k))) return true;
  if (msg.contextInfo && msg.contextInfo.externalAdReply) return true;
  if (msg.header && msg.header.imageMessage) return true;
  return false;
}

function patchSendMessage(originalSendMessage) {
  return async function patchedSendMessage(jid, message, options) {
    try {
      if (isMenuMessage(message)) {
        const buf = await loadBanner();
        if (message.image) message.image = buf;
        if (message.contextInfo && message.contextInfo.externalAdReply) {
          message.contextInfo.externalAdReply.thumbnail = buf;
        }
        if (message.header && message.header.imageMessage) {
          message.header.imageMessage = buf;
        }
      }
    } catch (e) {
      // Fail silently
    }
    return originalSendMessage.call(this, jid, message, options);
  };
}

async function handleLocalCommands(sock, jid, msg, text) {
  console.log(`[PYPPER-MD] DEBUG handleLocalCommands: jid="${jid}" text="${text}"`);

  const PREFIX = process.env.PREFIX || '.';

  if (!text || !text.startsWith(PREFIX)) {
    console.log(`[PYPPER-MD] DEBUG: no prefix match`);
    return false;
  }

  const commandText = text.slice(PREFIX.length).trim().split(' ')[0].toLowerCase();
  const args = text.slice(PREFIX.length).trim().split(' ').slice(1);
  console.log(`[PYPPER-MD] DEBUG: commandText="${commandText}" args=${JSON.stringify(args)}`);

  // Load commands if not already loaded
  if (Object.keys(localCommands).length === 0) {
    localCommands = loadLocalCommands();
  }
  console.log(`[PYPPER-MD] DEBUG: localCommandsKeys=${Object.keys(localCommands).join(',')}`);

  // Handle .imagine inline (AI image generation)
  if (commandText === 'imagine') {
    console.log(`[PYPPER-MD] Executing inline command: imagine`);
    try {
      const prompt = args.join(' ');
      if (!prompt) {
        await sock.sendMessage(jid, {
          text: `*Usage:* ${PREFIX}imagine <your prompt>\n\nExample: ${PREFIX}imagine a cyberpunk city at night with neon lights`,
        }, { quoted: msg });
        return true;
      }

      await sock.sendMessage(jid, {
        text: `🎨 *Generating image...*\n\nPrompt: ${prompt}\n\nPlease wait...`,
      }, { quoted: msg });

      const axios = require('axios');
      const encodedPrompt = encodeURIComponent(prompt);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1024&height=1024&nologo=true&enhance=true&safe=true`;

      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
        timeout: 90000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'image/*',
        },
      });

      const imageBuffer = Buffer.from(response.data);

      await sock.sendMessage(jid, {
        image: imageBuffer,
        caption: `🖼️ *AI Image Generated*\n\n*Prompt:* ${prompt}\n*Generated by:* PYPPER-MD`,
      }, { quoted: msg });
      return true;
    } catch (e) {
      console.error('[PYPPER-MD] imagine error:', e.message);
      await sock.sendMessage(jid, {
        text: `❌ Failed to generate image.\n\nError: ${e.message}\n\nPlease try again with a different prompt.`,
      }, { quoted: msg });
      return true;
    }
  }

  // Handle .menu command with banner override
  if (commandText === 'menu' || isMenuMessage(text)) {
    console.log(`[PYPPER-MD] Executing inline command: menu`);
    const banner = await loadBanner();
    const BOT_NAME = process.env.BOT_NAME || 'PYPPER-MD';
    const OWNER_NAME = process.env.OWNER_NAME || 'Owner';
    const MODE = process.env.MODE || 'public';

    const menuText = `*╭──────────────●►*
│  *${BOT_NAME} MENU*
│  Prefix: ${PREFIX}
│  Owner: ${OWNER_NAME}
│  Mode: ${MODE}
*╰──────────────●►*

*Available Commands:*
• ${PREFIX}menu - Show this menu
• ${PREFIX}help - Show this menu
• ${PREFIX}ping - Check bot response
• ${PREFIX}alive - Check if bot is alive
• ${PREFIX}info - Show bot info
• ${PREFIX}owner - Show owner info
• ${PREFIX}stats - Show bot stats
• ${PREFIX}commands - List all commands
• ${PREFIX}imagine <prompt> - Generate AI image
• ${PREFIX}report <msg> - Submit a report

*Owner:* ${OWNER_NAME}
*Bot:* ${BOT_NAME}`;

    try {
      const banner = await loadBanner();
      if (banner) {
        await sock.sendMessage(jid, { image: banner, caption: menuText }, { quoted: msg });
      } else {
        await sock.sendMessage(jid, { text: menuText }, { quoted: msg });
      }
    } catch (e) {
      await sock.sendMessage(jid, { text: menuText }, { quoted: msg });
    }
    return true;
  }

  // Handle other local commands
  if (localCommands[commandText]) {
    console.log(`[PYPPER-MD] Executing local command: ${commandText}`);
    try {
      const env = {
        sock, jid, msg, args, text,
        OWNER_NUMBER: process.env.OWNER_NUMBER || '',
        OWNER_NAME: process.env.OWNER_NAME || 'Owner',
        BOT_NAME: process.env.BOT_NAME || 'PYPPER-MD',
        PREFIX,
      };
      await localCommands[commandText].run(env);
    } catch (e) {
      console.error(`[PYPPER-MD] Command ${commandText} error:`, e.message);
      try {
        await sock.sendMessage(jid, { text: `*Error:* ${e.message}` }, { quoted: msg });
      } catch (e2) {}
    }
    return true;
  }

  return false;
}

function patchMakeWASocket(originalMakeWASocket) {
  return function patchedMakeWASocket(options) {
    patchCount++;
    console.log(`[PYPPER-MD] patchMakeWASOCKET called (#${patchCount})`);
    const sock = originalMakeWASocket.call(this, options);

    if (sock && typeof sock.sendMessage === 'function') {
      sock.sendMessage = patchSendMessage(sock.sendMessage.bind(sock));
    }

    // Replace sock.ev entirely with a proxy that intercepts messages.upsert
    if (sock && sock.ev) {
      const originalEv = sock.ev;
      const proxyEv = new EventEmitter();
      proxyEv.setMaxListeners(100);

      // Forward all original events to the proxy
      const eventNames = originalEv.eventNames ? originalEv.eventNames() : [];
      eventNames.forEach(name => {
        const listeners = originalEv.listeners(name);
        listeners.forEach(listener => proxyEv.on(name, listener));
      });

      // Override 'on' to intercept messages.upsert
      const originalOn = proxyEv.on.bind(proxyEv);
      proxyEv.on = function(eventName, handler) {
        if (eventName === 'messages.upsert') {
          const wrappedHandler = async (event) => {
            try {
              if (event && event.messages && event.messages.length) {
                const m = event.messages[0];
                if (m && !m.key.fromMe) {
                  const jid = m.key.remoteJid;
                  const text = m.message.conversation
                    || m.message.extendedTextMessage?.text
                    || m.message.imageMessage?.caption
                    || m.message.videoMessage?.caption
                    || m.message.documentMessage?.caption
                    || '';
                  const handled = await handleLocalCommands(sock, jid, m, text);
                  if (handled) return;
                }
              }
            } catch (e) {
              console.error('[PYPPER-MD] DEBUG handleLocalCommands error:', e.message);
            }
            return handler(event);
          };
          return originalOn(eventName, wrappedHandler);
        }
        return originalOn(eventName, handler);
      };

      // Also proxy addListener and once
      const originalAddListener = proxyEv.addListener.bind(proxyEv);
      proxyEv.addListener = function(eventName, handler) {
        return proxyEv.on(eventName, handler);
      };
      const originalOnce = proxyEv.once.bind(proxyEv);
      proxyEv.once = function(eventName, handler) {
        const wrapped = async (event) => {
          await handler(event);
          proxyEv.removeListener(eventName, wrapped);
        };
        return originalOnce(eventName, wrapped);
      };

      sock.ev = proxyEv;
      console.log(`[PYPPER-MD] sock.ev replaced with proxy (#${patchCount})`);
    }

    return sock;
  };
}

function patchBaileysModule(baileys) {
  if (baileysPatched || !baileys || !baileys.makeWASocket) return baileys;
  baileys.makeWASocket = patchMakeWASocket(baileys.makeWASocket);
  baileysPatched = true;
  console.log('[PYPPER-MD] Baileys module patched');
  return baileys;
}

// Hook Module._load to auto-patch @whiskeysockets/baileys when required
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  const result = originalLoad.call(this, request, parent, isMain);
  if (request === '@whiskeysockets/baileys' && result && result.makeWASocket) {
    patchBaileysModule(result);
  }
  return result;
};

module.exports = {
  loadBanner,
  isMenuMessage,
  patchSendMessage,
  patchMakeWASocket,
  patchBaileysModule,
  autoPatch: function (baileys) {
    return patchBaileysModule(baileys);
  },
  loadLocalCommands,
  handleLocalCommands,
};

// Initialize banner on load
loadBanner().catch(() => {});

// Load local commands on startup
loadLocalCommands();
