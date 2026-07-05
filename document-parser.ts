import mammoth from 'mammoth';
import AdmZip from 'adm-zip';
import { GoogleGenAI, Type } from '@google/genai';

export async function parseDocx(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || '';
  } catch (err) {
    console.error('Error parsing docx:', err);
    throw new Error('Failed to parse Word document text.');
  }
}

export async function parsePptx(buffer: Buffer): Promise<string> {
  try {
    const zip = new AdmZip(buffer);
    const zipEntries = zip.getEntries();
    let extractedText = '';

    // Sort entries so slide order is preserved
    const slideEntries = zipEntries
      .filter(entry => entry.entryName.startsWith('ppt/slides/slide') && entry.entryName.endsWith('.xml'))
      .sort((a, b) => a.entryName.localeCompare(b.entryName));

    for (const entry of slideEntries) {
      const xml = entry.getData().toString('utf8');
      // Matches content inside <a:t>...</a:t>
      const matches = xml.match(/<a:t[^>]*>([^<]*)<\/a:t>/g);
      if (matches) {
        for (const match of matches) {
          const text = match.replace(/<[^>]+>/g, '');
          extractedText += text + ' ';
        }
      }
      extractedText += '\n';
    }

    return extractedText.trim();
  } catch (err) {
    console.error('Error parsing pptx:', err);
    throw new Error('Failed to parse PowerPoint slides.');
  }
}

export async function processDocumentWithGemini(
  fileBuffer: Buffer,
  fileName: string,
  fileType: 'pdf' | 'docx' | 'pptx',
  ai: GoogleGenAI
): Promise<{ text: string; summary: string; tags: string[] }> {
  // For PDF, we can upload the raw base64 data to Gemini and let it extract everything
  if (fileType === 'pdf') {
    const base64Data = fileBuffer.toString('base64');
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType: 'application/pdf',
            },
          },
          'Analyze this document. Extract the entire readable text inside it, generate a 2-3 sentence summary, and auto-extract 3-6 relevant skills/topics/keywords as tags. Return the output in the requested JSON structure.'
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: {
                type: Type.STRING,
                description: 'The full extracted plain text of the document.'
              },
              summary: {
                type: Type.STRING,
                description: 'A 2-3 sentence AI summary of the document contents.'
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-6 relevant skills, topics, or keywords extracted as tags.'
              }
            },
            required: ['text', 'summary', 'tags']
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      return {
        text: parsed.text || '',
        summary: parsed.summary || 'Summary not available.',
        tags: parsed.tags || []
      };
    } catch (err) {
      console.error('Gemini PDF processing failed, trying fallback:', err);
      // Fallback
      return {
        text: 'This PDF document is encrypted or could not be processed natively.',
        summary: 'Failed to process document natively with AI.',
        tags: ['pdf', 'document']
      };
    }
  } else {
    // For docx/pptx, we extract the text first using node libraries, then send the text to Gemini
    let text = '';
    if (fileType === 'docx') {
      text = await parseDocx(fileBuffer);
    } else {
      text = await parsePptx(fileBuffer);
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: `Analyze this text extracted from the document named "${fileName}". Provide a 2-3 sentence summary, and auto-extract 3-6 relevant skills/topics/keywords as tags. Return the output in JSON format.

Text:
${text.substring(0, 40000)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'A 2-3 sentence AI summary.'
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-6 relevant skills, topics, or keywords.'
              }
            },
            required: ['summary', 'tags']
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      return {
        text,
        summary: parsed.summary || 'Summary not available.',
        tags: parsed.tags || []
      };
    } catch (err) {
      console.error('Gemini DOCX/PPTX parsing failed:', err);
      return {
        text,
        summary: 'Extracted text successfully, but could not generate summary.',
        tags: [fileType, 'document']
      };
    }
  }
}
