import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const listByChatId = query({
  args: { chatId: v.id("chats") },
  handler: async (ctx, args) => {
    const links = await ctx.db
      .query("knowledgeOnChat")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.chatId))
      .collect();
    return await Promise.all(
      links.map(async (link) => {
        const knowledge = await ctx.db.get(link.knowledgeId);
        return { chatId: link.chatId, knowledgeId: link.knowledgeId, knowledge };
      })
    );
  },
});

export const createMany = mutation({
  args: {
    entries: v.array(
      v.object({
        chatId: v.id("chats"),
        knowledgeId: v.id("knowledge"),
      })
    ),
  },
  handler: async (ctx, args) => {
    for (const entry of args.entries) {
      await ctx.db.insert("knowledgeOnChat", entry);
    }
    return { count: args.entries.length };
  },
});

export const deleteByChatId = mutation({
  args: { chatId: v.id("chats") },
  handler: async (ctx, args) => {
    const links = await ctx.db
      .query("knowledgeOnChat")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.chatId))
      .collect();
    for (const link of links) await ctx.db.delete(link._id);
    return {};
  },
});
