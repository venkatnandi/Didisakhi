'use client';

import { memo } from 'react';

interface TrendingQuestionsProps {
  onQuestionClick: (question: string) => void;
  isMobileView?: boolean;
}

const trendingQuestions = [
  {
    id: 1,
    english: 'Can you tell me about village development?',
    hindi: 'क्या आप मुझे गाँव के विकास के बारे में बता सकते हैं?',
  },
  {
    id: 2,
    english: 'I want to know about Panchayati Raj. Where do I start?',
    hindi: 'मैं पंचायती राज के बारे में जानना चाहता हूँ। कहाँ से शुरू करूँ?',
  },
  {
    id: 3,
    english: 'How does the government help villages?',
    hindi: 'सरकार गाँवों की कैसे मदद करती है?',
  },
];

export const TrendingQuestions = memo(function TrendingQuestions({
  onQuestionClick,
}: TrendingQuestionsProps) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12 space-y-6">
      {/* Welcome Header */}
      <div className="text-center space-y-2 animate-in fade-in duration-500">
        <h2 className="text-2xl sm:text-3xl font-semibold text-foreground">
          Welcome to Didi Sakhi
        </h2>
        <p className="text-sm sm:text-base text-muted-foreground">
          Start a conversation by asking a question
        </p>
      </div>

      {/* Trending Questions Section */}
      <div className="w-full max-w-3xl space-y-3">
        <h3 className="text-sm font-medium text-muted-foreground px-2">
          Trending Questions
        </h3>
        <div className="grid grid-cols-1 gap-3 animate-in fade-in duration-700">
          {trendingQuestions.map((question, index) => (
            <button
              key={question.id}
              onClick={() => onQuestionClick(question.english)}
              className="group relative bg-background border border-border/40 hover:border-[#0A7CFF]/50 rounded-2xl p-4 sm:p-5 text-left transition-all duration-200 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] animate-in slide-in-from-bottom"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              {/* Question Number Badge */}
              <div className="absolute -top-2 -left-2 w-6 h-6 bg-[#0A7CFF] text-white rounded-full flex items-center justify-center text-xs font-semibold shadow-md">
                {question.id}
              </div>

              {/* English Question */}
              <div className="mb-2">
                <p className="text-sm sm:text-base font-medium text-foreground group-hover:text-[#0A7CFF] transition-colors">
                  {question.english}
                </p>
              </div>

              {/* Hindi Question with Arrow */}
              <div className="flex items-start gap-2 text-muted-foreground">
                <span className="text-base flex-shrink-0">👉</span>
                <p className="text-xs sm:text-sm">
                  {question.hindi}
                </p>
              </div>

              {/* Hover Arrow Indicator */}
              <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                <svg
                  className="w-5 h-5 text-[#0A7CFF]"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Helper Text */}
      <p className="text-xs text-muted-foreground/70 text-center animate-in fade-in duration-1000">
        Click on a question to get started, or type your own question below
      </p>
    </div>
  );
});
