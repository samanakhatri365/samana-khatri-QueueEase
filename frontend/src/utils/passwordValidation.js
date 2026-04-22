export const PASSWORD_FORMAT_MESSAGE = 'Use correct password format: password must include letters and numbers (minimum 6 characters).';

export const isValidPasswordFormat = (password = '') => {
  return /^(?=.*[A-Za-z])(?=.*\d).{6,}$/.test(password);
};
