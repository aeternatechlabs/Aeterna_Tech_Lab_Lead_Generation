import bcrypt from "bcryptjs";

// Convert a plain password into a secure hash
export const hashPassword = (password: string): Promise<string> => {
  return bcrypt.hash(password, 6);
};

// Compare the entered password with the stored hash
export const comparePassword = (
  password: string,
  hash: string,
): Promise<boolean> => {
  return bcrypt.compare(password, hash);
};
