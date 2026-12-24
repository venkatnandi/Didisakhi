import { db } from '@/lib/db';
import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const knowledge = await db.knowledge.findUnique({
      where: { id },
    });

    if (!knowledge) {
      return new NextResponse('Document not found', { status: 404 });
    }

    const filePath = (knowledge as any).filePath as string | null;

    if (!filePath || !existsSync(filePath)) {
      const name = (knowledge as any).name ?? 'document';
      const fallbackContent = (knowledge as any).content as string | null;
      if (fallbackContent) {
        return new NextResponse(fallbackContent, {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Content-Disposition': `attachment; filename="${encodeURIComponent(String(name))}.txt"`,
          },
        });
      }
      return new NextResponse('File not available', { status: 404 });
    }

    const buffer = await readFile(filePath);
    const fileName = filePath.split(/[/\\]/).pop() || 'document';

    const ext = fileName.toLowerCase().split('.').pop();
    const mimeTypes: Record<string, string> = {
      pdf: 'application/pdf',
      txt: 'text/plain',
      md: 'text/markdown',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
        'Content-Length': buffer.length.toString(),
      },
    });
  } catch (error) {
    console.error('Error serving document:', error);
    return new NextResponse('Failed to serve document', { status: 500 });
  }
}
