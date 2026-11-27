import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '@/api/client';
import type { AnswerResponse, FinishResponse, StartQuizResponse } from '@/api/types';
import { strings } from '@/strings/he';

export type QuizState = 'answering' | 'submitting' | 'feedback' | 'finishing' | 'done';

export function useQuiz(start: StartQuizResponse) {
  const total = start.questions.length;
  const [index, setIndex] = useState(0);
  const [state, setStateRaw] = useState<QuizState>('answering');
  const [secondsLeft, setSecondsLeft] = useState(start.questionSeconds);
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [result, setResult] = useState<FinishResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Mirrors state synchronously so double taps within one frame are ignored.
  const stateRef = useRef<QuizState>('answering');
  const indexRef = useRef(0);

  const setState = (s: QuizState) => { stateRef.current = s; setStateRaw(s); };
  const question = start.questions[index];

  const submit = useCallback(async (answer: string | null) => {
    if (stateRef.current !== 'answering') return;
    setState('submitting');
    setSelected(answer);
    setError(null);
    try {
      const res = await api.answer(start.sessionId, start.questions[indexRef.current].id, answer);
      setFeedback(res);
      setState('feedback');
    } catch (e) {
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
      setSelected(null);
      setState('answering');
    }
  }, [start]);

  const finish = useCallback(async () => {
    setState('finishing');
    setError(null);
    try {
      const res = await api.finishQuiz(start.sessionId);
      setResult(res);
      setState('done');
    } catch (e) {
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
      setState('feedback');
    }
  }, [start]);

  const next = useCallback(() => {
    if (stateRef.current !== 'feedback') return;
    if (indexRef.current >= total - 1) {
      finish();
      return;
    }
    indexRef.current += 1;
    setIndex(indexRef.current);
    setSelected(null);
    setFeedback(null);
    setSecondsLeft(start.questionSeconds);
    setState('answering');
  }, [finish, start.questionSeconds, total]);

  useEffect(() => {
    if (state !== 'answering') return;
    const timer = setInterval(() => setSecondsLeft(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [state, index]);

  useEffect(() => {
    if (state === 'answering' && secondsLeft === 0) submit(null);
  }, [state, secondsLeft, submit]);

  return { question, index, total, secondsLeft, state, selected, feedback, result, error, choose: submit, next };
}
