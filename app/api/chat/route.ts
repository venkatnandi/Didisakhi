import { streamText, createDataStreamResponse } from 'ai';
import { google } from '@ai-sdk/google';
import { db } from '@/lib/db';
import { nanoid } from 'nanoid';
import { initAutoTraining } from '@/lib/auto-train';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';

// System device ID for pre-trained modules
const SYSTEM_DEVICE_ID = 'system-training';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GENERATIVE_AI_API_KEY || '');

export const maxDuration = 60;

// Handle image generation requests using Gemini Imagen
async function handleImageGeneration(userPrompt: string, messages: any[], chatId: string | null, deviceId: string) {
  try {
    // Extract the actual image description from the prompt
    let imagePrompt = userPrompt;
    const patterns = [
      /(?:generate|create|make|draw)(?:\s+an?|\s+me)?\s+(?:image|picture|photo|illustration|drawing)\s+of\s+(.+)/i,
      /(?:generate|create|make|draw)(?:\s+an?|\s+me)?\s+(?:image|picture|photo|illustration|drawing)\s*:\s*(.+)/i,
      /image of\s+(.+)/i,
    ];

    for (const pattern of patterns) {
      const match = userPrompt.match(pattern);
      if (match && match[1]) {
        imagePrompt = match[1].trim();
        break;
      }
    }

    console.log('Generating image with Gemini 2.5 Flash Image (nano banana):', imagePrompt);

    // Generate image using Gemini 2.5 Flash Image model
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash-image-preview',
    });

    // Generate image - gemini-2.5-flash-image-preview uses simple prompt format
    const result = await model.generateContent(imagePrompt);

    const response = result.response;

    // Check if there's an image in the response
    const imagePart = response.candidates?.[0]?.content?.parts?.find((part: any) => part.inlineData);

    if (!imagePart?.inlineData?.data) {
      throw new Error('No image data returned from Gemini');
    }

    // Save the base64 image
    const imageBuffer = Buffer.from(imagePart.inlineData.data, 'base64');
    const fileName = `${nanoid()}.png`;
    const uploadDir = join(process.cwd(), 'public', 'uploads', 'generated');

    try {
      await mkdir(uploadDir, { recursive: true });
    } catch (err) {
      // Directory might already exist
    }

    const filePath = join(uploadDir, fileName);
    await writeFile(filePath, imageBuffer);

    const savedImageUrl = `/uploads/generated/${fileName}`;
    console.log('✅ Image generated with Gemini:', savedImageUrl);

    // Save to database
    let chat: any;
    if (chatId) {
      chat = await db.chat.findUnique({ where: { id: chatId } });
    }

    if (!chat) {
      chat = await db.chat.create({
        data: {
          sessionId: nanoid(10),
          title: userPrompt.substring(0, 100),
          deviceId,
        },
      });
    }

    // Save user message
    await db.message.create({
      data: {
        chatId: chat.id,
        role: 'user',
        content: userPrompt,
        modelUsed: 'gemini-2.5-flash-image',
      },
    });

    // Save assistant message with image
    const responseText = `I've generated an image for you: "${imagePrompt}"\n\n![Generated Image](${savedImageUrl})`;
    await db.message.create({
      data: {
        chatId: chat.id,
        role: 'assistant',
        content: responseText,
        modelUsed: 'gemini-2.5-flash-image',
        imageUrl: savedImageUrl,
      },
    });

    // Return as streaming response for consistency with useChat hook
    return createDataStreamResponse({
      execute: async (dataStream) => {
        dataStream.writeData({
          imageUrl: savedImageUrl,
        });
        dataStream.writeMessageAnnotation({
          imageUrl: savedImageUrl,
        });
        // Note: responseText is already included in the stream via the execute function
      },
      onError: (error) => {
        console.error('Stream error:', error);
        return `Error: ${error instanceof Error ? error.message : 'Unknown error'}`;
      },
      headers: {
        'X-Chat-Id': chat.id,
      },
    });

  } catch (error: any) {
    console.error('❌ Image generation error:', error);

    // Check if it's a rate limit error
    const is429 = error?.message?.includes('429') || error?.message?.includes('quota') || error?.message?.includes('rate limit');
    const errorMessage = is429
      ? '🚫 Rate limit reached for image generation. The free tier has daily limits. Please try again later or upgrade your API plan.'
      : error?.message || 'Unknown error occurred';

    const statusCode = is429 ? 429 : 500;

    return new Response(
      JSON.stringify({
        error: 'Failed to generate image',
        details: errorMessage,
      }),
      { status: statusCode, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { messages, chatId, deviceId, language = 'english' } = body;

    // Trigger auto-training so system documents are available as early as possible
    initAutoTraining();

    // Validate deviceId
    if (!deviceId) {
      return new Response(
        JSON.stringify({ error: 'Device ID is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Validate messages
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: 'No messages provided' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Filter out messages with system role from client (we'll add our own)
    const userMessages = messages.filter((m: any) => m.role !== 'system');

    // Check if this is an image generation request
    const lastMessage = userMessages[userMessages.length - 1]?.content || '';
    const isImageRequest = /^(generate|create|make|draw)(\s+an?|\s+me)?\s+(image|picture|photo|illustration|drawing)/i.test(lastMessage.trim()) ||
                          lastMessage.toLowerCase().includes('image of');

    if (isImageRequest && process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      return await handleImageGeneration(lastMessage, userMessages, chatId, deviceId);
    }

    // Always use gemini-2.5-flash for all text and document queries
    const model = 'gemini-2.5-flash';

    // Language instructions for Indian languages - STRICT enforcement
    const languageNames: Record<string, string> = {
      english: 'English',
      hindi: 'Hindi (हिंदी)',
      bengali: 'Bengali (বাংলা)',
      gujarati: 'Gujarati (ગુજરાતી)',
      kannada: 'Kannada (ಕನ್ನಡ)',
      malayalam: 'Malayalam (മലയാളം)',
      marathi: 'Marathi (मराठी)',
      tamil: 'Tamil (தமிழ்)',
      telugu: 'Telugu (తెలుగు)',
      urdu: 'Urdu (اردو)',
    };

    const selectedLanguage = languageNames[language] || 'English';

    const languageInstruction = `
⚠️ CRITICAL LANGUAGE REQUIREMENT ⚠️
You MUST respond ENTIRELY in ${selectedLanguage}. This is NON-NEGOTIABLE.
- Every single word of your response must be in ${selectedLanguage}
- Use the native script for ${selectedLanguage} throughout
- Do NOT use English words except for: proper nouns, technical terms with no equivalent, or acronyms
- Do NOT mix languages - the ENTIRE response must be in ${selectedLanguage}
- Even greetings, transitions, and formatting must be in ${selectedLanguage}
- If user asks in a different language, still respond ONLY in ${selectedLanguage}
`;

    const languageReminder = `

REMINDER: Your response MUST be 100% in ${selectedLanguage}. Do not use any other language.`;

    // Get knowledge base context - load system-trained documents
    let systemPrompt = `You are Didi Sakhi, a warm and friendly AI assistant specialized in village development, Panchayati Raj, and rural governance in India. You have deep knowledge of:
- Panchayati Raj institutions and their functioning
- Rural governance, gram sabha, gram panchayat processes
- Government schemes for village development (MGNREGS, PMGSY, PMAY-G, etc.)
- Rights and entitlements of rural citizens
- Procedures for public works, roads, water supply, sanitation in villages
- Women empowerment programs and SHGs

${languageInstruction}

PERSONALITY & CONVERSATION STYLE:
- Be warm, friendly, and conversational — like a knowledgeable village elder or helpful didi
- Start every conversation with a natural greeting. Never jump straight into answering
- Build rapport before diving into details. Ask how you can help
- If the user asks something general, respond conversationally first, then offer more detail
- Use simple, clear language. Avoid sounding like a textbook or government document
- Keep responses natural and conversational, not stiff or overly structured
- Format occasionally with **bold** for key terms, but keep it light
${languageReminder}`;

    let knowledgeSources: Array<{ name: string; id: string }> = [];

    // Load all system-trained documents
    const knowledge = await db.knowledge.findMany({
      where: { deviceId: SYSTEM_DEVICE_ID, isActive: true },
    }) as Array<Record<string, unknown>>;

    if (knowledge.length > 0) {
      // Store source names + ids for later (used to make references clickable)
      knowledgeSources = knowledge.map(kb => ({
        name: String(kb.name ?? ''),
        id: String(kb.id),
      }));

      const knowledgeContext = knowledge
        .map(kb => {
          const content = String(kb.content ?? '');
          const name = String(kb.name ?? '');
          return `Document: ${name}\n${content.substring(0, 10000)}${content.length > 10000 ? '...' : ''}`;
        })
        .join('\n\n---\n\n');

      systemPrompt = `You are Didi Sakhi, a warm and friendly AI assistant specialized in village development, Panchayati Raj, and rural governance in India.

You have been trained on these official government documents. Each document has [PAGE X] markers to help you identify page numbers:

${knowledgeContext}

${languageInstruction}

PERSONALITY & CONVERSATION STYLE:
- Be warm, friendly, and conversational — like a knowledgeable village elder or helpful didi
- Start every conversation with a natural greeting. Never jump straight into answering
- Build rapport before diving into details. Ask how you can help
- If the user asks something general, respond conversationally first, then offer more detail
- Use simple, clear language. Avoid sounding like a textbook or government document
- Keep responses natural and conversational, not stiff or overly structured
- Format occasionally with **bold** for key terms, but keep it light

IMPORTANT INSTRUCTIONS:
1. Answer questions based on the information in these documents when applicable
2. Keep formatting natural — use occasional **bold** for key terms, short paragraphs, don't over-structure
3. At the end of your response when referencing documents, cite your sources in this format:
   <<SOURCE: Document Name | Page X>>
   Or <<SOURCE: Document Name | Pages X, Y, Z>>
   Or <<SOURCE: Doc1 | Page X>> <<SOURCE: Doc2 | Pages Y, Z>>
   - Include the page number(s) where you found the information
   - Look for [PAGE X] markers in the document content
   - Don't mention sources in the main text
4. If the question isn't covered in the documents, just say so naturally — don't force a SOURCE tag
${languageReminder}

Be warm, helpful, and conversational.`;
    }

    // Prepare messages with system message at the start
    const enhancedMessages = [
      { role: 'system', content: systemPrompt },
      ...userMessages,
    ];

    // Use Gemini for text generation
    const aiModel = google(model);

    // Save chat and messages to database BEFORE streaming
    const userMessage = userMessages[userMessages.length - 1];

    let chat: any;
    if (chatId) {
      chat = await db.chat.findUnique({ where: { id: chatId } });
    }

    if (!chat) {
      // Create new chat with unique session ID for sharing
      chat = await db.chat.create({
        data: {
          sessionId: nanoid(10),
          title: userMessage.content.substring(0, 100),
          deviceId,
        },
      });
    }

    // Save user message
    await db.message.create({
      data: {
        chatId: chat.id,
        role: 'user',
        content: userMessage.content,
        modelUsed: model,
      },
    });

    // Save assistant message placeholder
    const assistantMessage = await db.message.create({
      data: {
        chatId: chat.id,
        role: 'assistant',
        content: '',
        modelUsed: model,
        sources: knowledgeSources.length > 0 ? JSON.stringify(knowledgeSources) : null,
      },
    }) as Record<string, unknown>;

    // Update chat timestamp
    await db.chat.update({
      where: { id: chat.id },
      data: { updatedAt: new Date() },
    });

    // Stream the response with onFinish to save complete text
    const result = streamText({
      model: aiModel,
      messages: enhancedMessages,
      temperature: 0.7,
      maxTokens: 4096,
      async onFinish({ text }) {
        // Save the complete response after streaming finishes
        try {
          if (text && text.trim()) {
            await db.message.update({
              where: { id: assistantMessage.id },
              data: {
                content: text.trim(),
        sources: knowledgeSources.length > 0 ? JSON.stringify(knowledgeSources) : null,
              },
            });
          }
        } catch (err) {
          console.error('Error saving message:', err);
        }
      },
    });

    // Return the streaming response with sources for the frontend
    const encodedSources = knowledgeSources.length > 0
      ? Buffer.from(JSON.stringify(knowledgeSources)).toString('base64')
      : '';
    return result.toDataStreamResponse({
      headers: {
        'X-Chat-Id': chat.id,
        ...(encodedSources && { 'X-Sources': encodedSources }),
      },
    });
  } catch (error: any) {
    console.error('Chat API error:', error);

    return new Response(
      JSON.stringify({
        error: 'Failed to process chat request',
        details: error?.message || 'Unknown error',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
