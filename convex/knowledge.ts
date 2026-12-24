import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const get = query({
  args: { id: v.id("knowledge") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const findFirst = query({
  args: {
    originalFilename: v.optional(v.string()),
    deviceId: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const results = await ctx.db.query("knowledge").collect();
    return (
      results.find((k) => {
        if (args.originalFilename !== undefined && k.originalFilename !== args.originalFilename)
          return false;
        if (args.deviceId !== undefined && k.deviceId !== args.deviceId) return false;
        if (args.isActive !== undefined && k.isActive !== args.isActive) return false;
        return true;
      }) ?? null
    );
  },
});

export const list = query({
  args: {
    isActive: v.optional(v.boolean()),
    deviceId: v.optional(v.string()),
    deviceIds: v.optional(v.array(v.string())),
    ids: v.optional(v.array(v.id("knowledge"))),
  },
  handler: async (ctx, args) => {
    let results = await ctx.db.query("knowledge").collect();

    if (args.isActive !== undefined) {
      results = results.filter((k) => k.isActive === args.isActive);
    }
    if (args.deviceId) {
      results = results.filter((k) => k.deviceId === args.deviceId);
    }
    if (args.deviceIds && args.deviceIds.length > 0) {
      results = results.filter(
        (k) => k.deviceId !== undefined && args.deviceIds!.includes(k.deviceId)
      );
    }
    if (args.ids && args.ids.length > 0) {
      results = results.filter((k) => args.ids!.includes(k._id));
    }

    return results.sort((a, b) => b.uploadedAt - a.uploadedAt);
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    content: v.string(),
    originalFilename: v.string(),
    filePath: v.optional(v.string()),
    fileType: v.string(),
    fileSize: v.number(),
    documentCount: v.number(),
    hasImages: v.optional(v.boolean()),
    imageCount: v.optional(v.number()),
    deviceId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("knowledge", {
      name: args.name,
      content: args.content,
      originalFilename: args.originalFilename,
      filePath: args.filePath,
      fileType: args.fileType,
      fileSize: args.fileSize,
      documentCount: args.documentCount,
      hasImages: args.hasImages ?? false,
      imageCount: args.imageCount ?? 0,
      isActive: true,
      deviceId: args.deviceId,
      createdAt: now,
      uploadedAt: now,
    });
    return await ctx.db.get(id);
  },
});

export const update = mutation({
  args: {
    id: v.id("knowledge"),
    content: v.optional(v.string()),
    isActive: v.optional(v.boolean()),
    documentCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...rest } = args;
    const patch: Record<string, unknown> = {};
    if (rest.content !== undefined) patch.content = rest.content;
    if (rest.isActive !== undefined) patch.isActive = rest.isActive;
    if (rest.documentCount !== undefined) patch.documentCount = rest.documentCount;
    await ctx.db.patch(id, patch);
    return await ctx.db.get(id);
  },
});

export const remove = mutation({
  args: { id: v.id("knowledge") },
  handler: async (ctx, args) => {
    // Cascade: delete knowledgeOnChat links
    const links = await ctx.db
      .query("knowledgeOnChat")
      .withIndex("by_knowledgeId", (q) => q.eq("knowledgeId", args.id))
      .collect();
    for (const link of links) await ctx.db.delete(link._id);

    await ctx.db.delete(args.id);
    return {};
  },
});
