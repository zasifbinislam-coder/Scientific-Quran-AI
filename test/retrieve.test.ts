import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_MIN_SIMILARITY, filterByRelevance, minSimilarity } from "../src/lib/retrieve";

const chunks = [{ similarity: 0.82 }, { similarity: 0.31 }, { similarity: 0.12 }, { similarity: NaN }];

describe("relevance cutoff", () => {
  afterEach(() => { delete process.env.RETRIEVAL_MIN_SIMILARITY; });

  it("drops weak and invalid matches with the default threshold", () => {
    expect(filterByRelevance(chunks).map((c) => c.similarity)).toEqual([0.82, 0.31]);
    expect(minSimilarity()).toBe(DEFAULT_MIN_SIMILARITY);
  });

  it("returns an empty list when nothing is relevant", () => {
    expect(filterByRelevance([{ similarity: 0.05 }, { similarity: 0.2 }])).toEqual([]);
  });

  it("reads the threshold from RETRIEVAL_MIN_SIMILARITY, 0 disables it", () => {
    process.env.RETRIEVAL_MIN_SIMILARITY = "0.5";
    expect(filterByRelevance(chunks)).toHaveLength(1);
    process.env.RETRIEVAL_MIN_SIMILARITY = "0";
    expect(filterByRelevance(chunks)).toHaveLength(3);
  });

  it("falls back to the default on a bad value", () => {
    process.env.RETRIEVAL_MIN_SIMILARITY = "abc";
    expect(minSimilarity()).toBe(DEFAULT_MIN_SIMILARITY);
  });
});
