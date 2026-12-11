import { registerInformation } from './information.js';
import { registerSearch } from './search.js';
import { registerDownloads } from './downloads.js';
import { registerGroup } from './group.js';
import { registerAdmin } from './admin.js';
import { registerStickers } from './stickers.js';
import { registerFun } from './fun.js';
import { registerAi } from './ai.js';
import { registerTools } from './tools.js';
import { registerOwner } from './owner.js';
import { registerEconomy } from './economy.js';
import { registerGames } from './games.js';

const commands = new Map();
const add = (name, category, description, handler, permissions = {}) => {
  if (commands.has(name)) throw new Error(`Comando duplicado: ${name}`);
  commands.set(name, { name, category, description, handler, ...permissions });
};

registerInformation(add);
registerDownloads(add);
registerSearch(add);
registerGroup(add);
registerAdmin(add);
registerStickers(add);
registerFun(add);
registerAi(add);
registerTools(add);
registerOwner(add);
registerEconomy(add);
registerGames(add);

export const commandRegistry = commands;
export const categories = [...new Set([...commands.values()].map(({ category }) => category))];
