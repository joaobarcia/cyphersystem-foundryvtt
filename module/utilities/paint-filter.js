/**
 * Makes a photo look like a painting.
 * The colors come from a generalized Kuwahara filter: the average of the smoothest directions around each pixel, which looks like brush strokes.
 */

const SECTORS = 8;

// The pixels around the center, with the direction they belong to and their weight. Most of them belong to two directions.
function brush(radius) {
  const points = [];
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const distance = x * x + y * y;
      if (distance > radius * radius + 0.5) continue;
      const weight = Math.exp(-distance / (radius * radius / 2));
      if (!distance) {
        for (let sector = 0; sector < SECTORS; sector++) points.push({x, y, sector, weight: weight / SECTORS});
        continue;
      }
      const angle = (Math.atan2(y, x) / (2 * Math.PI) * SECTORS + SECTORS) % SECTORS;
      const sector = Math.floor(angle);
      const share = angle - sector;
      points.push({x, y, sector: sector % SECTORS, weight: weight * (1 - share)});
      if (share > 0.001) points.push({x, y, sector: (sector + 1) % SECTORS, weight: weight * share});
    }
  }
  return points;
}

function paint({data, width, height}, radius) {
  const points = brush(radius);
  const result = new Uint8ClampedArray(data);
  // For each direction: weight, red, green, blue, and squares
  const sums = new Float32Array(SECTORS * 5);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      sums.fill(0);
      for (const point of points) {
        const column = Math.min(width - 1, Math.max(0, x + point.x));
        const row = Math.min(height - 1, Math.max(0, y + point.y));
        const from = (row * width + column) * 4;
        const [red, green, blue] = [data[from], data[from + 1], data[from + 2]];
        const sum = point.sector * 5;
        sums[sum] += point.weight;
        sums[sum + 1] += point.weight * red;
        sums[sum + 2] += point.weight * green;
        sums[sum + 3] += point.weight * blue;
        sums[sum + 4] += point.weight * (red * red + green * green + blue * blue);
      }
      let [total, red, green, blue] = [0, 0, 0, 0];
      for (let sum = 0; sum < sums.length; sum += 5) {
        const weight = sums[sum];
        const [r, g, b] = [sums[sum + 1] / weight, sums[sum + 2] / weight, sums[sum + 3] / weight];
        const variance = Math.max(0, sums[sum + 4] / weight - r * r - g * g - b * b);
        const share = 1 / (1 + (variance / 60) ** 4);
        total += share;
        red += share * r;
        green += share * g;
        blue += share * b;
      }
      if (total < 1e-12) continue;
      const to = (y * width + x) * 4;
      result[to] = red / total;
      result[to + 1] = green / total;
      result[to + 2] = blue / total;
    }
  }
  return result;
}

// The brush is as large as the picture needs, so small and large versions look the same
export function paintCanvas(canvas) {
  const {width, height} = canvas;
  const context = canvas.getContext("2d");
  const picture = context.getImageData(0, 0, width, height);
  const data = paint(picture, Math.max(2, Math.round(width / 100)));
  context.putImageData(new ImageData(data, width, height), 0, 0);
}
