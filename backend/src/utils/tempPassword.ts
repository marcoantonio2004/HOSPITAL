import crypto from 'crypto';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '@#$%&*!';
const ALL_CHARS = UPPER + LOWER + DIGITS + SYMBOLS;

function pickRandomChar(alphabet: string): string {
  return alphabet[crypto.randomInt(0, alphabet.length)];
}

/**
 * Genera una contraseña temporal criptográficamente segura.
 * Garantiza al menos una mayúscula, una minúscula, un número y un símbolo,
 * evitando caracteres ambiguos (0, O, 1, l, I).
 */
export function generarPasswordTemporal(length = 12): string {
  const safeLength = Math.max(10, length);
  const chars: string[] = [
    pickRandomChar(UPPER),
    pickRandomChar(LOWER),
    pickRandomChar(DIGITS),
    pickRandomChar(SYMBOLS),
  ];

  while (chars.length < safeLength) {
    chars.push(pickRandomChar(ALL_CHARS));
  }

  // Barajado criptográfico Fisher-Yates
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

/**
 * Valida una contraseña temporal definida manualmente por administración.
 * Impide que coincida con el nombre de usuario y exige complejidad mínima.
 */
export function validarPasswordTemporal(
  password: string,
  username: string
): { valid: boolean; error?: string } {
  const clean = (password || '').trim();
  const userNorm = (username || '').trim().toLowerCase();

  if (clean.length < 8) {
    return {
      valid: false,
      error: 'La contraseña temporal debe tener un mínimo de 8 caracteres.',
    };
  }

  if (userNorm && clean.toLowerCase() === userNorm) {
    return {
      valid: false,
      error: 'Por seguridad, la contraseña no puede ser igual al nombre de usuario.',
    };
  }

  if (!/[A-Z]/.test(clean) || !/[a-z]/.test(clean) || !/[0-9]/.test(clean)) {
    return {
      valid: false,
      error:
        'La contraseña debe incluir al menos una letra mayúscula, una minúscula y un número.',
    };
  }

  return { valid: true };
}
