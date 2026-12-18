const crypto = require('crypto');
const { getJwtSecret } = require('./jwtSecret');

const deriveKey = () => crypto.createHash('sha256').update(String(getJwtSecret())).digest();

exports.encryptSecret = (plainText) => {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

exports.decryptSecret = (cipherPayload) => {
  if (!cipherPayload || !String(cipherPayload).includes(':')) return '';
  try {
    const parts = String(cipherPayload).split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    if (
      !/^[a-f0-9]{24}$/i.test(ivHex) ||
      !/^[a-f0-9]{32}$/i.test(tagHex) ||
      !/^[a-f0-9]+$/i.test(dataHex) ||
      dataHex.length % 2 !== 0
    ) {
      return '';
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      deriveKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
};
