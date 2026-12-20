import React from 'react';
import type { TestPaper } from '../types';
import { MathText } from '../utils/mathText';

interface RealPaperSheetProps {
  paper: TestPaper;
  showScoreBox?: boolean;
  showWritingLines?: boolean;
  density?: 'compact' | 'standard' | 'large';
  showAnswerKey?: boolean;
  showMarkingRubric?: boolean;
  bannerOverride?: string;
}

export const RealPaperSheet: React.FC<RealPaperSheetProps> = ({
  paper,
  showScoreBox = true,
  showWritingLines = false,
  density = 'standard',
  showAnswerKey = false,
  showMarkingRubric = true,
  bannerOverride,
}) => {
  const fontClass =
    density === 'compact'
      ? 'text-[12.5px] leading-snug'
      : density === 'large'
        ? 'text-[16px] leading-relaxed'
        : 'text-[14px] leading-normal';

  const getLineCount = (marks: number): number => {
    if (marks <= 1) return 2;
    if (marks <= 2) return 4;
    if (marks <= 3) return 6;
    if (marks <= 4) return 8;
    return 10;
  };

  const sectionTotals = (sectionId: string): number =>
    Math.round(
      paper.questions
        .filter((q) => q.sectionId === sectionId)
        .reduce((s, q) => s + q.marks, 0) * 100
    ) / 100;

  return (
    <article
      className={`print-sheet-wrapper font-exam bg-white text-black rounded-xl border border-slate-300 shadow-lg max-w-4xl mx-auto p-5 sm:p-8 ${fontClass}`}
    >
      {/* Top Authentic Banner */}
      <header className="text-center border-b-2 border-black pb-3 mb-3 print-avoid-break">
        <div className="border-b border-black pb-2 mb-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[0.14em] uppercase">
            {bannerOverride || 'TEST YOURSELF'}
          </h1>
          <p className="text-sm sm:text-base font-semibold mt-1 tracking-wide">
            {paper.examSubtitle || 'Chapter Practice Examination'}
          </p>
          <p className="text-xs sm:text-sm italic text-neutral-700 mt-0.5">{paper.title}</p>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-12 border border-black text-left text-xs sm:text-[13px]">
          <div className="sm:col-span-5 p-2 space-y-1 border-b sm:border-b-0 sm:border-r border-black">
            <div>
              <span className="font-bold">Class / Section:</span> {paper.classLevel}
            </div>
            <div>
              <span className="font-bold">Subject:</span> {paper.subject}
            </div>
            <div className="pt-1">
              <span className="font-bold">Student Name:</span> ________________________
            </div>
          </div>
          <div className="sm:col-span-5 p-2 space-y-1 border-b sm:border-b-0 sm:border-r border-black tabular-nums">
            <div>
              <span className="font-bold">Date:</span> {paper.examDate}
            </div>
            <div>
              <span className="font-bold">Time Allowed:</span> {paper.durationMinutes} Minutes
            </div>
            <div>
              <span className="font-bold">Maximum Marks:</span> {paper.requestedTotalMarks} Marks
            </div>
            <div className="pt-0.5">
              <span className="font-bold">Roll No.:</span> ____________
            </div>
          </div>
          {showScoreBox ? (
            <div className="sm:col-span-2 p-2 flex flex-col items-center justify-center text-center bg-neutral-50">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                Marks Obtained
              </span>
              <span className="text-base font-bold mt-2 tabular-nums">
                ____ / {paper.requestedTotalMarks}
              </span>
            </div>
          ) : (
            <div className="sm:col-span-2 p-2 flex items-center justify-center text-[11px] font-semibold uppercase text-neutral-600">
              {paper.language}
            </div>
          )}
        </div>
      </header>

      {/* General Instructions Box */}
      <section className="border border-black p-3 mb-5 bg-neutral-50/70 print-avoid-break">
        <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider mb-1.5 underline underline-offset-2">
          General Instructions
        </h2>
        <ol className="list-decimal list-inside space-y-0.5 text-xs sm:text-[13px]">
          {paper.generalInstructions.map((inst, i) => (
            <li key={i}>{inst}</li>
          ))}
          {paper.negativeMarkingPerWrongMcq > 0 && (
            <li className="font-bold">
              Negative Marking: {paper.negativeMarkingPerWrongMcq} mark will be deducted for each wrong MCQ answer.
            </li>
          )}
        </ol>
      </section>

      {/* Sections & Questions */}
      <div className="space-y-6">
        {paper.sections.map((section) => {
          const qs = paper.questions.filter((q) => q.sectionId === section.id);
          if (qs.length === 0) return null;
          const secMarks = sectionTotals(section.id);

          return (
            <section key={section.id} className="space-y-3">
              <div className="border-y border-black py-1.5 px-2 bg-neutral-100 flex items-baseline justify-between gap-2 print-avoid-break">
                <div>
                  <h3 className="font-bold uppercase tracking-wide text-sm">
                    SECTION {section.code} — {section.title}
                  </h3>
                  {section.instructions && (
                    <p className="text-xs italic text-neutral-700">{section.instructions}</p>
                  )}
                </div>
                <span className="font-bold text-xs tabular-nums whitespace-nowrap">
                  [{secMarks} Marks]
                </span>
              </div>

              <div className="space-y-4">
                {qs.map((q) => (
                  <div key={q.id} className="print-avoid-break px-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1">
                        <span className="font-bold mr-1.5">Q{q.number}.</span>
                        <MathText text={q.questionText} />
                      </div>
                      <span className="font-bold tabular-nums shrink-0 text-[13px]">
                        [{q.marks}]
                      </span>
                    </div>

                    {q.subParts && q.subParts.length > 0 && (
                      <div className="mt-1.5 pl-6 space-y-1">
                        {q.subParts.map((sp, spIdx) => (
                          <div key={spIdx} className="flex items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold mr-1.5">{sp.label}</span>
                              <MathText text={sp.text} />
                            </div>
                            {sp.marks !== undefined && (
                              <span className="text-xs tabular-nums text-neutral-700 shrink-0">
                                ({sp.marks})
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {q.options && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 mt-2 pl-6">
                        {q.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-start gap-1.5">
                            <span className="font-semibold shrink-0">
                              ({String.fromCharCode(65 + oIdx)})
                            </span>
                            <MathText text={opt} />
                          </div>
                        ))}
                      </div>
                    )}

                    {showWritingLines && !q.options && (
                      <div className="mt-2.5 pl-6 space-y-4" aria-hidden="true">
                        {Array.from({ length: getLineCount(q.marks) }).map((_, lineIdx) => (
                          <div key={lineIdx} className="border-b border-neutral-400 h-2" />
                        ))}
                      </div>
                    )}

                    {showAnswerKey && (
                      <div className="mt-2 ml-6 border-l-2 border-black pl-3 py-1 bg-neutral-50 text-xs sm:text-[13px]">
                        <div>
                          <span className="font-bold">Answer:</span>{' '}
                          <MathText text={q.correctAnswer} />
                        </div>
                        {showMarkingRubric && q.markingPoints.length > 0 && (
                          <ul className="list-disc list-inside mt-1 text-neutral-700 space-y-0.5">
                            {q.markingPoints.map((mp, mpIdx) => (
                              <li key={mpIdx}>
                                {mp.point} <span className="font-semibold tabular-nums">[{mp.marks}m]</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <footer className="mt-8 pt-3 border-t border-black text-center text-xs text-neutral-600 print-avoid-break">
        *** End of Question Paper — Generated with TEST YOURSELF ***
      </footer>
    </article>
  );
};
