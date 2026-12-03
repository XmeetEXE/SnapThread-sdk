'use strict';

// Snapchat-API — main entry point.
// Pure library: no bot loop, no AI, no Groq, no custom commands.
// Export every module so consumers can build their own tools.

const { CDPClient } = require('./cdp');
const { StoreReader } = require('./store');
const { Sender } = require('./sender');
const { resolveIdentity, idOf } = require('./identity');

module.exports = {
  CDPClient,
  StoreReader,
  Sender,
  resolveIdentity,
  idOf,
};
