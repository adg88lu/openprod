"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

/**
 * MarkdownRenderer Component
 * 
 * Reusable component for rendering Markdown content with GitHub Flavored Markdown support.
 * Handles tables, code blocks, lists, headings, and all standard Markdown features.
 */
export function MarkdownRenderer({ content, className = "" }: MarkdownRendererProps) {
  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: (props) => <table className="bubble-table" {...props} />,
          thead: (props) => <thead className="bubble-table-head" {...props} />,
          tbody: (props) => <tbody className="bubble-table-body" {...props} />,
          tr: (props) => <tr className="bubble-table-row" {...props} />,
          th: (props) => <th className="bubble-table-header" {...props} />,
          td: (props) => <td className="bubble-table-cell" {...props} />,
          code: ({ node, className, children, ...props }: any) => {
            const inline = !className || !className.includes('language-');
            const match = /language-(\w+)/.exec(className || '');
            return !inline && match ? (
              <div className="code-wrapper">
                <div className="code-badge">{match[1]}</div>
                <pre className="code-block">
                  <code className={className} {...props}>
                    {children}
                  </code>
                </pre>
              </div>
            ) : (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
          p: (props) => <p className="bubble-paragraph" {...props} />,
          ul: (props) => <ul className="bubble-list unordered" {...props} />,
          ol: (props) => <ol className="bubble-list ordered" {...props} />,
          h1: (props) => <p className="heading heading-1" {...props} />,
          h2: (props) => <p className="heading heading-2" {...props} />,
          h3: (props) => <p className="heading heading-3" {...props} />,
          h4: (props) => <p className="heading heading-4" {...props} />,
          h5: (props) => <p className="heading heading-5" {...props} />,
          h6: (props) => <p className="heading heading-6" {...props} />,
        }}
      >
        {content || ''}
      </ReactMarkdown>
    </div>
  );
}

