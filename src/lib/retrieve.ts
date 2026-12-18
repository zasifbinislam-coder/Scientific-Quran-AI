import { getSupabase, hasSupabase } from "./supabase";
import { embedQuery } from "./embeddings";

export type RetrievedChunk = {
  id: number;
  content: string;
  source: string | null;
  metadata: Record<string, unknown>;
  similarity: number;
};

function hasEmbeddingKey(): boolean {
  const provider = (process.env.EMBEDDING_PROVIDER ?? "ollama").toLowerCase();
  if (provider === "ollama") return true; // local — no key required
  if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY);
  if (provider === "cloudflare") {
    return Boolean(
      process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN
    );
  }
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}

/**
 * Minimum cosine similarity for a chunk to reach the model.
 * Calibrate this for your embedding model (similarity scales differ between
 * models). Set RETRIEVAL_MIN_SIMILARITY=0 to disable the cutoff.
 */
export const DEFAULT_MIN_SIMILARITY = 0.3;

export function minSimilarity(): number {
  const raw = process.env.RETRIEVAL_MIN_SIMILARITY;
  if (raw === undefined || raw.trim() === "") return DEFAULT_MIN_SIMILARITY;
  const n = Number(raw);
  return Number.isFinite(n) ? n : DEFAULT_MIN_SIMILARITY;
}

/** Drop weak matches so the model is not handed unrelated passages as "sources". */
export function filterByRelevance<T extends { similarity: number }>(
  chunks: T[],
  threshold: number = minSimilarity()
): T[] {
  return chunks.filter((c) => Number.isFinite(c.similarity) && c.similarity >= threshold);
}

export async function retrieveContext(
  query: string,
  matchCount = 6
): Promise<RetrievedChunk[]> {
  if (!hasSupabase()) return [];
  if (!hasEmbeddingKey()) return [];

  let embedding: number[];
  try {
    embedding = await embedQuery(query);
  } catch (err) {
    console.error("[retrieve] embedding failed:", err);
    return [];
  }

  const supabase = getSupabase();
  const { data, error } = await supabase.rpc("match_documents", {
    query_embedding: embedding,
    match_count: matchCount,
    filter: {},
  });

  if (error) {
    console.error("[retrieve] supabase rpc error:", error.message);
    return [];
  }

  return filterByRelevance((data ?? []) as RetrievedChunk[]);
}

export function formatRetrievedForPrompt(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) return "";
  return chunks
    .map((c, i) => {
      const src = c.source ?? c.metadata?.source ?? "unknown";
      const kind = c.metadata?.kind ?? "document";
      return `[#${i + 1}] (source: ${src} | kind: ${kind} | similarity: ${c.similarity.toFixed(
        3
      )})\n${c.content.trim()}`;
    })
    .join("\n\n---\n\n");
}
