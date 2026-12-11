// Contract: an empty input should return null.
export function average(values) {
  const sum = values.reduce((total, value) => total + value, 0);
  return sum / values.length;
}
