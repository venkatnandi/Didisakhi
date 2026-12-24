import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  chats: defineTable({
    sessionId: v.string(),
    title: v.string(),
    isActive: v.boolean(),
    isPinned: v.boolean(),
    deviceId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_sessionId", ["sessionId"])
    .index("by_deviceId", ["deviceId"])
    .index("by_updatedAt", ["updatedAt"]),

  messages: defineTable({
    chatId: v.id("chats"),
    role: v.string(),
    content: v.string(),
    modelUsed: v.optional(v.string()),
    sources: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    timestamp: v.number(),
  })
    .index("by_chatId", ["chatId"])
    .index("by_chatId_timestamp", ["chatId", "timestamp"]),

  knowledge: defineTable({
    name: v.string(),
    content: v.string(),
    originalFilename: v.string(),
    filePath: v.optional(v.string()),
    fileType: v.string(),
    fileSize: v.number(),
    documentCount: v.number(),
    hasImages: v.boolean(),
    imageCount: v.number(),
    isActive: v.boolean(),
    deviceId: v.optional(v.string()),
    createdAt: v.number(),
    uploadedAt: v.number(),
  })
    .index("by_deviceId", ["deviceId"])
    .index("by_uploadedAt", ["uploadedAt"])
    .index("by_isActive_deviceId", ["isActive", "deviceId"]),

  knowledgeOnChat: defineTable({
    chatId: v.id("chats"),
    knowledgeId: v.id("knowledge"),
  })
    .index("by_chatId", ["chatId"])
    .index("by_knowledgeId", ["knowledgeId"]),
});
