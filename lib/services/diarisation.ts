// ─── Offline speaker diarisation ─────────────────────────────────────────────
//
// One speaker embedding per transcript segment (see speaker_embed.py, which
// uses speechbrain's ECAPA model — no account, no API key), then average-link
// agglomerative clustering on cosine distance. Segments in the same cluster
// get the same label, and labels are numbered by first appearance, so a
// two-voice meeting comes out as Speaker 1 / Speaker 2 in the order the
// speakers first talked, and a rerun of the same audio produces the same
// labels.

/**
 * Cap on the number of segments fed to the O(n²) clustering step. Longer
 * transcripts are clustered incrementally against a bounded set of speaker
 * centroids instead, so memory stays flat inside the web process.
 */
export const MAX_CLUSTERED_SEGMENTS = 800;

/**
 * Safety valve on the number of provisional speaker centroids the bounded path
 * may open before merging. It is not a speaker limit: centroids closer than
 * the threshold are merged after seeding, so the number of labels is
 * discovered from the audio.
 */
export const MAX_PROVISIONAL_CENTROIDS = 24;

/** Cosine distance below which two voices are treated as the same speaker. */
export const DEFAULT_SPEAKER_DISTANCE_THRESHOLD = 0.35;

const DEFAULT_THRESHOLD = Number(
  process.env.DIARISATION_THRESHOLD ?? DEFAULT_SPEAKER_DISTANCE_THRESHOLD,
);

export function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 1;
  const similarity = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return 1 - Math.max(-1, Math.min(1, similarity));
}

/**
 * Cluster embeddings and return one of "Speaker 1", "Speaker 2", … per
 * segment. Segments without an embedding (too short to embed, for example)
 * inherit the label of the nearest segment that has one.
 */
export function assignSpeakerLabels(
  embeddings: Array<number[] | null>,
  threshold: number = DEFAULT_THRESHOLD,
): string[] {
  if (embeddings.length === 0) return [];

  const positions: number[] = [];
  const vectors: number[][] = [];
  embeddings.forEach((embedding, position) => {
    if (embedding && embedding.length > 0) {
      positions.push(position);
      vectors.push(embedding);
    }
  });

  // Nothing to compare: a single voice, or the embedder returned nothing.
  if (vectors.length === 0) return embeddings.map(() => "Speaker 1");

  const clusterOf = clusterBounded(vectors, threshold);

  const labelByCluster = new Map<number, string>();
  const clusterForSegment: Array<string | null> = embeddings.map(() => null);
  positions.forEach((position, i) => {
    const cluster = clusterOf[i];
    let label = labelByCluster.get(cluster);
    if (!label) {
      label = `Speaker ${labelByCluster.size + 1}`;
      labelByCluster.set(cluster, label);
    }
    clusterForSegment[position] = label;
  });

  // Unembedded segments inherit the nearest preceding label; leading ones
  // take the first label that appears.
  const labels: string[] = new Array(embeddings.length);
  let previous = clusterForSegment.find((label) => label !== null) ?? "Speaker 1";
  for (let i = 0; i < clusterForSegment.length; i++) {
    const label = clusterForSegment[i];
    if (label) previous = label;
    labels[i] = previous;
  }

  return labels;
}

/**
 * Cluster without allocating a quadratic matrix. Up to MAX_CLUSTERED_SEGMENTS
 * segments use exact average-linkage agglomeration; longer transcripts are
 * assigned one at a time to the nearest speaker centroid, opening a new
 * centroid when a segment is further than `threshold` from every existing one,
 * then refined with one reassignment pass. Every segment is looked at, so
 * interleaved turns shorter than any sampling stride are still labelled
 * correctly.
 */
export function clusterBounded(vectors: number[][], threshold: number): number[] {
  if (vectors.length <= MAX_CLUSTERED_SEGMENTS) {
    return clusterVectors(vectors, threshold);
  }
  return clusterIncremental(vectors, threshold);
}

function clusterIncremental(vectors: number[][], threshold: number): number[] {
  const centroids: number[][] = [];
  const clusterOf = new Array<number>(vectors.length).fill(0);

  for (let i = 0; i < vectors.length; i++) {
    const nearest = nearestCentroid(vectors[i], centroids);
    if (
      (nearest.index === -1 || nearest.distance > threshold) &&
      centroids.length < MAX_PROVISIONAL_CENTROIDS
    ) {
      centroids.push([...vectors[i]]);
      clusterOf[i] = centroids.length - 1;
      continue;
    }
    clusterOf[i] = nearest.index === -1 ? 0 : nearest.index;
  }

  // Refinement: drop single-segment clusters, merge centroids that ended up
  // within the same-speaker threshold (greedy seeding can over-split a
  // voice), then reassign every segment to the nearest surviving centroid.
  for (let pass = 0; pass < 2; pass++) {
    const members = new Map<number, number[]>();
    clusterOf.forEach((cluster, index) => {
      const list = members.get(cluster);
      if (list) list.push(index);
      else members.set(cluster, [index]);
    });

    const kept = [...members.entries()].filter(([, list]) => list.length > 1);
    const groups = (kept.length > 0 ? kept : [...members.entries()]).map(
      ([, list]) => list,
    );
    const merged = mergeGroups(groups, vectors, threshold);

    centroids.length = 0;
    for (const group of merged) {
      centroids.push(centroidOf(group.map((index) => vectors[index])));
    }
    for (let i = 0; i < vectors.length; i++) {
      clusterOf[i] = nearestCentroid(vectors[i], centroids).index;
    }
  }

  return clusterOf;
}

