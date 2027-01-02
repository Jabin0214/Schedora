import React from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Addresses inside the original files lead nowhere here, so only complete ones become links. */
const isWebLink = (href?: string) => /^(https?:|mailto:|tel:)/i.test(href ?? '');

const components: Components = {
  // The page around it has the first two levels.
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h4>{children}</h4>,
  a: ({ href, children }) => isWebLink(href) ? <a href={href} target="_blank" rel="noreferrer">{children}</a> : <>{children}</>,
  // A picture would be fetched from another site as soon as the text is opened.
  img: ({ alt }) => <>{alt}</>,
  table: ({ children }) => <div className="markdown-table"><table>{children}</table></div>,
};

/** Shows Markdown. HTML in it is shown as text and never becomes part of the page. */
const MarkdownText: React.FC<{ text: string }> = ({ text }) => (
  <div className="markdown-text">
    <Markdown remarkPlugins={[remarkGfm]} components={components}>{text}</Markdown>
  </div>
);

export default MarkdownText;
