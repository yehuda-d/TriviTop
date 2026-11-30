import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { ApiError, api } from '@/api/client';
import { economy, type PayWith } from '@/api/economy';
import type { AnswerResponse, FinishResponse, HelperKind, PublicQuestion, StartQuizResponse, User } from '@/api/types';
import { strings } from '@/strings/he';

export type QuizState = 'answering' | 'submitting' | 'feedback' | 'loading' | 'failed' | 'finishing' | 'done';

// Endless free play (start.endless): no lives, questions arrive in batches, the player ends the game.
const FETCH_MORE_WHEN_LEFT = 3;

export function useQuiz(start: StartQuizResponse) {
  const endless = !!start.endless;
  const [index, setIndex] = useState(0);
  const [state, setStateRaw] = useState<QuizState>('answering');
  const [secondsLeft, setSecondsLeft] = useState(start.questionSeconds);
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [result, setResult] = useState<FinishResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lives, setLives] = useState(start.lives ?? 3);
  // Mirrors state synchronously so double taps within one frame are ignored.
  const stateRef = useRef<QuizState>('answering');
  const indexRef = useRef(0);
  // Index of the question already auto-submitted on timeout (never resend automatically after an error).
  const autoSubmittedRef = useRef(-1);

  const setState = (s: QuizState) => { stateRef.current = s; setStateRaw(s); };
  // Questions can change in place (skip), so keep a mutable copy.
  const [questions, setQuestions] = useState<PublicQuestion[]>(() => [...start.questions]);
  const questionsRef = useRef<PublicQuestion[]>(questions);
  const question = questions[index];
  const total = questions.length;
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const moreRef = useRef<Promise<boolean> | null>(null);
  const exhaustedRef = useRef(false);

  // Next batch of an endless game; resolves true when questions were added.
  const fetchMore = useCallback((): Promise<boolean> => {
    if (exhaustedRef.current) return Promise.resolve(false);
    if (moreRef.current) return moreRef.current;
    moreRef.current = api.moreQuestions(start.sessionId)
      .then((r) => {
        if (r.exhausted || !r.questions.length) exhaustedRef.current = true;
        if (!r.questions.length) return false;
        questionsRef.current = [...questionsRef.current, ...r.questions];
        setQuestions(questionsRef.current);
        return true;
      })
      .catch(() => false)
      .finally(() => { moreRef.current = null; });
    return moreRef.current;
  }, [start.sessionId]);

  const trackStreak = useCallback((res: Pick<AnswerResponse, 'streak' | 'bestStreak'>) => {
    if (typeof res.streak === 'number') setStreak(res.streak);
    if (typeof res.bestStreak === 'number') setBestStreak(res.bestStreak);
    if (endless && questionsRef.current.length - (indexRef.current + 1) <= FETCH_MORE_WHEN_LEFT) fetchMore();
  }, [endless, fetchMore]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [used, setUsed] = useState<Record<HelperKind, number>>({ hint: 0, skip: 0, reveal: 0 });
  const helperBusyRef = useRef(false);
  // One requestId per (helper, question) until it succeeds, so a retry after a lost response is free.
  const requestIdsRef = useRef(new Map<string, string>());
  const pausedRef = useRef<number | null>(null); // ms left while paused (paywall / rewarded ad)

  const submit = useCallback(async (answer: string | null): Promise<AnswerResponse | undefined> => {
    if (stateRef.current !== 'answering') return undefined;
    setState('submitting');
    setSelected(answer);
    setError(null);
    try {
      const res = await api.answer(start.sessionId, questionsRef.current[indexRef.current].id, answer);
      setFeedback(res);
      if (typeof res.lives === 'number') setLives(res.lives);
      trackStreak(res);
      setState(res.failed ? 'failed' : 'feedback');
      return res;
    } catch (e) {
      // The server already has an answer (our earlier response was lost): show its stored feedback.
      if (e instanceof ApiError && e.code === 'already_answered' && e.data) {
        const { correct, correctAnswer, explanation, lives: l, failed, streak: st, bestStreak: bs } = e.data as AnswerResponse;
        setFeedback({ correct, correctAnswer, explanation });
        if (typeof l === 'number') setLives(l);
        trackStreak({ streak: st, bestStreak: bs });
        setState(failed ? 'failed' : 'feedback');
        return;
      }
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
      setSelected(null);
      setState('answering');
    }
  }, [start, trackStreak]);

  const finish = useCallback(async () => {
    const before = stateRef.current;
    setState('finishing');
    setError(null);
    try {
      const res = await api.finishQuiz(start.sessionId);
      setResult(res);
      setState('done');
    } catch (e) {
      setError(e instanceof ApiError ? e.userMessage : strings.errorGeneric);
      setState(before === 'answering' ? 'answering' : 'feedback');
    }
  }, [start]);

  const next = useCallback(async () => {
    if (stateRef.current !== 'feedback') return;
    if (indexRef.current >= questionsRef.current.length - 1) {
      if (!endless || exhaustedRef.current) {
        finish();
        return;
      }
      setState('loading');
      setError(null);
      const added = await fetchMore();
      if (!added) {
        if (exhaustedRef.current) { finish(); return; }
        setError(strings.errorNetwork);
        setState('feedback');
        return;
      }
    }
    indexRef.current += 1;
    setIndex(indexRef.current);
    setSelected(null);
    setFeedback(null);
    setRemoved([]);
    setRevealed(null);
    setSecondsLeft(start.questionSeconds);
    setState('answering');
  }, [endless, fetchMore, finish, start.questionSeconds]);

  // Endless game: the player decides when to stop.
  const endGame = useCallback(() => {
    if (stateRef.current !== 'answering' && stateRef.current !== 'feedback') return;
    finish();
  }, [finish]);

  // Deadline-based: time keeps running while the app is minimized (anti-cheat), even if the OS
  // pauses JS timers in the background — the next tick or AppState change catches up.
  const deadlineRef = useRef(0);
  useEffect(() => {
    deadlineRef.current = Date.now() + start.questionSeconds * 1000;
  }, [index, start.questionSeconds]);

  useEffect(() => {
    if (state !== 'answering') return;
    const tick = () => {
      if (pausedRef.current !== null) return;
      setSecondsLeft(Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000)));
    };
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

  // Paid helpers on the current question. Resolves with the updated user (new balance), or undefined if ignored.
  const applyHelper = useCallback(async (kind: HelperKind, payWith: PayWith, rewardId?: string): Promise<User | undefined> => {
    if (helperBusyRef.current || stateRef.current !== 'answering') return undefined;
    helperBusyRef.current = true;
    const i = indexRef.current;
    const key = `${kind}:${questionsRef.current[i].id}`;
    if (!requestIdsRef.current.has(key)) requestIdsRef.current.set(key, Crypto.randomUUID());
    const body = { questionId: questionsRef.current[i].id, payWith, rewardId, requestId: requestIdsRef.current.get(key)! };
    try {
      if (kind === 'hint') {
        const r = await economy.hint(start.sessionId, body);
        setRemoved(prev => [...prev, ...r.removed]);
        setUsed(u => ({ ...u, hint: u.hint + 1 }));
        return r.user;
      }
      if (kind === 'skip') {
        const r = await economy.skip(start.sessionId, body);
        requestIdsRef.current.delete(key);
        // fresh question → fresh clock
        deadlineRef.current = Date.now() + start.questionSeconds * 1000;
        if (pausedRef.current !== null) pausedRef.current = start.questionSeconds * 1000;
        setSecondsLeft(start.questionSeconds);
        questionsRef.current = questionsRef.current.map((q, j) => (j === i ? r.replacement : q));
        setQuestions(questionsRef.current);
        setRemoved([]);
        setRevealed(null);
        setUsed(u => ({ ...u, skip: u.skip + 1 }));
        return r.user;
      }
      const r = await economy.reveal(start.sessionId, body);
      setRevealed(r.correctAnswer);
      setUsed(u => ({ ...u, reveal: u.reveal + 1 }));
      return r.user;
    } finally {
      helperBusyRef.current = false;
    }
  }, [start.sessionId, start.questionSeconds]);

  // Out of lives: one comeback per quiz (server enforces it), then play continues from the feedback screen.
  const revive = useCallback(async (payWith: 'diamonds' | 'ad', rewardId?: string): Promise<User | undefined> => {
    if (stateRef.current !== 'failed') return undefined;
    const r = await economy.revive(start.sessionId, payWith, rewardId);
    setLives(r.lives);
    setState('feedback');
    return r.user;
  }, [start.sessionId]);

  const giveUp = useCallback(() => {
    if (stateRef.current !== 'failed') return;
    finish();
  }, [finish]);

  // Freeze the clock while the player is in the paywall or watching a rewarded ad.
  const pauseTimer = useCallback(() => {
    if (pausedRef.current === null) pausedRef.current = Math.max(0, deadlineRef.current - Date.now());
  }, []);
  const resumeTimer = useCallback(() => {
    if (pausedRef.current === null) return;
    deadlineRef.current = Date.now() + pausedRef.current;
    pausedRef.current = null;
  }, []);

  return {
    question, index, total, secondsLeft, state, selected, feedback, result, error,
    removed, revealed, used, lives, choose: submit, next, applyHelper, pauseTimer, resumeTimer, revive, giveUp,
    endless, streak, bestStreak, endGame,
  };
}
