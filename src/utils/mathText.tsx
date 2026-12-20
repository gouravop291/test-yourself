import React from 'react';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Safe inline math & chemical notation formatter.
 * Zero dangerouslySetInnerHTML: splits plain text into React <sub>/<sup> nodes
 * so untrusted model output is always safely escaped by React.
 */
export const MathText: React.FC<MathTextProps> = ({ text, className }) => {
  if (!text) return null;

  // Replace simple LaTeX-ish delimiters cleanly into readable Unicode without HTML injection
  const normalized = text
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\rightarrow/g, '→')
    .replace(/\\degree/g, '°')
    .replace(/\\pi/g, 'π');

  // Parse _{sub} / ^{sup} tokens and simple chemical/power patterns safely
  const tokens = normalized.split(/(\^\{[^}]+\}|_\{[^}]+\}|\^[0-9+-]+|\b[A-Z][a-z]?[2-9]\b)/g);

  return (
    <span className={className}>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (tok.startsWith('^{') && tok.endsWith('}')) {
          return <sup key={i} className="text-[0.75em] leading-none">{tok.slice(2, -1)}</sup>;
        }
        if (tok.startsWith('_{') && tok.endsWith('}')) {
          return <sub key={i} className="text-[0.75em] leading-none">{tok.slice(2, -1)}</sub>;
        }
        if (/^\^[0-9+-]+$/.test(tok)) {
          return <sup key={i} className="text-[0.75em] leading-none">{tok.slice(1)}</sup>;
        }
        const chemMatch = /^([A-Z][a-z]?)([2-9])$/.exec(tok);
        if (chemMatch) {
          return (
            <React.Fragment key={i}>
              {chemMatch[1]}
              <sub className="text-[0.75em] leading-none">{chemMatch[2]}</sub>
            </React.Fragment>
          );
        }
        return <React.Fragment key={i}>{tok}</React.Fragment>;
      })}
    </span>
  );
};
