export const createStrongPassword = (length = 12) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Secure random number generation is unavailable.');
  }

  const bytes = new Uint32Array(length);
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (value) => chars[value % chars.length]).join('');
};
