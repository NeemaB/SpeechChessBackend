export interface AssemblyAIMessage {
  message_type?: string;
  text?: string;
  error?: string;
  audio_start?: number;
  audio_end?: number;
  confidence?: number;
  words?: Array<{
    text: string;
    start: number;
    end: number;
    confidence: number;
  }>;
}