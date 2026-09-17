const crypto = require('crypto');
const accountRepository = require('../repositories/accountRepository');
const { AppError } = require('../models/appError');

function normalizeUsername(username) {
  const value = String(username || '').trim();
  if (!/^[\p{L}\p{N}_-]{2,50}$/u.test(value)) throw new AppError('Tên người dùng cần 2–50 ký tự, chỉ gồm chữ, số, gạch dưới hoặc gạch ngang.');
  return value;
}
function validatePassword(password) {
  if (String(password || '').length < 3) throw new AppError('Mật khẩu cần ít nhất 3 ký tự.');
}
function hashPassword(password, salt) { return crypto.scryptSync(password, salt, 64).toString('hex'); }
async function register(username, password) {
  const safeUsername = normalizeUsername(username); validatePassword(password);
  if (await accountRepository.findByUsername(safeUsername)) throw new AppError('Tên người dùng đã tồn tại.');
  const salt = crypto.randomBytes(16).toString('hex');
  return accountRepository.create(safeUsername, hashPassword(password, salt), salt);
}
async function login(username, password) {
  const account = await accountRepository.findByUsername(normalizeUsername(username));
  if (!account || !crypto.timingSafeEqual(Buffer.from(account.PasswordHash, 'hex'), Buffer.from(hashPassword(password, account.PasswordSalt), 'hex'))) {
    throw new AppError('Tên người dùng hoặc mật khẩu không đúng.', 401);
  }
  return { AccountId: account.AccountId, Username: account.Username };
}

async function resetPassword(username, newPassword) {
  const safeUsername = normalizeUsername(username);
  validatePassword(newPassword);
  const account = await accountRepository.findByUsername(safeUsername);
  if (!account) throw new AppError('Không tìm thấy tài khoản với tên người dùng này.', 404);
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPassword, salt);
  const updated = await accountRepository.updatePasswordByUsername(safeUsername, hash, salt);
  return { AccountId: updated.AccountId, Username: updated.Username };
}

module.exports = { register, login, resetPassword };
