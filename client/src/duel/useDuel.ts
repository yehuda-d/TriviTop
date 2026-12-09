import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Socket } from 'socket.io-client';
import { emitAck, getDuelSocket } from './socket';
import type { DuelAction, DuelEnd, DuelQuestion, DuelReveal, DuelStart, DuelState, DuelTopic } from './types';

export type DuelPhase = 'connecting' | 'searching' | 'waiting' | 'intro' | 'question' | 'reveal' | 'end' | 'cancelled' | 'error';

const ACTIVE: DuelPhase[] = ['intro', 'question', 'reveal'];

export function useDuel(action: DuelAction) {
  const [phase, setPhaseRaw] = useState<DuelPhase>('connecting');
  const phaseRef = useRef<DuelPhase>('connecting');
  const setPhase = (p: DuelPhase) => { phaseRef.current = p; setPhaseRaw(p); };
  const [start, setStart] = useState<DuelStart | null>(null);
  const [invite, setInvite] = useState<{ code: string; topic: DuelTopic; notified?: boolean } | null>(null);
  const [question, setQuestion] = useState<DuelQuestion | null>(null);
  const [myAnswer, setMyAnswer] = useState<string | null>(null);
  const [opponentAnswered, setOpponentAnswered] = useState(false);
  const [reveal, setReveal] = useState<DuelReveal | null>(null);
  const [scores, setScores] = useState({ you: 0, opponent: 0 });
  const [end, setEnd] = useState<DuelEnd | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const deadlineRef = useRef(0);
  const socketRef = useRef<Socket | null>(null);
  const answeredRef = useRef(-1);

  const startTimer = (seconds: number) => {
    deadlineRef.current = Date.now() + seconds * 1000;
    setSecondsLeft(seconds);
  };

  useEffect(() => {
    let cancelled = false;
    let s: Socket | null = null;
    const on = {
      'duel:start': (p: DuelStart) => { setStart(p); setScores({ you: 0, opponent: 0 }); setPhase('intro'); },
      'duel:question': (p: DuelQuestion) => {
        setQuestion(p); setMyAnswer(null); setOpponentAnswered(false); setReveal(null); startTimer(p.seconds); setPhase('question');
      },
      'duel:opponentAnswered': () => setOpponentAnswered(true),
      'duel:reveal': (p: DuelReveal) => { setReveal(p); setScores(p.scores); setPhase('reveal'); },
      'duel:end': (p: DuelEnd) => { setEnd(p); setScores(p.scores); setPhase('end'); },
      'duel:cancelled': (p: { reason: string }) => { setReason(p.reason); setPhase('cancelled'); },
      // Back after a short disconnect: continue where the duel is now.
      'duel:state': (p: DuelState) => {
        if (p.scores) setScores(p.scores);
        if (p.status === 'waiting' && p.code) { setInvite({ code: p.code, topic: p.topic }); setPhase('waiting'); }
        if (p.status === 'playing' && p.question) {
          setQuestion({ index: p.index, total: p.total, question: p.question, seconds: p.secondsLeft ?? 0 });
          setMyAnswer(null); setReveal(null); startTimer(p.secondsLeft ?? 0); setPhase('question');
        }
      },
    } as const;

    (async () => {
      s = await getDuelSocket();
      if (cancelled) return;
      socketRef.current = s;
      for (const [event, fn] of Object.entries(on)) s.on(event, fn as (...args: unknown[]) => void);
      if (!s.connected) await new Promise<void>(res => s!.once('connect', () => res()));
      if (cancelled) return;
      if (action.action === 'join') {
        const r = await emitAck(s, 'duel:join', { code: action.code });
        if (r.error) { setReason(r.error); setPhase('error'); }
        return;
      }
      const r = await emitAck<{ code?: string; topic?: DuelTopic; matched?: boolean; notified?: boolean }>(
        s, action.action === 'find' ? 'duel:find' : 'duel:invite', {
          topicId: action.topicId, reverse: action.reverse,
          ...(action.action === 'invite' && action.notify ? { notify: action.notify } : {}),
        });
      if (r.error) { setReason(r.error); setPhase('error'); return; }
      if (action.action === 'invite' && r.code && r.topic) { setInvite({ code: r.code, topic: r.topic, notified: r.notified }); setPhase('waiting'); }
      else if (phaseRef.current === 'connecting') setPhase('searching');
    })();

    return () => {
      cancelled = true;
      if (!s) return;
      for (const [event, fn] of Object.entries(on)) s.off(event, fn as (...args: unknown[]) => void);
      // Leaving the screen: stop searching / close the invite, or forfeit a running duel.
      if (phaseRef.current === 'searching' || phaseRef.current === 'waiting' || phaseRef.current === 'connecting') s.emit('duel:cancel', {});
      else if (ACTIVE.includes(phaseRef.current)) s.emit('duel:leave', {});
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'question') return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000)));
    const t = setInterval(tick, 250);
    const sub = AppState.addEventListener('change', st => { if (st === 'active') tick(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [phase]);

  const answer = useCallback((a: string) => {
    const s = socketRef.current;
    if (!s || phaseRef.current !== 'question' || !question || answeredRef.current === question.index) return;
    answeredRef.current = question.index;
    setMyAnswer(a);
    s.emit('duel:answer', { index: question.index, answer: a }, () => {});
  }, [question]);

  const cancel = useCallback(() => { socketRef.current?.emit('duel:cancel', {}); }, []);

  return { phase, start, invite, question, myAnswer, opponentAnswered, reveal, scores, end, reason, secondsLeft, answer, cancel };
}
