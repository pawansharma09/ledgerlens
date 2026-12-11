import { NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  isAllowedMimeType,
} from "@/lib/schemas/extraction";
import {
  ExtractionServiceError,
  extractInvoiceWithGemini,
} from "@/lib/server/gemini-extractor";
import { extractRateLimiter, getClientIp } from "@/lib/server/rate-limit";
import { validateDocument } from "@/lib/validation/engine";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request.headers);
  const rateLimit = extractRateLimiter.check(clientIp);

  const rateLimitHeaders = {
    "X-RateLimit-Limit": String(rateLimit.limit),
    "X-RateLimit-Remaining": String(rateLimit.remaining),
    "X-RateLimit-Reset": String(Math.ceil(rateLimit.resetAt / 1000)),
  };

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Please wait ${rateLimit.retryAfterSeconds}s before uploading another document.`,
        code: "RATE_LIMIT_EXCEEDED",
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          ...rateLimitHeaders,
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data payload containing a file.", code: "INVALID_REQUEST" },
      { status: 400, headers: rateLimitHeaders }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Missing required 'file' field in form submission.", code: "MISSING_FILE" },
      { status: 400, headers: rateLimitHeaders }
    );
  }

  if (!isAllowedMimeType(fileEntry.type)) {
    return NextResponse.json(
      {
        error: `Unsupported file type "${fileEntry.type || "unknown"}". Supported formats: ${ALLOWED_MIME_TYPES.join(", ")}.`,
        code: "UNSUPPORTED_FILE_TYPE",
      },
      { status: 400, headers: rateLimitHeaders }
    );
  }

  if (fileEntry.size === 0 || fileEntry.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      {
        error: `File size must be between 1 byte and ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB.`,
        code: "INVALID_FILE_SIZE",
      },
      { status: 400, headers: rateLimitHeaders }
    );
  }

  try {
    const arrayBuffer = await fileEntry.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const extracted = await extractInvoiceWithGemini({
      fileBuffer,
      mimeType: fileEntry.type,
      fileName: fileEntry.name,
    });

    const initialValidation = validateDocument({
      id: "pending-id",
      data: extracted.data,
      confidence: extracted.confidence,
      approvalStatus: "Pending",
    });

    return NextResponse.json(
      {
        data: extracted.data,
        confidence: extracted.confidence,
        validation: initialValidation,
        modelUsed: extracted.modelUsed,
      },
      { status: 200, headers: rateLimitHeaders }
    );
  } catch (error) {
    if (error instanceof ExtractionServiceError) {
      const headers: Record<string, string> = { ...rateLimitHeaders };
      if (error.retryAfterSeconds) {
        headers["Retry-After"] = String(error.retryAfterSeconds);
      }
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          retryAfterSeconds: error.retryAfterSeconds,
        },
        { status: error.statusCode, headers }
      );
    }

    return NextResponse.json(
      {
        error: "Unexpected server error while extracting document.",
        code: "INTERNAL_ERROR",
      },
      { status: 500, headers: rateLimitHeaders }
    );
  }
}
