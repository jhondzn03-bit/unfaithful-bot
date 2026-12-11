import { randomInt } from './helpers.js';
import { riddles } from './fun.js';

const pending = new Map();
const quizzes = [
  ['¿Qué gas absorben principalmente las plantas?', 'dióxido de carbono'],
  ['¿En qué continente está Egipto?', 'áfrica'],
  ['¿Cuántos minutos hay en dos horas?', '120'],
];

function answerMatches(actual, expected) {
  return actual.trim().toLocaleLowerCase('es').replace(/[.!?]/g, '') === expected.toLocaleLowerCase('es').replace(/[.!?]/g, '');
}

function markBoard(board, index, mark) {
  const cells = [...board];
  if (cells[index] !== '⬜') throw new Error('Esa casilla ya está ocupada. Elige otra del 1 al 9.');
  cells[index] = mark;
  return cells;
}

function winner(board) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  return lines.map((line) => board[line[0]] === board[line[1]] && board[line[1]] === board[line[2]] ? board[line[0]] : null)
    .find((value) => value && value !== '⬜');
}

export function registerGames(register) {
  register('slots', 'GAMES', 'Juega a la máquina tragamonedas con saldo.', async (ctx) => {
    const wager = Number(ctx.text.trim());
    if (!Number.isInteger(wager) || wager < 1) throw new Error(`Uso: ${ctx.prefix}slots <apuesta>`);
    const { userData, setUserData } = await import('./helpers.js');
    const user = await userData(ctx.sender);
    if (user.balance < wager) throw new Error('No tienes saldo suficiente. Usa .daily o .work.');
    const symbols = ['🍒', '🍋', '🔔', '⭐', '💎'];
    const result = Array.from({ length: 3 }, () => symbols[randomInt(0, symbols.length - 1)]);
    const multiplier = result.every((item) => item === '💎') ? 5 : result[0] === result[1] && result[1] === result[2] ? 3 : result[0] === result[1] || result[1] === result[2] ? 1 : 0;
    const change = multiplier ? wager * multiplier : -wager;
    user.balance += change;
    await setUserData(ctx.sender, user);
    await ctx.reply(`🎰 ${result.join(' | ')}\n${change >= 0 ? `Ganaste ${change}` : `Perdiste ${-change}`} monedas.\nSaldo: ${user.balance}`);
  });
  register('tictactoe', 'GAMES', 'Juega tres en raya contra el bot usando casillas 1–9.', async (ctx) => {
    const id = `${ctx.jid}:${ctx.sender}`;
    let game = pending.get(id);
    if (ctx.text.trim().toLowerCase() === 'reset') {
      game = { type: 'ttt', player: ctx.sender, board: Array(9).fill('⬜') };
      pending.set(id, game);
      await ctx.reply(`🔄 Partida reiniciada.\n${ctx.prefix}tictactoe <1-9>`);
      return;
    }
    if (!game || game.type !== 'ttt' || game.player !== ctx.sender) {
      game = { type: 'ttt', player: ctx.sender, board: Array(9).fill('⬜') };
      pending.set(id, game);
    }
    const square = Number(ctx.text.trim());
    if (!Number.isInteger(square) || square < 1 || square > 9) throw new Error(`Uso: ${ctx.prefix}tictactoe <1-9>\n${game.board.map((cell, index) => cell === '⬜' ? index + 1 : cell).reduce((rows, cell, index) => { if (index % 3 === 0) rows.push([]); rows.at(-1).push(cell); return rows; }, []).map((row) => row.join(' | ')).join('\n')}`);
    game.board = markBoard(game.board, square - 1, '❌');
    let result = winner(game.board);
    if (!result && game.board.includes('⬜')) {
      const empty = game.board.map((cell, index) => cell === '⬜' ? index : -1).filter((index) => index >= 0);
      game.board[empty[randomInt(0, empty.length - 1)]] = '⭕';
      result = winner(game.board);
    }
    const boardText = game.board.map((cell, index) => cell === '⬜' ? index + 1 : cell).reduce((rows, cell, index) => { if (index % 3 === 0) rows.push([]); rows.at(-1).push(cell); return rows; }, []).map((row) => row.join(' | ')).join('\n');
    if (result || !game.board.includes('⬜')) {
      pending.delete(id);
      await ctx.reply(`${boardText}\n${result === '❌' ? '🎉 Ganaste.' : result === '⭕' ? '🤖 Ganó el bot.' : '🤝 Empate.'}`);
    } else {
      await ctx.reply(`${boardText}\nTu turno: ${ctx.prefix}tictactoe <1-9>`);
    }
  });
  for (const command of ['riddle', 'quiz']) {
    register(command, 'GAMES', command === 'riddle' ? 'Resuelve una adivinanza; repite el comando para responder.' : 'Responde una pregunta de cultura general.', async (ctx) => {
      const key = `${ctx.jid}:${ctx.sender}:${command}`;
      const current = pending.get(key);
      if (current) {
        const correct = answerMatches(ctx.text, current.answer);
        pending.delete(key);
        await ctx.reply(correct ? '✅ ¡Correcto!' : `❌ La respuesta era: ${current.answer}`);
        return;
      }
      const pair = command === 'riddle' ? riddles[randomInt(0, riddles.length - 1)] : quizzes[randomInt(0, quizzes.length - 1)];
      pending.set(key, { answer: pair[1] });
      await ctx.reply(`${command === 'riddle' ? '🧩' : '❓'} ${pair[0]}\nResponde con ${ctx.prefix}${command} <respuesta>.`);
    });
  }
  register('adventure', 'GAMES', 'Aventura por turnos: responde explorar, descansar o luchar.', async (ctx) => {
    const key = `${ctx.jid}:${ctx.sender}:adventure`;
    const state = pending.get(key) || { health: 100, gold: 0, turns: 0 };
    const action = ctx.text.trim().toLocaleLowerCase('es');
    if (action === 'reset') {
      const fresh = { health: 100, gold: 0, turns: 0 };
      pending.set(key, fresh);
      await ctx.reply(`🗺️ Aventura reiniciada (salud 100, oro 0).\nElige: ${ctx.prefix}adventure explorar | descansar | luchar`);
      return;
    }
    if (!action) {
      pending.set(key, state);
      await ctx.reply(`🗺️ Aventura iniciada (salud ${state.health}, oro ${state.gold}).\nElige: ${ctx.prefix}adventure explorar | descansar | luchar`);
      return;
    }
    if (!['explorar', 'descansar', 'luchar'].includes(action)) throw new Error(`Elige explorar, descansar o luchar. Para reiniciar: ${ctx.prefix}adventure`);
    state.turns++;
    if (action === 'descansar') state.health = Math.min(100, state.health + 20);
    else if (action === 'explorar') { state.gold += randomInt(10, 50); state.health -= randomInt(0, 20); }
    else { state.gold += randomInt(20, 60); state.health -= randomInt(10, 30); }
    if (state.health <= 0 || state.turns >= 20) {
      pending.delete(key);
      await ctx.reply(`🏁 Aventura terminada. Oro: ${state.gold}.`);
    } else {
      pending.set(key, state);
      await ctx.reply(`🗺️ Salud ${state.health} · Oro ${state.gold}\nSiguiente acción: ${ctx.prefix}adventure explorar | descansar | luchar`);
    }
  });
}
