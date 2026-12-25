// LTTB 在每个桶内选择与上一点、下一桶均值组成的三角形面积最大的点。
self.onmessage = ({
  data: { values, limit },
}: {
  data: { values: Float64Array; limit: number };
}) => {
  const count = values.length;
  const width = (count - 2) / (limit - 2);
  const edge = (k: number) => Math.min(count, Math.floor(k * width) + 1);
  const indices = [0];
  let prev = 0;
  for (let k = 0; k < limit - 2; k++) {
    const start = edge(k + 1),
      end = edge(k + 2);
    let x = 0,
      y = 0;
    for (let i = start; i < end; i++) {
      x += i;
      y += values[i];
    }
    x /= end - start;
    y /= end - start;
    let best = -1,
      chosen = edge(k);
    for (let i = edge(k); i < start; i++) {
      const area = Math.abs(
        (prev - x) * (values[i] - values[prev]) -
          (prev - i) * (y - values[prev]),
      );
      if (area > best) {
        best = area;
        chosen = i;
      }
    }
    indices.push(chosen);
    prev = chosen;
  }
  indices.push(count - 1);
  self.postMessage(indices);
};
