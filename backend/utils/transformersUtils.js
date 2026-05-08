import { pipeline, env } from "@xenova/transformers";

// Cache for loaded models to avoid reloading
const modelCache = {};

// Set to use the CDN instead of local model storage (optional)
env.allowRemoteModels = true;

/**
 * Get or load a pipeline
 * @param {string} task - The task name (e.g., 'sentiment-analysis', 'summarization')
 * @returns {Promise} The loaded pipeline
 */
const getPipeline = async (task) => {
  if (!modelCache[task]) {
    console.log(`Loading ${task} model...`);
    modelCache[task] = await pipeline(task);
  }
  return modelCache[task];
};

/**
 * Analyze sentiment of text
 * @param {string} text - Text to analyze
 * @returns {Promise<Object>} Sentiment analysis result
 */
export const analyzeSentiment = async (text) => {
  try {
    const classifier = await getPipeline("sentiment-analysis");
    const result = await classifier(text);
    return {
      success: true,
      sentiment: result[0],
      text: text,
    };
  } catch (error) {
    console.error("Sentiment analysis error:", error);
    throw new Error(`Sentiment analysis failed: ${error.message}`);
  }
};

/**
 * Extract text embeddings
 * @param {string} text - Text to embed
 * @returns {Promise<Object>} Embedding result
 */
export const getTextEmbeddings = async (text) => {
  try {
    const extractor = await getPipeline("feature-extraction");
    const embeddings = await extractor(text, { pooling: "mean", normalize: true });
    return {
      success: true,
      embeddings: Array.from(embeddings.data),
      shape: embeddings.dims,
      text: text,
    };
  } catch (error) {
    console.error("Text embedding error:", error);
    throw new Error(`Text embedding failed: ${error.message}`);
  }
};

/**
 * Named Entity Recognition - extract entities from text
 * @param {string} text - Text to analyze
 * @returns {Promise<Object>} NER result
 */
export const namedEntityRecognition = async (text) => {
  try {
    const ner = await getPipeline("token-classification");
    const entities = await ner(text);
    return {
      success: true,
      entities: entities,
      text: text,
    };
  } catch (error) {
    console.error("NER error:", error);
    throw new Error(`Named entity recognition failed: ${error.message}`);
  }
};

/**
 * Summarize text
 * @param {string} text - Text to summarize
 * @param {Object} options - Summarization options
 * @returns {Promise<Object>} Summary result
 */
export const summarizeText = async (text, options = {}) => {
  try {
    const summarizer = await getPipeline("summarization");
    
    // Set default options
    const opts = {
      max_length: options.max_length || 150,
      min_length: options.min_length || 50,
    };

    const result = await summarizer(text, opts);
    return {
      success: true,
      summary: result[0].summary_text,
      originalLength: text.length,
      summaryLength: result[0].summary_text.length,
      text: text,
    };
  } catch (error) {
    console.error("Summarization error:", error);
    throw new Error(`Summarization failed: ${error.message}`);
  }
};

/**
 * Zero-shot classification - classify text into custom categories
 * @param {string} text - Text to classify
 * @param {Array<string>} candidateLabels - Possible categories
 * @returns {Promise<Object>} Classification result
 */
export const zeroShotClassification = async (text, candidateLabels) => {
  try {
    const classifier = await getPipeline("zero-shot-classification");
    const result = await classifier(text, candidateLabels);
    return {
      success: true,
      labels: result.labels,
      scores: result.scores,
      text: text,
    };
  } catch (error) {
    console.error("Zero-shot classification error:", error);
    throw new Error(`Zero-shot classification failed: ${error.message}`);
  }
};
