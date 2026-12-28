/** Which of four shades each amount gets, by quarter of the amounts given, like GitHub's contribution graph. 0 is none. */
export function shades(values) {
  const v = values.filter((n) => n > 0).sort((a, b) => a - b), cut = [.25, .5, .75].map((q) => v[Math.floor(q * (v.length - 1))]);
  return (n) => (!(n > 0) ? 0 : v[0] === v.at(-1) ? 3 : 1 + cut.filter((c) => n > c).length);
}
