import express from "express";
import {
  sentiment,
  embeddings,
  ner,
  summarize,
  classify,
  analyzeFeedback,
} from "../controllers/nlpController.js";

const router = express.Router();

// Sentiment Analysis - POST /api/nlp/sentiment
// Body: { "text": "This is great!" }
router.post("/sentiment", sentiment);

// Text Embeddings - POST /api/nlp/embeddings
// Body: { "text": "Some text to embed" }
router.post("/embeddings", embeddings);

// Named Entity Recognition - POST /api/nlp/ner
// Body: { "text": "John works at Google in California" }
router.post("/ner", ner);

// Text Summarization - POST /api/nlp/summarize
// Body: { "text": "long text...", "max_length": 150, "min_length": 50 }
router.post("/summarize", summarize);

// Zero-Shot Classification - POST /api/nlp/classify
// Body: { "text": "I love this service", "labels": ["positive", "negative", "neutral"] }
router.post("/classify", classify);

// Analyze Patient Feedback - POST /api/nlp/analyze-feedback
// Body: { "text": "The doctor was very helpful..." }
// Returns: sentiment analysis + optional summary
router.post("/analyze-feedback", analyzeFeedback);

export default router;
