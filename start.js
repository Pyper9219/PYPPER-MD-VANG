// PYPPER MD - Startup Wrapper
// Loads server binding wrapper and bot wrapper before main index.js

require('./scripts/server-wrapper.js');
require('./scripts/bot-wrapper.js');
require('./index.js');