// Convex adapter — replaces the former Supabase adapter.
// All data operations go through the Convex HTTP client, which calls the
// server-side functions defined in convex/*.ts.
//
// IMPORTANT: this file imports from convex/_generated/api.
// Run `npx convex dev` (or `npx convex dev --once` after logging in) to
// generate that folder before building/running the app.

import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

function getClient(): ConvexHttpClient {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error(
      "NEXT_PUBLIC_CONVEX_URL is not set. Add it to .env.local after running `npx convex dev`."
    );
  }
  return new ConvexHttpClient(url);
}

// ---------------------------------------------------------------------------
// Normalisation helpers
// ---------------------------------------------------------------------------

// Convex documents use _id (string) and _creationTime (number).
// We map _id → id and convert number timestamps to ISO strings to keep the
// rest of the codebase unchanged.
function normalizeDoc(doc: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!doc) return null;
  const { _id, _creationTime, createdAt, updatedAt, timestamp, uploadedAt, ...rest } = doc as any;
  return {
    id: _id,
    ...rest,
    ...(createdAt !== undefined && { createdAt: new Date(createdAt as number).toISOString() }),
    ...(updatedAt !== undefined && { updatedAt: new Date(updatedAt as number).toISOString() }),
    ...(timestamp !== undefined && { timestamp: new Date(timestamp as number).toISOString() }),
    ...(uploadedAt !== undefined && { uploadedAt: new Date(uploadedAt as number).toISOString() }),
  };
}

function normalizeDocs(docs: Record<string, unknown>[]): Record<string, unknown>[] {
  return docs.map((d) => normalizeDoc(d) as Record<string, unknown>);
}

function normalizeChat(chat: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!chat) return null;
  const normalized = normalizeDoc(chat) as any;
  if (Array.isArray(chat.messages)) {
    normalized.messages = normalizeDocs(chat.messages as Record<string, unknown>[]);
  }
  if (Array.isArray(chat.knowledge)) {
    normalized.knowledge = (chat.knowledge as any[]).map((link: any) => ({
      chatId: link.chatId,
      knowledgeId: link.knowledgeId,
      knowledge: link.knowledge ? normalizeDoc(link.knowledge) : null,
    }));
  }
  return normalized;
}

// ---------------------------------------------------------------------------
// db adapter
// ---------------------------------------------------------------------------

// Convex IDs are base32-encoded and always contain a mix of lowercase letters
// and digits. Old Supabase/nanoid IDs use a different alphabet (hyphens, etc.).
// Passing a non-Convex ID to ctx.db.get() throws ArgumentValidationError, so
// we catch it and return null so callers fall back to creating a new record.
function isLikelyConvexId(id: string): boolean {
  // Convex IDs are typically 32 chars of [0-9a-z] with no hyphens/underscores
  return /^[0-9a-z]{20,}$/.test(id);
}

