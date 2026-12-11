import test from 'node:test';
import assert from 'node:assert/strict';
import { categories, commandRegistry } from '../commands/index.js';

const required = {
  INFORMATION: 'ping runtime server owner botinfo script',
  DOWNLOADS: 'play play2 ytmp3 ytmp4 instagram facebook tiktok twitter mediafire apk',
  SEARCH: 'google pinterest image wikipedia lyrics weather',
  GROUP: 'kick add promote demote tagall hidetag groupinfo link resetlink mute unmute',
  ADMIN: 'antilink antibot welcome goodbye setname setdesc setpp warn warnings delete',
  STICKERS: 'sticker toimg togif take steal emojimix brat',
  FUN: 'meme joke ship rate character dice trivia',
  IA: 'ai chatgpt imagine translate summarize',
  TOOLS: 'calculator qr readqr shorturl ssweb removebg',
  OWNER: 'eval restart shutdown broadcast join leave setprefix',
  ECONOMY: 'daily weekly work balance inventory shop leaderboard',
  GAMES: 'slots tictactoe riddle quiz adventure',
};

test('all requested categories and commands are registered with handlers', () => {
  assert.deepEqual(new Set(categories), new Set(Object.keys(required)));
  for (const [category, names] of Object.entries(required)) {
    for (const name of names.split(' ')) {
      const command = commandRegistry.get(name);
      assert.ok(command, `Missing ${category}.${name}`);
      assert.equal(command.category, category);
      assert.ok(command.description.length > 0);
      assert.equal(typeof command.handler, 'function');
    }
  }
});
