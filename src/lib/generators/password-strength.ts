import { clampNum } from "./safe-number";

export interface StrengthCriteria {
  minLength8: boolean;
  minLength12: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

export interface StrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  entropyBits: number;
  criteria: StrengthCriteria;
  feedback: string[];
}

// A small sample of extremely common passwords/words — matching or nearly matching these
// caps the score regardless of raw entropy, since attackers try these first.
const COMMON_PASSWORDS = [
  "password", "123456", "123456789", "qwerty", "12345678", "111111", "1234567890",
  "letmein", "1234567", "admin", "welcome", "monkey", "login", "abc123", "starwars",
  "dragon", "passw0rd", "master", "hello", "freedom", "whatever", "qazwsx", "trustno1",
  "iloveyou", "football", "baseball", "shadow", "michael", "superman", "jennifer",
  "princess", "sunshine", "azerty", "000000", "password1", "changeme", "guest",
];

function hasSequential(password: string): boolean {
  const lower = password.toLowerCase();
  const sequences = ["abcdefgh", "qwertyui", "01234567", "12345678", "asdfghjk"];
  return sequences.some((seq) => {
    for (let i = 0; i <= seq.length - 4; i++) {
      if (lower.includes(seq.slice(i, i + 4))) return true;
    }
    return false;
  });
}

function hasRepeatedRun(password: string): boolean {
  return /(.)\1{2,}/.test(password);
}

/**
 * Shortens a password to the part that adds real variety. A password built by repeating one block
 * ("abcabcabc") counts only the block, and a password that reuses very few distinct characters
 * ("aabbccddeeff") counts at most twice its number of distinct characters.
 */
function effectiveLength(password: string): number {
  const chars = Array.from(password);
  const n = chars.length;
  let blockLength = n;
  for (let size = 1; size <= n / 2; size++) {
    if (n % size !== 0) continue;
    let repeats = true;
    for (let i = size; i < n; i++) {
      if (chars[i] !== chars[i - size]) {
        repeats = false;
        break;
      }
    }
    if (repeats) {
      blockLength = size;
      break;
    }
  }
  const distinct = new Set(chars).size;
  return Math.min(blockLength, Math.max(distinct * 2, 1));
}

function estimatePoolSize(password: string): number {
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 32;
  return pool || 1;
}

export function evaluatePassword(password: string): StrengthResult {
  const criteria: StrengthCriteria = {
    minLength8: password.length >= 8,
    minLength12: password.length >= 12,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^a-zA-Z0-9]/.test(password),
  };

  if (password.length === 0) {
    return { score: 0, label: "Empty", entropyBits: 0, criteria, feedback: ["Start typing to see your strength."] };
  }

  const poolSize = estimatePoolSize(password);
  let entropyBits = effectiveLength(password) * Math.log2(poolSize);

  const feedback: string[] = [];
  const lower = password.toLowerCase();
  const isCommon = COMMON_PASSWORDS.some((common) => lower === common || lower.includes(common));

  if (isCommon) {
    entropyBits = Math.min(entropyBits, 15);
    feedback.push("This is a known common password — avoid it entirely.");
  }
  if (hasSequential(password)) {
    entropyBits *= 0.6;
    feedback.push("Avoid sequential characters like \"abcd\" or \"1234\".");
  }
  if (hasRepeatedRun(password)) {
    entropyBits *= 0.7;
    feedback.push("Avoid repeating the same character multiple times in a row.");
  }
  if (effectiveLength(password) < Array.from(password).length) {
    feedback.push("Repeated characters or a repeated pattern add very little strength — the score counts them only once.");
  }
  if (!criteria.minLength12) {
    feedback.push("Use at least 12 characters for meaningfully stronger security.");
  }
  if (!criteria.hasSymbol) {
    feedback.push("Add a symbol (like ! or #) to increase complexity.");
  }
  if (!criteria.hasUpper || !criteria.hasLower) {
    feedback.push("Mix uppercase and lowercase letters.");
  }

  let score: StrengthResult["score"];
  let label: string;
  if (entropyBits < 28) {
    score = 0;
    label = "Very Weak";
  } else if (entropyBits < 36) {
    score = 1;
    label = "Weak";
  } else if (entropyBits < 60) {
    score = 2;
    label = "Fair";
  } else if (entropyBits < 80) {
    score = 3;
    label = "Strong";
  } else {
    score = 4;
    label = "Very Strong";
  }

  if (feedback.length === 0) feedback.push("Great password — no obvious weaknesses detected.");

  return { score, label, entropyBits, criteria, feedback };
}

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%^&*-_=+";
const GENERATOR_CHARSET = UPPER + LOWER + DIGITS + SYMBOLS;

/** A random whole number from 0 to max - 1 from the Web Crypto API, without modulo bias. */
function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
}

function hasAllCharacterTypes(value: string): boolean {
  return (
    /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value)
  );
}

/**
 * Generates a cryptographically random password using the browser's Web Crypto API. Client-only.
 * From 4 characters up, the result always contains an uppercase letter, a lowercase letter, a digit
 * and a symbol, because many sites reject passwords that lack one of them. It does this by drawing
 * a fresh random password until one has all four types, so every valid password is equally likely
 * and no character is favoured (at 16 characters this costs about a quarter of a bit of strength).
 */
export function generateStrongPassword(length = 16): string {
  const size = Math.round(clampNum(length, 1, 256));
  let candidate = "";
  for (let attempt = 0; attempt < 10000; attempt++) {
    candidate = Array.from({ length: size }, () => GENERATOR_CHARSET[randomInt(GENERATOR_CHARSET.length)]).join("");
    if (size < 4 || hasAllCharacterTypes(candidate)) return candidate;
  }
  return candidate;
}
