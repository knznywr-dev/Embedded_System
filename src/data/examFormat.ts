import type { Question, QuestionKind } from '../types';

/**
 * Structure of the final examination as given in the exam instructions:
 * four parts, their point values, and what each part covers.
 * Point values and coverage text come from the exam description, not the
 * reviewer PDF — the reviewer itself does not describe the exam format.
 */
export interface ExamPart {
  id: string;
  roman: string;
  title: string;
  points: number;
  coverage: string;
  note: string;
  kinds: QuestionKind[];
}

export const EXAM_PARTS: ExamPart[] = [
  {
    id: 'part-1',
    roman: 'I',
    title: 'Multiple Choice',
    points: 20,
    coverage: 'Basic concepts, characteristics, functions, and important topics.',
    note: 'Practice set uses the multiple-choice questions in the bank.',
    kinds: ['mcq'],
  },
  {
    id: 'part-2',
    roman: 'II',
    title: 'Identification',
    points: 20,
    coverage: 'Identify the correct term from a given description.',
    note: 'The exam provides a word bank; practice sets are typed answers.',
    kinds: ['fill'],
  },
  {
    id: 'part-3',
    roman: 'III',
    title: 'Computation',
    points: 10,
    coverage: 'Timing, PWM, ADC, and temperature conversion.',
    note: 'Bring your own scientific calculator for the exam.',
    kinds: ['numeric'],
  },
  {
    id: 'part-4',
    roman: 'IV',
    title: 'Programming',
    points: 20,
    coverage: 'Complete missing portions of code from the Smart LED and Temperature lab activities.',
    note: 'The exam provides word banks for the code-completion exercises.',
    kinds: ['code', 'lab'],
  },
];

export function examPartPool(part: ExamPart, all: Question[]): Question[] {
  return all.filter((question) => part.kinds.includes(question.kind));
}
