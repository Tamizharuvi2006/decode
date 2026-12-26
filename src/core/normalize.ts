export function normalizeIdentifier(input: string): string {
  // Restrict case conversion to ASCII so Unicode cannot become valid ASCII.
  return input.trim().replace(/[a-z]/g, (letter) => letter.toUpperCase());
}
