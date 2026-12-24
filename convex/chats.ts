import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const get = query({
  args: { id: v.id("chats") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const getWithIncludes = query({
  args: { id: v.id("chats") },
  handler: async (ctx, args) => {
    const chat = await ctx.db.get(args.id);
    if (!chat) return null;

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_chatId_timestamp", (q) => q.eq("chatId", args.id))
      .order("asc")
      .collect();

    const knowledgeLinks = await ctx.db
      .query("knowledgeOnChat")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.id))
      .collect();

    const knowledge = await Promise.all(
      knowledgeLinks.map(async (link) => {
        const k = await ctx.db.get(link.knowledgeId);
        return { chatId: link.chatId, knowledgeId: link.knowledgeId, knowledge: k };
      })
    );

    return { ...chat, messages, knowledge };
  },
});

export const findBySessionId = query({
  args: {
    sessionId: v.string(),
    isActive: v.optional(v.boolean()),
    withIncludes: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let results = await ctx.db
      .query("chats")
      .withIndex("by_sessionId", (q) => q.eq("sessionId", args.sessionId))
      .collect();

    if (args.isActive !== undefined) {
      results = results.filter((c) => c.isActive === args.isActive);
    }

    const chat = results[0] ?? null;
    if (!chat || !args.withIncludes) return chat;

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_chatId_timestamp", (q) => q.eq("chatId", chat._id))
      .order("asc")
      .collect();

    const knowledgeLinks = await ctx.db
      .query("knowledgeOnChat")
      .withIndex("by_chatId", (q) => q.eq("chatId", chat._id))
      .collect();

    const knowledge = await Promise.all(
      knowledgeLinks.map(async (link) => {
        const k = await ctx.db.get(link.knowledgeId);
        return { chatId: link.chatId, knowledgeId: link.knowledgeId, knowledge: k };
      })
    );

    return { ...chat, messages, knowledge };
  },
});

export const listByDevice = query({
  args: {
    deviceId: v.string(),
    isActive: v.optional(v.boolean()),
    withIncludes: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let chats = await ctx.db
      .query("chats")
      .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
      .collect();

    if (args.isActive !== undefined) {
      chats = chats.filter((c) => c.isActive === args.isActive);
    }

    chats.sort((a, b) => b.updatedAt - a.updatedAt);

    if (!args.withIncludes) return chats;

    return await Promise.all(
      chats.map(async (chat) => {
        const messages = await ctx.db
          .query("messages")
          .withIndex("by_chatId_timestamp", (q) => q.eq("chatId", chat._id))
          .order("asc")
          .collect();

        const knowledgeLinks = await ctx.db
          .query("knowledgeOnChat")
          .withIndex("by_chatId", (q) => q.eq("chatId", chat._id))
          .collect();

        const knowledge = await Promise.all(
          knowledgeLinks.map(async (link) => {
            const k = await ctx.db.get(link.knowledgeId);
            return { chatId: link.chatId, knowledgeId: link.knowledgeId, knowledge: k };
          })
        );

        return { ...chat, messages, knowledge };
      })
    );
  },
});

export const create = mutation({
  args: {
    sessionId: v.string(),
    title: v.string(),
    deviceId: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
    isPinned: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("chats", {
      sessionId: args.sessionId,
      title: args.title,
      isActive: args.isActive ?? true,
      isPinned: args.isPinned ?? false,
      deviceId: args.deviceId,
      createdAt: now,
      updatedAt: now,
    });
    return await ctx.db.get(id);
  },
});

export const update = mutation({
  args: {
    id: v.id("chats"),
    title: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
    isPinned: v.optional(v.boolean()),
    updatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...rest } = args;
    const patch: Record<string, unknown> = { updatedAt: rest.updatedAt ?? Date.now() };
    if (rest.title !== undefined) patch.title = rest.title;
    if (rest.isActive !== undefined) patch.isActive = rest.isActive;
    if (rest.isPinned !== undefined) patch.isPinned = rest.isPinned;
    await ctx.db.patch(id, patch);
    return await ctx.db.get(id);
  },
});

export const remove = mutation({
  args: { id: v.id("chats") },
  handler: async (ctx, args) => {
    // Cascade: delete messages
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.id))
      .collect();
    for (const msg of messages) await ctx.db.delete(msg._id);

    // Cascade: delete knowledgeOnChat links
    const links = await ctx.db
      .query("knowledgeOnChat")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.id))
      .collect();
    for (const link of links) await ctx.db.delete(link._id);

    await ctx.db.delete(args.id);
    return {};
  },
});
