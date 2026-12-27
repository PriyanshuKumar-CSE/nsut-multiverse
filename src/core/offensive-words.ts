// Nicknames are public, so these words are rejected. This list is offensive by nature.

/** Rejected anywhere in a word. Only add ones that are never part of a real name, so not "chutia". */
const ANYWHERE = [
  'fuck', 'bitch', 'cunt', 'slut', 'whore', 'asshole', 'nigger', 'nigga', 'faggot',
  'dickhead', 'shithead', 'bullshit', 'cocksuck', 'pornstar',
  'madarchod', 'maderchod', 'behenchod', 'bahenchod', 'behanchod', 'bhenchod', 'benchod',
  'chutiya', 'chutiye', 'chutya', 'bhosdi', 'bhosri', 'bhosda', 'bhosad', 'gandu', 'bhadwa', 'haramzad',
];

/** Rejected only as a whole word, because names such as Ishita and Harshit contain some of them. */
const WHOLE_WORD = [
  'shit', 'ass', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'boobs', 'porn', 'sex', 'sexy', 'rape', 'rapist',
  'fag', 'retard', 'nazi', 'hitler', 'fuk', 'fck', 'niga',
  'chut', 'choot', 'chod', 'chodu', 'gand', 'lund', 'lauda', 'lawda', 'lavda', 'laude', 'lawde', 'lavde',
  'loda', 'lodu', 'bsdk', 'randi', 'jhant', 'jhaat', 'harami', 'chamar', 'bhangi', 'chinki',
];

const LETTER_FOR: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };

/** Matches a word even when its letters are stretched, as in "fuuuck". */
const stretched = (word: string) =>
  word.replace(/(.)\1*/g, (run, letter: string) => `${letter}{${run.length},}`);

const anywhere = new RegExp(ANYWHERE.map(stretched).join('|'));
const wholeWord = new RegExp(`^(${WHOLE_WORD.map(stretched).join('|')})$`);

export function isOffensive(nickname: string): boolean {
  const plain = nickname.toLowerCase().replace(/_/g, ' ');
  const digitsAsLetters = plain.replace(/\d/g, (digit) => LETTER_FOR[digit] ?? ' ');
  return [plain, digitsAsLetters].some((text) => {
    // Single letters in a row are read as one word, as in "f.u.c.k".
    const words = text.replace(/\b([a-z])[^a-z]+(?=[a-z]\b)/g, '$1').split(/[^a-z]+/);
    return words.some((word) => anywhere.test(word) || wholeWord.test(word));
  });
}