export const db = {
  // ── Chat ──────────────────────────────────────────────────────────────────
  chat: {
    async findUnique({ where, include }: { where: { id: string }; include?: unknown }) {
      if (!isLikelyConvexId(where.id)) return null;
      const client = getClient();
      try {
        if (include) {
          const chat = await client.query(api.chats.getWithIncludes, {
            id: where.id as Id<"chats">,
          });
          return normalizeChat(chat as any);
        }
        const chat = await client.query(api.chats.get, { id: where.id as Id<"chats"> });
        return normalizeDoc(chat as any);
      } catch {
        return null;
      }
    },

    async findFirst({
      where,
      include,
    }: {
      where: { sessionId: string; isActive?: boolean };
      include?: unknown;
    }) {
      const client = getClient();
      const chat = await client.query(api.chats.findBySessionId, {
        sessionId: where.sessionId,
        isActive: where.isActive,
        withIncludes: !!include,
      });
      return normalizeChat(chat as any);
    },

    async findMany({ where, include }: any = {}) {
      const client = getClient();
      const chats = await client.query(api.chats.listByDevice, {
        deviceId: where?.deviceId ?? "",
        isActive: where?.isActive,
        withIncludes: !!include,
      });
      return (chats as any[]).map((c) => normalizeChat(c) as Record<string, unknown>);
    },

    async create({ data }: any) {
      const client = getClient();
      const chat = await client.mutation(api.chats.create, {
        sessionId: data.sessionId,
        title: data.title ?? "New Chat",
        deviceId: data.deviceId ?? undefined,
        isActive: data.isActive ?? undefined,
        isPinned: data.isPinned ?? undefined,
      });
      return normalizeDoc(chat as any);
    },

    async update({ where, data }: any) {
      if (!isLikelyConvexId(where.id)) return null;
      const client = getClient();
      try {
        const patch: any = { id: where.id as Id<"chats"> };
        if (data.title !== undefined) patch.title = data.title;
        if (data.isActive !== undefined) patch.isActive = data.isActive;
        if (data.isPinned !== undefined) patch.isPinned = data.isPinned;
        if (data.updatedAt !== undefined) {
          patch.updatedAt =
            data.updatedAt instanceof Date
              ? data.updatedAt.getTime()
              : typeof data.updatedAt === "number"
                ? data.updatedAt
                : Date.now();
        }
        const chat = await client.mutation(api.chats.update, patch);
        return normalizeDoc(chat as any);
      } catch {
        return null;
      }
    },

    async delete({ where }: { where: { id: string } }) {
      if (!isLikelyConvexId(where.id)) return {};
      const client = getClient();
      try {
        return await client.mutation(api.chats.remove, { id: where.id as Id<"chats"> });
      } catch {
        return {};
      }
    },
  },

  // ── Message ───────────────────────────────────────────────────────────────
  message: {
    async create({ data }: any) {
      const client = getClient();
      const msg = await client.mutation(api.messages.create, {
        chatId: data.chatId as Id<"chats">,
        role: data.role,
        content: data.content,
        modelUsed: data.modelUsed ?? undefined,
        sources: data.sources ?? undefined,
        imageUrl: data.imageUrl ?? undefined,
      });
      return normalizeDoc(msg as any);
    },

    async update({ where, data }: any) {
      if (!isLikelyConvexId(where.id)) return null;
      const client = getClient();
      try {
        const msg = await client.mutation(api.messages.update, {
          id: where.id as Id<"messages">,
          content: data.content ?? undefined,
          sources: data.sources ?? undefined,
          imageUrl: data.imageUrl ?? undefined,
        });
        return normalizeDoc(msg as any);
      } catch {
        return null;
      }
    },

    async findMany({ where }: any = {}) {
      const client = getClient();
      if (!where?.chatId || !isLikelyConvexId(where.chatId)) return [];
      try {
        const msgs = await client.query(api.messages.listByChatId, {
          chatId: where.chatId as Id<"chats">,
        });
        return normalizeDocs(msgs as any[]);
      } catch {
        return [];
      }
    },
  },

  // ── Knowledge ─────────────────────────────────────────────────────────────
  knowledge: {
    async findMany({ where }: any = {}) {
      const client = getClient();
      // Support OR: [{ deviceId: X }, { deviceId: Y }] pattern
      let deviceIds: string[] | undefined;
      if (where?.OR) {
        deviceIds = (where.OR as any[])
          .filter((c: any) => c.deviceId)
          .map((c: any) => c.deviceId as string);
      }
      const results = await client.query(api.knowledge.list, {
        isActive: where?.isActive,
        deviceId: !where?.OR && where?.deviceId ? (where.deviceId as string) : undefined,
        deviceIds: deviceIds && deviceIds.length > 0 ? deviceIds : undefined,
        ids: where?.id?.in ? (where.id.in as Id<"knowledge">[]) : undefined,
      });
      return normalizeDocs(results as any[]);
    },

    async findFirst({ where }: any = {}) {
      const client = getClient();
      const result = await client.query(api.knowledge.findFirst, {
        originalFilename: where?.originalFilename ?? undefined,
        deviceId: where?.deviceId ?? undefined,
        isActive: where?.isActive ?? undefined,
      });
      return normalizeDoc(result as any);
    },

    async findUnique({ where }: { where: { id: string } }) {
      if (!isLikelyConvexId(where.id)) return null;
      const client = getClient();
      try {
        const result = await client.query(api.knowledge.get, {
          id: where.id as Id<"knowledge">,
        });
        return normalizeDoc(result as any);
      } catch {
        return null;
      }
    },

    async create({ data }: any) {
      const client = getClient();
      const result = await client.mutation(api.knowledge.create, {
        name: data.name,
        content: data.content ?? "",
        originalFilename: data.originalFilename ?? "",
        filePath: data.filePath ?? undefined,
        fileType: data.fileType ?? "txt",
        fileSize: data.fileSize ?? 0,
        documentCount: data.documentCount ?? 0,
        hasImages: data.hasImages ?? false,
        imageCount: data.imageCount ?? 0,
        deviceId: data.deviceId ?? undefined,
      });
      return normalizeDoc(result as any);
    },

    async update({ where, data }: any) {
      if (!isLikelyConvexId(where.id)) return null;
      const client = getClient();
      try {
        const result = await client.mutation(api.knowledge.update, {
          id: where.id as Id<"knowledge">,
          content: data.content ?? undefined,
          isActive: data.isActive ?? undefined,
          documentCount: data.documentCount ?? undefined,
        });
        return normalizeDoc(result as any);
      } catch {
        return null;
      }
    },

    async delete({ where }: { where: { id: string } }) {
      if (!isLikelyConvexId(where.id)) return {};
      const client = getClient();
      try {
        return await client.mutation(api.knowledge.remove, {
          id: where.id as Id<"knowledge">,
        });
      } catch {
        return {};
      }
    },
  },

  // ── KnowledgeOnChat ───────────────────────────────────────────────────────
  knowledgeOnChat: {
    async createMany({ data }: any) {
      const client = getClient();
      return await client.mutation(api.knowledgeOnChat.createMany, {
        entries: (data as any[]).map((d) => ({
          chatId: d.chatId as Id<"chats">,
          knowledgeId: d.knowledgeId as Id<"knowledge">,
        })),
      });
    },

    async deleteMany({ where }: any) {
      const client = getClient();
      return await client.mutation(api.knowledgeOnChat.deleteByChatId, {
        chatId: where.chatId as Id<"chats">,
      });
    },
  },
};
