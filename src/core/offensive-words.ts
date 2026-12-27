// Nicknames are public, so these words are rejected. This list is offensive by nature.

/** Rejected anywhere in a nickname. Only add words that are never part of a real name. */
const ANYWHERE = [
  'fuck', 'bitch', 'cunt', 'slut', 'whore', 'asshole', 'nigger', 'nigga', 'faggot',
  'madarchod', 'behenchod', 'bahenchod', 'bhenchod', 'benchod', 'chutiya', 'chutia', 'bhosdi', 'bhosri',
];

/** Rejected only as a whole word, because names such as Ishita and Harshit contain some of them. */
const WHOLE_WORD = [
  'shit', 'ass', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'boobs', 'porn', 'sex', 'sexy', 'rape', 'rapist',
  'fag', 'retard', 'nazi', 'hitler',
  'chut', 'chod', 'chodu', 'gand', 'gandu', 'lund', 'lauda', 'lawda', 'lavda', 'loda', 'randi', 'jhant', 'jhaat',
  'harami', 'chamar', 'bhangi', 'chinki',
];

const LETTER_FOR: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

/** Matches a word even when its letters are stretched, as in "fuuuck". */
const stretched = (word: string) =>
  word.replace(/(.)\1*/g, (run, letter: string) => `${letter}{${run.length},}`);

const anywhere = new RegExp(ANYWHERE.map(stretched).join('|'));
const wholeWord = new RegExp(`^(${WHOLE_WORD.map(stretched).join('|')})$`);

export function isOffensive(nickname: string): boolean {
  const plain = nickname.toLowerCase();
  const digitsAsLetters = plain.replace(/\d/g, (digit) => LETTER_FOR[digit] ?? ' ');
  return [plain, digitsAsLetters].some((text) => {
    const words = text.split(/[^a-z]+/);
    const joined = words.join('');
    return anywhere.test(joined) || [...words, joined].some((word) => wholeWord.test(word));
  });
}
