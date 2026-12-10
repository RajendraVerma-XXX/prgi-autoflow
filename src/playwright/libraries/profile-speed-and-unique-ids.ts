

function randomLetters(n: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < n; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}

function randomDigits(n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    s += Math.floor(Math.random() * 10).toString();
  }
  return s;
}

function generateUniquePan(): string {
  return `${randomLetters(5)}${randomDigits(4)}${randomLetters(1)}`;
}

function generateUniqueGst(pan: string, preferredState?: string): string {
  const stateCodes = [
    "01","02","03","04","05","06","07","08","09","10",
    "11","12","13","14","15","16","17","18","19","20",
    "21","22","23","24","27","29","32","33","36","37"
  ];
  const state =
    preferredState && /^\d{2}$/.test(preferredState)
      ? preferredState
      : stateCodes[Math.floor(Math.random() * stateCodes.length)];
  const entity = "1";
  const fixed = "Z";
  const check = randomLetters(1);
  return `${state}${pan}${entity}${fixed}${check}`;
}

const UNIQUE_PAN = generateUniquePan();
const UNIQUE_GST = generateUniqueGst(UNIQUE_PAN, "09"); 





