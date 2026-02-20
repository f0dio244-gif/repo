const pendingTrivia = new Map<string, { guildId: string; userId: string; answer: string; options: string[] }>();
const pendingPuzzle = new Map<string, { guildId: string; userId: string; word: string }>();

export function setTrivia(id: string, guildId: string, userId: string, answer: string, options: string[]) {
  pendingTrivia.set(id, { guildId, userId, answer, options });
  setTimeout(() => pendingTrivia.delete(id), 60000);
}

export function getTrivia(id: string) {
  return pendingTrivia.get(id);
}

export function setPuzzle(id: string, guildId: string, userId: string, word: string) {
  pendingPuzzle.set(id, { guildId, userId, word });
  setTimeout(() => pendingPuzzle.delete(id), 60000);
}

export function getPuzzle(id: string) {
  return pendingPuzzle.get(id);
}

function randomId() {
  return Math.random().toString(36).slice(2, 12);
}

export function genId() {
  return randomId();
}