/** Merge groups whose centroids are within `threshold`, average linkage. */
function mergeGroups(
  groups: number[][],
  vectors: number[][],
  threshold: number,
): number[][] {
  const merged = groups.map((group) => [...group]);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < merged.length && !changed; i++) {
      for (let j = i + 1; j < merged.length; j++) {
        const a = centroidOf(merged[i].map((index) => vectors[index]));
        const b = centroidOf(merged[j].map((index) => vectors[index]));
        if (cosineDistance(a, b) <= threshold) {
          merged[i] = merged[i].concat(merged[j]);
          merged.splice(j, 1);
          changed = true;
          break;
        }
      }
    }
  }
  return merged;
}

function centroidOf(vectors: number[][]): number[] {
  const centroid = new Array<number>(vectors[0].length).fill(0);
  for (const vector of vectors) {
    for (let i = 0; i < centroid.length; i++) centroid[i] += vector[i];
  }
  return centroid.map((value) => value / vectors.length);
}

function nearestCentroid(
  vector: number[],
  centroids: number[][],
): { index: number; distance: number } {
  let index = -1;
  let distance = Infinity;
  centroids.forEach((centroid, position) => {
    const d = cosineDistance(vector, centroid);
    if (d < distance) {
      distance = d;
      index = position;
    }
  });
  return { index, distance };
}

/**
 * Average-linkage agglomerative clustering over cosine distance. Merges the
 * closest pair of clusters until the closest pair is further apart than
 * `threshold`. Ties break on the lowest cluster indices, so the result is
 * deterministic. Returns the cluster index of each vector, numbered by the
 * lowest vector index in that cluster (its first appearance).
 */
export function clusterVectors(vectors: number[][], threshold: number): number[] {
  const count = vectors.length;
  if (count <= 1) return new Array<number>(count).fill(0);

  const distance: number[][] = Array.from({ length: count }, () =>
    new Array<number>(count).fill(Infinity),
  );
  const size = new Array<number>(count).fill(1);
  const active = new Array<boolean>(count).fill(true);
  const parent = Array.from({ length: count }, (_, i) => i);

  const heap = new EdgeHeap();
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const d = cosineDistance(vectors[i], vectors[j]);
      distance[i][j] = d;
      distance[j][i] = d;
      heap.push([d, i, j]);
    }
  }

  while (heap.size > 0) {
    const edge = heap.pop();
    if (!edge) break;
    const [d, a, b] = edge;
    if (!active[a] || !active[b]) continue;
    if (distance[a][b] !== d) continue; // stale entry for a merged pair
    if (d > threshold) break;

    // Merge b into a. Every processed edge joins two active clusters, and a
    // cluster's representative is always its lowest index, so a < b.
    const merged = size[a] + size[b];
    for (let k = 0; k < count; k++) {
      if (!active[k] || k === a || k === b) continue;
      const updated =
        (size[a] * distance[a][k] + size[b] * distance[b][k]) / merged;
      distance[a][k] = updated;
      distance[k][a] = updated;
      heap.push([updated, Math.min(a, k), Math.max(a, k)]);
    }
    size[a] = merged;
    active[b] = false;
    parent[b] = a;
  }

  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root];
    return root;
  };

  const clusterIndex = new Map<number, number>();
  return vectors.map((_, i) => {
    const root = find(i);
    if (!clusterIndex.has(root)) clusterIndex.set(root, clusterIndex.size);
    return clusterIndex.get(root) as number;
  });
}

class EdgeHeap {
  private edges: Array<[number, number, number]> = [];

  get size(): number {
    return this.edges.length;
  }

  push(edge: [number, number, number]): void {
    const edges = this.edges;
    edges.push(edge);
    let child = edges.length - 1;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (!less(edges[child], edges[parent])) break;
      [edges[child], edges[parent]] = [edges[parent], edges[child]];
      child = parent;
    }
  }

  pop(): [number, number, number] | null {
    const edges = this.edges;
    if (edges.length === 0) return null;
    const top = edges[0];
    const last = edges.pop() as [number, number, number];
    if (edges.length === 0) return top;
    edges[0] = last;
    let parent = 0;
    for (;;) {
      const left = parent * 2 + 1;
      const right = left + 1;
      let smallest = parent;
      if (left < edges.length && less(edges[left], edges[smallest])) smallest = left;
      if (right < edges.length && less(edges[right], edges[smallest])) smallest = right;
      if (smallest === parent) break;
      [edges[parent], edges[smallest]] = [edges[smallest], edges[parent]];
      parent = smallest;
    }
    return top;
  }
}

function less(a: [number, number, number], b: [number, number, number]): boolean {
  if (a[0] !== b[0]) return a[0] < b[0];
  if (a[1] !== b[1]) return a[1] < b[1];
  return a[2] < b[2];
}
