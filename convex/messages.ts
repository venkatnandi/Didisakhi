import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const listByChatId = query({
  args: { chatId: v.id("chats") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_chatId_timestamp", (q) => q.eq("chatId", args.chatId))
      .order("asc")
      .collect();
  },
});

export const create = mutation({
  args: {
    chatId: v.id("chats"),
    role: v.string(),
    content: v.string(),
    modelUsed: v.optional(v.string()),
    sources: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("messages", {
      ...args,
      timestamp: Date.now(),
    });
    return await ctx.db.get(id);
  },
});

export const update = mutation({
  args: {
    id: v.id("messages"),
    content: v.optional(v.string()),
    sources: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...rest } = args;
    const patch: Record<string, unknown> = {};
    if (rest.content !== undefined) patch.content = rest.content;
    if (rest.sources !== undefined) patch.sources = rest.sources;
    if (rest.imageUrl !== undefined) patch.imageUrl = rest.imageUrl;
    await ctx.db.patch(id, patch);
    return await ctx.db.get(id);
  },
});
