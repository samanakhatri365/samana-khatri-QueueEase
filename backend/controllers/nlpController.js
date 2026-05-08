import {
  analyzeSentiment,
  getTextEmbeddings,
  namedEntityRecognition,
  summarizeText,
  zeroShotClassification,
} from "../utils/transformersUtils.js";
import catchAsync from "../utils/catchAsync.js";
import createError from "../utils/createError.js";

/**
 * Sentiment Analysis endpoint
 * POST /api/nlp/sentiment
 */
export const sentiment = catchAsync(async (req, res) => {
  const { text } = req.body;

  if (!text || typeof text !== "string") {
    throw createError(400, "Text is required and must be a string");
  }

  if (text.length < 10) {
    throw createError(400, "Text must be at least 10 characters long");
  }

  const result = await analyzeSentiment(text);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * Text Embeddings endpoint
 * POST /api/nlp/embeddings
 */
export const embeddings = catchAsync(async (req, res) => {
  const { text } = req.body;

  if (!text || typeof text !== "string") {
    throw createError(400, "Text is required and must be a string");
  }

  const result = await getTextEmbeddings(text);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * Named Entity Recognition endpoint
 * POST /api/nlp/ner
 */
export const ner = catchAsync(async (req, res) => {
  const { text } = req.body;

  if (!text || typeof text !== "string") {
    throw createError(400, "Text is required and must be a string");
  }

  const result = await namedEntityRecognition(text);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * Text Summarization endpoint
 * POST /api/nlp/summarize
 */
export const summarize = catchAsync(async (req, res) => {
  const { text, max_length = 150, min_length = 50 } = req.body;

  if (!text || typeof text !== "string") {
    throw createError(400, "Text is required and must be a string");
  }

  if (text.length < 100) {
    throw createError(400, "Text must be at least 100 characters long for summarization");
  }

  const result = await summarizeText(text, { max_length, min_length });

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * Zero-Shot Classification endpoint
 * POST /api/nlp/classify
 */
export const classify = catchAsync(async (req, res) => {
  const { text, labels } = req.body;

  if (!text || typeof text !== "string") {
    throw createError(400, "Text is required and must be a string");
  }

  if (!Array.isArray(labels) || labels.length === 0) {
    throw createError(400, "Labels must be a non-empty array");
  }

  if (labels.some((label) => typeof label !== "string")) {
    throw createError(400, "All labels must be strings");
  }

  const result = await zeroShotClassification(text, labels);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * Analyze patient feedback (sentiment + summarize)
 * POST /api/nlp/analyze-feedback
 * Useful for analyzing patient reviews/feedback
 */
export const analyzeFeedback = catchAsync(async (req, res) => {
  const { text } = req.body;

  if (!text || typeof text !== "string") {
    throw createError(400, "Text is required and must be a string");
  }

  const sentimentResult = await analyzeSentiment(text);

  let summaryResult = null;
  if (text.length >= 100) {
    summaryResult = await summarizeText(text);
  }

  res.status(200).json({
    success: true,
    data: {
      sentiment: sentimentResult.sentiment,
      summary: summaryResult?.summary || null,
      originalText: text,
    },
  });
});
