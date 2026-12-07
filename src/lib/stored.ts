/**
 * The visitor's answers in localStorage, which may be unavailable (private modes, blocked site
 * data): then nothing is read, and what is written holds for this page only.
 */
export const stored = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const store = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered.
  }
};
