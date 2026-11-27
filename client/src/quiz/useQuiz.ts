import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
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
  // Index of the question already auto-submitted on timeout (never resend automatically after an error).
  const autoSubmittedRef = useRef(-1);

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
      // The server already has an answer (our earlier response was lost): show its stored feedback.
      if (e instanceof ApiError && e.code === 'already_answered' && e.data) {
        const { correct, correctAnswer, explanation } = e.data as AnswerResponse;
        setFeedback({ correct, correctAnswer, explanation });
        setState('feedback');
        return;
      }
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

  // Deadline-based: time keeps running while the app is minimized (anti-cheat), even if the OS
  // pauses JS timers in the background — the next tick or AppState change catches up.
  const deadlineRef = useRef(0);
  useEffect(() => {
    deadlineRef.current = Date.now() + start.questionSeconds * 1000;
  }, [index, start.questionSeconds]);

  useEffect(() => {
    if (state !== 'answering') return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000)));
    const timer = setInterval(tick, 250);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') tick(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [state, index]);

  useEffect(() => {
    if (state === 'answering' && secondsLeft === 0 && autoSubmittedRef.current !== index) {
      autoSubmittedRef.current = index;
      submit(null);
    }
  }, [state, secondsLeft, index, submit]);

  return { question, index, total, secondsLeft, state, selected, feedback, result, error, choose: submit, next };
}
