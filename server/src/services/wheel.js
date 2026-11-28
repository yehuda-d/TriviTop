// Weighted random pick. rng returns [0, 1).
function pickPrize(prizes, rng = Math.random) {
  const total = prizes.reduce((s, p) => s + p.weight, 0);
  let r = rng() * total;
  for (let i = 0; i < prizes.length; i++) {
    r -= prizes[i].weight;
    if (r < 0) return { index: i, prize: prizes[i] };
  }
  return { index: prizes.length - 1, prize: prizes[prizes.length - 1] };
}

const publicPrize = ({ weight, ...rest }) => rest;

module.exports = { pickPrize, publicPrize };
